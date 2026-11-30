import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, parse as parsePath } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { getSourceTargets } from '../lib/docs-sections.ts';
import { appName, currentDocsUrl, siteUrl } from '../lib/shared.ts';
import { checkSite } from '../scripts/check-deploy-site.mjs';

const suiteDir = mkdtempSync(join(process.env.RUNNER_TEMP || tmpdir(), 'continew-deploy-tests-'));
const docsScript = fileURLToPath(new URL('../scripts/deploy-docs.sh', import.meta.url)).replaceAll('\\', '/');
const siteChecker = 'scripts/check-deploy-site.mjs';
const site = 'a'.repeat(40);
const commit = 'b'.repeat(40);

// 唯一的外部数据源 Git 由限定指令的替身提供，不联网。缓存、tar、目录安装和 SHA 文件走生产逻辑。
const gitFixture = `
  git() {
    if [[ $1 == ls-remote ]]; then
      [[ $MODE != offline ]] || return 1
      printf '%s\\trefs/heads/main\\n' "$COMMIT"; return
    fi
    if [[ $1 == clone ]]; then
      printf 'clone\\n' >> "$LOG"
      [[ $MODE != offline ]] || return 1
      mkdir -- "\${!#}"; return
    fi
    [[ $1 == -C ]] || return 2
    local checkout=$2; shift 2
    case "$*" in
      'sparse-checkout set docs')
        printf 'sparse\\n' >> "$LOG"
        [[ $MODE != sparse-failure ]] || return 1
        if [[ $MODE == retry && $checkout == */try-1 ]]; then return 1; fi
        if [[ $MODE != absent ]]; then
          mkdir -- "$checkout/docs"
          printf '完整文档' > "$checkout/docs/index.mdx"
        fi ;;
      'ls-tree HEAD -- docs') if [[ $MODE != absent ]]; then printf '040000 tree %s\\tdocs\\n' "$COMMIT"; fi ;;
      'ls-tree -rz --name-only HEAD:docs')
        printf 'index.mdx\\0'
        if [[ $MODE == incomplete-tree ]]; then printf 'missing-page.mdx\\0'; fi ;;
      'diff --quiet HEAD -- docs') test -s "$checkout/docs/index.mdx" ;;
      'rev-parse --verify HEAD') printf '%s\\n' "$COMMIT" ;;
      *) printf 'unexpected git command: %s\\n' "$*" >&2; return 2 ;;
    esac
  }
  sleep() { printf 'backoff %s\\n' "$1" >> "$LOG"; }
  tar() {
    if [[ $MODE == interrupted-copy && $1 == -C ]]; then
      printf '未写完'; return 1
    fi
    command tar "$@"
  }`;

function sandbox() {
  const root = mkdtempSync(join(suiteDir, 'docs-'));
  const cache = join(root, '.cache', 'continew-docs');
  mkdirSync(cache, { recursive: true });
  writeFileSync(join(root, 'docs-sources.env'), 'sample=sample@main\n');
  const state = join(cache, 'upstream-sha.env');
  const pending = join(cache, 'upstream-sha.new');
  return { root, cache, state, pending };
}

function shell({ root }, code, mode = 'ok', sha = site, cwd = root) {
  const result = spawnSync('bash', ['--noprofile', '--norc', '-s'], {
    cwd, encoding: 'utf8', env: { PATH: process.env.PATH, DOCS_SCRIPT: docsScript, MODE: mode, COMMIT: commit, GITHUB_SHA: sha, FIXTURE: root.replaceAll('\\', '/') },
    input: `source "$DOCS_SCRIPT"\nHOME=$FIXTURE RUNNER_TEMP=$FIXTURE LOG=$FIXTURE/calls\n${gitFixture}\n${code}`,
  });
  if (result.error) throw result.error;
  return result;
}

