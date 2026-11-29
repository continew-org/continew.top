import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { parse as parseHtml } from 'parse5';
import { sourceUnits } from '../lib/docs-sections.ts';
import { appName, currentDocsUrl, docsRoute, siteUrl } from '../lib/shared.ts';

const checkout = dirname(import.meta.dirname);
const usage = '用法：check-deploy-site.mjs destination|export|published（只接受一个模式，不接受路径参数）';
const routes = new Set(['/', currentDocsUrl, ...sourceUnits.filter(({ version }) => version?.archived)
  .map(({ dir }) => `${docsRoute}/${dir}`)]);

function siteRoot(input, destination) {
  if (!input || !isAbsolute(input) || /^[\\/]{2}/u.test(input) || input.split(/[\\/]/u).some(part => part === '.' || part === '..')) {
    throw new Error('站点目录必须是本机的绝对路径，不得含点段');
  }
  const root = resolve(input);
  if (root === parse(root).root || !lstatSync(root, { throwIfNoEntry: false })?.isDirectory() || relative(root, realpathSync(root))) {
    throw new Error('拒绝根目录、不存在的目录或经由符号链接的目录');
  }
  if (destination) {
    if (root === checkout || root.startsWith(checkout + sep) || checkout.startsWith(root + sep)) {
      throw new Error('发布目录与检出工作区不能重叠');
    }
    // 另一份 checkout 不一定在 cwd 下；worktree 的 .git 也可能只是指针文件。
    for (let dir = root; ; dir = dirname(dir)) {
      if (lstatSync(join(dir, '.git'), { throwIfNoEntry: false })) throw new Error('发布目录或其祖先含 .git，拒绝同步');
      if (dir === dirname(dir)) break;
    }
  }
  return root;
}

function readPage(root, name) {
  const path = join(root, name);
  if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) throw new Error(`缺少普通文件 ${name}`);
  return readFileSync(path, 'utf8');
}

// rsync 的接收树也要检查，不能只排除 SERVER_PATH 本身为软链的情况。
function checkTree(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git') throw new Error('站点目录含 .git，拒绝同步');
    if (entry.isDirectory()) checkTree(join(dir, entry.name));
    else if (!entry.isFile()) throw new Error('站点目录含符号链接或特殊文件，拒绝同步');
  }
}

// 只遍历文档中的元素：注释、脚本和属性里的标签文本，以及未挂载的 template 内容都不算。
function* htmlElements(parent) {
  for (const child of parent.childNodes) {
    if (!child.tagName) continue;
    if (child.namespaceURI === 'http://www.w3.org/1999/xhtml') yield child;
    yield* htmlElements(child);
  }
}

const resourceAttribute = new Map([['script', 'src'], ['link', 'href'], ['img', 'src'], ['source', 'src']]);
function attribute(node, name) {
  return node.attrs.find(attr => attr.name === name)?.value;
}

function parsePage(html) {
  let title = null;
  let hasHero = false;
  const references = [];
  for (const node of htmlElements(parseHtml(html))) {
    if (node.tagName === 'title' && node.parentNode.tagName === 'head') {
      title ??= node.childNodes.map(text => text.value).join('');
    }
    if (node.tagName === 'div' && attribute(node, 'class')?.split(/[ \t\n\f\r]+/u).includes('cn-stagger-hero-visual')) hasHero = true;
    const name = resourceAttribute.get(node.tagName);
    const ref = name && attribute(node, name);
    if (ref) references.push(ref);
  }
  return { html, title, hasHero, references };
}

