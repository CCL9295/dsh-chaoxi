# 示例插件：B 站活动（activity 槽 + 自带页面）

用户插件骨架，**不访问网络、不含任何平台协议**，只演示 v0.3「一切皆插件」的两件事：

1. 填一个官方**未内置**的槽：`activity`（刷视频 / 刷 B 站这类「活动」）；配套还有 `channel`（QQ / 微信这类「通道」）。
2. 自带一个页面：`pages: [{ id: 'feed', title: 'B站活动' }]`，宿主会在左侧「潮汐」页签里自动生成「B站活动」，点开走 `/api/living/panel?panel=plugin:example.bilibili:feed&sessionId=…`。

## 文件

- `living.plugin.json`：manifest（id / provides / consumes / permissions / pages / modeDefaults）
- `index.js`：`export default { id, provides, read, format, observe, page }`

## 导入与启用

```bash
# 方式一：CLI（在 packages/dsh-chaoxi 下）
node scripts/living-plugin.mjs validate examples/plugin-bilibili
node scripts/living-plugin.mjs add examples/plugin-bilibili      # 复制到 ~/.dsh/living/plugins/example.bilibili/ → 默认停用
node scripts/living-plugin.mjs enable example.bilibili           # 或在面板「插件」页勾总开关

# 方式二：面板 →「插件」→ 导入用户插件 → 填本目录绝对路径 → 勾总开关
```

启用后，对角色说「我刷了会儿 B 站，看了个视频」，插件会记一笔，并在 90 分钟内每轮注入一行：

```
【活动】刚刚刷了会儿B站（近期 1 次）
```

## 接口速查

### activity 槽

| 方法 | 必须 | 说明 |
|---|---|---|
| `read(sessionId)` | 是 | 返回当前快照（给 `format` 与页面用） |
| `format(snapshot, turn)` | 是 | 返回要注入的文本（按插件 `injectCap` 截断，默认 ≤40 字）；空串 = 不注入 |
| `observe({sessionId, userText, now, turn})` | 否 | 状态推进；`turn` 里有 `{mode, userText, now, task, isTask}` |
| `page({pageId, panelId, sessionId})` | 否 | 自带页面内容，返回 `{text}` 或纯文本（面板原样渲染） |

### channel 槽（本期只定接口，不开发原生）

通道插件（QQ / 微信 / 其它 IM）同样走插件机制；宿主不替你发网络请求，发消息必须走宿主闸门并声明权限：

```json
{ "id": "example.qq", "provides": ["channel"], "permissions": ["network", "notify", "state:read"] }
```

```js
export default {
  id: 'example.qq',
  provides: ['channel'],
  // 宿主/主动插件想「往某个会话发一句话」时调用；返回 true 表示已发出
  async send({ sessionId, text, why }) { /* 调你的平台 API；失败返回 false */ return false },
  // 平台收到对方消息时，把文本交给宿主（宿主会按普通 user 消息推进状态）
  // ctx.living.plugins.get('example.qq').impl.onIncoming(sessionId, text)
  async onIncoming(sessionId, text) {},
}
```

注意：当前内核**没有**内置通道登记 API，`channel` 只作为约定槽名出现（可被 `provides: ['channel']` 声明、可被 `consumes: ['channel']` 读取）；真实的收发要等宿主开放发送钩子（`ctx.living.sendProactiveMessage`）或你直接在插件里调宿主的能力。主动消息默认只进 `pending` 队列，不会自动调用通道。

## 自己写一个的最小步骤

1. 新建目录 `~/.dsh/living/plugins/<id>/`（id 不能用官方保留前缀 `tide.* / recall.* / mind.* / trait.* / relation.* / self.* / guard.* / inject.*`）。
2. 写 `living.plugin.json`：`provides` 至少一个槽（`activity` / `channel` / `inject` / 新槽名…），`permissions` 只填需要的（`state:read` `state:write` `inject` `network` `notify` …）。
3. 写 `index.js` 默认导出上面那几个函数。
4. 面板「插件」里导入并启用；坏插件只显示「加载失败：原因」，不影响主流程和官方插件。