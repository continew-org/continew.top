# 官网数据源维护说明

本目录存放官网各页面的结构化数据，均为 JSON。由 `lib/*.ts` 读取，在**构建期**渲染成静态页面——改完 JSON 重新构建即生效，不需要动页面代码。

## 文件与页面的对应关系

| 文件 | 页面 | 读取逻辑 |
|:-----|:-----|:---------|
| `timeline.json` | `/timeline` 发展历程 | `lib/timeline.ts` |
| `users.json` | `/users` 登记用户 | `lib/users.ts` |
| `members-core.json` / `members-partner.json` / `members-emeriti.json` | `/team` 社区团队 | `lib/team.ts` |
| `sponsors.json` | `/sponsor` 赞助；`/demo` 页的当前服务器；`sponsor.json` 接口 | `lib/sponsors.ts` |
| `messages.json` | 首页「社区声音」区块 | `lib/messages.ts` |

---

## users.json：使用登记

`users.json` 只记录登记者主动公开、且经人工核对后适合在官网展示的信息。历史记录没有收集的字段保持缺失，**不得根据主体名称、官网内容或行业印象推断补齐**。

### 字段说明

| 字段 | 必填 | 说明 |
|:-----|:--:|:-----|
| `name` | 是 | 官网展示名称，可以是公司、团队、学校、开源项目或个人 |
| `logo` | 否 | 本地文件名或公开图片 URL；外部图片审核后优先存入 `public/images/about/users/` |
| `entityType` | 否 | `company` / `team` / `studio` / `school` / `government` / `nonprofit` / `open-source-project` / `individual` / `other` |
| `usedProjects` | 否 | 实际使用的 ContiNew 项目 ID 数组，取值见下方 |
| `useCases` | 否 | 一至三条公开使用场景；保留提交者原意，不代写效果或评价 |
| `region` | 否 | 省市级公开地区数组，如 `广东 · 深圳`；不要记录详细地址 |
| `website` | 否 | 官网或项目主页，包含 `text` 与 `url` |
| `demoUrl` | 否 | 公开演示地址，与官网分开；不得附带账号、密码等敏感信息 |
| `createTime` | 是 | 首次登记时间，格式为 `YYYY-MM-DD HH:mm:ss` |
| `createUser` | 否 | 登记者在 GitHub / Gitee / AtomGit 的公开账号 |
| `source` | 否 | 登记来源平台与原始公开链接，仅用于追溯 |

`usedProjects` 使用稳定 ID：

- `continew-admin` — ContiNew Admin
- `continew-admin-ui` — ContiNew Admin UI
- `continew-starter` — ContiNew Starter
- `continew-app` — ContiNew App
- `other` — 其他 ContiNew 项目

### 登记模板

登记帖使用与 `lib/user-registration.ts` 一致的字段口径：

```md
**展示名称：**（必填）

**主体类型：**（必填；公司 / 团队 / 工作室 / 学校 / 政府或事业单位 / 非营利组织 / 开源项目 / 个人 / 其他）

**使用的 ContiNew 项目：**（必填，可多选；ContiNew Admin / ContiNew Admin UI / ContiNew Starter / ContiNew App / 其他）

**使用场景：**（建议填写；请用一两句话说明用于什么场景）

**所在地区：**（选填；如“浙江 · 杭州”，请勿填写详细地址）

**官网或项目主页：**（选填）

**演示地址：**（选填；请勿包含测试账号、密码或其他敏感信息）

**Logo：**（选填；上传图片或提供可公开访问的图片链接）

**公开展示确认：** 我确认以上信息可在 ContiNew 官方网站公开展示。
```

### 维护约定

- 新字段只依据登记者明确提交的公开信息录入；字段未提供就省略，不写 `未知`、空数组或推断值；
- `createTime`、`createUser` 与 `source` 由维护者根据登记记录补充，不要求登记者填写；
- Logo、网址和演示地址在录入前人工核对，不从搜索引擎或第三方网站替登记者抓取；
- 使用场景可以压缩冗余表述，但不得扩写成客户案例、效果承诺或官方背书；
- 收到修改或撤下申请后，核对原登记身份与公开记录，再更新数据；
- 公开登记只表示正在使用，不代表 ContiNew 与登记主体存在商业合作、认证或相互背书关系。

