# AGENTS.md

本文件为在本代码库中工作的 AI 编程智能体（DeepSeek Harness、Claude Code、Codex、Cursor 等）提供指引。面向人类贡献者的说明请查阅 [CONTRIBUTING.md](./CONTRIBUTING.md)。

## AI 贡献准则

- **不得以 AI 身份在 Issue 或 PR 上发表评论**。讨论区只属于人类。
- **先讨论再实现**：非平凡改动（如新增大版块、重构布局、调整文档架构）开工前，先在 Issue 中与维护者就实现方向达成一致。
- **文档内容不要写进本仓库**：各项目的文档源在其自身仓库的 `docs/` 目录，本仓库只在构建时汇聚渲染。AI 被指派写某项目文档时，应到**对应项目仓库**的 `docs/` 下工作，而非本仓库的 `content/docs/`（后者是构建期产物）。
- **禁止硬编码敏感信息**：服务器地址、凭据、密钥、token 等一律通过 GitHub Secrets 注入（见 `.github/workflows/deploy.yml`），禁止出现在任何源码、配置或脚本中。本仓库已开源。
- **披露 AI 使用**：当提交中较大部分由 AI 生成时，请在 commit message 末尾追加 trailer，注明实际使用的智能体，例如：

  ```
  Assisted-by: DeepSeek Harness
  ```
- 贡献流程一律**遵循 [CONTRIBUTING.md](./CONTRIBUTING.md)**。

## 项目概述

本仓库是 ContiNew 开源社区的**官网与文档站**，基于 **Next.js 16（静态导出）+ Fumadocs 16 + Tailwind CSS 4** 构建，产物为纯静态文件（`out/`），由 GitHub Actions 推送至自有 Nginx 服务器托管。

**当前版本**：0.1.0 | **主分支**：`main` | **Node**：>= 22.18 | **包管理**：pnpm >= 10（版本经 `pnpm-workspace.yaml` 的 `catalog:` 统一管理）

## 核心架构

### 两部分内容，两种来源

| 内容 | 位置 | 来源与维护方式 |
|:-----|:-----|:---------------|
| **官网页面** | `app/(home)/page.tsx`（首页）等 | 本仓库原生维护，含 Hero、项目导航、生态、关于等 |
| **文档站** | `content/docs/<project>/` | **构建期从各项目仓库 `docs/` 汇聚而来**（CI 用 `actions/checkout` 拉取），本仓库不编辑文档内容，仅提供分区骨架与渲染框架 |

### 文档分区

`content/docs/` 下按项目分区，URL 与目录一一对应：

| 分区目录 | URL | 文档源仓库 |
|:---------|:----|:-----------|
| `content/docs/starter/3.x/` | `/docs/starter/3.x/*` | `continew-org/continew-starter` 的 `dev` 分支 `docs/`（开发中） |
| `content/docs/starter/2.x/` | `/docs/starter/2.x/*` | `continew-org/continew-starter` 的 `2.17.x` 分支 `docs/`（归档） |
| `content/docs/admin/5.x/` | `/docs/admin/5.x/*` | `continew-org/continew-admin` 的 `dev` 分支 `docs/` |
| `content/docs/admin/4.x/` | `/docs/admin/4.x/*` | `continew-org/continew-admin` 的 `4.2.x` 分支 `docs/`（归档） |
| `content/docs/app/` | `/docs/app/*` | `continew-org/continew-app` 的 `docs/` |

