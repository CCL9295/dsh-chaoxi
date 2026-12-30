> 逐版更新记录（原 README 存档）。项目介绍与安装使用请回到仓库根目录的 [README](../README.md)。

# dsh-chaoxi · 逐版更新记录

给 DeepSeek Harness（DSH）加一套「让角色活起来」的插件：**潮汐引擎（本地确定的情绪与身体）** + **一切皆插件的槽位体系** + **双域统一记忆 / 性格证据 / 关系账本 / 主动 / 世界层 / 自我与成长** + **每轮动态注入编排** + **人设分节加载** + **侧栏 9 页签面板（潮汐仪表主题）**。
单包：宿主入口 `index.js` + 人设 `persona.js` + 浏览器界面 `client.js`，同一个 `package.json` 同时声明 `dsh.bundle` 与 `dsh.client`。原生 ESM，零外部运行时依赖，全部状态与配置留在本机 `~/.dsh/living/`；**默认路径不调用任何模型**。

## v0.4.1 变化（同步 DSH 实际运行版本）

把 DSH 里正在运行的那版代码并入仓库，并补齐对应测试：**19 套 135 例全部通过**（含 v0.4.1 两轮复核与终版审计新增的 `v041` / `v041-repair` / `v041-fixes` / `v041-audit-repair` / `v041-final` 五套回归）。

| 项 | 落地 |
|---|---|
| 12 栏网格布局 | `client.js` 引入网格原语，各页签按 12 栏重排；潮汐页拆成左栏「人物卡」+ 右栏（潮汐盘 / 此刻 / 需求与体征 / 九维情绪三合一 / 最近事件 / 自定义激素 / 上一轮内心） |
| 人物卡 | 潮汐页新增人物卡：正面立绘 + 姓名 / 年龄 / 身高体重 / 生日星座 / 当下状态，点「详细数据」翻面到背面字段网格，背面可逐项隐藏字段（写 `fieldFlags`） |
| 视觉 | 蓝紫纸面渐变底 + 白卡 + 蓝紫主色（`#4c6ef5`），去掉宋体回退改无衬线，空立绘改为圆形字母徽章，暗色模式同步 |
| 人设页 | 补结构化人物资料字段表单（生日 / 身高 / 体重 / 罩杯 / 围度 / 发色 / 瞳色等），保存后潮汐页人物卡即时反映 |
| 自定义激素校验 | `validateHormoneDraft` 改为逐项返回错误（超界不再静默钳位，draft 对应字段回退默认值）；`normalizeCustomHormones` 丢弃有错的条目；`hormoneBias` 简化为 4 参签名 |
| 世界层 | `advanceWorld` 首次推进回看最近 3 天（按本地日历日循环，跨夏令时不漂移），之后只补上次推进之后的部分；`eventText` 去掉未用的 dateKey 参数 |
| 其他 | `store.js` / `persona.js` / `registry.js` / `official/index.js` 等随实际运行版同步；`package.json` 面板列表补「日志」、客户端槽位去掉 `conversation.input.left` |
| 测试 | 改写 `borrow.test.js`（自定义激素逐项报错）、`v04.test.js`（世界层回看 3 天共 18 个时段、`hormoneBias` 4 参调用） |
| 复核与审计修复 | 同步 12-30 / 12-31 两轮复核与终版审计改动：记忆纠正退场与 work scope、配置深合并、动态插件门面与 reload/import、立绘严格校验与宽高解析、输入 400/413、defaultMode 缓存失效、persona 停用来源与生日校验、世界 
ative 任务态、成长复盘读取宿主记忆、连续性全局跨会话、需求轴激素/安全感口径、昼夜节律四曲线偏移、泛词被夸去重、页签隐藏保护、插件配置并发串行化等 |
### 同版早前记录（删冗余 + 独立日志页 + 立绘与人物资料）