---

## members-*.json：社区团队

团队名录分为三种人工身份，身份边界与代码提交记录彼此独立：

| 文件 | 身份 | 判定口径 |
|:-----|:-----|:---------|
| `members-core.json` | 核心团队成员 | 当前持续参与一个或多个核心项目的维护 |
| `members-partner.json` | 社区共鸣者 | 积极交流、反馈、传播或协作的社区伙伴，不承担核心维护责任 |
| `members-emeriti.json` | 名誉核心团队成员 | 曾深度参与维护，目前不承担日常核心维护责任 |

**社区共鸣者可能也提交过代码。** 这一身份描述的是社区关系，不是“没有代码贡献”的分类；同一个人同时出现在社区共鸣者名录和自动汇总的代码贡献者名单中，不构成数据冲突。

### 字段口径

- `title`：职业、个人身份或自述称谓，不表示社区维护权限；
- `projects`：参与或长期关注的项目范围，不表示项目所有权、唯一负责人或模块 Owner；
- `featured`：当前仅用于标记社区创建者；
- 数据顺序只用于保持页面查找稳定，不表示贡献或荣誉排名；
- 不得根据 Commit 数量、职业头衔或一次历史贡献自动推断当前维护职责。

团队页的“项目范围”只从 `members-core.json` 的现有 `projects` 标签生成。社区共鸣者与名誉成员不会被自动纳入当前维护范围。

### 代码贡献者口径

代码贡献者名单在站点构建时读取 GitHub 组织公开仓库的 Contributors API，跨仓库按 GitHub 登录名去重，并剔除自动化账号。它只覆盖 GitHub 可识别的代码提交者，不覆盖：

- 只在 Gitee / AtomGit 提交的人；
- 只报告 Issue、参与讨论或 Code Review 的人；
- 只参与答疑、传播、内容或社区协作的人。

因此代码贡献者名单不能反向决定某个人是否属于核心团队、社区共鸣者或名誉成员。

---

## timeline.json：发展历程

一条记录就是一个里程碑事件。

```json
{
  "date": "2025-12-31",
  "logo": "/images/about/timeline/gitcode.webp",
  "title": "AtomGit - 2025 年度 G-Star 开源组织",
  "desc": "ContiNew 获 2025 年度 G-Star 开源组织第 35 名",
  "type": "star",
  "attaches": ["/images/about/timeline/2025/2025_gitcode-g-star-org-35.webp"]
}
```

### 字段说明

| 字段 | 必填 | 说明 |
|:-----|:--:|:-----|
| `date` | 是 | `YYYY-MM-DD`。**页面会自动按日期倒序、按年份分组**，写的时候不用管顺序 |
| `title` | 是 | 一句话说清事件 |
| `desc` | 否 | 补充说明，建议写具体名次、数量、天数，比形容词有说服力 |
| `logo` | 否 | 平台图标，显示在日期后面。可选值见下 |
| `type` | 否 | 事件类型，决定徽章样式和是否被计入「平台荣誉」 |
| `attaches` | 否 | 附件图片路径数组，可点击放大 |

### type 取值

| 值 | 页面徽章 | 实际含义 | 当前条数 |
|:---|:---------|:---------|--------:|
| `honor` | 荣誉 | 平台 / 机构授予的荣誉：榜单、奖项、计划认证 | 3 |
| `star` | Star | Star 数达成 | 7 |
| `great` | 里程碑 | 重大版本发布（v1.0.0 ~ v4.0.0） | 5 |
| 不填 | 无 | 其他：社区活动、数据节点、组织事务 | 11 |

**判定口径**：只有「外部授予的认可」才算 `honor` —— G-Star 榜单、百大开源项目、G-Star 计划毕业这类。
自己发版本（`great`）、自己达成 Star（`star`）、参加活动、PV / 提交数突破，都不算平台荣誉。

### logo 可选值

- `/images/about/timeline/github.webp` — GitHub
- `/images/about/timeline/gitee.ico` — Gitee
- `/images/about/timeline/gitcode.webp` — GitCode / AtomGit
- `/images/about/timeline/logo.svg` — ContiNew 自身

