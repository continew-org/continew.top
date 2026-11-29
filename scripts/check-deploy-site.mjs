import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { sourceUnits } from '../lib/docs-sections.ts';
import { appName, currentDocsUrl, docsRoute, siteUrl } from '../lib/shared.ts';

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
    const workspace = realpathSync('.');
    if (root === workspace || root.startsWith(workspace + sep) || workspace.startsWith(root + sep)) {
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

/**
 * Next 的 404 与首页共用标题。只认现有首页主视觉的 class，不认内联脚本、样式或注释中的标签。
 * @param {string} html Next 导出的 HTML。
 * @returns {boolean} 是否找到首页主视觉容器。
 */
function hasHomeHero(html) {
  const markup = html.replace(/<!--.*?-->|<(script|style)\b[^>]*>.*?<\/\1\s*>/gisu, '');
  const tags = /<[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/giu;
  for (const [tag] of markup.matchAll(tags)) {
    if (!/^<div\s/iu.test(tag)) continue;
    for (const [, name, quoted, singleQuoted] of tag.matchAll(/\s+([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)) {
      if (name === 'class' && (quoted ?? singleQuoted).split(/\s+/u).includes('cn-stagger-hero-visual')) return true;
    }
  }
  return false;
}

// Next 静态导出使用带引号的 src/href；按页面 URL 解析，查询串和锚点不参与文件名。
function nextAssets(html, route) {
  const assets = new Set();
  const base = new URL(route, siteUrl);
  for (const [tag] of html.matchAll(/<(?:script|link|img|source)\b[^>]*>/giu)) {
    for (const match of tag.matchAll(/\s(?:src|href)\s*=\s*(?:"([^"]+)"|'([^']+)')/giu)) {
      const ref = (match[1] ?? match[2]).replaceAll('&amp;', '&');
      const url = new URL(ref, base);
      if (url.origin !== base.origin) continue;
      const rawPath = ref.split(/[?#]/u, 1)[0];
      if (!url.pathname.startsWith('/_next/')) {
        if (/(?:^|[/\\])_next[/\\]/u.test(rawPath)) throw new Error(`${route}: Next 资源路径越界`);
        continue;
      }
      const parts = url.pathname.slice(1).split('/').map(decodeURIComponent);
      if (rawPath.includes('\\') || parts.some(p => !p || p === '.' || p === '..' || p.includes('\0') || /[/\\:]/u.test(p))) {
        throw new Error(`${route}: 无效的 Next 资源路径`);
      }
      assets.add(parts.join('/'));
    }
  }
  if (![...assets].some(asset => asset.startsWith('_next/static/'))) throw new Error(`${route}: 页面未引用 Next 静态资源`);
  return assets;
}

/**
 * 只读校验。已有站点只需能确认身份，以便修复缺页；产物和发布后的站点须完整可读。
 * @param {'destination'|'export'|'published'} mode 校验阶段。
 * @param {string} input 被检查的站点目录。
 * @param {string} [reference] 发布后用于比对页面内容的原始导出目录。
 * @returns {string} 校验摘要。
 */
export function checkSite(mode, input, reference) {
  if (!['destination', 'export', 'published'].includes(mode)) throw new Error('请选择 destination、export 或 published');
  const root = siteRoot(input, mode !== 'export');
  const home = readPage(root, 'index.html');
  const robots = readPage(root, 'robots.txt');
  if (!home.match(/<title>([^<]+)<\/title>/iu)?.[1].includes(appName) ||
      !robots.split(/\r?\n/u).some(line => line.trim() === `Sitemap: ${siteUrl}/sitemap.xml`)) {
    throw new Error('首页标题或 robots.txt 的 Sitemap 与官网不符');
  }
  if (!hasHomeHero(home)) throw new Error('首页缺少官网主视觉标记');
  for (const dir of ['docs', '_next', '_next/static']) {
    if (!lstatSync(join(root, dir), { throwIfNoEntry: false })?.isDirectory()) throw new Error(`缺少真实目录 ${dir}`);
  }
  checkTree(root);
  if (mode === 'destination') return '已确认是既有官网目录';

  const expected = mode === 'published' ? siteRoot(reference, false) : undefined;
  const checked = new Set();
  for (const route of routes) {
    const name = route === '/' ? 'index.html' : `${route.slice(1)}.html`;
    const html = route === '/' ? home : readPage(root, name);
    if (expected && html !== readPage(expected, name)) throw new Error(`${route}: 已发布页面与本次导出不一致`);
    for (const asset of nextAssets(html, route)) {
      if (checked.has(asset)) continue;
      const file = lstatSync(join(root, asset), { throwIfNoEntry: false });
      if (!file?.isFile() || !file.size) throw new Error(`${route}: 缺少或为空的 Next 资源 /${asset}`);
      checked.add(asset);
    }
  }
  return `已验证 ${routes.size} 个页面、${checked.size} 个引用的 Next 静态资源`;
}

if (import.meta.main) {
  try {
    console.log(checkSite(process.argv[2], process.argv[3], process.argv[4]));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exitCode = 1;
  }
}