项目分区的 `meta.json` 标记 `root: true`；Admin / Starter 不单设版本选择页。其下各版本的文档（含 `meta.json` 和 `index.mdx`）由对应项目仓库的 `docs/` 汇聚，不提交。版本段的命名口径是「维护线」：`5.x` 为 Admin 开发中的下一代，`3.x` 为 Starter 当前稳定系列，`4.x` / `2.x` 为已归档系列（发布号 `4.2.x` / `v4.2.0`、`2.17.x` / `v2.17.0` 只出现在 `ref` 与 `versionTag`，不进 URL）；侧栏显示名分两类：开发线用「版本号（开发中）」（如 `5.0（开发中）`），版本号随上游发版手动更新；稳定线与归档线直接用系列名（`3.x` / `4.x` / `2.x`）。`lib/source.ts` 将版本目录的 Root Type 统一设为 `"version"`，Fumadocs 标准 Docs 布局在侧边栏（手机端为侧栏抽屉）自动渲染项目与版本下拉；切换时优先投影到另一版本的对应页面，缺页则回到版本入口。旧 `/docs/admin/<页面>` 与 `/docs/starter/<页面>` 地址由构建后静态跳转页分别指向 5.x、3.x，仅在归档版本存在的页面（最新版已删除）由对应归档版本兜底指向；`/docs/admin`、`/docs/starter` 同样保留为旧地址跳转，不是新增的导航页。

MDX 构建期插件 `lib/mdx-plugins/remark-archive-doc-links.ts` 负责把上游文档写于版本化之前的内容钉到版本线：本分区裸 `/docs/<分区>` 链接插当前版本段、归档页跨分区裸链接按 companions 配套落对方归档版本、GitHub `/dev` 外链钉 versionTag、归档页 `git clone` 命令补 `-b`（主仓库钉维护 ref、companions 钉 tag）。

文档拉取目录、仓库和 git 引用统一注册在 `lib/docs-sections.ts`，`scripts/gen-docs-sources.mjs` 据此生成部署映射；新增版本需在注册表中声明；站点会按注册表把对应版本目录设为 `root: "version"`，不依赖上游 `docs/meta.json` 的取值。

### 关键文件

| 文件 | 职责 |
|:-----|:-----|
| `lib/source.ts` | Fumadocs 数据源（`defineDocs` 指向 `content/docs`），加载页面树 |
| `lib/shared.ts` / `lib/docs-sections.ts` | 站点常量、文档分区与版本的源仓库映射、`getEditOnGithubUrl` 编辑链接生成 |
| `lib/layout.shared.tsx` | 布局共享配置（导航、各分区链接） |
| `lib/platform-api.ts` / `lib/site-stats.ts` / `lib/repo-activity.ts` | 构建期平台数据：平台注册表与 HTTP 层、Star 与贡献者统计、社区活动统计（Star 趋势、提交热力图） |
| `app/docs/[[...slug]]/page.tsx` | 文档页渲染（MDX、TOC、Markdown 复制、按分区映射源仓库的「在 GitHub 编辑」） |
| `app/api/search/route.ts` | 静态搜索（构建期预生成 Orama 索引，`staticGET`） |
| `components/search-dialog.tsx` | 静态搜索对话框（客户端查询预生成索引） |
| `app/og/docs/[...slug]/route.tsx` | 构建期预渲染各文档页 OG 图片 |
| `app/robots.ts` / `app/sitemap.ts` | SEO：robots.txt 与 sitemap.xml（Metadata Routes） |

### 关键机制

- **静态导出**：`next.config.mjs` 设 `output: 'export'`，产物为纯静态文件；`images.unoptimized: true`。无服务端运行时，故不使用 Next 中间件（`proxy.ts` 已移除）。
- **静态搜索**：无服务端搜索 API，搜索在构建期预生成 Orama 索引（`createFromSource` + `staticGET`），客户端通过 `staticClient()` 加载索引查询。文档量大时索引体积需关注，届时可迁移 Orama Cloud / Algolia。
- **MDX 组件**：`components/mdx.tsx` 的 `getMDXComponents` 汇总 Fumadocs 默认组件，自定义组件在此注册。
- **llms.txt**：`app/llms.txt`、`app/llms-full.txt`、`app/llms.mdx/` 为 LLM 提供纯文本/Markdown 文档，便于 AI 工具检索。

## 构建与运行命令