新增平台时把图标放进 `public/images/about/timeline/` 即可。

### 图片存放位置

| 类型 | 路径 |
|:-----|:-----|
| 平台图标 | `public/images/about/timeline/` |
| 事件附件 | `public/images/about/timeline/<年份>/` |

命名建议：`YYYYMMDD_事件简述.webp`，多张追加 `_1` `_2`。

**图片统一转 WebP 再提交**（单张建议 ≤ 500 KB）：Git 存二进制不划算，每次改动都会多一份全量副本。
压缩脚本见 `.workbuddy/scripts/compress-images.py`（不入库，改路径常量即可复用）。
注意转完要确认是真 WebP——只改后缀、内容仍是 PNG 的话浏览器会解析失败。

---

## 页面顶部的统计数字怎么来的

**都不用手动维护**，改 JSON 后自动跟着变：

| 数字 | 计算方式 |
|:-----|:---------|
| 累计 Star | 构建期自动拉取 GitHub / Gitee / AtomGit 三平台求和；拉取失败回落到 `lib/site-stats.ts` 的 `SNAPSHOT` |
| 持续维护（天） | `maintenanceStartDate`（2022-12-08）到构建当天 |
| 平台荣誉 | `type` 为 `honor` 或 `star` 的条目数。当前 = 3 项平台奖项 + 7 次 Star 里程碑 = **10** |

### 关于累计 Star

- 拉取逻辑在 `lib/site-stats.ts`，平台注册表（组织路径、接口地址）在 `lib/platform-api.ts`
- 构建时通过环境变量 `GITHUB_TOKEN` 提高 GitHub API 限流额度（未认证 60 次/小时）。
  CI 与部署已自动注入 Actions 的仓库级只读令牌，不需要额外配置 secret；
  本地想看到真实数据需要自己 `export GITHUB_TOKEN=$(gh auth token)`
- 如果 CI 连不上某个平台，会静默回落到快照值，构建不会失败——**但数字会变旧**，建议发版前核对 `SNAPSHOT` 是否明显过期
- **唯一的例外是 Star 趋势图**：它读的 `stargazers` 接口对令牌有额外的身份要求，光有 `GITHUB_TOKEN` 不够，详见下一节

---

## `/timeline` 的社区活跃度数据

`/timeline` 的 Star 趋势图与提交热力图**都不落盘**：构建期直接读 GitHub 公开接口，
结果固化进当次 HTML。因此本目录里没有对应的 JSON 文件——这些数据是「构建那一刻的事实」，
手工编辑既没有意义也无从校对。

读取逻辑全在 `lib/repo-activity.ts`（Star 趋势、提交热力图）。

### Star 趋势图

| 项 | 口径 |
|:---|:-----|
| 数据源 | `GET /repos/{org}/{repo}/stargazers`，带 `Accept: application/vnd.github.star+json` 才有 `starred_at` |
| 覆盖范围 | **组织全部公开仓库（含归档）**——与页面上「累计 Star」的 GitHub 项同源，曲线终点必然等于导航栏那个数字 |
| 时间粒度 | 按 `starred_at` 的 UTC 日期逐日累加 |
| 只增不减 | stargazers 列表只有「当前还星着的人」，取消 Star 无法还原。这是 star-history 类工具的通行口径，不是缺陷，图注里已向读者说明 |

**该接口要求认证，且不止是认证**：未认证直接 401，与 media type 无关；而**认证了也可能读不到**——
GitHub 已把它收紧为「仅仓库的 admin / collaborator 可读」。Actions 自动生成的 `GITHUB_TOKEN`
是安装令牌（`ghs_` 前缀），既不是 admin 也不是 collaborator，会稳定返回
`403 Resource not accessible by integration`：连本仓库自己的 stargazers 都读不到，换 Accept 头、
降到串行请求均无效（2026-10-15 实测，9 个仓库里只有归档的 `continew-admin-ui-arco` 例外放行）。

因此这条链路需要 `ACTIVITY_TOKEN`：