| 项 | 落地 |
|---|---|
| 删除激素草稿 | 整个功能移除：`shared/hormone-draft.js` 删除、`POST /schema/hormone/ai-draft` 返回 404；校验入口迁到 `shared/physiology.js#validateHormoneDraft`（签名 `{draft, errors}` 不变），自定义激素仍可 `POST /physio/hormones` 直接保存 |
| 去掉输入栏模式 chip | `client.js` 不再向 `conversation.input.left` 注入按钮；模式只在面板里切。`ui.composerChip` 读时忽略、写时恒 `false` |
| 世界观不再限字数 | `world.setting` 去掉 600 字裁剪，`POST /world` body 上限提到 512KB；注入侧仍按原有预算裁剪，不受影响 |
| 独立日志页 | `BUILTIN_TABS` 与后端 `panelList()` 都加 `log`（order 52，排在设置之后）；`DELETE /log` 清空当日并返回删除行数；级别按 `kind` 归并成 轮次/人设/主动/插件/错误 五色点，支持关键字过滤、点行展开原始 JSON、二次确认清空 |
| 立绘通道 | 宿主没有静态文件能力，立绘走 JSON + data URL：`GET/POST/DELETE /portrait`；只收 `data:image/(png\|jpeg\|webp);base64,`，解码后 ≤2MB，body 上限 4MB；落 `~/.dsh/living/portrait.json` |
| 人物资料 | `persona.json` 增加 `profile`（姓名/昵称/生日/身高/体重/罩杯/围度/发色/瞳色…共 20 键）与 `fieldFlags`；`POST /persona` 接受这两个字段并做白名单 + 数值校验；`personaData()` 返回推算过的年龄与星座；**本期只存不注入**，`profileInject` 固定 `false` |

测试：14 套 **90 例全绿**；`node --check` 对 index/client/persona 全通过。

## v0.4.0 变化（吸收 prime-memory 能力 + 自研记忆/世界层/闭环补全 + 前端重做）

| 项 | 落地 |
|---|---|
| 双域统一记忆 | `shared/recall.js` 新增工作域 `createWorkMemory` / `WORK_TYPES` / `extractWorkMemory` / `addWorkRecord` / `workSummary` / `memoryProfile`；`/memory` 同时返回角色域 `memory` 与工作域 `work`；`/memory/add`、`/memory/forget` 支持 `scope:'work'`；`formatRecall` 双域分段（【记忆】/【工作记忆】共享 800 字预算）；`recall.builtin` 检索/写入/遗忘覆盖双域 |
| 吸收 prime-memory（非桥接） | `parsePrimeRecords` 解析 `~/.dsh/memory/records/*.jsonl`（类型归一、优先级→重要度、未知类型降为 fact）；`importPrimeIntoMemory` 按 `primeId` / 类型+文本幂等合并（重复导入只升重要度）；`POST /memory/import-prime` 一次性只读导入，不改 `~/.dsh/memory`；记忆档位 `GET/POST /memory/mode`（auto / work / character / off，落 `memory-modes.json`） |
| 世界层 | 新 `shared/world.js`：确定性六时段模板 + `advanceWorld` 幂等推进（同一时段不重复写）、`setWorldview`（设定/地点/人物/进行中故事）、`todayEvents` / `recentDays` / `formatWorldLine`；`world.native` 官方插件（女友模式默认启用，注入【她的世界】，新事件写角色记忆 `source:'world'`, `importance:0.35`, `refId`）；`GET/POST /world`、`POST /world/tick` |
| 主动发送闭环 | outbox 串行锁、每会话 ≤30 条、`injectedIds` 去重；`POST /proactive/send` 立即发送、`POST /proactive/retry` 重试/清空、`DELETE /proactive/outbox`；通道注册表 `GET /channels` / `POST /channels/send`；`externalProactiveHook` 优先 `ctx.__livingRawSendHook`，其次宿主覆盖 `ctx.living.sendProactiveMessage`；降级顺序 external hook → channel → session outbox；`agent/pre-step` 将 outbox 消息以 `source.kind='living-proactive'` 前插到本轮消息并移出队列 |
| 自定义激素 | `physiology.js` 自定义激素最多 12 个（`normalizeCustomHormones`），`hormoneBias` 吃自定义偏置，事件映射按白名单加权；`GET/POST/DELETE /physio/hormones` 增删查（校验 id/撞名/bias/events）；面板设置页可删除自定义激素（v0.4.1 起不再有 AI 草稿） |
| 时段与原因 | `proactive.js` 时段因子 7–9 点 0.85 / 9–18 点 1 / 18–23 点 1.15；`whyOf` 优先级；`empathy.js` 结局判定 hit / not_helped / unfilled；`traits.js` 支持 `extraEvidence` 记忆证据；`workguard.js` 态度槽加 `world` |
| 思考链分析器 | `thinking.js` `THINKING_ANALYZER_SYSTEM` + `addAnalyzerPrinciple`（去重、≤12 条、写 `analyzerLastAt/analyzerNote`）；`captureAssistant` 用 `lastPreview` 与最终回复差分写 `thinking.captures`（≤20）并自动学习/抽承诺；`POST /thinking/analyze`（显式触发，无模型时 503 并记 calls） |
| 面板排布与工具 | `panelList` 加内置「世界」页签（order 22）；`POST /panels/layout` 排序/隐藏/恢复默认；`registerLivingTools` 在宿主提供 `ctx.tools.register` 时注册 `living_remember` / `living_recall` |
| 前端重写 | 「潮汐仪表 / Tidal Instrument」主题：海玻璃纸面 + 墨青主色 + teal/朱砂/麦金/靛蓝；衬线标题 + 无衬线正文 + 等宽读数；新增统一记忆页（角色/工作/关系三子页 + 记忆档位 + prime 导入）、世界页、主动页 outbox/通道/手动发送、自我页思考链分析、设置页页签排布/自定义激素保存删除；保留全部旧 `.liv-*` 类名；`:focus-visible` 焦点环、触控 44px、`prefers-reduced-motion`、≤520px 响应式 |

