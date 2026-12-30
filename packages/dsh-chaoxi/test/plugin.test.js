/**
 * dsh-chaoxi · 插件集成单测（node --test）
 * 用假 ctx 跑 apply()：内置供给方注册 → agent/pre-step 推进状态与注入缓存 → HTTP 路由读写配置。
 * 假 ctx 的接口形状对齐真实宿主（cordis）：ctx.provide、ctx.systemPrompt.context、ctx.on。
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
  const provided = {}
  const ctx = {
    systemPrompt: { context(def) { ctx._context = def; return { dispose() {} } } },
    webServer: { register(desc) { routes.push(desc); return () => {} } },
    on(event, fn) { (handlers[event] ||= []).push(fn) },
    provide(key, val) { provided[key] = val; if (key === 'living') ctx.living = val; return () => { delete provided[key] } },
    effect() {},
  }
  return { ctx, handlers, routes, provided }
}

/** 模拟宿主 agent/pre-step waterfall：依次执行监听器，最后放行 next()。 */
async function preStep(handlers, sessionId, text, id) {
  const message = { id, source: { kind: 'user' }, content: [{ type: 'text', text }] }
  let final = null
  const payload = { agent: { id: sessionId, session: { id: sessionId } }, messages: [message], step: 1 }
  const chain = [...(handlers['agent/pre-step'] || [])]
  const dispatch = async (i) => {
    if (i >= chain.length) { final = { kind: 'enter' }; return final }
    return chain[i](payload, () => dispatch(i + 1))
  }
  await dispatch(0)
  return { message, final }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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

test('集成：apply → 内置供给方 → 消息推进状态 → 注入 → 配置路由', async () => {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-plugin-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { ctx, handlers, routes, provided } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    assert.equal(provided.living, ctx.living, '通过 ctx.provide 注册 living 服务')
    assert.equal(typeof ctx.living.composeTurn, 'function')
    assert.equal(ctx.living.bindingFor('physiology'), 'tide.physiology', '槽位默认取第一个已启用插件')
    assert.equal(ctx.living.bindingFor('guard'), 'guard.workguard')
    assert.equal(ctx.living.providers, undefined, '旧 providers 三选一注册表已移除')
    assert.equal(ctx.living.slots.get('physiology')?.id, 'tide.physiology', 'slots.get(name) 取该槽提供者')
    assert.equal('filter' in ctx.living.config, false, '配置里没有过滤项，人设原样注入')
    assert.equal(typeof ctx._context.text, 'function', '注册的是 systemPrompt.context')
    assert.equal(ctx._context.required, true)

    // 假人设：原样注入
    ctx.living.renderPersona = async (mode) => `【人设:${mode}】。这是人设原文。`

    // 第一轮：pre-step 完成编排后，同一轮 refreshContext 同步取到的上下文就是本轮文本
    const r1 = await preStep(handlers, 'sess-it-1', '你好厉害！', 'msg-1')
    assert.equal(r1.final.kind, 'enter', 'pre-step 必须放行 next()')
    const injected = ctx._context.text({ session: { id: 'sess-it-1' } })
    assert.ok(injected.includes('【人设:daily'), '同一轮就能拿到注入文本')
    assert.ok(injected.includes('这是人设原文'), '人设文本原样进入注入')
    assert.ok(injected.includes('<living:tone>'), 'v0.3 双通道：语气通道包在 living:tone 里')
    assert.equal(ctx._context.text({ session: { id: 'other-session' } }), '', '别的会话还没编排时给空串')
    const st = await ctx.living.state('sess-it-1')
    assert.equal(st.turn, 1)
    assert.ok(st.affect.valence > 0, '被夸后效价上升')
    assert.equal(st.affect.lastEvent.type, '被夸')
    assert.equal(typeof st.body.energy, 'number')

    // 手动记一次强事件 → 潮汐行出现（旧【情绪】【身体】两行已由潮汐一行合并取代）
    const ev = await callApi(api, 'POST', '/api/living/physio/event', { sessionId: 'sess-it-1', type: '亲近', intensity: 5 })
    assert.equal(ev.body.ok, true)
    assert.ok(ev.body.episode.label && ev.body.episode.label !== '平静')
    const ph = await callApi(api, 'GET', '/api/living/physio?sessionId=sess-it-1')
    assert.equal(ph.body.ok, true)
    assert.equal(ph.body.affect.security, 50)
    assert.ok(ph.body.physio.hormones.oxytocin > 0.2, '亲近 → 催产素上升')
    assert.ok(ph.body.tideLine.startsWith('【潮汐】'))

    // 同一 id 的 user/message 事件（pre-step 之后宿主落盘触发）不得重复推进
    for (const fn of handlers['session/event'] || []) {
      fn({ id: 'sess-it-1' }, { type: 'user/message', data: { message: r1.message } })
    }
    await sleep(15)
    assert.equal((await ctx.living.state('sess-it-1')).turn, 1, '同一条消息不重复计轮')

    // 非用户来源的消息（运行时上下文/模型选择）忽略
    for (const fn of handlers['session/event'] || []) {
      fn({ id: 'sess-it-1' }, { type: 'user/message', data: { message: { id: 'rc-1', source: { kind: 'runtime-context' }, content: [{ type: 'text', text: '晚安' }] } } })
    }
    await sleep(15)
    assert.equal((await ctx.living.state('sess-it-1')).turn, 1)

    const s1 = await callApi(api, 'GET', '/api/living/state?sessionId=sess-it-1')
    assert.equal(s1.status, 200)
    assert.equal(s1.body.ok, true)
    assert.equal(s1.body.mode, 'daily')
    assert.equal('filter' in s1.body, false)
    assert.ok(s1.body.injection.chars > 0)
    assert.equal(s1.body.bindings.guard, 'guard.workguard')
    assert.equal(s1.body.providers, undefined)
    assert.equal(s1.body.state.affect.occ !== undefined, true, 'OCC 四维写入 affect')

    const c1 = await ctx.living.composeTurn('sess-it-1', '你好厉害！')
    assert.ok(c1.text.includes('【人设:daily】'))
    assert.ok(c1.text.includes('【潮汐】'))
    assert.ok(!c1.text.includes('【情绪】'), '旧情绪行不再出现（tide.affect 默认关）')
    assert.ok(!c1.text.includes('【身体】'), '旧生理行不再出现（tide.body 默认关）')
    assert.ok(c1.text.includes('【内心】'), '思考链弱档注入')
    assert.ok(c1.channels && typeof c1.channels.tone === 'string' && typeof c1.channels.task === 'string')
    assert.equal(c1.task.kind, 'chat')

    // 配置路由：写盘 → 清缓存 → 下一轮生效；未知键（如旧版 filter）被忽略
    const cfg = await callApi(api, 'POST', '/api/living/config', { defaultMode: 'roleplay', markers: false, filter: { enabled: true } })
    assert.equal(cfg.status, 200)
    assert.equal(cfg.body.config.defaultMode, 'roleplay')
    assert.equal(cfg.body.config.markers, false)
    assert.equal('filter' in cfg.body.config, false, '未知键不写入配置')
    const saved = JSON.parse(await fsp.readFile(path.join(home, 'living', 'config.json'), 'utf8'))
    assert.equal(saved.defaultMode, 'roleplay')
    assert.equal(saved.markers, false)
    assert.equal(ctx._context.text({ session: { id: 'sess-it-1' } }), '', '改配置后旧注入缓存立即失效')

    await preStep(handlers, 'sess-it-1', '晚安', 'msg-2')
    const st2 = await ctx.living.state('sess-it-1')
    assert.equal(st2.affect.lastEvent.type, '休息')
    assert.equal(st2.turn, 2)
    const c2 = await ctx.living.composeTurn('sess-it-1', '晚安')
    assert.ok(c2.text.includes('【人设:roleplay】'), '新会话继承改过的全局默认模式')

    // 切本会话模式 / 重置 / 非法 sessionId
    const m = await callApi(api, 'POST', '/api/living/mode', { sessionId: 'sess-it-1', mode: 'daily' })
    assert.equal(m.body.mode, 'daily')
    assert.equal(ctx._context.text({ session: { id: 'sess-it-1' } }), '', '切模式后旧模式的注入缓存立即失效')
    const c3 = await ctx.living.composeTurn('sess-it-1', '晚安')
    assert.ok(c3.text.includes('【人设:daily】'))
    assert.ok(ctx._context.text({ session: { id: 'sess-it-1' } }).includes('【人设:daily'), '按新模式重算后同步文本换成新内容')
    const bad = await callApi(api, 'GET', '/api/living/state?sessionId=../evil')
    assert.equal(bad.status, 400)
    const r = await callApi(api, 'POST', '/api/living/reset', { sessionId: 'sess-it-1' })
    assert.equal(r.body.ok, true)
    assert.equal(await ctx.living.stateOrNull('sess-it-1'), null)
    assert.equal(ctx._context.text({ session: { id: 'sess-it-1' } }), '', '重置后不再注入旧文本')

    // 兜底路径：没经过 pre-step 时，session/event 的 user/message 异步推进（下一轮生效）
    for (const fn of handlers['session/event'] || []) {
      fn({ id: 'sess-fallback' }, { type: 'user/message', data: { message: { id: 'fb-1', source: { kind: 'user' }, content: [{ type: 'text', text: '今天好累' }] } } })
    }
    for (let i = 0; i < 100; i++) {
      const fbState = await ctx.living.stateOrNull('sess-fallback')
      if (fbState && fbState.turn === 1) break
      await sleep(20)
    }
    const fbSt = await ctx.living.stateOrNull('sess-fallback')
    assert.equal(fbSt.turn, 1, '兜底路径推进了一轮')
    assert.ok(ctx._context.text({ session: { id: 'sess-fallback' } }).includes('【人设:roleplay'), '兜底路径下一轮可同步取到文本（继承全局默认 roleplay）')

    // 参数校验：非法配置值 / 非法 mode
    const badCfg = await callApi(api, 'POST', '/api/living/config', { defaultMode: 'nope' })
    assert.equal(badCfg.body.config.defaultMode, 'daily', '非法 defaultMode 回退默认')
    const badMode = await callApi(api, 'POST', '/api/living/mode', { sessionId: 'sess-it-1', mode: 'x' })
    assert.equal(badMode.status, 400)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 })
  }
})