| 项 | 值 |
|:---|:---|
| 类型 | 细粒度 PAT（Fine-grained personal access token） |
| 归属 | 组织维护者本人（组织 owner 或仓库 collaborator） |
| 权限 | **只勾「Public Repositories (read-only)」**，仓库访问范围选「Public repositories」 |
| 存放 | 仓库 Secret `ACTIVITY_TOKEN`（Deploy 与 CI 的构建步骤都会注入） |

`lib/platform-api.ts` 优先用 `ACTIVITY_TOKEN`，没有才退回 `GITHUB_TOKEN`。**未配置时的表现**：
Star 趋势图整块不渲染、Hero 右列退回单列——其余数据（三平台 Star 当前值、提交热力图）
都不受影响，因为那些接口不要求该权限。

> 换成 GitHub App 的安装令牌同样不行：它也是「集成」身份，会得到同一个 403。
> 只有属于 admin / collaborator 的**用户**令牌能通过这一关。

### 提交热力图

| 项 | 口径 |
|:---|:-----|
| 数据源 | `GET /repos/{org}/{repo}/commits?since=2022-12-01&per_page=100`，逐页取真实提交列表 |
| 覆盖范围 | 组织公开仓库，**排除 fork、归档与空仓库**。归档仓库（`continew-admin-ui-arco`）已不代表社区活动；空仓库（`continew-cloud`，`size` 为 0）没有默认分支，接口返回 409 |
| 请求量 | 全历史 **32 页**（近一年只要 8 页）。多出来的部分换到的是「读者能自己回看每一年」 |
| 统计窗口 | **近一年**（含今天共 365 天，默认展示）+ **每个完整的过往自然年**（2022 ~ 去年）。**当年不单独成窗口**：它是「1 月 1 日 → 今天」，而近一年是「今天往前 365 天 → 今天」，后者必然完整包含前者，切过去只是同一批数据换个起点看。窗口由数据决定，不写死年份，明年不用改代码 |
| 日期归组 | 一律按 **UTC** 切天。按构建机本地时区切会让同一批数据在开发者机器（CST）与 CI 容器（UTC）上算出不同的图 |
| 连续活跃 | 取窗口内**最长**的一段「每周都有提交」的连续周数。不用「从今天往回数的当前连续」：那个只在最近的窗口里说得通，切到 2024 年会得到一个没有解释力的数字，年份之间也没法对比 |
| 色阶阈值 | **固定**（1 / 3 / 6 / 11 次分五档），不按各年最大值归一化。按最大值归一化会让 2024 年的 20 次提交与 2026 年的 3 次提交画成同一个深度，年份之间就完全没法比了 |
| 读数 | 每个窗口自己的提交次数、有提交的天数、最活跃的一周、最长连续活跃。**只跟着窗口变**——页面上没有「相对今天」的增量指标，那类数字与「这一年怎么样」不是一回事 |

**年份切换是客户端增强，不是前提**：默认窗口（近一年）在首屏 HTML 里就是完整的格子与读数，
无 JavaScript 时读者拿到的是一张完整的近一年热力图，只是不能切换年份。

**为什么不用 `stats/commit_activity`**：它一次请求就能拿到 52 周按日计数，看着更划算，
但 GitHub 对没有缓存过统计的仓库会返回 **202 并让你稍后重试**，而统计是懒计算的。
实测 8 个仓库只有 1 个当场返回数据，其余重试 4 次全部耗尽——CI 冷环境下等于热力图只有
零星几个仓库的数据。`/commits?since=` 没有这个问题，代价是要翻页。

### 失败时的表现

任何一项拿不到就**标记为不可用，由页面决定不渲染**：两张图整块不出现（Hero 的网格退回单列）。
绝不画一条编出来的曲线，也绝不把错误信息暴露给访问者——与贡献者头像墙的降级策略一致。
构建日志里会留一条 `[repo-activity]` 或 `[platform-api]` 开头的告警说明哪个环节、什么状态码失败了。

**Star 趋势另有一道完整性校验**：逐条累加出来的 Star 总数必须不少于仓库元数据里的
`stargazers_count` 合计，否则整块不画。因为「少拉了几个仓库」画出来不是一张略淡的图，而是
一条量级完全错误的假曲线——2026-10-15 线上就出现过「导航栏 2,782、图上 56」（只有那个
归档仓库读成功），校验缺失时读者看到的是「这个项目没人关注」。