测试：新增 `test/v04.test.js`（5 例：双域 recall/prime 解析导入、world 时段幂等、自定义激素、proactive 时段+thinking 分析器、集成路由/outbox/工具注册），全量 14 套 **90 例全绿**。

## v0.3 做了什么（对照蓝图 D0–D5 / R1–R2 / G1–G2）

| 项 | 落地 |
|---|---|
| D0/D1 潮汐 | `shared/physiology.js`（17 项激素、需求、体征、周期）、`cycle.js`、`circadian.js`、`hormones.js`；`tide.physiology` 常驻注入**【潮汐】一行**（≤80 字，受 `injectCap` 控制）；面板「潮汐」页显示相位/周期/体温/心率/精力/饿渴困/性欲/激素条 |
| D2 情绪 v2 | 情绪加 `tender` 维；软饱和 + 习惯化；复合情绪 episode/blends；自动调节（高唤醒 15 分钟 −0.2、持续低落 2h 底色 −0.05、安慰立即挂 15 分钟平复）；三级遮罩（直说 / 半遮 / 嘴硬；`soft = security/100`）；激素偏置（±0.125）；24h 曲线 |
| D3 双通道 | `workguard.classifyTurn` 判任务/闲聊；注入拆 `<living:tone>` / `<living:task>`；任务态跳过态度层槽（traits/relationship/empathy/self/proactive），思考链降弱档（0.25 强度、≤40 字）；`guard.workguard` 可在面板「插件」页关 |
| D4 自研记忆 | `recall.builtin`（`shared/recall.js`）：陈述同键取代升置信、经历、检索阈值 0.25、注入 ≤800 字、30 天压缩降权、90 天归档；暗涌（nudge 0.2–0.45）；面板「记忆」页可看/加/遗忘 |
| D5 关系与主动 | `traits`（四类证据 ≥3 次成候选）、`promises`（约定到期只标逾期、人工/关键词关闭 kept/broken/dropped）、`topics`（未完话题）、`empathy`（听/陪/帮）、`ledger`（期待/惦记/疙瘩，安慰和解）；`mind.proactive` 五道闸 + 试运行（默认只记录不发送）+ 「主动」页预演与日志 |
| R1/R2 角色扮演 | `roleplay` 档位预设（self 只读、不注入自传）；`thinking.js`（草稿/成稿差分学习，`thinking.learn` 默认关）；`virtue` 六轴（±0.25、周漂移 ≤0.02）；`imagine` 池（2h 冷却、6h 淡出）；`invariants` 8 条底线 + `lintPersona`；`scripts/persona-lint.mjs`、`scripts/spread-check.mjs`（100 条人审） |
| G1 女友强档 | `girlfriend` 模式：self 强档（注入自我快照 ≤100 字、写自传、每 12 轮成长复盘并沿美德轴漂移 ≤0.01）；面板「自我」页 |
| G2 活动/通道接口 | 槽位新增 `continuity / channel / activity`；`examples/plugin-bilibili/` 骨架（activity 槽 + 自带页面）；`scripts/living-plugin.mjs` 用户插件 CLI；`docs/接口约定.md` 同步 |