// 按页面 URL 解析；只将同源、可安全作为本地路径段的 Next 资源交给文件系统。
function nextAssetPath(ref, base) {
  const url = new URL(ref, base);
  if (url.origin !== base.origin) return;
  const rawPath = ref.split(/[?#]/u, 1)[0];
  if (!url.pathname.startsWith('/_next/')) {
    if (/(?:^|[/\\])_next[/\\]/u.test(rawPath)) throw new Error(`${base.pathname}: Next 资源路径越界`);
    return;
  }
  const parts = url.pathname.slice(1).split('/').map(decodeURIComponent);
  if (rawPath.includes('\\') || parts.some(p => !p || p === '.' || p === '..' || p.includes('\0') || /[/\\:]/u.test(p))) {
    throw new Error(`${base.pathname}: 无效的 Next 资源路径`);
  }
  return parts.join('/');
}

function checkAssets(root, route, references, checked) {
  const base = new URL(route, siteUrl);
  let hasStatic = false;
  for (const ref of references) {
    const asset = nextAssetPath(ref, base);
    if (!asset) continue;
    hasStatic ||= asset.startsWith('_next/static/');
    if (checked.has(asset)) continue;
    const file = lstatSync(join(root, asset), { throwIfNoEntry: false });
    if (!file?.isFile() || !file.size) throw new Error(`${route}: 缺少或为空的 Next 资源 /${asset}`);
    checked.add(asset);
  }
  if (!hasStatic) throw new Error(`${route}: 页面未引用 Next 静态资源`);
}

function checkIdentity(root, { title, hasHero }) {
  const robots = readPage(root, 'robots.txt');
  if (!title?.includes(appName) || !robots.split(/\r?\n/u).some(line => line.trim() === `Sitemap: ${siteUrl}/sitemap.xml`)) {
    throw new Error('首页标题或 robots.txt 的 Sitemap 与官网不符');
  }
  if (!hasHero) throw new Error('首页缺少官网主视觉标记');
  for (const dir of ['docs', '_next', '_next/static']) {
    if (!lstatSync(join(root, dir), { throwIfNoEntry: false })?.isDirectory()) throw new Error(`缺少真实目录 ${dir}`);
  }
}

/**
 * 只读校验。已有站点只需能确认身份，以便修复缺页；产物和发布后的站点须完整可读。
 * @param {'destination'|'export'|'published'} mode 校验阶段。
 * @param {string} input 被检查的站点目录。
 * @param {string} [reference] 发布后用于比对页面内容的原始导出目录。
 * @returns {string} 校验摘要。
 */
export function checkSite(mode, input, reference) {
  if (!['destination', 'export', 'published'].includes(mode)) throw new Error(usage);
  const root = siteRoot(input, mode !== 'export');
  const home = parsePage(readPage(root, 'index.html'));
  checkIdentity(root, home);
  checkTree(root);
  if (mode === 'destination') return '已确认是既有官网目录';

  const expected = mode === 'published' ? siteRoot(reference, false) : undefined;
  if (expected) checkTree(expected);
  const checked = new Set();
  for (const route of routes) {
    const name = route === '/' ? 'index.html' : `${route.slice(1)}.html`;
    const page = route === '/' ? home : parsePage(readPage(root, name));
    if (expected && page.html !== readPage(expected, name)) throw new Error(`${route}: 已发布页面与本次导出不一致`);
    checkAssets(root, route, page.references, checked);
  }
  return `已验证 ${routes.size} 个页面、${checked.size} 个引用的 Next 静态资源`;
}

// CLI 只选择阶段。产物和对照物属于脚本所在检出；目标只由发布步骤的 Secret 指定。
function checkRelease(args) {
  if (args.length !== 1) throw new Error(usage);
  const out = join(checkout, 'out');
  switch (args[0]) {
    case 'export': return checkSite('export', out);
    case 'destination': return checkSite('destination', process.env.SERVER_PATH);
    case 'published': return checkSite('published', process.env.SERVER_PATH, out);
    default: throw new Error(usage);
  }
}

if (import.meta.main) {
  try {
    console.log(checkRelease(process.argv.slice(2)));
  } catch (error) {
    const message = error.syscall ? `无法访问站点文件（${error.code}）` : error.message;
    console.error(`::error::${message}`);
    process.exitCode = 1;
  }
}