function collect(fixture, mode) {
  // 每次使用空工作区。保留测试自己的临时目录，不注册生产的 EXIT 清理。
  const run = mkdtempSync(join(fixture.root, 'run-'));
  const result = shell(fixture, 'trap() { [[ $2 == EXIT ]]; }\nmain assemble', mode, site, run);
  return { ...result, page: join(run, 'content', 'docs', 'sample', 'index.mdx') };
}

test('稀疏检出失败会连同 clone 重试；完整快照落盘后才记实际 HEAD', () => {
  const f = sandbox();
  const result = collect(f, 'retry');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readFileSync(result.page, 'utf8'), '完整文档');
  assert.equal(readFileSync(f.pending, 'utf8'), `@site=${site}\nsample=${commit}\n`);
  assert.deepEqual(readFileSync(join(f.root, 'calls'), 'utf8').trim().split(/\r?\n/), ['clone', 'sparse', 'backoff 2', 'clone', 'sparse']);
});

test('首次 sparse 故障三次即停，不能把工作区骨架伪装成成功', () => {
  const f = sandbox();
  const result = collect(f, 'sparse-failure');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /::error::.*无已验证的完整缓存/);
  assert.equal(readFileSync(join(f.root, 'calls'), 'utf8').match(/sparse/g)?.length, 3);
  assert.equal(readFileSync(f.pending, 'utf8'), `@site=${site}\n`);
});

test('拷贝中断保住完整缓存；全缓存发布只记录官网 SHA，探测必须重试', () => {
  const f = sandbox();
  const fresh = collect(f, 'ok');
  assert.equal(fresh.status, 0, fresh.stderr);
  const archive = join(f.cache, 'sample.tar.gz');
  const original = readFileSync(archive);
  writeFileSync(f.state, `@site=${site}\nsample=${commit}\n`);
  for (const mode of ['interrupted-copy', 'sparse-failure', 'offline']) {
    const result = collect(f, mode);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, /::warning::.*沿用/);
    assert.equal(readFileSync(result.page, 'utf8'), '完整文档');
    assert.deepEqual(readFileSync(archive), original);
    assert.equal(readFileSync(f.pending, 'utf8'), `@site=${site}\n`);
  }
  assert.equal(readFileSync(join(f.cache, 'sample.tar.gz.new'), 'utf8'), '未写完');
  assert.match(readFileSync(f.state, 'utf8'), /sample=/, '发布后 record 之前旧基线仍在');
  const recorded = shell(f, 'main record');
  assert.equal(recorded.status, 0, recorded.stderr);
  assert.equal(readFileSync(f.state, 'utf8'), `@site=${site}\n`);
  assert.equal(shell(f, 'main probe').stdout.trim(), 'changed=true');
});

test('迁移旧目录按 Git 文件树验证，非空但有缺页的缓存不得封存', () => {
  const f = sandbox();
  // 只在新建的本地对象库内生成 blob/tree；不创建提交、远端或工作仓索引。
  const result = shell(f, `
    export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null
    db="$PWD/objects-db"; work="$PWD/proof"; baseline="$PWD/old-baseline"
    mkdir -p "$work/try-1" good partial
    command git init -q --bare "$db"
    blob=$(printf 'page' | command git --git-dir="$db" hash-object -w --stdin)
    expected=$(printf '100644 blob %s\\tguide.mdx\\n100644 blob %s\\tindex.mdx\\n' "$blob" "$blob" | command git --git-dir="$db" mktree)
    git() {
      if [[ $1 == --git-dir=* && $2 == rev-parse ]]; then printf '%s\\n' "$expected"; return; fi
      [[ $1 == -C && $3 == --git-dir=* ]] || return 2
      local dir=$2; shift 3
      command git -C "$dir" --git-dir="$db" "$@"
    }
    for file in good/guide.mdx good/index.mdx partial/index.mdx; do printf 'page' > "$file"; done
    seal_legacy_snapshot "$PWD/good" "$work" good.gz sample
    test -s good.gz
    if seal_legacy_snapshot "$PWD/partial" "$work" partial.gz sample; then exit 1; fi
    test ! -e partial.gz`);
  assert.equal(result.status, 0, result.stderr);
});