原有 28 例测试保留并随 v0.3 规格更新；新增 `affect-v2 / tide / workguard / recall / relation / self / borrow` 七套，测试随版本扩充，v0.3.4 共 85 例全绿。

## v0.3.4 变化（完整的人 · 前端重做）

| 项 | 落地 |
|---|---|
| OCC 四维 | 新增 `shared/occ.js`：事件表×强度给出合意/可嘉/吸引/确定（−1–1）；`applyAffectEvent` 写入 `affect.occ`；`/physio` 另返回 `affect.pad` 语义标签 |
| AI 激素草稿 | 新增 `shared/hormone-draft.js`：`POST /api/living/schema/hormone/ai-draft {prompt?|sample?}` 走宿主 LLM 产出并校验草稿（只返回 `{draft, errors}`，不写引擎），每次调用记日志 `hormone-ai-draft`；LLM 抽取到 `shared/llm.js` |
| 动态插件 API | `ctx.living.plugins.register(def)` 返回注销函数、`unregister(id)`、`registerPage(...)`；`ctx.living.registerSlot / registerPage / store{read,write,file}`；`GET/POST /api/living/plugin/<id>/<rest>` 转发到插件 `impl.route(ctx)`；插件页优先用 `page.render` |
| 生理独立持久化 | 周期等生理配置写入 `$DSH_HOME/living/physiology.json`（优先于 `config.json` 里的旧 `physio`）；`/physio/cycle` 同时接受 `lengthDays|length`、`periodDays|period`，修掉保存时字段名不一致导致长度不生效的问题 |
| 关系与性格 | `traits` 增 `conflictWith`、按 `hits×weight×0.5^(闲置天数/30)` 排序与 durable 12 上限淘汰；`promises` 重写：`by` 仅 `user|her`、状态 `open/kept/broken/dropped`、逾期只打 `overdue` 不自动判违约；新增 `POST /promises/add`、`/promises/close` 支持 `status` 或 `keyword` |
| 清理旧供给方 | 删除「自选内置/关闭/自定义 HTTP」三选一整套（`PROVIDERS / slots` 配置、`POST /slots`、`providers` 字段、前端设置里的供给方下拉与自定义弹窗）；槽位改由已安装且启用的插件按注册顺序自动提供，`bindings` 只读展示 |
| 前端重做 | `client.js` 重写：更安静的分区排版、删除设置页冗余提示词与插件页槽位绑定/面板排布；「潮汐」页新增可交互**潮汐盘**（八轴雷达 + 17 项激素柱 + 24h 情绪潮位，支持图层切换、悬停/点击/键盘聚焦看明细） |

## v0.3.3 借鉴对齐（把「参考/借鉴」的外部点真正补进代码）