```bash
pnpm install          # 安装依赖
pnpm dev              # 开发服务器（http://localhost:3000，默认渲染分区占位骨架）
pnpm build            # 静态导出到 out/
pnpm lint             # ESLint
pnpm types:check      # TypeScript 类型检查
pnpm ui:check         # 构建后检查设计契约与静态产物
```

本地预览真实文档：将对应项目仓库的 `docs/` 复制进注册表声明的目录即可（Starter 的 `dev` 与 `2.17.x` 分别复制到 `content/docs/starter/3.x/`、`content/docs/starter/2.x/`；Admin 的 `dev` 和 `4.2.x` 分别复制到 `content/docs/admin/5.x/`、`content/docs/admin/4.x/`）。复制内容属构建期汇聚产物，不提交。

### 提交前检查（必须通过）

推送前**必须**让以下检查通过（CI 对每个 PR 执行同样的检查，见 `.github/workflows/ci.yml`）：

1. `pnpm lint` —— ESLint 无报错；
2. `pnpm types:check` —— TypeScript 类型检查通过；
3. `pnpm build` —— 静态导出构建成功；
4. `pnpm ui:check` —— 检查本次构建产物的设计契约。

`pnpm links:check`（按浏览器 URL 语义解析最终 `out/**/*.html`，校验站内路由与锚点可达，反斜杠 URL、目录假页面和缺失 fragment 均失败）**只在 Deploy 中执行**，位于各项目 `docs/` 汇聚之后、`rsync` 之前。CI 不跑这一步：CI 不汇聚文档，分区只剩骨架，真实文档路由不存在，跑它会结构性必挂。本地同样如此——未汇聚真实文档时跑 `links:check` 必然报死链，需先把各项目仓库的 `docs/` 复制进 `content/docs/<project>/` 再执行，官网骨架构建不能代替全站验证。

## 代码风格

- **TypeScript strict 模式**（`tsconfig.json` `strict: true`），路径别名 `@/*` 指向仓库根；
- React 服务端组件优先，仅交互组件加 `'use client'`；
- 样式一律使用 Tailwind CSS 4 工具类与 Fumadocs 主题变量（`fd-*`，如 `text-fd-muted-foreground`、`border-fd-border`、`bg-fd-primary`），不写内联样式或单独 CSS 文件（全局样式集中在 `app/global.css`）；
- 依赖版本在 `pnpm-workspace.yaml` 的 `catalog:` 统一管理，`package.json` 中以 `"catalog:"` 引用；新增依赖优先考虑是否已有同类依赖；
- fumadocs 相关包（`fumadocs-core` / `fumadocs-ui`）版本号保持一致，`fumadocs-mdx` 为独立发布线，升级时核对其 peer 约束（见 `pnpm-workspace.yaml` 注释）。

> **为何 `fumadocs-ui` 写作 `npm:@fumadocs/base-ui@<version>`**：自 Fumadocs 16 起，官方脚手架（`create-fumadocs-app`）将 UI 运行时拆分为基础包 `@fumadocs/base-ui`，`fumadocs-ui` 作为指向它的 npm 别名安装，二者版本号保持一致。这是官方当前的标准安装方式，并非 hack；升级 fumadocs 时，沿用 `npm:@fumadocs/base-ui@<新版本>` 形式同步 bump 即可，不要改回裸 `fumadocs-ui@<version>`（可能与官方模板的内部导出路径不一致）。

## 官网 UI 协作

- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) 是官网 UI 的唯一设计契约；开发前先确定页面类型，查找公共组件及全部调用点。
- 布局 / 排版使用 `lib/site-design.ts` 与 `components/site-primitives.tsx`；行动控件使用 `components/site-actions.tsx`。不要靠追加冲突的尺寸类绕过变体。
- 新增变体须说明语义、适用页面和例外理由；共享组件调整后检查所有受影响类型，不能只验收一页。
- `/design-system` 是 noindex 固定样例，不进入导航、搜索或 sitemap。自动契约检查不代替浏览器视觉与交互验收。

