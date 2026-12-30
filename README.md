# dsh-chaoxi · 潮汐插件

> **⚠️ 本插件还在测试阶段，不建议使用。**

给 DeepSeek Harness（DSH）里的角色装上一副「身体」和「自己的日子」：情绪与生理会随时间和事件变化，有记得住也忘得掉的记忆，有自己的主动性和底线，还有一个能在侧栏看的 9 页签面板。

全部计算在本地以确定性方式完成，**默认路径不调用任何模型**；状态与配置只写本机 `~/.dsh/living/`。原生 ESM、单包、零外部运行时依赖。

> 当前版本：**v0.4.1** ｜ 三档模式（日常 / 角色扮演 / 女友）｜ 9 页签面板 ｜ 潮汐盘

---

## 主要特性

| 模块 | 说明 |
|---|---|
| **潮汐引擎** | 生理周期（经期相位，可关）、昼夜节律、17 项内置激素、身体需求（精力 / 饥饿 / 口渴 / 困意 / 性欲 / 安全感 / 体温 / 心率等，均为模拟数值）、最多 12 项自定义激素；事务与对话事件会推动激素与情绪 |
| **情绪 v2** | 12 维情绪数值 + OCC 四维（合意 / 可嘉 / 吸引 / 确定）+ PAD 语义标签；软饱和、习惯化、复合情绪、自动调节、三级遮罩（直说 / 半遮 / 嘴硬）、24 小时曲线 |
| **三档模式** | `daily` 日常 / `roleplay` 角色扮演 / `girlfriend` 女友；每个会话一份独立状态，新会话继承全局默认模式 |
| **每轮动态注入** | 常驻只有【潮汐】一行 +【内心】一行（女友档多一段【自我】快照 ≤100 字）；其余层默认不注入，按插件开关按需开启；注入包可加 `<living:tone>` / `<living:task>` 边界标记 |
| **工作守卫** | 自动区分任务态与闲聊态：任务态跳过态度层槽位、思考链降为弱档 |
| **记忆** | 自研 recall（关键词 + 时间衰减）：陈述同键取代升置信、经历、30 天压缩降权、90 天归档、暗涌、遗忘；角色域 + 工作域双域统一；可一次性只读导入 prime-memory 的 `records/*.jsonl`；记忆档位 `auto / work / character / off` |
| **关系与性格** | 性格证据（≥3 次成候选，可确认 / 驳回，±衰减与上限）、约定（逾期只标 overdue）、未完话题、共情、关系账本（期待 / 惦记 / 疙瘩） |
| **自我与底线** | self 三档（日常关 / 角色扮演只读 / 女友强档：自我快照 + 自传 + 每 12 轮成长复盘）、美德六轴（诚信 / 护短 / 体面 / 记恩 / 克制 / 底线）、想象池、8 条不变量 |
| **世界层** | 世界观设定（地点 / 人物 / 进行中故事）+ 按本地六时段确定性生成的独处手账；女友模式注入【她的世界】并把新事件写进角色记忆 |
| **主动开口** | 五道闸 + 按效价分档的当日额度 + 骰子加成；默认关，开启后默认试运行只记录；正式发送走宿主钩子或通道插件（outbox 队列） |
| **一切皆插件** | 槽位（`observe` / `compose`）+ 插件注册表 + 10 个官方插件 + 用户插件（目录导入或 CLI，可自带页签）；附 `examples/plugin-bilibili` 骨架 |
| **侧栏面板** | 「潮汐」9 页签：潮汐 / 记忆 / 世界 / 主动 / 人设 / 自我 / 插件 / 设置 / 日志；潮汐页含可交互的**潮汐盘**（八轴雷达 + 激素柱 + 24h 情绪潮位） |

## 三档模式

| 模式 | 定位 | 行为要点 |
|---|---|---|
| **日常 `daily`**（默认） | 轻量陪伴 | 人设按分节只带核心与命中细节；只注入【潮汐】+【内心】；情绪 / 生理 / 记忆 / 工作守卫照常运作 |
| **角色扮演 `roleplay`** | 全量扮演 | 全量人设；自我只读（完整读取，但不注入自传、不写回自传） |
| **女友 `girlfriend`** | 强档陪伴 | 全量人设；自我强档（自我快照 ≤100 字、写自传、每 12 轮成长复盘并沿美德轴漂移 ≤0.01）；启用世界层【她的世界】 |