| 来源 | v0.3.3 补做 |
|---|---|
| CC-emotion-plugin | `proactive` 当日额度改按**效价**分档（≥65→5 / 35–65→3 / <35→1），困意>70 再 −1（不低于 0）；骰子连续未中每次 +5%、上限 +20%（命中清零）；**逾期约定必发豁免骰子**；正式发送内容包 `<living-proactive>…</living-proactive>`（写明「这是你自己心里冒出来的念头，不是对方的话」+ 当前时间 + why）；`thinking` 经验 ≤40 条、原则 ≤12 条、每日最多演化 1 次 |
| feiyu-brain（净室重写） | recall 置信度分源（亲口说 0.9 / 观察 0.45 / 推断 0.4）、被取代旧 claim 写 `validTo + supersededBy` 保留不召回、自动写入每日上限 8 条；traits 独立证据按 session×天×kind 去重、30 天权重 −10%、90 天 durable→tentative、tentative 14 天→retired、durable 上限 12、确认/否决（`confirmTrait/refuteTrait`）；**需求三轴** `shared/desire.js`（回应欲/探索欲/被需要 + desire）；**`living_birth` 冷启动** `shared/birth.js` + `POST /api/living/birth` + `scripts/living-birth.mjs`（已有状态不覆盖）；virtue 六轴改回文档命名 诚信/护短/体面/记恩/克制/底线（旧键自动迁移）；插件私有数据目录 `~/.dsh/living/plugins-data/<id>/<sessionId>.json`（`host.readPluginData/writePluginData`） |
| 新增路由 | `GET /traits`、`POST /traits/confirm`、`POST /traits/refute`、`GET /promises`、`POST /promises/close`、`POST /memory/correct`、`POST /plugins/toggle`、`POST /birth`；`/physio/cycle` 扩到 `enabled/jitterDays/painSensitivity/pmsSensitivity/flow`；`/physio` 返回 `desire`；客户端相位表补 `ovulation`，需求卡加三轴 |
| 仍未做（v0.3.4 已补） | OCC 四维、`POST /schema/hormone/ai-draft`、`ctx.living.plugins.register/registerPage` 已在 v0.3.4 实现 |

## 模块

| 模块 | 文件 | 职责 |
|---|---|---|
| 宿主入口 | `index.js` | 注册 `ctx.living`；`agent/pre-step` + `session/event`（放行 `source.kind = user / living-proactive`）；槽位编排 `observe → compose`；`/api/living/*` 全部路由；插件注册表与面板 |
| 人设 | `persona.js` | 读 `~/.dsh/persona-studio/config.json`（只读）；自定义 `~/.dsh/living/persona.json`；按模式分节渲染；`renderPersona / personaInfo / personaData / savePersona` |
| 界面 | `client.js` | `__ModuleLoader__` 模块（id `dsh-chaoxi`）：侧栏「潮汐」面板 9 页签（潮汐/记忆/世界/主动/人设/自我/插件/设置/日志）+ 统一记忆/世界/outbox/页签排布 + 潮汐盘 + 立绘与人物卡 |
| 潮汐引擎 | `shared/{physiology,hormones,cycle,circadian,affect,occ,episode,mask,behavior,classify}.js` | 纯函数、本地确定性；OCC 四维 + PAD 标签 |
| 模型辅助 | `shared/llm.js`、`persona.js` | 仅「AI 精简人设」显式触发时调宿主 LLM |
| 认知与关系 | `shared/{workguard,thinking,recall,traits,promises,topics,empathy,ledger,proactive,world}.js` | 同上，0 模型调用；`recall.js` 同时承载角色域与工作域统一记忆、prime-memory JSONL 导入；`world.js` 确定性世界层 |
| 自我与底线 | `shared/{self,virtue,growth,imagine,invariants}.js` | 同上 |
| 插件骨架 | `plugins/{slots,registry}.js`、`plugins/official/index.js` | 槽位表、插件注册表、12 个官方插件 |
| 示例/脚本 | `examples/plugin-bilibili/`、`scripts/{persona-lint,spread-check,living-plugin}.mjs` | 用户插件骨架、体检、spread、CLI |

## 界面（9 页签）