## messages.json：首页用户留言

首页「用过的人怎么说」区块的数据源。一条记录就是一条留言。

```json
{
  "content": "Starter 抽出来之后，新项目直接引依赖就行，不用再从老项目里拷一堆配置。",
  "author": "王工",
  "title": "技术架构师",
  "region": "郑州",
  "avatar": "",
  "platform": "gitee",
  "url": "",
  "createdAt": "2026-04-02"
}
```

### 字段说明

| 字段 | 必填 | 说明 |
|:-----|:--:|:-----|
| `content` | 是 | 留言正文。建议 ≤ 60 字，过长会撑破卡片高度 |
| `author` | 是 | 署名，如「王工」。缺正文或缺署名的条目会被自动过滤掉 |
| `title` | 否 | 身份 / 职位，与 `region` 拼成一行副标题 |
| `region` | 否 | 所在城市 |
| `avatar` | 否 | 头像地址；留空时退化为首字方块 |
| `platform` | 否 | 留言出处，仅作来源标注，不用于跳转 |
| `url` | 否 | 原留言链接；留空则卡片不可点 |
| `createdAt` | 否 | `YYYY-MM-DD`，用于排序（新的在前） |

### 维护约定

**这个文件的条目必须逐条人工审核后再录入。** 留言会出现在官网首页，等同于对外背书——
自动抓取会混入提问、灌水与无意义回复，宁可少更，不可失控。

来源建议：官方交流群、Gitee 登记帖（I8NIGW）、各项目 Issue 中的正向反馈，
以及官网仓库的征集帖（continew-org/continew.top#6，帖内已写明展示授权与撤回方式）。
摘录时保留原意，可压缩字数，但**不要改写语气、不要替用户加工评价**。

当前收录的均为征集帖下的真实留言（署名取 GitHub 登录名或昵称）。
---

## sponsors.json：赞助与致谢

`/sponsor` 页的数据源。顶层有三块：`config`（席位上限）、`resourceNeeds`（资源需求清单）、`tiers`（按**关系类型**分三档——是三种关系，不是按金额排的三个等级）：

| 档位 | 含义 | 页面上 |
|:-----|:-----|:-------|
| `strategic` | 开源合作伙伴，**按月或按年**付费，占席位 | 支持者名录身份卡 + 合作权益 |
| `infrastructure` | 资源合作伙伴，以**资源**支持（服务器、云资源、额度等），拆成一条条**需求项** | 支持者名录卡内直接列出资源与周期 |
| `supporter` | 个人支持者，可持续支持或单次支持 | 支持者名录身份卡，不展示金额与日期 |

席位只由 `strategic` 占（`config.strategicSeats` 减在支持数 = 页面上的「剩 N 席」），`infrastructure` 与 `supporter` 都不占席。

支持页先由 `getCompanions()` 按名字聚合身份，再用统一的支持者卡片展示；资源支持内容和周期直接进入对应身份卡，不再另设重复的足迹区块。网格使用自动填充，支持者增多时自然换行；超过 12 位后，其余记录默认折叠在“查看全部”中。首页同样以支持者身份为主，但只展示当前入选的支持和当前资源内容：

| 组件 | 用途 | 视觉 |
|:-----|:-----|:-----|
| `companion-card.tsx`（`CompanionCard`） | 支持页永久支持者名录 | 紧凑身份卡；资源伙伴直接列出资源与周期，个人只显示姓名与身份；只有真实持续中的条目显示状态 |
| `homepage-supporter-card.tsx`（`HomepageSupporterCard` / `HomepageSupporterStrip`） | 首页当前支持者 | 资源伙伴用卡片展示；个人支持者单独用居中的琥珀色徽章展示，身份与持续状态收在徽章内 |
| `resource-card.tsx`（`MiniVisual`） | 支持页当前需求清单 | 资源提供者的小型 Logo / 头像 |
| `personal-support-dialog.tsx`（`PersonalSupportDialog`） | 支持页个人支持入口 | 主按钮「去支持」弹出微信 / 支付宝个人赞赏码；爱发电作为按月支持备选 |