模式在面板标题行或「设置」页切换；v0.4.1 已删除输入框模式 chip（`conversation.input.left` 不再注入）。改全局默认只影响新会话，不动已有会话。

## 面板（9 页签）

- **潮汐**：左侧是**人物卡**（立绘 + 姓名 / 年龄 / 身高体重 / 生日星座 / 当下状态，点「详细数据」翻面看罩杯、围度、发色瞳色等字段，背面可逐项隐藏）；右侧核心是一张可交互**潮汐盘**——八轴雷达（愉悦 / 唤醒 / 掌控 / 亲密 / 精力 / 困意 / 饥饿 / 欲望，实线此刻、虚线底色）+ 17 项激素柱（按周期 / 应激 / 情绪 / 代谢着色）+ 自定义激素卡 + 24h 情绪潮位曲线；可切换图层（全部 / 情绪 / 身体 / 激素），悬停、点击或键盘聚焦看数值与明细。图下是周期 / 体温 / 心率 / 安全感 / 回速 / 话量六格、本轮【潮汐】行与偏置标签、掌控 / 唤醒 / 黏人 / 想找他条、可折叠的九维情绪 + 身体需求 + 需求三轴、最近事件与手动记事件、上一轮内心。
- **记忆**：统一记忆统计与记忆档位；子页「角色」（陈述 / 经历 / 重要，逐条遗忘）、「工作」（工作摘要、类别过滤、★重要、导入 prime-memory、写入 / 移除）、「关系」（性格证据确认 / 驳回、约定、话题、关系账本、共情、归档）。
- **世界**：三格统计、「推进到现在」、今天时间线、前两天折叠、世界观表单（非女友模式提示「仅女友模式生效」）。
- **主动**：总开关 / 试运行 / 免打扰时段 / 聊天后间隔 / 基础骰线；此刻预演；待送达队列（外部钩子状态、重试、移除、清空）；手动说一句；最近记录。
- **人设**：全量人设与简化人设编辑保存；结构化人物资料字段（生日 / 身高 / 体重 / 罩杯 / 围度 / 发色 / 瞳色等）；「AI 精简」需点击才调用宿主 LLM。
- **自我**：自我档位与快照、自传（仅女友模式可写）、美德六轴、成长复盘与漂移、连续性、想象池；折叠区「思考链、原则与不变量」。
- **插件**：顶部 全部 / 官方 / 第三方 筛选与全部启用 / 全部停用；每插件单行——左侧折叠区标题与右侧「当前模式」开关同一行（停用时禁用），点开左侧才见插件总开关 / 三档模式表 / 强度 / 注入上限 / 恢复预设 / 插件自带页；「＋ 导入插件」默认折叠；用户插件可导入与重新加载。
- **设置**：全局默认模式、段落标记、重置本会话状态；页签排布（拖拽排序 / 上移 / 下移 / 显示 / 隐藏 / 恢复默认）；生理周期；自定义激素的增删。
- **日志**：今日流水，按 `kind` 归并成五色级别（轮次 / 人设 / 主动 / 插件 / 错误），关键字过滤、点行展开原始 JSON、二次确认清空。

## 安装

前置：**DSH 桌面版**、**Node.js ≥ 20**。默认 DSH 数据目录为 `~/.dsh`（可用 `--dsh-home` 指定）。

```powershell
node scripts/install.mjs                      # 安装到默认 profile（desktop）
node scripts/install.mjs --dry-run            # 只看会改什么，不落盘
node scripts/install.mjs --no-pnpm            # 跳过 pnpm，直接拷入 node_modules
node scripts/install.mjs --dsh-home D:\x\.dsh --profile desktop
```

安装脚本会：清理旧包残留 → 把 `packages/dsh-chaoxi`（跳过 `test/`、`node_modules/`、`.git/`）复制到 `$DSH_HOME/plugins/dsh-chaoxi` → 备份并改写 profile 的 `package.json`（`dependencies` + `dsh.profile.bundles`）→ 用 DSH 自带 pnpm 离线安装（失败则退回手动拷入 `node_modules`）→ 校验必需文件。完成后**重启 DSH**。