test('Git 清单缺文件或唯一缓存被截断时，不安装半份文档也不记该分区 SHA', () => {
  const f = sandbox();
  const missing = collect(f, 'incomplete-tree');
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /missing-page\.mdx/);
  // 把刚才产生的归档截断后写入本测试自己的空缓存位置，不修改任何既有快照。
  const bytes = readFileSync(join(f.cache, 'sample.tar.gz.new'));
  writeFileSync(join(f.cache, 'sample.tar.gz'), bytes.subarray(0, Math.floor(bytes.length / 2)));
  const truncated = collect(f, 'offline');
  assert.notEqual(truncated.status, 0);
  assert.throws(() => readFileSync(truncated.page), { code: 'ENOENT' });
  assert.equal(readFileSync(f.pending, 'utf8'), `@site=${site}\n`);
});

test('探测同名分支优先于标签，附注标签取提交，ls-remote 的失败状态穿过管道', () => {
  const result = shell(sandbox(), `
    git() {
      [[ $* == 'ls-remote --exit-code origin refs/heads/release refs/tags/release refs/tags/release^{}' ]] || return 2
      printf '%s\\n' "$refs"; return "$status"
    }
    status=0
    refs='tag refs/tags/release'; remote_head origin release
    refs+=$'\\npeeled refs/tags/release^{}'; remote_head origin release
    refs+=$'\\nbranch refs/heads/release'; remote_head origin release
    status=19; remote_head origin release`);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/u), ['tag', 'peeled', 'branch', 'branch']);
  assert.equal(result.status, 19, result.stderr);
});