### resourceNeeds：资源需求与提供者绑定

需求与提供者在数据里就绑定，不再两处分开维护：

```json
{
  "id": "model-credits",
  "name": "Token 额度",
  "qty": "不限",
  "requirement": "Flash 及以上模型，可提供 API 地址（Base URL）和密钥（SK）",
  "purpose": "在 CI 中自动审查 PR 代码，辅助日常编码与调试"
}
```

`id` 唯一标识一项需求；展示名称可以相同，例如演示与开发环境都叫「云服务器」，通过 `purpose` 区分用途。`requirement` 写资源要求，列举实供规格时用「现用」注明，避免误读成最低门槛。不要在需求中填写提供者名单。在每位伙伴的贡献记录里填同一个 `needId`（如 `model-credits`）并设 `current: true`，需求清单和页首摘要就会列出所有当前提供者，同一伙伴只署名一次。没有当前贡献时显示「待支持」。

### 条目字段

`strategic` / `supporter` 用通用字段；`infrastructure` 是**需求项**，一条 = 某人在某段时间提供的一项资源，同一个人可以有多条：

```json
{
  "name": "Boy",
  "avatar": "https://avatars.githubusercontent.com/u/40259902?s=160&v=4",
  "url": "https://github.com/yxplus1116",
  "needId": "model-credits",
  "need": "Token 额度",
  "detail": "ChatGPT 额度",
  "qty": "不限",
  "periodStart": "2026-10-01",
  "periodEnd": null,
  "current": true,
  "featured": true
}
```

| 字段 | 必填 | 适用 | 说明 |
|:-----|:--:|:--|:-----|
| `name` | 是 | 全部 | 公司名或个人昵称 |
| `needId` | 当前贡献必填 | infrastructure | 对应 `resourceNeeds[].id`，不要用展示名关联。历史贡献可保留原 ID |
| `need` | 是 | infrastructure | **需要什么**（需求词汇，主信息），如 `云服务器`、`Token 额度`、`数据库服务`；当前与历史条目都使用同一套需求型命名 |
| `detail` | 否 | infrastructure | **实际提供的具体内容**（次级标注），如 `8C16G + 10M`、`ChatGPT 额度`。同类需求里谁给得更多，差异全在这里；只写 need 会抹平它 |
| `qty` | 是 | infrastructure | 数量，如 `×1`、`不限` |
| `periodStart` | 是 | infrastructure；strategic 可选 | 支持开始日期，`YYYY-MM-DD`（上海日历日）；strategic 记录合作周期开始日期。开始日期未知时写 `null`（如只知「截至 2025.8」）。只有结束日期、没有开始日期的记录不参与 Hub 按版本时间窗口的自动匹配 |
| `periodEnd` | 是 | infrastructure；strategic 可选 | 支持结束日期，`YYYY-MM-DD`；仍在进行中写 `null`。这是支持或资源的**运转周期**，不是捐赠日期；展示文案由 `lib/sponsor-period.ts` 统一生成 |
| `current` | 否 | infrastructure | 当前在用的项；当前项排在数组前面 |
| `env` / `spec` | 否 | infrastructure | 仅当前在用的服务器项：承载的服务与配置规格，供 `/demo` 页读取 |
| `logo` | 否 | 企业 | 品牌标识，**本地素材**相对 `public/images/sponsor/partners/` 的路径（如 `aeoliancloud/logo.webp`） |
| `wordmark` | 否 | 企业 | 横向品牌标（图形 + 品牌字，约 4:1），同样相对 partners 目录；仅用于侧栏等没有相邻标题的位置，缺省回落到 `logo` + 名称 |
| `avatar` | 否 | 个人 | **外链**（GitHub / Gitee 平台头像）；匿名支持者可用站内通用头像 `/images/sponsor/avatars/anonymous.webp`。与 logo 二选一 |
| `url` | 否 | 全部 | 主页；有才该项可点 |
| `status` | 否 | strategic / supporter | `past` = 已停止持续支持；缺省为当前状态 |
| `supportMode` | 否 | supporter | `one-time` = 单次支持，只进入永久名录、不显示「持续支持中」且不上首页；缺省为 `recurring` |
| `featured` | 否 | 全部 | **内部策展标记，绝不渲染成标签** |
| `img` | 否 | 企业 | 广告横幅（9:5，推荐 900×500，最低 720×400），相对 partners 目录的路径，用于演示站轮播 |
| `links` | 否 | 企业 | 按展示位置区分的链接：`docs` / `demo` / `sponsor` / `readme`；未配置的位置回落到 `url` |