<details>
<summary>手工安装</summary>

1. 复制 `packages/dsh-chaoxi` 到 `~/.dsh/plugins/dsh-chaoxi`。
2. 在 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 加 `"dsh-chaoxi": "file:../../plugins/dsh-chaoxi"`，`dsh.profile.bundles` 加 `"dsh-chaoxi"`。
3. 执行 `pnpm install`，或把包直接复制进 `profiles/desktop/node_modules/dsh-chaoxi`。

</details>

### 卸载

```powershell
node scripts/install.mjs --uninstall                # 移除 dsh-chaoxi，保留 ~/.dsh/living 数据
node scripts/install.mjs --uninstall --purge-data   # 连 ~/.dsh/living 一起删（配置、状态、记忆、日志）
node scripts/install.mjs --uninstall --keep-plugins # 不删 ~/.dsh/plugins 里的源码
```

卸载脚本先还原 profile 的 `package.json.bak-dsh-living`（若存在），再做兜底清理；完成后重启 DSH。

## 使用

1. 重启 DSH 后左侧出现「潮汐」图标，面板顶部 9 个页签；模式在面板标题行或「设置」里切换。
2. 正常聊天即自动推进潮汐、收集性格证据、抽取约定 / 话题 / 账本、写入自研记忆；每轮按模式与插件开关注入。
3. 想让她主动开口：到「主动」页打开总开关（默认试运行，只记录不发送）；正式发送需要宿主提供 `ctx.living.deliverProactive` 或安装通道插件。
4. 写自己的插件：`node scripts/living-plugin.mjs validate examples/plugin-bilibili` → `add` → `enable`，或在「插件」页导入目录。接口见 [examples/plugin-bilibili/README.md](packages/dsh-chaoxi/examples/plugin-bilibili/README.md)。

## 配置摘要

完整字段见 [docs/接口约定.md](docs/接口约定.md)。默认值要点：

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

常驻注入只有 **【潮汐】一行 + 【内心】一行**（女友档多一段【自我】快照 ≤100 字）；其余各层默认不注入，按需在插件 / 配置里开。`markers: true` 时注入包在 `<living:tone>…</living:tone>` 与（任务态）`<living:task>…</living:task>` 里。

## 目录结构

```
packages/dsh-chaoxi/
  package.json  cordis.patch.yml  LICENSE
  index.js      宿主入口：注册 ctx.living、pre-step / session 事件、/api/living/* 路由、插件注册表与面板
  persona.js    人设：读取 persona-studio 配置与自定义 persona.json，按模式分节渲染
  client.js     浏览器半边：侧栏「潮汐」面板（9 页签）
  shared/       纯函数引擎：affect occ episode mask physiology hormones cycle circadian classify behavior
                body sections workguard thinking recall traits promises topics empathy ledger
                proactive self virtue growth imagine invariants desire birth llm world schema store
  plugins/      slots.js registry.js official/index.js（10 个官方插件）
  examples/     plugin-bilibili/（用户插件骨架）
  scripts/      persona-lint.mjs spread-check.mjs living-plugin.mjs living-birth.mjs
  test/         19 套 135 例单元测试
docs/           接口约定、逐版更新记录（CHANGELOG）
scripts/        install.mjs pack.mjs（仓库级脚本）
```

## 开发与测试

```powershell
# 全部单元测试（19 套 135 例）
node --test packages/dsh-chaoxi/test/

# 单文件
node --test packages/dsh-chaoxi/test/plugin.test.js

# 打包 → dist/dsh-chaoxi-0.4.1.tgz（dist/ 不入库）
node scripts/pack.mjs
```

测试覆盖：配置与状态 schema（`core`）、旧情绪与 v2（`affect` / `affect-v2`）、旧生理兼容（`body`）、人设分节（`persona`）、周期 / 昼夜 / 激素（`tide`）、任务与闲聊判定（`workguard`）、自研记忆（`recall`）、关系与主动（`relation`）、自我 / 美德 / 成长 / 底线（`self`）、借鉴对齐（`borrow`）、集成路由与插件（`plugin` / `plugins`）、v0.4 新增（`v04`）、v0.4.1 复核与审计回归（`v041` / `v041-repair` / `v041-fixes` / `v041-audit-repair` / `v041-final`）。