test('只有官网和全部远端 SHA 都与成功基线一致才跳过；旧格式和探测失败均重建', () => {
  const f = sandbox();
  const probe = (mode, sha) => {
    const result = shell(f, 'main probe', mode, sha);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  assert.equal(probe(), 'changed=true');
  writeFileSync(f.state, `sample=${commit}\n`);
  assert.equal(probe(), 'changed=true');
  writeFileSync(f.state, `@site=${site}\nsample=${commit}\n`);
  assert.equal(probe(), 'changed=false');
  assert.equal(probe('ok', 'c'.repeat(40)), 'changed=true');
  assert.equal(probe('offline'), 'changed=true');
  writeFileSync(f.state, `@site=${site}\nsample=${'d'.repeat(40)}\n`);
  assert.equal(probe(), 'changed=true');
});

test('同 SHA 重发留下 pending 时必须重建，record 消费后才可再次跳过', () => {
  const f = sandbox();
  const run = action => {
    const result = shell(f, `main ${action}`);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const initial = collect(f, 'ok');
  assert.equal(initial.status, 0, initial.stderr);
  run('record');
  const baseline = readFileSync(f.state, 'utf8');
  assert.equal(baseline, `@site=${site}\nsample=${commit}\n`);
  assert.equal(run('probe'), 'changed=false');

  // 重发没有更换任何 SHA；发布后的自检失败时，工作流不会执行 record。
  const retry = collect(f, 'ok');
  assert.equal(retry.status, 0, retry.stderr);
  assert.equal(readFileSync(f.pending, 'utf8'), baseline);
  assert.equal(run('probe'), 'changed=true');
  assert.equal(readFileSync(f.state, 'utf8'), baseline);

  run('record');
  assert.throws(() => readFileSync(f.pending), { code: 'ENOENT' });
  assert.equal(readFileSync(f.state, 'utf8'), baseline);
  assert.equal(run('probe'), 'changed=false');
});

test('只有 Git 明确确认无 docs 才保留骨架，空标记不能成为下次拉取失败的兜底', () => {
  const f = sandbox();
  const result = collect(f, 'absent');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /确无 docs/);
  assert.equal(readFileSync(join(f.cache, 'sample.tar.gz')).length, 0);
  assert.equal(readFileSync(f.pending, 'utf8'), `@site=${site}\nsample=${commit}\n`);
  assert.notEqual(collect(f, 'offline').status, 0);
});

const { parse } = createRequire(import.meta.resolve('fumadocs-mdx'))('yaml');
const deploy = parse(readFileSync(new URL('../.github/workflows/deploy.yml', import.meta.url), 'utf8'));
const job = deploy.jobs['deploy-web'];

test('本仓 main 的四种发布触发共用不取消的队列；只有同 SHA 的构建能取得统计令牌', () => {
  assert.deepEqual(deploy.on, {
    push: { branches: ['main'] }, schedule: [{ cron: '0 10,22 * * *' }],
    repository_dispatch: { types: ['docs-updated'] }, workflow_dispatch: null,
  });
  assert.deepEqual(deploy.concurrency, { group: 'deploy-web', 'cancel-in-progress': false });
  assert.deepEqual(deploy.permissions, { contents: 'read' });
  assert.deepEqual(job['runs-on'], ['self-hosted', 'site-builder']);
  assert.equal(job.if, "github.repository == 'continew-org/continew.top' && github.ref == 'refs/heads/main'");
  const checkout = job.steps.find(step => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkout.with.ref, '${{ github.sha }}');
  assert.equal(checkout.with['persist-credentials'], false);
  const builds = job.steps.filter(step => step.run?.includes('pnpm build'));
  assert.equal(builds.length, 1);
  assert.deepEqual(builds[0].env, { GITHUB_TOKEN: '${{ github.token }}', ACTIVITY_TOKEN: '${{ secrets.ACTIVITY_TOKEN }}' });
  const rest = [deploy.env, job.env, ...job.steps.filter(step => step !== builds[0])];
  assert.doesNotMatch(JSON.stringify(rest), /ACTIVITY_TOKEN|GITHUB_TOKEN|github\.token/i);
  for (const container of job.steps.filter(step => step.run?.includes('docker run'))) {
    assert.doesNotMatch(container.run, /docker\.sock|continew-docs|\.cache[:"]/);
  }
});

test('定时探测以外每次都组装；发布路径、门禁、一次构建、同步、自检、基线严格按顺序执行', () => {
  const probe = job.steps.findIndex(step => step.run?.includes('deploy-docs.sh probe'));
  assert.ok(probe > 0);
  assert.equal(job.steps[probe].if, "github.event_name == 'schedule'");
  // 收尾清理用 always()，不属于「有变更才跑」的门内步骤。
  const cleanup = job.steps.findIndex(step => step.run?.includes('rm -rf -- \'$CHECKER_DIR\''));
  assert.ok(cleanup > probe, '缺少部署机临时目录清理');
  const gated = job.steps.slice(probe + 1, cleanup);
  for (const step of gated) {
    assert.equal(step.if, "steps.docs_check.outputs.changed != 'false'");
    assert.ok(!step['continue-on-error']);
  }
  // 清理必须在失败时也执行，且不能误删空值。
  const tail = job.steps.slice(cleanup);
  assert.equal(tail.length, 1);
  assert.equal(tail[0].if, "always() && steps.docs_check.outputs.changed != 'false' && env.CHECKER_DIR != ''");
  const runs = gated.map(step => step.run).join('\n');
  // export 在本地跑，destination/published 在部署机上就地跑。
  assert.deepEqual(runs.split('\n').filter(line => line.startsWith(`node ${siteChecker} `)),
    [`node ${siteChecker} export`]);
  for (const mode of ['destination', 'published']) {
    assert.match(runs, new RegExp(`node ${siteChecker.replaceAll('.', '\\.')} ${mode}`));
  }
  let previous = -1;
  for (const gate of ['DEPLOY_PATH 必须是 POSIX 绝对路径', 'deploy-docs.sh assemble',
    'pnpm install --frozen-lockfile && pnpm lint && pnpm types:check', 'pnpm build',
    'REQUIRE_DOCS_SNAPSHOTS=1', 'pnpm ui:check && pnpm links:check', 'check-deploy-site.mjs export', 'check-deploy-site.mjs destination',
    'rsync -e "ssh -F $SSH_CONFIG" -rpt --delay-updates', 'check-deploy-site.mjs published', 'deploy-docs.sh record']) {
    const current = runs.indexOf(gate);
    assert.ok(current > previous, `缺失或顺序错误：${gate}`);
    previous = current;
  }
});

test('发布路径在动任何远端文件前被拒：非 POSIX 绝对路径、点段都不放行', () => {
  const step = job.steps.find(item => item.run?.includes('DEPLOY_PATH 必须是 POSIX 绝对路径'));
  assert.deepEqual(step.env, { SERVER_PATH: '${{ secrets.DEPLOY_PATH }}' });
  // 与 runSiteStep 相同的替身：ssh/rsync 只记录，确保校验只读。
  const run = value => spawnSync('bash', ['--noprofile', '--norc', '-s'], {
    encoding: 'utf8', input: step.run, env: { PATH: process.env.PATH, SERVER_PATH: value },
  });
  // 事故原值：Git Bash 把 /mnt/... 改写成带盘符的形式。
  for (const bad of ['', 'D:/Develop/Git/mnt/data/continew/nginx/html/doc', 'continew/nginx/html/doc',
    '~/continew/nginx/html/doc', '/mnt/data/../etc', '/mnt/./data']) {
    const result = run(bad);
    assert.equal(result.status, 1, `${bad} 应被拒`);
    assert.match(result.stderr, /::error::DEPLOY_PATH/);
    assert.doesNotMatch(result.stdout, /通过/);
  }
  // 结尾多一个斜杠无害：下游各自拼 "path/" 时最多出现双斜杠，路径语义不变。
  const trailing = run('/mnt/data/continew/nginx/html/doc/');
  assert.equal(trailing.status, 0, trailing.stderr);
  const ok = run('/mnt/data/continew/nginx/html/doc');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /形态校验通过/);
  // 取值本身不进日志：判定失败时只说明形态，不回显 secret。
  const leak = run('D:/secret-looking-value');
  assert.doesNotMatch(leak.stdout + leak.stderr, /secret-looking-value/);
});

test('同样缺少 Admin、Starter 归档：发布的 UI 门禁两项都失败，普通骨架 CI 仍允许跳过', () => {
  const root = mkdtempSync(join(suiteDir, 'skeleton-'));
  const snapshots = fileURLToPath(new URL('./docs-versioning.test.mjs', import.meta.url));
  for (const [flag, status, counts] of [['1', 1, /# fail 2\b/], ['', 0, /# skipped 2\b/]]) {
    const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-name-pattern=^export contains both', snapshots], {
      cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, REQUIRE_DOCS_SNAPSHOTS: flag },
    });
    assert.equal(result.status, status, result.stderr || result.stdout);
    assert.match(result.stdout, counts);
  }
});

const stylesheet = '<link href="/_next/static/base%20theme.css?v=1&amp;x=2">';

// 所有路径都在本次新建的隔离目录，缺失场景通过不生成文件表达，不删除或接触已有产物。
function makeSite(root, {
  omit, sitemap = 'sitemap.xml', edition = 'one',
  homeResources = `${stylesheet}<script src='/_next/static/home.js?rev=1#main'></script>`,
  homeMarkup = '<main><div class="relative cn-stagger-hero-visual mx-auto"></div></main>',
} = {}) {
  function put(name, value) {
    if (name === omit) return;
    const file = join(root, name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  }
  const title = `<title>${appName} - ${edition}</title>`;
  put('index.html', `${title}${homeResources}${homeMarkup}`);
  put('robots.txt', `User-Agent: *\nSitemap: ${siteUrl}/${sitemap}\n`);
  for (const { dir } of getSourceTargets()) {
    put(`docs/${dir}.html`, `${title}${stylesheet}<script src="/_next/static/guide.js"></script>`);
  }
  for (const asset of ['base theme.css', 'home.js', 'guide.js']) put(`_next/static/${asset}`, 'asset');
  return root;
}

test('首页和代表文档按真实 JS/CSS 引用验收；丢页面、文档专用 chunk 或共享样式均失败', () => {
  const fresh = () => mkdtempSync(join(suiteDir, 'export-'));
  const complete = makeSite(fresh());
  assert.match(checkSite('export', complete), /3 个引用/);
  assert.match(checkSite('published', complete, complete), /3 个引用/);
  for (const omit of ['index.html', `${currentDocsUrl.slice(1)}.html`, '_next/static/home.js', '_next/static/guide.js', '_next/static/base theme.css']) {
    const incomplete = makeSite(fresh(), { omit });
    assert.throws(() => checkSite('export', incomplete), /缺少/);
    assert.throws(() => checkSite('published', incomplete, complete), /缺少/);
  }
  const previous = makeSite(fresh(), { edition: 'previous' });
  assert.throws(() => checkSite('published', previous, complete), /与本次导出不一致/);
});

test('按 HTML 节点读取 class 与四类资源属性，解析相对 URL、实体及带引号的大于号', () => {
  const root = makeSite(mkdtempSync(join(suiteDir, 'elements-')), {
    homeMarkup: '<main><DIV CLASS="relative\tcn-stagger-hero-visual"></DIV></main>',
    homeResources: `<link data-label="theme > base" HREF="_next/static/base%20theme.css?rev=2#theme">
      <script SRC=_next/static/home.js></script><img src="/_next/static/cover&amp;art.png">
      <video><source src="${siteUrl}/_next/static/intro.webm"></video>`,
  });
  for (const name of ['cover&art.png', 'intro.webm']) writeFileSync(join(root, '_next', 'static', name), 'media');
  assert.match(checkSite('export', root), /5 个引用/);
});

test('每页须有同源 Next 静态引用，注释及模板不计；目录、越界引用和空资源均不通过', () => {
  const fresh = () => mkdtempSync(join(suiteDir, 'resources-'));
  const examples = '<!-- <link href="/_next/static/demo.css"> --><template><img src="/_next/static/sample.png"></template>';
  for (const [homeResources, error] of [
    [examples + '<img src="https://example.org/_next/static/logo.png">', /页面未引用/],
    ['<link href="/_next/static/">', /无效的 Next 资源路径/],
    ['<img src="/_next/../logo.svg">', /Next 资源路径越界/],
  ]) {
    const root = makeSite(fresh(), { homeResources });
    assert.throws(() => checkSite('export', root), error);
  }
  const empty = makeSite(fresh(), { omit: '_next/static/guide.js' });
  writeFileSync(join(empty, '_next/static/guide.js'), '');
  assert.throws(() => checkSite('export', empty), /为空的 Next 资源.*guide\.js/);
});

test('三个阶段都拒绝同标题的空壳、Next 404 和只有品牌布局的非首页', () => {
  const decoys = [
    '',
    '<template><div class="cn-stagger-hero-visual"></div></template>',
    '<meta name="robots" content="noindex"/><h1 class="next-error-h1">404</h1><h2>This page could not be found.</h2>',
    '<main id="nd-home-layout"><h1>官方博客</h1><div class="cn-stagger-hero-visual-preview"></div></main>',
    '<script>const markup = \'<div class="cn-stagger-hero-visual"></div>\';</script><!-- <div class="cn-stagger-hero-visual"> -->',
    `<div data-example='<div class="cn-stagger-hero-visual">' data-class="cn-stagger-hero-visual"></div>`,
  ];
  for (const homeMarkup of decoys) {
    const root = makeSite(mkdtempSync(join(suiteDir, 'not-home-')), { homeMarkup });
    for (const mode of ['destination', 'export', 'published']) {
      // 即使发布目标与参考导出是同一份错误内容，也应由首页身份检查拒绝。
      assert.throws(() => checkSite(mode, root, root), /首页.*主视觉/, mode);
    }
  }
});

test('另一检出中的 out 只能作为导出：拒绝祖先的 .git 目录、指针文件或链接', () => {
  const elsewhere = mkdtempSync(join(suiteDir, 'elsewhere-'));
  const metadata = join(elsewhere, 'metadata');
  mkdirSync(metadata);
  for (const kind of ['directory', 'file', 'link']) {
    const checkout = join(elsewhere, kind);
    const out = makeSite(join(checkout, 'build', 'out'));
    // 仅在空临时目录做标记，不初始化仓库，也不读写任何真实 Git 元数据。
    const marker = join(checkout, '.git');
    if (kind === 'directory') mkdirSync(marker);
    else if (kind === 'file') writeFileSync(marker, '');
    else symlinkSync(metadata, marker, 'junction');
    assert.match(checkSite('export', out), /3 个引用/);
    for (const mode of ['destination', 'published']) {
      assert.throws(() => checkSite(mode, out, out), /\.git/, `${mode}: ${kind}`);
    }
  }
});

test('发布目录自身及内嵌子目录有 .git 标记时均拒绝同步和发布后自检', () => {
  for (const parent of ['', 'docs/sample']) {
    const root = makeSite(mkdtempSync(join(suiteDir, 'embedded-')));
    const marker = join(root, parent, '.git');
    mkdirSync(dirname(marker), { recursive: true });
    writeFileSync(marker, '');
    for (const mode of ['destination', 'published']) {
      assert.throws(() => checkSite(mode, root, root), /\.git/, `${mode}: ${parent}/.git`);
    }
  }
});

test('目标守卫拒绝根、工作区、符号链接及其父路径；不要求上一版所有资源健康才能修复它', () => {
  const parent = mkdtempSync(join(suiteDir, 'paths-'));
  const old = makeSite(join(parent, 'old site'), { omit: '_next/static/guide.js' });
  assert.match(checkSite('destination', old), /既有官网/);
  for (const path of ['', parsePath(parent).root, process.cwd(), join(parent, 'not-created')]) {
    assert.throws(() => checkSite('destination', path));
  }
  const link = join(parent, 'alias');
  symlinkSync(old, link, 'junction');
  assert.throws(() => checkSite('destination', link), /符号链接/);
  assert.throws(() => checkSite('destination', join(link, 'docs')), /符号链接/);
  symlinkSync(join(parent, 'old site', 'docs'), join(old, 'alias-docs'), 'junction');
  assert.throws(() => checkSite('destination', old), /符号链接/);
  assert.throws(() => checkSite('published', makeSite(join(parent, 'published')), old), /符号链接/);
});

function makeCheckout(options) {
  const checkout = mkdtempSync(join(suiteDir, 'checkout-'));
  mkdirSync(join(checkout, 'scripts'));
  copyFileSync(new URL(`../${siteChecker}`, import.meta.url), join(checkout, siteChecker));
  for (const dir of ['lib', 'node_modules']) {
    symlinkSync(fileURLToPath(new URL(`../${dir}`, import.meta.url)), join(checkout, dir), 'junction');
  }
  makeSite(join(checkout, 'out'), options);
  return checkout;
}

test('CLI 只接受一个模式：不能指定导出、目标或参考目录；切换 cwd 不改变检出根', () => {
  const checkout = makeCheckout();
  const existing = makeSite(mkdtempSync(join(suiteDir, 'cli-site-')));
  const run = (args, destination = existing) => spawnSync(process.execPath, [join(checkout, siteChecker), ...args], {
    cwd: suiteDir, encoding: 'utf8', env: { PATH: process.env.PATH, SERVER_PATH: destination },
  });
  for (const args of [[], ['unknown'], [existing], ['export', existing], ['destination', existing], ['published', existing, existing]]) {
    const result = run(args);
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, /::error::用法/);
  }
  const fromOtherCwd = run(['export'], '');
  assert.equal(fromOtherCwd.status, 0, fromOtherCwd.stderr);
  assert.match(fromOtherCwd.stdout, /3 个引用/);
  const overlap = run(['destination'], join(checkout, 'out'));
  assert.equal(overlap.status, 1, overlap.stderr);
  assert.match(overlap.stderr, /工作区不能重叠/);
});

function runSiteStep(checkout, step, destination) {
  // 工作流把校验放到部署机执行。测试里把 ssh 包装成本地执行：抽出远端命令里的
  // node check-deploy-site 调用就地跑，rsync 只记录参数，保持对校验语义的守护。
  const prefix = [
    'node_bin=$(type -P node) || exit 2',
    'PATH=/dev/null',
    'hash -p "$node_bin" node',
    'ssh() {',
    '  local args=("$@") remote="" i',
    '  # 远端命令是含 node scripts/ 的那个参数，形如 "cd ... && SERVER_PATH=... node ..."。',
    '  for ((i=0; i<${#args[@]}; i++)); do',
    '    [[ "${args[i]}" == *"node scripts/"* ]] && remote="${args[i]}" && break',
    '  done',
    '  eval "$remote"',
    '}',
    "rsync() { printf '%s\\n' 'SYNC-ARGS' \"$@\"; }",
  ].join('\n');
  return spawnSync('bash', ['--noprofile', '--norc', '-s'], {
    cwd: checkout, encoding: 'utf8', input: `${prefix}\n${step.run}`,
    env: { PATH: process.env.PATH, SERVER_PATH: destination, SSH_CONFIG: '/dev/null', CHECKER_DIR: checkout },
  });
}

test('运行发布步骤：错误目标或产物到不了 rsync；正确目标带空格仍是单一参数，stats 和权限受保护', () => {
  const checkout = makeCheckout();
  const step = job.steps.find(item => item.run?.includes('--delay-updates'));
  assert.deepEqual(step.env, { SERVER_PATH: '${{ secrets.DEPLOY_PATH }}' });
  const wrong = makeSite(mkdtempSync(join(suiteDir, 'other-')), { sitemap: 'elsewhere.xml' });
  for (const invalid of ['', wrong]) {
    const result = runSiteStep(checkout, step, invalid);
    assert.equal(result.status, 1, result.stderr);
    assert.doesNotMatch(result.stdout, /SYNC-ARGS/);
    assert.match(result.stderr, /::error::/);
  }
  const valid = makeSite(mkdtempSync(join(suiteDir, 'existing site-'))).replaceAll('\\', '/');
  const incomplete = runSiteStep(makeCheckout({ omit: '_next/static/guide.js' }), step, valid);
  assert.equal(incomplete.status, 1, incomplete.stderr);
  assert.match(incomplete.stderr, /缺少或为空的 Next 资源/);
  assert.doesNotMatch(incomplete.stdout, /SYNC-ARGS/);
  const clean = runSiteStep(checkout, step, valid);
  assert.equal(clean.status, 0, clean.stderr);
  const args = clean.stdout.trim().split(/SYNC-ARGS\r?\n/u)[1].split(/\r?\n/u);
  assert.deepEqual(args.slice(-3), ['--', 'out/', `deploy-target:${valid}/`]);
  for (const flag of ['--delete-delay', '--chmod=D755,F644', '--exclude=/stats.json', '--exclude=/stats.json.tmp']) assert.ok(args.includes(flag));
  assert.ok(!args.includes('--delete-excluded'));
});

test('运行发布后自检步骤：参考目录固定为本次 out，首页一致但文档陈旧也失败', () => {
  const checkout = makeCheckout();
  const step = job.steps.find(item => item.run?.includes(`${siteChecker} published`));
  assert.deepEqual(step.env, { SERVER_PATH: '${{ secrets.DEPLOY_PATH }}' });
  const fresh = () => mkdtempSync(join(suiteDir, 'published-'));
  const valid = runSiteStep(checkout, step, makeSite(fresh()));
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /3 个引用/);
  const doc = `${currentDocsUrl.slice(1)}.html`;
  const stale = makeSite(fresh(), { omit: doc });
  writeFileSync(join(stale, doc), `<title>${appName} - previous</title>${stylesheet}`);
  const rejected = runSiteStep(checkout, step, stale);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.match(rejected.stderr, /已发布页面与本次导出不一致/);
});
