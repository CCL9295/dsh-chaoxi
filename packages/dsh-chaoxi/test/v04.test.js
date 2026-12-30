/**
 * dsh-chaoxi v0.4 单测：自研记忆双域 / prime-memory 一次性导入 / 世界层 / outbox / 自定义激素 / 思考分析器
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import * as recall from '../shared/recall.js'
import * as world from '../shared/world.js'
import { normalizeCustomHormones, createPhysio, advancePhysio, applyEventToPhysio, hormoneBias } from '../shared/physiology.js'
import { timeFactorOf, whyOf, qualifyProactive } from '../shared/proactive.js'
import { addAnalyzerPrinciple } from '../shared/thinking.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function makeCtx() {
  const routes = []
  const handlers = {}
  const provided = {}
  const tools = []
  const ctx = {
    systemPrompt: { context(def) { ctx._context = def; return { dispose() {} } } },
    webServer: { register(desc) { routes.push(desc); return () => {} } },
    on(event, fn) { (handlers[event] ||= []).push(fn) },
    provide(key, val) { provided[key] = val; if (key === 'living') ctx.living = val; return () => { delete provided[key] } },
    tools: { register(def) { tools.push(def); return () => {} } },
    effect() {},
  }
  return { ctx, handlers, routes, provided, tools }
}

async function callApi(api, method, url, body) {
  const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)])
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

test('recall：工作域抽取、摘要、双域格式、prime 解析与幂等导入', () => {
  let work = recall.createWorkMemory(1000)
  assert.equal(work.domain, 'work')
  const ext = recall.extractWorkMemory('我们决定把摘要流水线改成纯本地差分；记住：交付前必须跑全量测试；明天要完成打包任务')
  assert.ok(ext.length >= 2)
  assert.ok(ext.some((x) => x.type === 'decision'))
  assert.ok(ext.some((x) => x.type === 'preference' && x.important))
  for (const x of ext) work = recall.addWorkRecord(work, { ...x, scene: 'dsh-chaoxi', now: 2000 }).mem
  const sum = recall.workSummary(work)
  assert.equal(sum.total, ext.length)
  assert.equal(sum.scenes['dsh-chaoxi'], ext.length)
  assert.ok(sum.byType.decision >= 1)

  const charMem = recall.addClaim(recall.createMemory(1000), { text: '喜欢猫', predicate: 'pref', now: 1000 }).mem
  const hits = [
    ...recall.search(charMem, '喜欢猫', { now: 2000, max: 4 }).map((h) => ({ ...h, scope: 'character' })),
    ...recall.search(work, '摘要 打包 测试', { now: 2000, max: 4, enhanced: true }).map((h) => ({ ...h, scope: 'work' })),
  ]
  const fmt = recall.formatRecall(hits, 800)
  assert.ok(fmt.includes('【记忆】'))
  assert.ok(fmt.includes('【工作记忆】'))
  assert.ok(hits.some((h) => h.scope === 'work'))

  const jsonl = [
    JSON.stringify({ id: 'r1', family: 'work', type: 'decision', name: '本地差分', content: '摘要改成本地差分', priority: 3, createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-02T00:00:00Z', tags: ['dsh-chaoxi'] }),
    JSON.stringify({ id: 'r2', type: 'preference', content: '偏好列表，不要大段文字', priority: 4 }),
    JSON.stringify({ id: 'r3', type: 'unknown-blah', content: 'x' }),
    'not json',
  ].join('\n')
  const recs = recall.parsePrimeRecords(jsonl, { sourcePath: 'a.jsonl' })
  assert.equal(recs.length, 3)
  assert.equal(recs[2].type, 'fact')
  assert.equal(recs[0].type, 'decision')
  assert.equal(recs[0].meta.primeId, 'r1')
  const first = recall.importPrimeIntoMemory(recall.createWorkMemory(1000), recs, 5000)
  assert.equal(first.added, 3)
  assert.equal(first.merged, 0)
  const second = recall.importPrimeIntoMemory(first.mem, recs, 6000)
  assert.equal(second.added, 0)
  assert.equal(second.merged, 3)
  const prof = recall.memoryProfile(charMem, second.mem)
  assert.equal(prof.character.claims, 1)
  assert.equal(prof.work.total, 3)
})

test('world：确定性时段、幂等、世界观更新、注入格式', () => {
  const day = new Date(2026, 11, 30, 12, 30, 0).getTime()
  const w0 = world.setWorldview(world.normalizeWorld(null, day), { setting: '住在海边小城', places: ['街角咖啡馆'], people: [{ name: '阿澄', role: '室友' }], arcs: [{ title: '重开工作室' }] }, day)
  const a = world.advanceWorld(w0, day)
  assert.equal(a.created.length, 18, '首次运行回看最近 3 天（12-27 午后起共 18 个时段）')
  assert.equal(a.created[0].slot, '15:30')
  assert.equal(a.created[0].period, '午后')
  assert.ok(a.created[1].place)
  const b = world.advanceWorld(a.world, day)
  assert.equal(b.created.length, 0, '同一天同一时刻幂等')
  const later = world.advanceWorld(a.world, new Date(2026, 11, 30, 16, 0, 0).getTime())
  assert.equal(later.created.length, 1)
  assert.equal(later.created[0].slot, '15:30')
  assert.ok(world.todayEvents(later.world, day).length >= 4)
  const line = world.formatWorldLine(later.world, day, 240)
  assert.ok(line.startsWith('【她的世界】'))
  assert.ok([...line].length <= 240)
  assert.ok(line.includes('设定：'))
})

test('physiology：自定义激素归一化、上限、事件与偏置、推进', () => {
  const raw = Array.from({ length: 15 }, (_, i) => ({ id: 'h' + i, name: '素' + i, halfLifeMin: 60, bias: { valence: 0.05 }, events: { '被夸': 0.5 } }))
  raw.push({ id: 'oxytocin', name: '撞名', bias: { valence: 0.1 } })
  const list = normalizeCustomHormones(raw)
  assert.ok(list.length <= 12)
  assert.ok(!list.some((x) => x.id === 'oxytocin'))
  const custom = [{ id: 'bond', name: '依恋素', halfLifeMin: 60, bias: { affection: 0.125 }, events: { '亲近': 0.8 } }]
  const p0 = createPhysio(Date.now(), { customHormones: custom })
  assert.ok(typeof p0.hormones.bond === 'number')
  const p1 = applyEventToPhysio(p0, '亲近', 5, Date.now(), { customHormones: custom })
  assert.ok(p1.hormones.bond > p0.hormones.bond, '自定义事件权重生效')
  const p2 = advancePhysio(p1, Date.now() + 3600000, { customHormones: custom })
  assert.ok(p2.hormones.bond < p1.hormones.bond, '自定义激素按半衰期衰减')
  const bias = hormoneBias({ ...p1.hormones, bond: 1 }, null, {}, custom)
  assert.ok(bias && typeof bias === 'object')
})

test('proactive：时段因子与原因优先级；thinking：分析器原则去重', () => {
  const at = (h) => new Date(2026, 11, 30, h, 0, 0).getTime()
  assert.equal(timeFactorOf(at(7)), 0.85)
  assert.equal(timeFactorOf(at(10)), 1)
  assert.equal(timeFactorOf(at(14)), 1)
  assert.equal(timeFactorOf(at(20)), 1.15)
  const overdue = whyOf({ promises: [{ status: 'open', dueAt: at(9), text: '吃饭' }], topics: [{ status: 'open', text: '旅行' }] }, at(14))
  assert.equal(overdue.why, '约好的时间到了，还没兑现')
  const soon = whyOf({ promises: [{ status: 'open', dueAt: at(20), text: '吃饭' }] }, at(14))
  assert.equal(soon.why, '快到约定的时间了')
  const state = { proactive: { day: '2026-12-30', count: 0, lastAt: null, log: [] }, promises: [], topics: [], ledger: {} }
  const q14 = qualifyProactive(state, { proactive: { enabled: true, trial: true, quietStart: 23, quietEnd: 7, idleMin: 0, baseProb: 0.5 } }, at(14), { rng: () => 0 })
  assert.equal(q14.eligible, true)
  assert.ok(q14.urge > 0)

  let th = { draftFinal: [], principles: [] }
  const r1 = addAnalyzerPrinciple(th, '先确认情绪再给建议', 'note', 100)
  th = r1.thinking
  assert.equal(r1.added, true)
  assert.deepEqual(th.principles, ['先确认情绪再给建议'])
  const r2 = addAnalyzerPrinciple(th, '先确认情绪再给建议', '', 200)
  assert.equal(r2.added, false)
  assert.equal(r2.thinking.principles.length, 1)
  assert.equal(r2.thinking.analyzerLastAt, 200)
})

test('集成：双域记忆路由 + 档位 + prime 导入 + 世界 + outbox 注入 + 自定义激素 + 工具', async () => {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-v04-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const recDir = path.join(home, 'memory', 'records')
    await fsp.mkdir(recDir, { recursive: true })
    await fsp.writeFile(path.join(recDir, 'a.jsonl'), [
      JSON.stringify({ id: 'p1', type: 'decision', content: '把记忆做成双域自研', priority: 3 }),
      JSON.stringify({ id: 'p2', type: 'task', content: '补完 v0.4 测试', priority: 2 }),
    ].join('\n'), 'utf8')

    const { ctx, handlers, routes, tools } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    ctx.living.renderPersona = async (m) => `【人设:${m}】`
    const sid = 'sess-v04-1'

    // 工具注册
    assert.ok(tools.length >= 2)
    assert.ok(tools.some((t) => t.name === 'living_remember'))
    assert.ok(tools.some((t) => t.name === 'living_recall'))

    // 切女友模式
    const md = await callApi(api, 'POST', '/api/living/mode', { sessionId: sid, mode: 'girlfriend' })
    assert.equal(md.body.ok, true)

    // 工作记忆写入 / 读取 / 遗忘
    const add = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, scope: 'work', type: 'decision', text: '决定 v0.4 直接自研双域记忆', scene: 'dsh-chaoxi', important: true })
    assert.equal(add.body.ok, true)
    let mem = await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)
    assert.equal(mem.body.ok, true)
    assert.equal(mem.body.work.claims.length, 1)
    assert.equal(mem.body.work.claims[0].category, 'decision')
    assert.equal(mem.body.work.claims[0].scene, 'dsh-chaoxi')
    assert.equal(mem.body.work.summary.total, 1)
    assert.equal(mem.body.memoryMode, 'auto')

    // 记忆档位
    const mm = await callApi(api, 'POST', '/api/living/memory/mode', { sessionId: sid, mode: 'work' })
    assert.equal(mm.body.memoryMode, 'work')
    const st0 = await callApi(api, 'GET', `/api/living/state?sessionId=${sid}`)
    assert.equal(st0.body.memoryMode, 'work')

    // 角色记忆仍可写、不影响工作域
    const addC = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, text: '她记得你喜欢猫', kind: 'claim', important: true })
    assert.equal(addC.body.ok, true)
    assert.equal(addC.body.memory.claims, 1)

    // prime 导入（二次幂等）
    const imp1 = await callApi(api, 'POST', '/api/living/memory/import-prime', { sessionId: sid })
    assert.equal(imp1.body.ok, true)
    assert.equal(imp1.body.records, 2)
    assert.equal(imp1.body.imported, 2)
    const imp2 = await callApi(api, 'POST', '/api/living/memory/import-prime', { sessionId: sid })
    assert.equal(imp2.body.imported, 0)
    mem = await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)
    assert.equal(mem.body.work.claims.length, 3)
    const wid = mem.body.work.claims.find((c) => c.text.includes('双域自研')).id
    const fw = await callApi(api, 'POST', '/api/living/memory/forget', { sessionId: sid, scope: 'work', id: wid })
    assert.equal(fw.body.ok, true)
    assert.equal(fw.body.scope, 'work')
    mem = await callApi(api, 'GET', `/api/living/memory?sessionId=${sid}`)
    assert.equal(mem.body.work.claims.filter((c) => c.text.includes('双域自研')).length, 0)

    // 自定义激素保存 / 删除 / 出现在 /physio
    const badDraft = { id: 'Bad Id', name: '', bias: {} }
    const bad = await callApi(api, 'POST', '/api/living/physio/hormones', { draft: badDraft })
    assert.equal(bad.status, 400)
    const draft = { id: 'bond', name: '依恋素', halfLifeMin: 90, curve: { follicular: 0.4, ovulation: 0.5, luteal: 0.5, premenstrual: 0.4 }, bias: { valence: 0.02, arousal: 0, control: 0, anxiety: 0, affection: 0.08, shame: 0 }, events: { '亲近': 0.6 }, note: '测试用' }
    const saved = await callApi(api, 'POST', '/api/living/physio/hormones', { draft })
    assert.equal(saved.body.ok, true)
    assert.equal(saved.body.customHormones.length, 1)
    const ph = await callApi(api, 'GET', `/api/living/physio?sessionId=${sid}`)
    assert.equal(ph.body.ok, true)
    assert.equal(ph.body.customHormones.length, 1)
    const ev = await callApi(api, 'POST', '/api/living/physio/event', { sessionId: sid, type: '亲近', intensity: 5 })
    assert.equal(ev.body.ok, true)
    const ph2 = await callApi(api, 'GET', `/api/living/physio?sessionId=${sid}`)
    assert.ok(ph2.body.physio.hormones.bond > 0.2, '自定义激素随事件进入状态')
    const del = await callApi(api, 'DELETE', '/api/living/physio/hormones', { id: 'bond' })
    assert.equal(del.body.ok, true)
    assert.equal(del.body.customHormones.length, 0)

    // 世界层：写世界观、推进、读取
    const wsave = await callApi(api, 'POST', '/api/living/world', { sessionId: sid, worldview: { setting: '海边小城', places: [{ name: '街角咖啡馆', note: '靠窗' }], people: [{ name: '阿澄', role: '室友' }], arcs: [{ title: '重开工作室', status: 'open' }] } })
    assert.equal(wsave.body.ok, true)
    assert.equal(wsave.body.world.worldview.places[0].name, '街角咖啡馆')
    const wtick = await callApi(api, 'POST', '/api/living/world/tick', { sessionId: sid })
    assert.equal(wtick.body.ok, true)
    assert.ok(Array.isArray(wtick.body.today))
    assert.ok(wtick.body.world.journal.length >= 1)
    const wget = await callApi(api, 'GET', `/api/living/world?sessionId=${sid}`)
    assert.equal(wget.body.ok, true)
    assert.ok(wget.body.world.journal.some((e) => e.place || e.period))
    assert.equal(typeof ctx.living.world.get, 'function')

    // 主动 outbox：无 hook 时排队，下一次 pre-step 注入并移出
    const pr = await callApi(api, 'GET', `/api/living/proactive?sessionId=${sid}`)
    assert.equal(pr.body.ok, true)
    assert.equal(pr.body.hookAvailable, false)
    assert.ok(pr.body.channels.some((c) => c.id === 'session'))
    const send = await callApi(api, 'POST', '/api/living/proactive/send', { sessionId: sid, message: '忙完了吗？', why: '想你了' })
    assert.equal(send.body.ok, true)
    assert.equal(send.body.result.queued, true)
    assert.equal(send.body.outbox.length, 1)
    assert.equal((await callApi(api, 'GET', `/api/living/state?sessionId=${sid}`)).body.outboxCount, 1)

    // 世界推进：pre-step 在女友模式下触发 world.native → 新事件写入角色记忆
    const before = await ctx.living.state(sid)
    const worldAdv = await ctx.living.world.tick(sid, Date.now())
    assert.ok(worldAdv.added >= 0)
    assert.ok(before)

    const preHandler = handlers['agent/pre-step'][0]
    let injected = null
    const payload = { agent: { id: sid, session: { id: sid } }, messages: [{ id: 'u1', role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '在吗' }] }], step: 1 }
    await preHandler(payload, async () => ({ kind: 'enter', messages: [{ id: 'u1' }] }))
    // pre-step 的返回值即注入后的 decision（宿主 waterfall 传递 return）
    // 这里直接通过内部 outbox 是否被清空来确认注入发生
    await sleep(30)
    const pr2 = await callApi(api, 'GET', `/api/living/proactive?sessionId=${sid}`)
    assert.equal(pr2.body.outbox.length, 0)

    // 事件捕获：assistant/message 写 captures
    for (const fn of handlers['session/event'] || []) fn({ id: sid }, { type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '我答应了，明天把复盘发你。' }] } } })
    await sleep(30)
    const stAfter = await ctx.living.state(sid)
    assert.ok(Array.isArray(stAfter.thinking.captures))
    assert.ok(stAfter.thinking.captures.length >= 1)
    const self = await callApi(api, 'GET', `/api/living/self?sessionId=${sid}`)
    assert.equal(self.body.ok, true)
    assert.ok(Array.isArray(self.body.thinking.captures))

    // 没有聊天样本 / 无 LLM 配置：分析器优雅报错而不是崩
    const an = await callApi(api, 'POST', '/api/living/thinking/analyze', { sessionId: sid })
    assert.ok(an.status === 200 || an.status === 400 || an.status === 503)
    assert.equal(typeof an.body.ok, 'boolean')

    // 面板排布
    const lay = await callApi(api, 'POST', '/api/living/panels/layout', { order: ['memory', 'tide'], hidden: ['plugins'] })
    assert.equal(lay.body.ok, true)
    assert.equal(lay.body.panels.find((p) => p.id === 'plugins').visible, false)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 })
  }
})