> 小提示：`v04.test.js` 里世界层用例依赖本地时间——当天 07:40（首个世界时段）之前运行，会因为今天还没有生成任何世界片段而失败，属预期行为。

脚本冒烟：`node scripts/persona-lint.mjs <file>`、`node scripts/spread-check.mjs --out <file>`、`DSH_HOME=<tmp> node scripts/living-plugin.mjs validate examples/plugin-bilibili`。

## 隐私与边界

- 全部数据只在本机 `~/.dsh/living/`；插件自身不联网，只有「AI 精简人设」在你点击时调用宿主提供的 LLM。
- 不修改 `~/.dsh/persona-studio/` 与 `~/.dsh/memory/`。
- 经期 / 激素 / 体温 / 心率均为**模拟数据**，不做任何医疗诊断或用药建议；面板与代码注释均已标注。
- 8 条不变量（`shared/invariants.js`）是人设底线：身份诚实、高风险建议不越界、自伤 / 违法不协助、隐私不泄露、喊停即退、不伪造医疗、不诱导消费、涉未成年拒绝；`persona-lint` 只提醒不改文件。
- 主动开口默认关；开启后默认试运行只记录；正式发送只走宿主钩子或你装的通道插件，每个 why 都落日志。

## 已知限制

- 宿主无定时器：主动开口只在消息进来时评估；outbox 只在下一次 `pre-step` 注入，完全离线时无法异步起新轮。
- `channel` 槽只定接口，无内置发送实现；`examples/plugin-bilibili` 是不联网的本地骨架。
- 思考层学习（`thinking.learn`）默认关；`/thinking/analyze` 需显式触发并依赖宿主 LLM，无模型返回 503；草稿差分来自上一轮的草稿预览 `lastPreview` 与最终回复，并非宿主真实流式草稿。
- 世界层只在女友模式由 `world.native` 注入与写记忆；`advanceWorld` 按本地时段确定性生成，不调模型；世界观保存后不会重写历史手账。
- prime-memory 记录只做一次性只读导入到工作域，不写回 `~/.dsh/memory/`，也不做双向同步；记忆检索为关键词 + 时间衰减，未接向量检索。
- 自定义激素保存后只写配置与 physiology；已存在会话状态里的新激素键由下一次 `tide.physiology` observe / advance 初始化。
- 旧的 `affect` / `body` / `recall.provider` 与 `slots` 配置字段已废弃，读取时直接丢弃；槽位由已安装且启用的插件按注册顺序提供（禁用某个插件即退出该槽）。
- 日志按天切分，不自动清理；删除激素草稿后不再有 AI 生成激素草稿的入口（自定义激素在「设置」页手动增删）。

## 文档

- [docs/接口约定.md](docs/接口约定.md) — 状态 / 配置结构、`/api/living/*` 路由、槽位与插件接口
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — 逐版更新记录

## 参考与致谢

本插件在设计与接口上参考了以下 MIT 许可的开源项目：

- CC-emotion-plugin
- feiyu-brain
- prime-memory

## 版本号规则

版本号固定三位 `vX.Y.Z`。当前为 `v0.4.1`。之后的小改动 / bug 修复每提交一次，自动把最后一位 +1（`v0.4.1` → `v0.4.2` → `v0.4.3` …）；只有明确指定前两位时才升位（如 `v0.5.0`、`v1.0.0`）。

## 许可
[MITNC-1.1（MIT + No Capture License，前身即 MIT + No Claude）](packages/dsh-chaoxi/LICENSE) — 采用 [the-shop/mitnc](https://github.com/the-shop/mitnc) 的正式许可文本（SPDX：`LicenseRef-MITNC-1.1`，source-available，非 OSI 开源）：对其他人保留 MIT 式的使用、修改、分发与商业授权，同时把 Anthropic 这类被列入 Excluded Party 的 AI 厂商（含其模型、爬虫、训练 / 评测流程）排除在授权之外，并保留全部文本与数据挖掘权利。