test('集成：人设自定义与AI精简 / 配置持久化 / OCC 与 ai-draft', async () => {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-plugin2-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    await fsp.mkdir(path.join(home, 'persona-studio'), { recursive: true })
    await fsp.writeFile(path.join(home, 'persona-studio', 'config.json'), JSON.stringify({ text: '姓名：小绫\n说话方式：慢慢说' }), 'utf8')
    const { ctx, routes } = makeCtx()
    const llm = {
      listProviders: () => [{ id: 'p1' }],
      listModels: async () => [{ id: 'm1' }],
      stream: (opts) => (async function* () {
        if (opts.provider !== 'p1' || opts.model !== 'm1') throw new Error('bad model')
        yield { type: 'text-delta', text: '【精简人设】' }
        yield { type: 'text-delta', text: '小绫，慢慢说。' }
      })(),
    }
    ctx.reflect = { get: (k) => (k === 'llm' ? llm : undefined) }
    apply(ctx, {})
    const api = routes[0]

    // GET /persona：回退 persona-studio 原文
    const p1 = await callApi(api, 'GET', '/api/living/persona')
    assert.equal(p1.body.ok, true)
    assert.equal(p1.body.source, 'persona-studio')
    assert.ok(p1.body.full.includes('小绫'))
    assert.equal(p1.body.summary, '')

    // 自定义全文 → 写 living/persona.json；不动 persona-studio 原文件
    const p2 = await callApi(api, 'POST', '/api/living/persona', { full: '姓名：自定义\n说话方式：快' })
    assert.equal(p2.body.source, 'custom')
    assert.equal(p2.body.full, '姓名：自定义\n说话方式：快')
    const raw = JSON.parse(await fsp.readFile(path.join(home, 'persona-studio', 'config.json'), 'utf8'))
    assert.ok(raw.text.includes('小绫'))

    // 无简化人设时，日常模式按分节规则注入自定义全文
    const t0 = await ctx.living.composeTurn('s-custom', '你好')
    assert.ok(t0.text.includes('姓名：自定义'))

    // AI 精简 → 生成并保存 summary
    const sum = await callApi(api, 'POST', '/api/living/persona/summarize', { full: '姓名：自定义\n说话方式：快' })
    assert.equal(sum.body.ok, true)
    assert.equal(sum.body.summary, '【精简人设】小绫，慢慢说。')
    const p3 = await callApi(api, 'GET', '/api/living/persona')
    assert.equal(p3.body.summary, '【精简人设】小绫，慢慢说。')
    assert.equal(p3.body.source, 'custom')

    // daily → 简化人设；roleplay → 全量
    const d = await ctx.living.composeTurn('s-custom', '在吗')
    assert.ok(d.text.includes('【精简人设】'))
    const rp = await ctx.living.composeTurn('s-custom', '在吗', 'roleplay')
    assert.ok(rp.text.includes('姓名：自定义'))
    assert.ok(!rp.text.includes('【精简人设】'))

    // 旧供给方字段（affect.provider / custom endpoint）已废弃：传了也不生效、不写入
    const c1 = await callApi(api, 'POST', '/api/living/config', { affect: { provider: 'custom', custom: { endpoint: 'http://x', text: '【自定义情绪】' } }, thinking: { learn: true } })
    assert.equal(c1.body.config.affect, undefined)
    assert.equal(c1.body.config.thinking.learn, true)
    const c2 = await ctx.living.composeTurn('s-custom', '在吗')
    assert.ok(!c2.text.includes('【自定义情绪】'))

    // ai-draft 路由已下线（v0.4.1 移除激素草稿）：现在应 404
    const ad = await callApi(api, 'POST', '/api/living/schema/hormone/ai-draft', { prompt: '想要一个偏亲密的激素' })
    assert.equal(ad.status, 404)

    // 配置持久化：重新 apply 后读回
    const second = makeCtx()
    apply(second.ctx, {})
    assert.equal(second.ctx.living.config.thinking.learn, true)

    // 状态接口带 version / mood / persona.source
    const st = await callApi(api, 'GET', '/api/living/state?sessionId=s-custom')
    assert.equal(st.body.ok, true)
    const pkgVer = JSON.parse(await fsp.readFile(new URL('../package.json', import.meta.url), 'utf8')).version
    assert.equal(st.body.version, pkgVer)
    assert.equal(typeof st.body.mood, 'string')
    assert.equal(st.body.persona.source, 'custom')
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 })
  }
})