- **潮汐**：核心是一张可交互**潮汐盘**——八轴雷达（愉悦/唤醒/掌控/亲密/精力/困意/饥饿/欲望，实线此刻、虚线底色）+ 17 项激素柱（按周期/应激/情绪/代谢着色）+ 自定义激素卡 + 24 小时情绪潮位曲线；顶部切换图层（全部/情绪/身体/激素），悬停、点击或键盘聚焦节点在下方看数值、与底色差值、半衰期或事件明细。图下是周期/体温/心率/安全感/回速/话量六格、本轮【潮汐】行与偏置标签、掌控/唤醒/黏人/想找他条、可折叠的九维情绪+身体需求+需求三轴、最近事件与手动记事件、上一轮内心。
- **记忆**：顶部「统一记忆」统计（角色记忆 / 工作记忆 / 本会话命中）与记忆档位（auto/work/character/off，调 `POST /memory/mode`）；子页「角色」添加（陈述/经历/重要）、陈述与经历列表、逐条遗忘；「工作」展示工作摘要、类别过滤、来源标签、★重要、导入 prime-memory（`POST /memory/import-prime`）与写入工作记忆（`scope:'work'`）、移除；「关系」整合性格证据候选确认/驳回、约定添加（你/她、截止日）与做到/没做到/放下，以及折叠的话题、关系账本、共情（hit/not_helped/unfilled）、归档。
- **世界**：三格统计（今日片段/地点·人物·进行中故事/手账条数）；「推进到现在」（`POST /world/tick`）；今天时间线、前两天折叠；世界观表单（地点、人物、进行中故事）保存并回填规范化结果；非女友模式显示「仅女友模式生效」。
- **主动**：总开关 / 试运行 / 免打扰时段 / 聊天后间隔 / 基础骰线；此刻预演（能否开口、冲动、今日已用/额度、最低间隔）+ 优先级与时段因子说明；待送达队列（外部钩子状态、每条时间/内容/why/说明、移除、用外部钩子重试、清空队列）；手动说一句（内容 + 通道下拉 + why → `POST /proactive/send`）；最近记录。
- **人设**：全量人设与简化人设编辑保存；AI 精简（走宿主 LLM，点击才调）。
- **自我**：自我档位与快照、自传（仅女友模式可写）、美德六轴、成长复盘与漂移、连续性、想象池；折叠区「思考链、原则与不变量」含三格统计（成稿经验/原则/学习·分析调用）、分析最近回复（`POST /thinking/analyze`）、最近捕获草稿差分（preview → final）、原则（含分析器标注）与不变量。
- **插件**：插件列表与启用开关；按模式调启用/强度/注入上限/恢复预设；用户插件导入与重新加载；插件自带页签。
- **设置**：全局默认模式、段落标记、重置本会话状态；页签排布（上移/下移、显示/隐藏/恢复默认 → `POST /panels/layout`）；生理周期（启用/开始日/周期/经期/流量）；自定义激素（列出名称/id/半衰期/偏置/备注并删除）。日志与输入栏模式按钮已迁出/移除。
- **日志**：`GET /log?lines=200` 拉今日流水，`DELETE /log` 清空当日并返回删除行数；按 `kind` 归并成五色级别 chips（轮次/人设/主动/插件/错误，可多选）、关键字过滤、点行展开原始 JSON、清空需二次确认。

## 配置摘要

完整字段见 `docs/接口约定.md`。默认值要点：

```json
{
  "defaultMode": "daily",
  "ui": { "composerChip": false },
  "traits": { "inject": false }, "promises": { "inject": false }, "ledger": { "inject": false },
  "empathy": { "inject": false }, "topics": { "inject": false }, "continuity": { "inject": false },
  "proactive": { "enabled": false, "trial": true, "quietStart": 23, "quietEnd": 7, "idleMin": 120, "baseProb": 0.2 },
  "thinking": { "learn": false },
  "physio": { "cycle": { "enabled": false, "lastStart": "", "lengthDays": 28, "periodDays": 5, "flow": "medium" } }
}
```

常驻注入只有 **【潮汐】一行 + 【内心】一行**（女友档多一段【自我】快照 ≤100 字）；其余各层默认不注入，按需在插件/配置里开。`markers: true` 时注入包在 `<living:tone>…</living:tone>` 与（任务态）`<living:task>…</living:task>` 里。

## 安装

前置：DSH 桌面版，Node ≥ 20。

```powershell
node scripts/install.mjs                      # 默认装到 ~/.dsh/profiles/desktop
node scripts/install.mjs --dry-run
node scripts/install.mjs --no-pnpm
node scripts/install.mjs --dsh-home D:\x\.dsh --profile desktop
```