存量合作方横幅（如 `aeoliancloud/banner.webp`、`nexiot/banner.png`）按历史规格保留，不要求重制；新合作方按上述规格提供即可。

**资源合作伙伴不分过去 / 现在两组**——所有贡献项都在 `infrastructure` 一个数组里，按顺序排列（当前在用的在前），每条自带 `periodStart` / `periodEnd`。这样一份名单就是一份完整的贡献台账，而不是把人划成「在的」和「走的」两类。

#### featured：首页策展口径

首页是社会证明位，按「承诺」而不是「金额」选，规则只存在于 `lib/sponsors.ts` 的 `getHomepageBackers()`：

- 开源合作伙伴：在支持的**全部**上首页；
- 资源合作伙伴：当前在用 + `featured: true`（价值过阈值）；
- 个人支持者：仅取仍在持续支持的条目；优先 `featured`（长期），没有标记时取最近的几位兜底。`supportMode: "one-time"` 只进入永久名录，不进入首页当前支持者。

页面不解释这些规则、也不贴「精选」标签——否则首页就退化成排行榜，没上首页的人会觉得自己被评了级。

### 维护约定

- **一律不写金额。** 数额之间没有可比性，写出来读者读到的不是感谢而是排序，对给得少的人尤其不公道。
- **个人支持者不写金额与个性化说明。** 名字与统一的身份文案已经足够，避免名录变成账单或捐赠排行榜。
- **个人支持者不写捐赠日期。** 日期会让名单变成一张账单，让“什么时候给的”盖过“他支持过”。
- **个人支持者数组按支持时间倒序排列，最新加入的在前。** 展示沿用数组顺序，代码不排序。
- **单次支持在数据里明确标 `supportMode: "one-time"`。** 页面只显示姓名与「个人支持者」身份，不把内部分类词直接展示给用户，也不显示绿色持续状态。
- **`resourceNeeds` 只记录当前需求。** 历史上支持过、但现在不再征集的需求不补进该清单，避免把永久致谢误读为当前招募。
- **need 写需求词汇，detail 写具体物，都不写长句。** 读者先看到的是「满足了哪项需求」，再看到「具体给了什么」；一句话散文（如「为演示环境提供服务器与带宽支持」）是噪音。`detail` 要保留——8C16G 与 2C2G 的差别就是慷慨的差别，抹平它对给得多的人不公道。
- **资源项顺序手工维护**：当前在用的在前，其余按时间倒序；日期由 `periodStart` / `periodEnd` 结构化记录，代码不排序。同一需求可有多条 `current: true` 贡献；仅当某笔支持确实结束时，才补全该笔 `periodEnd` 并取消 `current`。
- **往期不删除、不降级。** 支持过就是支持过；且「有人支持过一阵」对后来者是真实信号——比「从未有人支持」更敢迈出第一步。个人 / 合作伙伴停止支持时把 `status` 改成 `past`，名字、头像、链接三项待遇完全不变；资源贡献则作为带起止日期的条目永久留在 `infrastructure` 台账里。
- **别用「一次性」这个词。** 中文里容易读成"用完即弃"，既不体面也让支持的人不舒服。
- `strategic` / `infrastructure` 的 `img` / `logo` 路径在构建期校验存在性，写错会直接让构建失败。`avatar` 用平台头像外链，不进 partners 目录。
- `/demo` 页不再有独立数据源（原 `data/demo-environments.json` 与 `lib/demo-env.ts` 已移除），当前演示环境直接读取 `infrastructure` 中在用的服务器项（`env` / `spec`），支持者与演示环境只有一份事实来源。
