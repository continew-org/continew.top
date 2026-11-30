import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

// 从 Fumadocs 自身解析它已锁定的 YAML 依赖，不要求 pnpm 将其提升到根目录。
const { parse } = createRequire(import.meta.resolve('fumadocs-mdx'))('yaml');
function workflow(name) {
  return parse(readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8'));
}

const ci = workflow('ci');
const { build } = ci.jobs;

test('actionlint 声明了自定义 runner 标签', () => {
  const config = parse(readFileSync(new URL('../.github/actionlint.yaml', import.meta.url), 'utf8'));
  const labels = config['self-hosted-runner']?.labels ?? [];
  const builtin = new Set(['self-hosted', 'linux', 'x64', 'arm', 'arm64', 'macos', 'windows']);
  for (const step of Object.values(workflow('deploy').jobs)) {
    const candidates = Array.isArray(step['runs-on']) ? step['runs-on'] : [step['runs-on']];
    for (const label of candidates) {
      if (label && !builtin.has(label) && !label.startsWith('${{')) {
        assert.ok(labels.includes(label), `未声明 runner 标签：${label}`);
      }
    }
  }
});

test('每个 PR 和 main push 都执行四项官网门禁，不对骨架检查全站链接', () => {
  assert.deepEqual(ci.on, { push: { branches: ['main'] }, pull_request: null });
  assert.equal(build.if, undefined);
  const gates = ['pnpm lint', 'pnpm types:check', 'pnpm build', 'pnpm ui:check'];
  const required = build.steps.filter(step => step.if === undefined && !step['continue-on-error']).map(step => step.run);
  assert.deepEqual(required.filter(run => gates.includes(run)), gates);
  assert.ok(!build.steps.some(step => step.run?.includes('links:check')));
});

test('CI 只让同一 PR 的新提交取消旧运行', () => {
  assert.equal(ci.concurrency?.group, '${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}');
  assert.equal(ci.concurrency['cancel-in-progress'], "${{ github.event_name == 'pull_request' }}");
  assert.equal(build['runs-on'], 'ubuntu-24.04');
  assert.equal(build['timeout-minutes'], 15);
});

test('工作流检查先于依赖安装；CI 不引用仓库密钥，也不持久化检出凭据', () => {
  assert.deepEqual(ci.permissions, { contents: 'read' });
  assert.doesNotMatch(JSON.stringify(ci), /\bsecrets\b/i);
  const outsideBuild = [ci.env, build.env, ...build.steps.filter(step => step.run !== 'pnpm build')];
  assert.doesNotMatch(JSON.stringify(outsideBuild), /\bgithub\.token\b/i);
  const checkout = build.steps.find(step => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkout.with?.['persist-credentials'], false);
  const lint = build.steps.findIndex(step => step.run?.includes('rhysd/actionlint@'));
  const install = build.steps.findIndex(step => step.run === 'pnpm install --frozen-lockfile');
  assert.ok(lint > build.steps.indexOf(checkout) && lint < install);
  assert.match(build.steps[lint].run, /rhysd\/actionlint@sha256:[a-f\d]{64}\b/);
  assert.match(build.steps[lint].run, /\$PWD:\/repo:ro/);
});

const mirror = workflow('mirror');

test('只有 main、dev、数字维护线和全部标签（含斜杠）才触发镜像', () => {
  assert.deepEqual(mirror.on.push?.branches?.toSorted(), ['[0-9]+.[0-9]+.x', 'dev', 'main']);
  assert.deepEqual(mirror.on.push.tags, ['**']);
});

test('手动实推与 push 共用原镜像组，演练单独保留最新运行', () => {
  const input = mirror.on.workflow_dispatch.inputs.dry_run;
  assert.equal(input.type, 'boolean');
  assert.equal(input.default, false);
  assert.equal(mirror.concurrency['cancel-in-progress'], true);
  const groups = /^\$\{\{\s*inputs\.dry_run\s*&&\s*'([^']+)'\s*\|\|\s*'([^']+)'\s*\}\}$/.exec(mirror.concurrency.group);
  assert.ok(groups, '分组应由布尔输入 dry_run 决定，不能按触发分支或标签拆组');
  const [, rehearsal, publish] = groups;
  assert.equal(publish, 'mirror');
  assert.notEqual(rehearsal.toLowerCase(), publish.toLowerCase());
});

function runFilter(refs, listStatus = 0) {
  const filter = mirror.jobs.mirror.steps.find(step => step.name === '过滤镜像分支').run;
  // 禁用外部命令；末尾的 push 只记调用，用于辨别过滤失败后是否还会继续。
  const fixture = `PATH=/dev/null
    git() {
      case "$*" in
        '-C repo.git for-each-ref --format=%(refname:lstrip=2) refs/heads/')
          while IFS= read -r ref; do
            if [[ $ref == refs/heads/* ]]; then printf '%s\\n' "\${ref#refs/heads/}"; fi
          done <<< "$REFS"
          return "$LIST_STATUS" ;;
        '-C repo.git update-ref -d '*) printf 'omit %s\\n' "$5" ;;
        '-C repo.git push') printf 'push\\n' ;;
        *) printf 'unexpected git call: %s\\n' "$*" >&2; return 1 ;;
      esac
    }`;
  const result = spawnSync('bash', ['--noprofile', '--norc', '-s'], {
    encoding: 'utf8', env: { PATH: process.env.PATH, REFS: refs.join('\n'), LIST_STATUS: String(listStatus) },
    input: `${fixture}\n${filter}\ngit -C repo.git push`,
  });
  if (result.error) throw result.error;
  return result;
}

test('执行工作流的过滤脚本：只剔除非白名单分支，不动任何同名标签', () => {
  const keep = ['main', 'dev', '1.0.x', '12.17.x'];
  const omit = ['feat/next', '3.x', '3.a.x', '2.17.1.x', '3.0-docs.x', '3.0/test.x', '3x0.x', '3.0.x-old'];
  const refs = [...keep, ...omit].flatMap(name => [`refs/heads/${name}`, `refs/tags/${name}`]);
  const result = runFilter(refs);
  assert.equal(result.status, 0, result.stderr);
  const omitted = result.stdout.split(/\r?\n/).filter(line => line.startsWith('omit '));
  assert.deepEqual(omitted.toSorted(), omit.map(name => `omit refs/heads/${name}`).sort());
});

test('分支枚举出错时传播退出码，不消费部分输出也不进入推送', () => {
  const result = runFilter(['refs/heads/feat/partial'], 19);
  assert.equal(result.status, 19, result.stdout || result.stderr);
  assert.doesNotMatch(result.stdout, /^(?:omit |push$)/mu);
});

test('只有标签的裸仓可以继续推送，不会尝试删除空分支名', () => {
  const result = runFilter(['refs/tags/release/v1']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'push');
});