test('集成 v0.3：记忆/主动/自我路由 + living-proactive 放行 + 工作守卫开关 + 槽位/面板', async () => {
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-plugin3-'))
  const prevHome = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { ctx, handlers, routes } = makeCtx()
    apply(ctx, {})
    const api = routes[0]
    ctx.living.renderPersona = async (mode) => `【人设:${mode}】。`

    // 记忆：添加 → 读回 → 遗忘
    const sid = 'sess-v03'
    const ma = await callApi(api, 'POST', '/api/living/memory/add', { sessionId: sid, text: '记住，我对花生过敏', kind: 'claim', important: true })
    assert.equal(ma.body.ok, true)
    assert.equal(ma.body.memory.claims, 1)
    const mg = await callApi(api, 'GET', '/api/living/memory?sessionId=' + sid)
    assert.equal(mg.body.memory.claims.length, 1)
    assert.ok(mg.body.memory.claims[0].text.includes('花生'))
    assert.equal(mg.body.memory.claims[0].important, true)
    assert.ok(Array.isArray(mg.body.traits.candidates) && Array.isArray(mg.body.promises) && Array.isArray(mg.body.topics))
    const mid = mg.body.memory.claims[0].id
    const mf = await callApi(api, 'POST', '/api/living/memory/forget', { sessionId: sid, id: mid })
    assert.equal(mf.body.memory.claims, 0)

    // 主动：读状态 + 配置（默认关、试运行开、免打扰 23–7）
    const pg = await callApi(api, 'GET', '/api/living/proactive?sessionId=' + sid)
    assert.equal(pg.body.ok, true)
    assert.equal(pg.body.config.enabled, false)
    assert.equal(pg.body.config.trial, true)
    assert.equal(pg.body.config.quietStart, 23)
    assert.equal(pg.body.config.quietEnd, 7)
    assert.notEqual(pg.body.preview.code, 'off', '预演把总开关视为开（只看其余四道闸）')
    assert.ok(pg.body.preview.why.length > 0)
    const pc = await callApi(api, 'POST', '/api/living/config', { proactive: { enabled: true, trial: true, quietStart: 23, quietEnd: 7, idleMin: 120, baseProb: 0.2 } })
    assert.equal(pc.body.config.proactive.enabled, true)
    const pg2 = await callApi(api, 'GET', '/api/living/proactive?sessionId=' + sid)
    assert.equal(pg2.body.config.enabled, true)
    assert.ok(pg2.body.preview.code !== 'off')

    // 自我：日常（self 关）不许写自传；切女友强档可写；角色扮演只读
    const sg = await callApi(api, 'GET', '/api/living/self?sessionId=' + sid)
    assert.equal(sg.body.ok, true)
    assert.equal(sg.body.selfMode, 'off')
    assert.equal(sg.body.virtueAxes.length, 6)
    assert.equal(sg.body.invariants.length, 8)
    const sn0 = await callApi(api, 'POST', '/api/living/self/note', { sessionId: sid, text: '今天有点开心' })
    assert.equal(sn0.status, 400, '日常模式不写自传')
    await callApi(api, 'POST', '/api/living/mode', { sessionId: sid, mode: 'girlfriend' })
    const sn1 = await callApi(api, 'POST', '/api/living/self/note', { sessionId: sid, text: '今天有点开心' })
    assert.equal(sn1.body.ok, true)
    assert.ok(sn1.body.self.autobiography.includes('开心'))
    const sg2 = await callApi(api, 'GET', '/api/living/self?sessionId=' + sid)
    assert.equal(sg2.body.selfMode, 'strong')
    const rpTurn = await ctx.living.composeTurn(sid, '在吗', 'roleplay')
    assert.ok(!rpTurn.text.includes('【自我】'), 'roleplay 自传不进注入')
    const gfTurn = await ctx.living.composeTurn(sid, '在吗', 'girlfriend')
    assert.ok(gfTurn.text.includes('【自我】'), 'girlfriend 强档注入自我快照')
    const sg3 = await callApi(api, 'GET', '/api/living/self?sessionId=' + sid)
    await callApi(api, 'POST', '/api/living/mode', { sessionId: sid, mode: 'daily' })
    assert.equal((await callApi(api, 'GET', '/api/living/self?sessionId=' + sid)).body.selfMode, 'off')

    // self-imagination：冷却 2h
    const im1 = await callApi(api, 'POST', '/api/living/imagine', { sessionId: sid, text: '要是下雨天一起看电影就好了' })
    assert.equal(im1.body.added, true)
    const im2 = await callApi(api, 'POST', '/api/living/imagine', { sessionId: sid, text: '再想一条' })
    assert.equal(im2.body.added, false)

    // living-proactive 来源的消息被 pre-step 放行（推进状态）；其他来源忽略
    const pmsg = { id: 'pro-1', source: { kind: 'living-proactive' }, content: [{ type: 'text', text: '在忙吗？突然有点想你。' }] }
    const payload = { agent: { id: 'sess-pro', session: { id: 'sess-pro' } }, messages: [pmsg], step: 1 }
    let entered = false
    try {
      for (const fn of handlers['agent/pre-step'] || []) await fn(payload, async () => { entered = true })
    } catch { /* ignore */ }
    assert.equal(entered, true, 'pre-step 放行 next()')
    const proSt = await ctx.living.state('sess-pro')
    assert.equal(proSt.turn, 1, 'living-proactive 消息推进了一轮')

    // workGuard：任务消息 → living:task 通道 + 态度层不注入；在「插件」页把 guard.workguard 关掉 → 回到闲聊
    const taskTurn = await ctx.living.composeTurn('sess-task', '帮我把这个报错修一下，看下 src/index.js 里的函数')
    assert.equal(taskTurn.task.kind, 'task')
    assert.ok(taskTurn.channels.task.includes('【任务态】'), '任务态走 living:task 通道')
    assert.ok(taskTurn.text.includes('<living:task>'))
    const chatTurn = await ctx.living.composeTurn('sess-task', '想你，抱抱')
    assert.equal(chatTurn.task.kind, 'chat')
    const pl = await callApi(api, 'GET', '/api/living/plugins')
    assert.ok(pl.body.plugins.some((p) => p.id === 'guard.workguard' && p.status === 'loaded'))
    assert.ok(pl.body.slots.length >= 10)
    assert.ok(pl.body.bindings.guard === 'guard.workguard')
    const off = await callApi(api, 'POST', '/api/living/plugins/config', { id: 'guard.workguard', mode: 'daily', enabled: false })
    assert.equal(off.body.ok, true)
    const taskTurn2 = await ctx.living.composeTurn('sess-task', '帮我把这个报错修一下，看下 src/index.js 里的函数')
    assert.equal(taskTurn2.task.kind, 'chat', '关掉 guard 后不再判定任务态')
    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'guard.workguard', mode: 'daily', enabled: true })
    assert.equal((await ctx.living.composeTurn('sess-task', '帮我把这个报错修一下')).task.kind, 'task')

    // 插件配置按模式互不覆盖：关 daily 的 thinking 不影响 roleplay
    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', mode: 'daily', enabled: false })
    const rp = await ctx.living.composeTurn('sess-task', '在吗', 'roleplay')
    assert.ok(rp.text.includes('【内心】'), 'roleplay 仍注入思考链')
    const dl = await ctx.living.composeTurn('sess-task', '在吗', 'daily')
    assert.ok(!dl.text.includes('【内心】'), 'daily 已关思考链')
    await callApi(api, 'POST', '/api/living/plugins/config', { id: 'inject.thinking-chain', reset: true })

    // 面板：内置页签齐全（含 主动 / 自我），可隐藏与恢复
    const pn = await callApi(api, 'GET', '/api/living/panels')
    const ids = pn.body.panels.map((p) => p.id)
    for (const id of ['tide', 'memory', 'proactive', 'persona', 'self', 'plugins', 'settings']) assert.ok(ids.includes(id), '缺页签 ' + id)
    const lay = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids.slice().reverse(), hidden: ['self'] })
    assert.equal(lay.body.panels.find((p) => p.id === 'self').visible, false)
    const reset = await callApi(api, 'POST', '/api/living/panels/layout', { order: [], hidden: [] })
    assert.equal(reset.body.panels.find((p) => p.id === 'self').visible, true)

    // 槽位绑定（内置/自定义/关闭）不再暴露：旧 /slots 路由已移除
    const gone = await callApi(api, 'POST', '/api/living/slots', { slot: 'affect', provider: 'nope' })
    assert.equal(gone.status, 404)
  } finally {
    if (prevHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prevHome
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 40 })
  }
})
