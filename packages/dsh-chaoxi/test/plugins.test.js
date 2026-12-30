/**
 * dsh-chaoxi v0.3 · 插件骨架单测（node --test）
 * 覆盖：三档模式、官方插件默认启用、每插件每模式覆盖互不串、启用/禁用生效、
 *       用户插件导入（默认停用）→ 启用 → 槽位绑定的完整链、坏插件错误隔离、面板排布。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'

function makeCtx() {
  const routes = []
  const handlers = {}
  const applied = []
  const ctx = {
    systemPrompt: { context(def) { ctx._context = def; return { dispose() {} } } },
    webServer: { register(desc) { routes.push(desc); return () => {} } },
    on(event, fn) { (handlers[event] ||= []).push(fn) },
    provide(key, val) { if (key === 'living') ctx.living = val; return () => {} },
    effect(fn) { applied.push(fn) },
  }
  return { ctx, routes, handlers }
}

async function callApi(api, method, url, body) {
  const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)])
  req.method = method
  req.url = url
  let status = 0
  let text = ''
  const res = {
    set statusCode(v) { status = v }, get statusCode() { return status },
    setHeader() {}, end(chunk) { text += chunk ?? '' },
  }
  await api.handler(req, res)
  return { status, body: text ? JSON.parse(text) : null }
}

async function withHome(fn) {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-plugins-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try { return await fn(home) } finally {
    if (prev === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = prev
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 })
  }
}

const MODES = ['daily', 'roleplay', 'girlfriend']

function writeDemoPlugin(dir) {
  const root = path.join(dir, 'src-demo')
  return (async () => {
    await fsp.mkdir(root, { recursive: true })
    await fsp.writeFile(path.join(root, 'living.plugin.json'), JSON.stringify({
      id: 'demo.affect', name: '演示情绪', version: '1.0.0',
      description: '用户自写的测试插件', provides: ['affect'], permissions: ['state:read', 'inject'],
    }))
    await fsp.writeFile(path.join(root, 'index.js'), [
      'export default {',
      '  async read() { return 1 },',
      '  format() { return "【demo.affect】来自用户插件的情绪" },',
      '  async observe() {},',
      '}',
    ].join('\n'))
    return root
  })()
}

test('v0.3：三档模式 + 官方插件默认在册', async () => {
  await withHome(async () => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    assert.equal(ctx.living.config.defaultMode, 'daily')
    assert.deepEqual(ctx.living.modes, MODES)
    const p = await callApi(api, 'GET', '/api/living/plugins')
    assert.equal(p.status, 200)
    const ids = p.body.plugins.map((x) => x.id)
    for (const id of ['tide.physiology', 'tide.hormones', 'inject.thinking-chain', 'guard.workguard', 'recall.builtin', 'trait.evidence', 'relation.ledger', 'mind.empathy', 'mind.proactive', 'self.autobiography']) {
      assert.ok(ids.includes(id), '官方插件在册：' + id)
    }
    // 旧 v0.2 官方插件 tide.affect / tide.body 已删除，不再出现在插件列表
    assert.ok(!ids.includes('tide.affect'), '旧情绪插件已删除')
    assert.ok(!ids.includes('tide.body'), '旧生理插件已删除')
    const tide = p.body.plugins.find((x) => x.id === 'tide.physiology')
    assert.equal(tide.official, true)
    assert.equal(tide.installed, true)
    assert.equal(tide.modes.daily.enabled, true)
    assert.equal(tide.modes.daily.intensity, 0.5)
    assert.ok(tide.modes.roleplay.intensity > tide.modes.daily.intensity, '三档预设互不相同')
    assert.ok(tide.modes.girlfriend.injectCap > tide.modes.daily.injectCap)
    // 日常专属：workGuard 只在日常开
    const guard = p.body.plugins.find((x) => x.id === 'guard.workguard')
    assert.equal(guard.modes.daily.enabled, true)
    assert.equal(guard.modes.roleplay.enabled, false)
    assert.equal(guard.modes.girlfriend.enabled, false)
    // 自我：日常关、角色扮演只读、女友强档
    const self = p.body.plugins.find((x) => x.id === 'self.autobiography')
    assert.equal(self.modes.daily.enabled, false)
    assert.equal(self.modes.roleplay.enabled, true)
    assert.equal(self.modes.roleplay.injectCap, 0)
    assert.ok(self.modes.girlfriend.injectCap > 0)
  })
})

test('v0.3：每插件每模式覆盖互不串 + enabled=false 不注入', async () => {
  await withHome(async () => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    // 先给会话制造一个强状态，潮汐行才有内容
    await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 's-1', type: '亲近', intensity: 5 })

    const r = await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', mode: 'daily', enabled: false })
    assert.equal(r.body.ok, true)
    let turn = await ctx.living.composeTurn('s-1', '你好')
    assert.equal(turn.text.includes('【内心】'), false, 'daily 被关 → 不注入')
    assert.ok(turn.text.includes('【潮汐】'), '别的插件不受影响')
    turn = await ctx.living.composeTurn('s-1', '你好', 'roleplay')
    assert.ok(turn.text.includes('【内心】'), '只关 daily，不动 roleplay')

    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', mode: 'daily', enabled: true, injectCap: 12 })
    turn = await ctx.living.composeTurn('s-1', '你好')
    assert.equal(ctx.living.pluginModeState('inject.thinking-chain', 'daily').injectCap, 12)
    assert.ok(turn.text.includes('【内心】'))
    const part = turn.channels.tone.split('\n').find((x) => x.startsWith('【内心】')) || ''
    assert.equal(Array.from(part).length, 12, 'injectCap 生效，注入被裁短')

    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', installed: false })
    turn = await ctx.living.composeTurn('s-1', '你好')
    assert.equal(turn.text.includes('【内心】'), false, '整插件停用')
    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', reset: true })
    assert.ok((await ctx.living.composeTurn('s-1', '你好')).text.includes('【内心】'), 'reset 回到预设')
  })
})

test('v0.3：用户插件导入（默认停用）→ 启用 → 自动接管槽位注入', async () => {
  await withHome(async (home) => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    const src = await writeDemoPlugin(home)
    const imp = await callApi(api, 'POST', '/api/living/plugins/import', { path: src })
    assert.equal(imp.status, 200)
    const rec = imp.body.plugins.find((p) => p.id === 'demo.affect')
    assert.ok(rec, '导入后出现在列表')
    assert.equal(rec.installed, false, '导入后默认停用')
    assert.equal(rec.official, false)

    let text = (await ctx.living.composeTurn('s-2', '你好')).text
    assert.equal(text.includes('demo.affect'), false, '还没启用 → 不注入')
    assert.equal(text.includes('【情绪】'), false, '官方旧情绪插件默认关')

    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'demo.affect', installed: true })
    text = (await ctx.living.composeTurn('s-2', '你好')).text
    assert.ok(text.includes('【demo.affect】'), '启用后自动成为 affect 槽第一个已启用提供者')
    assert.equal(ctx.living.bindingFor('affect'), 'demo.affect')
  })
})

test('v0.3：动态插件 API（register / registerSlot / registerPage / plugin/<id>/* 路由 / store）', async () => {
  await withHome(async () => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]

    // 重复 id 拒绝
    ctx.living.plugins.register({ id: 'ext.dup', provides: ['weather'] })
    assert.throws(() => ctx.living.plugins.register({ id: 'ext.dup', provides: ['weather'] }), /已存在/)
    assert.throws(() => ctx.living.plugins.register({ id: 'tide.override', provides: ['weather'] }), /保留前缀/)
    ctx.living.plugins.unregister('ext.dup')

    // 自定义槽位 + 动态插件：提供者/路由/页面/私有存储
    ctx.living.registerSlot('weather', { label: '天气' })
    const calls = []
    const dispose = ctx.living.plugins.register({
      id: 'ext.weather', name: '天气插件', version: '1.0.0', provides: ['weather'],
      read: async () => ({ text: '晴' }),
      format: () => '【天气】晴',
      route({ method, path, body, sessionId, host }) {
        calls.push(`${method} ${path}`)
        return { ok: true, echo: body?.q || '', sessionId, storeFile: host.pluginDataFile('ext.weather', sessionId || 's-x') }
      },
      page() { return '天气页内容' },
    })
    assert.equal(ctx.living.slots.get('weather')?.pluginId, 'ext.weather')
    const pg = ctx.living.registerPage('ext.weather', { id: 'main', title: '天气', render: () => '动态页' })
    assert.equal(pg.id, 'main')
    assert.ok((await callApi(api, 'GET', '/api/living/plugins')).body.plugins.some((p) => p.id === 'ext.weather' && p.pages.some((x) => x.id === 'main')))
    const panel = await callApi(api, 'GET', '/api/living/panel?panel=plugin:ext.weather:main')
    assert.equal(panel.body.text, '动态页')

    const r = await callApi(api, 'POST', '/api/living/plugin/ext.weather/forecast?sessionId=s-9', { q: '泰州' })
    assert.equal(r.status, 200)
    assert.equal(r.body.ok, true)
    assert.equal(r.body.echo, '泰州')
    assert.equal(r.body.sessionId, 's-9')
    assert.ok(calls[0].startsWith('POST forecast'))
    assert.equal((await callApi(api, 'GET', '/api/living/plugin/no.such/a')).status, 404)

    // 插件私有存储
    assert.equal(await ctx.living.store.write('ext.weather', 's-9', { seen: 1 }), true)
    assert.deepEqual(await ctx.living.store.read('ext.weather', 's-9'), { seen: 1 })

    // 注销后槽位清空、路由 404
    assert.equal(dispose(), true)
    assert.equal(ctx.living.slots.get('weather'), null)
    assert.equal((await callApi(api, 'POST', '/api/living/plugin/ext.weather/forecast', {})).status, 404)
  })
})

test('v0.3：physiology.json 独立持久化（重载后周期配置仍在）', async () => {
  await withHome(async (home) => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    const r = await callApi(api, 'POST', '/api/living/physio/cycle', { lastStart: '2026-12-01', length: 30, period: 6 })
    assert.equal(r.body.ok, true)
    const raw = JSON.parse(await fsp.readFile(path.join(home, 'living', 'physiology.json'), 'utf8'))
    assert.equal(raw.cycle.lastStart, '2026-12-01')
    assert.equal(raw.cycle.lengthDays, 30)
    assert.equal(raw.cycle.periodDays, 6)
    // 新上下文重新 apply：从 physiology.json 读回周期
    const second = makeCtx()
    apply(second.ctx, {})
    assert.equal(second.ctx.living.config.physio.cycle.lastStart, '2026-12-01')
    assert.equal(second.ctx.living.config.physio.cycle.lengthDays, 30)
    assert.equal(second.ctx.living.config.physio.cycle.periodDays, 6)
  })
})

test('v0.3：坏插件被隔离并显示原因，其余插件不受影响；面板排布可改可恢复', async () => {
  await withHome(async () => {
    const { ctx, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    const plugDir = path.join(ctx.living.paths.root, 'plugins', 'broken')
    await fsp.mkdir(plugDir, { recursive: true })
    await fsp.writeFile(path.join(plugDir, 'living.plugin.json'), '{ not json')
    const r = await callApi(api, 'POST', '/api/living/plugins/reload')
    const bad = r.body.plugins.find((p) => p.status === 'error')
    assert.ok(bad && bad.error, '坏插件进列表并带 error')
    assert.ok((await ctx.living.composeTurn('s-3', '你好')).text.includes('【内心】'), '官方插件还活着')

    const p0 = await callApi(api, 'GET', '/api/living/panels')
    assert.ok(p0.body.panels.some((x) => x.id === 'plugins'))
    await callApi(api, 'POST', '/api/living/panels/layout', { hidden: ['memory'] })
    const p1 = await callApi(api, 'GET', '/api/living/panels')
    assert.equal(p1.body.panels.find((x) => x.id === 'memory').visible, false)
    await callApi(api, 'POST', '/api/living/panels/layout', { hidden: [], order: ['plugins', 'tide'] })
    const p2 = await callApi(api, 'GET', '/api/living/panels')
    assert.equal(p2.body.panels[0].id, 'plugins', 'order 生效')
  })
})