安装脚本：清理旧三包残留 → 把 `packages/dsh-chaoxi`（跳过 `test/` `node_modules/` `.git/`）复制到 `$DSH_HOME/plugins/dsh-chaoxi` → 备份并改写 profile `package.json`（`dependencies` + `dsh.profile.bundles`）→ 用 DSH 自带 pnpm 离线安装（失败退回手动拷入 `node_modules`）→ 校验必需文件。完成后**重启 DSH**。

手工安装：复制 `packages/dsh-chaoxi` 到 `~/.dsh/plugins/dsh-chaoxi`，在 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 加 `"dsh-chaoxi": "file:../../plugins/dsh-chaoxi"`、`dsh.profile.bundles` 加 `"dsh-chaoxi"`，再 `pnpm install` 或复制进 `profiles/desktop/node_modules/dsh-chaoxi`。

## 使用

1. 重启后左侧出现「潮汐」图标；面板顶部 9 页签；模式在面板标题行或「设置」里切换（日常 / 角色扮演 / 女友），输入框不再有模式 chip。
2. 正常聊天即自动推进潮汐、收集性格证据、抽承诺/话题/账本、写自研记忆；每轮按模式与插件开关注入。
3. 想让她主动：在「主动」页开总开关（默认试运行，只记录不发）；正式发送需要宿主提供 `ctx.living.deliverProactive` 或通道插件。
4. 用户插件：`node scripts/living-plugin.mjs validate examples/plugin-bilibili` → `add` → `enable`，或在「插件」页导入目录。详细接口见 `examples/plugin-bilibili/README.md`。

## 开发与测试

```powershell
# 全部单元测试（14 套 90 例）
node --test packages/dsh-chaoxi/test/

# 单文件（在包目录下）
node --test "test/*.test.js"
node --test test/plugin.test.js
```

| 测试文件 | 覆盖 |
|---|---|
| `core` | 配置/状态 schema 默认值、白名单、状态归一化、存储与记忆文件 |
| `affect` / `affect-v2` | 旧情绪模型 + v2 软饱和/习惯化/episode/blends/调节/偏置/曲线/双层词 |
| `body` | 旧生理模型（body.js 兼容） |
| `persona` | 人设分节、三档模式取节、自定义与 AI 精简 |
| `tide` | 周期、昼夜、17 激素、生理推进、hormoneBias、潮汐行、遮罩三级、任务/闲聊分类、行为参数 |
| `workguard` | 任务/闲聊判定、降级名单、任务通道文本 |
| `recall` | 词元、陈述取代、检索阈值、≤800 字、衰老归档、暗涌、遗忘 |
| `relation` | traits/promises/topics/empathy/ledger 与 proactive 五道闸/分档/试运行 |
| `self` | self 三档/自传/连续性、virtue 上限、growth 复盘、imagine 冷却、invariants lint |
| `plugin` | 集成：pre-step 同轮注入、去重、缓存失效、兜底、自定义人设与 AI 精简、OCC、ai-draft、配置持久化、记忆/主动/自我路由、living-proactive 放行、workGuard 开关、插件配置、面板、槽位 |
| `plugins` | 注册表校验/错误隔离/导入、官方 12 插件按档位、插件页路由、动态插件 API（register/registerSlot/registerPage/route/store）、physiology.json 独立持久化 |
| `borrow` | v0.3.3 借鉴对齐：proactive 效价额度/加成/逾期必发/包装、thinking 上限与每日一次、recall 分源置信度与每日写入、traits 独立证据/衰减/确认否决/上限、desire 三轴、birth、virtue 新轴名 |
| `v04` | v0.4.0：双域 recall + prime JSONL 解析/幂等导入/统计、world 六时段确定性/幂等/世界观/注入格式、自定义激素归一化/上限/事件/偏置/推进、proactive 时段因子+why 优先级、thinking 分析器原则去重、集成（工作记忆 add/forget、档位、prime 二次导入、自定义激素 CRUD 与事件后 bond 增长、/world 保存+tick、/proactive/send 排队 + pre-step 清 outbox、assistant/message 写 captures、/thinking/analyze、/panels/layout 隐藏、tools 注册） |