## 文档架构约定（写文档的 AI 必读）

> 以下约定同时适用于各项目仓库 `docs/` 目录的文档写作——本仓库是这些约定的「事实源」，各项目仓库的 AGENTS.md 可引用本节。

### 目录组织原则

- **集中式 `docs/`**：文档统一放项目仓库根的 `docs/` 目录，按「叙事式学习路径」组织（快速开始 → 核心概念 → 按功能/模块深入 → 参考 → FAQ），而非按代码模块平铺；
- **模块 README 做导航卡片**：多模块项目（如 continew-starter）的各模块内保留简版 `README.md`，只放「是什么 + 坐标 + 一句话用法 + 完整文档链接」，不复述完整文档，避免内容重复漂移；
- **AGENTS.md 放根级**：构建命令、代码风格、协作约定放仓库根一份即可，AI 工具均从根读取；仅当某模块有显著不同的构建/测试方式时才在模块级补充。

### frontmatter 约定

每个 `.mdx` 文档必须包含：

```mdx
---
title: 页面标题
description: 一句话描述（用于 SEO、搜索摘要、OG 图片与 llms.txt）
---
```

- `title` 简明，不含项目名前缀（导航已体现分区）；
- `description` 必填，一到两句话，说明本页解决什么问题。

### 写作风格

