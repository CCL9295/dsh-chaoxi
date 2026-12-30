/**
 * v0.4.1 第二轮复核修复回归：行为级接口测试（P1-1/P1-3/P2-2/P2-3/P2-4/P2-5/P2-6/P2-7/P3-2/P3-4 后端）。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import { normalizeProfile, isValidBirthday, ageFromBirthday, zodiacFromBirthday } from '../persona.js'
import { officialPluginDefs } from '../plugins/official/index.js'

function makeCtx() {
  const routes = []
  const ctx = {
    systemPrompt: { context() { return { dispose() {} } } },
    webServer: { register(desc) { routes.push(desc); return () => {} } },
    on() {},
    provide(key, val) { if (key === 'living') ctx.living = val; return () => {} },
    tools: { register() { return () => {} } },
    effect() {},
  }
  return { ctx, routes }
}

async function callApi(api, method, url, body) {
  const req = Readable.from(body === undefined ? [] : [typeof body === 'string' ? body : JSON.stringify(body)])
  req.method = method
  req.url = url
  let status = 0
  let text = ''
  const res = {
    set statusCode(v) { status = v },
    get statusCode() { return status },
    setHeader() {},
    end(chunk) { text += chunk ?? '' },
  }
  await api.handler(req, res)
  return { status, body: text ? JSON.parse(text) : null }
}

async function withHome(fn) {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-v041-audit-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { ctx, routes } = makeCtx()
    await apply(ctx)
    return await fn({ home, ctx, api: routes[0], livingDir: path.join(home, 'living') })
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
    await new Promise((resolve) => setTimeout(resolve, 30))
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 }).catch(() => {})
  }
}

test('复核 P1-1：/memory/correct 强制新 claim、旧条退场，支持 episode 原地替换与 work scope', () => withHome(async ({ api }) => {
  const sid = 's-correct'
  const add1 = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, text: '我喜欢红茶' })
  assert.equal(add1.status, 200)
  let mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  const oldClaim = mem.memory.claims.find((c) => c.text === '我喜欢红茶')
  assert.ok(oldClaim && oldClaim.id)

  const fix1 = await callApi(api, 'POST', '/api/living/memory/correct', { sessionId: sid, id: oldClaim.id, text: '我喜欢乌龙茶' })
  assert.equal(fix1.status, 200)
  assert.equal(fix1.body.ok, true)
  assert.ok(fix1.body.claim && fix1.body.claim.id !== oldClaim.id, '纠正 claim 生成新 id')
  assert.equal(fix1.body.claim.source, 'user_said')
  assert.ok(fix1.body.claim.confidence >= 0.9)
  mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  const retired = mem.memory.claims.find((c) => c.id === oldClaim.id)
  assert.equal(retired.supersededBy, fix1.body.claim.id)
  assert.ok(retired.validTo, '旧 claim 写 validTo')
  assert.equal(retired.text, '我喜欢红茶', '旧条原文保留可追溯')
  assert.equal(mem.memory.claims.find((c) => c.id === fix1.body.claim.id).text, '我喜欢乌龙茶')

  const addEp = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, kind: 'episode', text: '今天去了公园' })
  assert.equal(addEp.status, 200)
  mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  const ep = mem.memory.episodes.find((e) => e.text === '今天去了公园')
  assert.ok(ep && ep.id)
  const longText = '改'.repeat(160)
  const fixEp = await callApi(api, 'POST', '/api/living/memory/correct', { sessionId: sid, id: ep.id, text: longText })
  assert.equal(fixEp.status, 200)
  assert.equal(fixEp.body.episode.id, ep.id, 'episode 原地替换保留 id')
  assert.equal([...fixEp.body.episode.text].length, 140, 'episode 按码点截到 140')
  mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  assert.equal(mem.memory.episodes.find((e) => e.id === ep.id).text, fixEp.body.episode.text)

  const addW = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, scope: 'work', text: '决定用 SQLite 缓存', type: 'decision', scene: 'dsh' })
  assert.equal(addW.status, 200)
  mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  const oldW = mem.work.claims.find((c) => c.text === '决定用 SQLite 缓存')
  assert.ok(oldW && oldW.id)
  const fixW = await callApi(api, 'POST', '/api/living/memory/correct', { sessionId: sid, id: oldW.id, scope: 'work', text: '决定改用 JSON 文件缓存' })
  assert.equal(fixW.status, 200)
  assert.equal(fixW.body.scope, 'work')
  assert.ok(fixW.body.claim && fixW.body.claim.id !== oldW.id)
  mem = (await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)).body
  const retiredW = mem.work.claims.find((c) => c.id === oldW.id)
  assert.equal(retiredW.supersededBy, fixW.body.claim.id)
  assert.equal(retiredW.text, '决定用 SQLite 缓存')
  assert.equal(mem.work.claims.find((c) => c.id === fixW.body.claim.id).text, '决定改用 JSON 文件缓存')

  const miss = await callApi(api, 'POST', '/api/living/memory/correct', { sessionId: sid, id: 'c:none', text: 'x' })
  assert.equal(miss.status, 404)
}))

test('复核 P2-2：/config 嵌套局部更新不重置兄弟字段', () => withHome(async ({ api }) => {
  const before = (await callApi(api, 'GET', '/api/living/config')).body.config
  const r = await callApi(api, 'POST', '/api/living/config', { proactive: { baseProb: 0.42 } })
  assert.equal(r.status, 200)
  const after = (await callApi(api, 'GET', '/api/living/config')).body.config
  assert.equal(after.proactive.baseProb, 0.42)
  for (const k of ['enabled', 'trial', 'quietStart', 'quietEnd', 'idleMin']) {
    assert.deepEqual(after.proactive[k], before.proactive[k], `proactive.${k} 保持`)
  }
  assert.deepEqual(after.memory, before.memory, '其它顶层子对象不受影响')
}))

test('复核 P1-3/P2-3：living 平铺门面、page.render/route 入参、reload 保留运行期插件与槽位、import 单次装载', () => withHome(async ({ ctx, api, livingDir }) => {
  const living = ctx.living
  for (const k of ['readMemory', 'writeMemory', 'readWorkMemory', 'writeWorkMemory', 'getMemoryMode', 'readWorld', 'writeWorld', 'worldTick', 'searchMemoryFor', 'composeTurnWith', 'observeProviders', 'primeTurn', 'log']) {
    assert.equal(typeof living[k], 'function', `living.${k} 应为函数`)
  }
  const back = await living.writeMemory('s-facade', { claims: [{ predicate: 'fact', object: '红线', text: '备忘', confidence: 0.9 }], episodes: [], archive: [] })
  assert.ok(back)
  const reread = await living.readMemory('s-facade')
  assert.ok(reread.claims.some((c) => c.text === '备忘'), 'writeMemory/readMemory 可往返')
  assert.equal(typeof (await living.readWorld()), 'object')
  await living.log('audit-check', { step: 1 }, 's-facade')

  living.registerSlot('weather', { label: '天气' })
  living.plugins.register({
    id: 'ext.facade', name: '门面插件', version: '1.0.0', provides: ['weather'],
    read: async () => ({ text: '晴' }),
    format: () => '【天气】晴',
    route(args) { return { ok: true, hasLiving: typeof args.living?.composeTurnWith, hasCtx: !!args.ctx } },
  })
  living.registerPage('ext.facade', {
    id: 'main', title: '门面页',
    render(args) { return { text: 'ok', pageId: args.pageId, panelId: args.panelId, pluginId: args.pluginId, hasLiving: typeof args.living?.readWorkMemory, hasCtx: !!args.ctx, hasHost: !!args.host } },
  })
  const panel = await callApi(api, 'GET', '/api/living/panel?panel=plugin:ext.facade:main&sessionId=s-p')
  assert.equal(panel.status, 200)
  assert.equal(panel.body.text, 'ok')
  assert.equal(panel.body.pageId, 'main')
  assert.equal(panel.body.panelId, 'plugin:ext.facade:main')
  assert.equal(panel.body.pluginId, 'ext.facade')
  assert.equal(panel.body.hasLiving, 'function')
  assert.equal(panel.body.hasCtx, true)
  assert.equal(panel.body.hasHost, true)
  const route = await callApi(api, 'POST', '/api/living/plugin/ext.facade/ping', {})
  assert.equal(route.status, 200)
  assert.equal(route.body.hasLiving, 'function')
  assert.equal(route.body.hasCtx, true)

  const reloaded = await callApi(api, 'POST', '/api/living/plugins/reload', {})
  assert.equal(reloaded.status, 200)
  const ext = reloaded.body.plugins.find((p) => p.id === 'ext.facade')
  assert.ok(ext, 'reload 保留运行期插件')
  assert.ok(ext.pages.some((p) => p.id === 'main'), 'reload 保留运行期插件的额外页面')
  assert.equal(living.slots.get('weather')?.pluginId, 'ext.facade', 'reload 保留自定义槽位与绑定')
  assert.equal((await callApi(api, 'GET', '/api/living/panel?panel=plugin:ext.facade:main')).status, 200)

  const src = path.join(livingDir, 'import-src')
  await fsp.mkdir(src, { recursive: true })
  await fsp.writeFile(path.join(src, 'living.plugin.json'), JSON.stringify({
    id: 'ext.imported', name: '导入插件', version: '1.0.0', provides: ['weather'], entry: './index.js',
  }), 'utf8')
  await fsp.writeFile(path.join(src, 'index.js'), "export default { read: async () => ({ text: 'x' }), format: () => '' }\n", 'utf8')
  const imported = await callApi(api, 'POST', '/api/living/plugins/import', { path: src })
  assert.equal(imported.status, 200, JSON.stringify(imported.body))
  assert.equal(imported.body.id, 'ext.imported')
  const all = (await callApi(api, 'GET', '/api/living/plugins')).body.plugins
  assert.equal(all.filter((p) => p.id === 'ext.imported').length, 1, '导入后只出现一条记录')
  const imp = all.find((p) => p.id === 'ext.imported')
  assert.equal(imp.status, 'loaded')
  assert.equal(imp.installed, false, '新导入插件默认停用')
  assert.ok(all.some((p) => p.id === 'ext.facade'), 'import 不清掉运行期插件')
}))

test('复核 P2-4：立绘 POST 严格 base64/魔数/尺寸校验', () => withHome(async ({ api }) => {
  const cases = [
    ['假 base64 字符', 'data:image/png;base64,@@@@'],
    ['长度非法', 'data:image/png;base64,AAA'],
    ['全零非 PNG', `data:image/png;base64,${Buffer.alloc(32, 0).toString('base64')}`],
    ['声明 PNG 实为 JPEG', 'data:image/png;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/APn+v//Z'],
  ]
  for (const [name, bad] of cases) {
    const r = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: bad })
    assert.equal(r.status, 400, `${name} 应返回 400`)
    assert.equal(r.body.ok, false)
  }
  assert.equal((await callApi(api, 'GET', '/api/living/portrait')).body.dataUrl, '', '非法立绘不落盘')
}))

test('复核 P2-5/P2-7：physio/event、plugins/toggle、plugins/config 严格 400；mode default 清缓存并 emit', () => withHome(async ({ ctx, api }) => {
  for (const bad of [{ intensity: '2' }, { intensity: true }, { intensity: 0 }, { intensity: 6 }, { intensity: 5.5 }]) {
    const r = await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 's-in', type: '被夸', ...bad })
    assert.equal(r.status, 400, `非法 intensity 应 400: ${JSON.stringify(bad)}`)
  }
  assert.equal((await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 's-in', type: '   ' })).status, 400)
  const defOk = await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 's-in', type: '被夸' })
  assert.equal(defOk.status, 200)
  assert.equal(defOk.body.event.intensity, 2, '缺省强度 2')
  const edgeOk = await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 's-in', type: '被夸', intensity: 1 })
  assert.equal(edgeOk.status, 200)

  const pl = (await callApi(api, 'GET', '/api/living/plugins')).body.plugins
  const official = pl.find((p) => p.official)
  assert.ok(official)
  for (const bad of [{ mode: 'x' }, { enabled: 'false' }, { installed: 1 }]) {
    const r = await callApi(api, 'POST', '/api/living/plugins/toggle', { id: official.id, ...bad })
    assert.equal(r.status, 400, `toggle 非法参数应 400: ${JSON.stringify(bad)}`)
  }
  assert.equal((await callApi(api, 'POST', '/api/living/plugins/toggle', { id: official.id, mode: 'x', enabled: true })).status, 400)
  for (const bad of [{ mode: 'x' }, { modes: { x: {} } }, { modes: { daily: { enabled: 'yes' } } }, { mode: 'daily', intensity: 2 }, { mode: 'daily', injectCap: -1 }]) {
    const r = await callApi(api, 'POST', '/api/living/plugins/config', { id: official.id, ...bad })
    assert.equal(r.status, 400, `config 非法参数应 400: ${JSON.stringify(bad)}`)
  }

  const events = []
  ctx.living.on((evt) => { events.push(evt) })
  await ctx.living.composeTurnWith('s-mode', '你好', 'daily')
  const before = (await callApi(api, 'GET', '/api/living/state?sessionId=s-mode')).body
  assert.ok(before.injection, 'compose 后 state 有注入元数据')
  const modeRes = await callApi(api, 'POST', '/api/living/mode', { mode: 'girlfriend', scope: 'default' })
  assert.equal(modeRes.status, 200)
  assert.equal(modeRes.body.defaultMode, 'girlfriend')
  const after = (await callApi(api, 'GET', '/api/living/state?sessionId=s-mode')).body
  assert.equal('injection' in after, false, 'scope:default 清掉 lastInjection')
  assert.ok(events.some((e) => e.kind === 'mode-default' && e.mode === 'girlfriend'), 'scope:default emit mode-default')
}))

test('复核 P2-6：persona-studio enabled:false 被尊重；生日真实日历与未来日期校验', () => withHome(async ({ home, ctx, api }) => {
  const studioDir = path.join(home, 'persona-studio')
  await fsp.mkdir(studioDir, { recursive: true })
  await fsp.writeFile(path.join(studioDir, 'config.json'), JSON.stringify({ enabled: false, text: '【身份】不应被注入的角色' }), 'utf8')
  const p0 = (await callApi(api, 'GET', '/api/living/persona')).body
  assert.equal(p0.found, false, 'enabled:false 的 persona-studio 原文不生效')
  assert.equal(p0.full, '')
  const rendered = await ctx.living.renderPersona('daily')
  assert.equal(rendered.includes('不应被注入'), false, 'renderPersona 不渲染停用来源')
  // 关闭来源期间写入本地人设，再恢复 enabled:true，确认 persona-studio 来源重新接回且字段完整
  await callApi(api, 'POST', '/api/living/persona', { full: '【身份】本地自写角色' })
  const p1 = (await callApi(api, 'GET', '/api/living/persona')).body
  assert.equal(p1.source, 'custom')
  await fsp.writeFile(path.join(studioDir, 'config.json'), JSON.stringify({ enabled: true, text: '【身份】启用后的角色' }), 'utf8')
  await new Promise((r) => setTimeout(r, 340))
  await callApi(api, 'POST', '/api/living/persona', { full: '' })
  const p2 = (await callApi(api, 'GET', '/api/living/persona')).body
  assert.equal(p2.source, 'persona-studio')
  assert.equal(p2.found, true)
  assert.match(p2.full, /启用后的角色/)
  assert.equal(typeof p2.updatedAt, 'string', '响应带 updatedAt')

  assert.equal(isValidBirthday('2023-02-29'), false, '非闰年 2 月 29 日非法')
  assert.equal(isValidBirthday('2024-02-29'), true)
  assert.equal(isValidBirthday('2099-12-31'), false, '未来日期非法')
  assert.equal(isValidBirthday('1899-12-31'), false)
  assert.equal(zodiacFromBirthday('2023-02-31'), '')
  assert.equal(ageFromBirthday('2099-01-01'), null)
  assert.equal(normalizeProfile({ birthday: '2023-02-31' }).birthday, '')
  assert.equal(normalizeProfile({ birthday: '2000-02-29' }).birthday, '2000-02-29')
  const saved = await callApi(api, 'POST', '/api/living/persona', { profile: { birthday: '2099-01-01', heightCm: 168 } })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.profile.birthday, '', '未来生日不保存')
  assert.equal(saved.body.profile.heightCm, 168)
  const saved2 = await callApi(api, 'POST', '/api/living/persona', { profile: { birthday: '2000-02-29' } })
  assert.equal(saved2.body.profile.birthday, '2000-02-29')
  assert.equal(saved2.body.profile.zodiac, '双鱼座')
  assert.ok(saved2.body.profile.age >= 26, '年龄按生日推算')
}))

test('复核 P2-7/P3-2：world.native 任务态不写世界记忆；POST /world 返回 discarded/truncated/clipped 报告', () => withHome(async ({ api }) => {
  let writes = 0
  const host = {
    worldTick: async () => ({ added: [{ id: 'ev-1', at: new Date().toISOString(), period: '上午', text: '去市场买了菜', place: '旧港' }] }),
    getState: async () => ({}),
    readMemory: async () => ({ claims: [], episodes: [], archive: [] }),
    writeMemory: async () => { writes += 1 },
  }
  const def = officialPluginDefs(host).find((d) => d.id === 'world.native')
  assert.ok(def)
  const skipped = await def.impl.observe({ sessionId: 's-world', now: Date.now(), turn: { mode: 'girlfriend', task: { kind: 'task' } } })
  assert.equal(skipped.skippedMemory, true)
  assert.equal(skipped.added, 1)
  assert.equal(writes, 0, '任务态跳过世界事件写记忆')
  const wrote = await def.impl.observe({ sessionId: 's-world', now: Date.now(), turn: { mode: 'girlfriend', task: { kind: 'chat' } } })
  assert.equal(wrote.added, 1)
  assert.equal(wrote.skippedMemory, undefined)
  assert.equal(writes, 1, '非任务态正常写入')

  const places = [{ name: '这是一个超过二十四个字符的地名用来测试截断效果呀啊' }, { name: '' }, ...Array.from({ length: 18 }, (_, i) => ({ name: `地点${i}` }))]
  const arcs = [{ name: '长'.repeat(41) }, { title: '标题' }, ...Array.from({ length: 12 }, (_, i) => ({ title: `弧线${i}` }))]
  const res = await callApi(api, 'POST', '/api/living/world', { sessionId: 's-world', worldview: { setting: '旧港', places, people: [{ name: '阿澄' }], arcs } })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.report.places, { dropped: 1, truncated: 3, clipped: 1 })
  assert.deepEqual(res.body.report.people, { dropped: 0, truncated: 0, clipped: 0 })
  assert.deepEqual(res.body.report.arcs, { dropped: 0, truncated: 2, clipped: 1 })
  assert.equal(res.body.world.worldview.places.length, 16)
  assert.equal(res.body.world.worldview.arcs.length, 12)
}))