脚本冒烟：`node scripts/persona-lint.mjs <file>`、`node scripts/spread-check.mjs --out <file>`、`DSH_HOME=<tmp> node scripts/living-plugin.mjs validate examples/plugin-bilibili`。

### 目录结构

```
packages/dsh-chaoxi/
  package.json  cordis.patch.yml  LICENSE
  index.js  persona.js  client.js
  shared/      schema store affect occ episode mask physiology hormones cycle circadian classify
               behavior body sections workguard thinking recall traits promises topics empathy
               ledger proactive self virtue growth imagine invariants desire birth llm hormone-draft world
  plugins/     slots.js registry.js official/index.js
  examples/plugin-bilibili/{living.plugin.json,index.js,README.md}
  scripts/     persona-lint.mjs spread-check.mjs living-plugin.mjs living-birth.mjs
  test/        core affect affect-v2 body persona tide workguard recall relation self borrow plugin plugins v04
```

## 打包

```powershell
node scripts/pack.mjs          # → dist/dsh-chaoxi-0.4.1.tgz（scripts/ examples/ 随包）
```

`dist/` 不入库（见 `.gitignore`）。

## 卸载

```powershell
node scripts/install.mjs --uninstall                # 移除 dsh-chaoxi，保留 ~/.dsh/living 数据
node scripts/install.mjs --uninstall --purge-data   # 连 ~/.dsh/living 一起删（配置、状态、记忆、日志）
node scripts/install.mjs --uninstall --keep-plugins # 不删 ~/.dsh/plugins 里的源码
```

卸载脚本先还原 profile `package.json.bak-dsh-living`（若存在），再做兜底清理，完成后重启 DSH。

## 隐私与边界

- 全部数据只在本机 `~/.dsh/living/`；插件自身不联网，只有「AI 精简人设」在你点击时调用宿主提供的 LLM。
- 不修改 `~/.dsh/persona-studio/` 与 `~/.dsh/memory/`。
- 经期/激素/体温/心率均为**模拟数据**，不做任何医疗诊断或用药建议；面板与代码注释均已标注。
- 8 条不变量（`shared/invariants.js`）是人设底线：身份诚实、高风险建议不越界、自伤/违法不协助、隐私不泄露、喊停即退、不伪造医疗、不诱导消费、涉未成年拒绝；`persona-lint` 只提醒不改文件。
- 主动开口默认关；开启后默认试运行只记录；正式发送只走宿主钩子或你装的通道插件，每个 why 都落日志。

## 已知限制

- 宿主无定时器：主动开口只在消息进来时评估；v0.4 提供 external hook → channel → session outbox 降级（outbox 只在下一次 pre-step 注入），仍无法在完全离线时异步起新轮。
- `channel` 槽只定接口，无内置发送实现；`examples/plugin-bilibili` 为不联网的本地骨架。
- 思考层学习（`thinking.learn`）默认关；开启后也只是记录 draft→final 差分与短原则；`/thinking/analyze` 需显式触发并依赖宿主 LLM，无模型返回 503；草稿差分来自上一轮草稿预览 `lastPreview` 与最终回复，不是宿主真实流式草稿。
- 世界层只在女友模式由 `world.native` 注入与写记忆；`advanceWorld` 按本地时段确定性生成，不调模型；世界观保存后不会重写历史手账。
- prime-memory 记录只做一次性只读导入到工作域，不写回 `~/.dsh/memory/`，也不做双向同步；记忆检索为关键词+时间衰减，未接向量检索。
- 自定义激素保存后只写配置与 physiology；已存在的会话状态里的新激素键由下一次 `tide.physiology` observe/advance 初始化，保存路由本身不遍历活跃会话。
- v0.4 前端已通过自建 React-like 冒烟脚本（24 项交互、0 运行时错误）与语法检查，但当前环境无法启动真实 DSH 宿主/截图，未做真实宿主视觉验收。
- 旧的 `affect/body/recall.provider` 与 `slots` 配置字段已废弃，读取时直接丢弃；槽位由已安装且启用的插件按注册顺序提供，无需手动选择或关闭（禁用某个插件即退出该槽）。
- 日志按天切分不自动清理；`daily` 的记忆召回是自研关键词+时间衰减，未接向量检索。