- 使用简体中文，技术术语保留英文原文（如 Starter、Token、CRUD）；
- 代码块标注语言（```bash、```java、```yaml、```xml），命令给出可直接复制执行的完整形式；
- 配置项、类名、注解使用行内代码（`` ` ``）包裹；
- 善用 Fumadocs 组件：`<Cards>`/`<Card>` 做导航、`<Callout>`（或 `> [!NOTE]`）做提示、`<Tabs>` 做多端/多方式切换、`<Steps>` 做步骤引导；
- 版本相关内容标注适用版本（如「自 2.17.0 起」「4.x 仅」），为后续大版本文档锁定做准备。

## PR 约定

所有 PR 提交到 `main` 分支。请基于 `main` 创建特性分支（如 `feat/home-hero`），不要直接修改 `main`。

**提交格式**：[Conventional Commits（约定式提交）1.0.0](https://www.conventionalcommits.org/zh-hans/v1.0.0/) 规范，`<类型>[可选作用域]: <描述>`，破坏性变更在类型或作用域后追加 `!`。

**提交前检查**：

```bash
pnpm lint && pnpm types:check && pnpm build && pnpm ui:check
```

## 部署

- 官网 runner 带 `site-builder` 标签，**与部署机分离**：构建在 runner 本机用原生 Node 22 + pnpm 完成（不经容器，镜像站 blob 不可达），产物经 SSH 免密通道 `rsync` 推送到 Nginx 站点目录。私钥来自组织 secret `DEPLOY_SSH_PRIVATE_KEY`（base64），运行时解码到 `$RUNNER_TEMP` 并配 600 权限、经临时 ssh config 以中性别名 `deploy-target` 连接，随临时目录销毁、不落 runner 磁盘；目标地址来自组织 secret `DEPLOY_HOST`，登录用户与端口来自组织 variable `DEPLOY_USER` / `DEPLOY_PORT`，站点根目录来自仓库 secret `DEPLOY_PATH`。部署机地址、身份与路径都不写进公开仓库。`check-deploy-site.mjs` 的 destination/published 校验不再把整站拉回构建机：校验工具（脚本 + `lib/*.ts` + `parse5`/`entities` + 本次导出的 HTML 副本）经 rsync 传到部署机临时目录，在部署机上就地校验，用完即清（`always()` 步骤）；
- 触发方式四种：推送 `main`、手动 `workflow_dispatch`、每 12 小时定时（`schedule`）、`repository_dispatch`（type `docs-updated`）。**注意：`docs-updated` 只有接收端**——三个项目仓库从未接上触发端（2026-11-09 查证），文档更新的实际保障是定时探测：`deploy.yml` 用 `git ls-remote` 比对各文档源 ref 的 HEAD SHA 与上次成功部署的基线（`~/.cache/continew-docs/upstream-sha.env`，**落在构建机 runner 的 HOME 下、跨 run 持久**——runner 与部署机分离后基线随构建机走，不再在部署机上），无变化则跳过构建；基线只记录**实际克隆成功**的分区 SHA，故障不会被记成成功；
- Star 数实时化：部署机 crontab 每小时执行 `scripts/update-stats.mjs`，把三平台 Star 当前值原子写入站点目录 `stats.json`（该文件不在构建产物里，`rsync --delete` 已 `--exclude` 保它）。前端在导航 / 首页 / 时间线用 `lib/live-stats.ts` 静默覆盖构建期数值，文件缺失或拉取失败时回落构建值。浏览器不直连各平台 API——官网读者主要在国内，GitHub API 对部分访客不可达；
- 部署配置：组织 secret `DEPLOY_HOST`（部署机地址）、`DEPLOY_SSH_PRIVATE_KEY`（base64 编码的 SSH 私钥，部署机 `authorized_keys` 收录对应公钥），组织 variable `DEPLOY_USER`（登录用户）、`DEPLOY_PORT`（SSH 端口），仓库 secret `DEPLOY_PATH`（站点根目录），外加既有的 `ACTIVITY_TOKEN`（`/timeline` 的 Star 趋势图用，细粒度 PAT、仅「公开仓库只读」）。前提是 runner 已注册为本仓库的 self-hosted runner 并带 `site-builder` 标签、能出站连 GitHub。定时任务走 `schedule` 而不是把 Actions 当通用 cron：小时级取数一律用部署机 crontab，避免高频 scheduled workflow 触发滥用审查；
- **`DEPLOY_PATH` 必须是 POSIX 绝对路径，且写真实路径而非符号链接别名**：`check-deploy-site.mjs` 的 `siteRoot()` 会拒绝任何经符号链接的目录，部署机上的 `/root/continew` → `/mnt/data/continew` 这类别名因此不可用，只能写 `/mnt/data/continew/nginx/html/doc` 形式。在 Windows 的 Git Bash 里 `gh secret set` 必须加 `MSYS_NO_PATHCONV=1`，否则 MSYS 会把 `/mnt/x/y` 改写成 `D:/.../mnt/x/y`——2026-11-30 曾因此连红四次，坏值要等 `tar`/`rsync`/校验各报一句概括性错误才暴露。`deploy.yml` 第 4 步现在会在动任何远端文件之前先校验该 secret 的形态；
- Build 步骤注入两个令牌：Actions 自动生成的 `GITHUB_TOKEN`（只读、仅限本仓库）与 `ACTIVITY_TOKEN`。`GITHUB_TOKEN` 读得到仓库列表、commits、contributors，**但读不到 stargazers**——该接口已被 GitHub 收紧为「仅仓库的 admin / collaborator 可读」，安装令牌会稳定 403，Star 趋势图因此需要 `ACTIVITY_TOKEN`；未配置时该图整块不渲染，其余数据不受影响。理由与边界见 `deploy.yml` 中该步骤的注释与 `data/README.md`。

## 安全漏洞

不得通过 GitHub Issue 报告安全漏洞或泄露任何凭据。请使用 GitHub 私有漏洞报告——详见 [SECURITY.md](./SECURITY.md)。

## Agent Skills

各 agent 工具（DeepSeek Harness / Claude Code / Codex）共用的技能统一存放在 `.agents/skills/` 作为唯一事实源——每个技能一个目录、含 `SKILL.md`。新增技能沿用 `ocn-` 命名前缀。文档写作类技能（如 `ocn-doc-writing`）应沉淀本节「文档架构约定」的可执行模板与检查清单。
