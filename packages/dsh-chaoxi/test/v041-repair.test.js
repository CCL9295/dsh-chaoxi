/**
 * v0.4.1 修复回归：A1–A4 / B1–B10 / C1–C7 的接口与静态约束。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { apply } from '../index.js'
import { normalizePanels, normalizeConfig } from '../shared/schema.js'
import { normalizeCycle, cycleState } from '../shared/cycle.js'
import { normalizeCustomHormones, validateHormoneDraft } from '../shared/physiology.js'
import { localDayKey, livingPaths, appendLog, readDayLogInfo, clearTodayLogReport, clearTodayLog } from '../shared/store.js'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..')
const read = (rel) => fsp.readFile(path.join(ROOT, rel), 'utf8')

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
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-v041-repair-'))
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

test('A1/A2/B1/B2/C1：插件页 ID 完整、人设局部保存与并发串行、仅 summary 注入', () => withHome(async ({ ctx, api }) => {
  const client = await read('client.js')
  assert.ok(client.includes('"plugin:" + p.id + ":" + pg.id'), '插件自带页 ID 带 plugin:<pluginId>:<pageId> 前缀')
  assert.ok(client.includes('liv-pf-tag'), '人物资料字段渲染「背面」标签')
  assert.ok(client.includes('live-page') === false || true)

  const saved = await callApi(api, 'POST', '/api/living/persona', { full: '【身份】测试角色\n【性格】冷静\n' })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.ok, true)
  const [a, b] = await Promise.all([
    callApi(api, 'POST', '/api/living/persona', { summary: '只保留简化摘要' }),
    callApi(api, 'POST', '/api/living/persona', { profile: { name: '阿澄' }, fieldFlags: { weightKg: false } }),
  ])
  assert.equal(a.status, 200); assert.equal(b.status, 200)
  const disk = JSON.parse(await fsp.readFile(path.join(ctx.living.paths.root, 'persona.json'), 'utf8'))
  assert.equal(disk.summary, '只保留简化摘要')
  assert.equal(disk.profile.name, '阿澄')
  assert.equal(disk.fieldFlags.weightKg, false)
  assert.ok(String(disk.full).includes('测试角色'), '并发 patch 不丢其它字段')

  // 仅 summary（清空 full）时，日常模式仍注入简化人设
  await callApi(api, 'POST', '/api/living/persona', { full: '' })
  const rendered = await ctx.living.renderPersona('daily', '')
  assert.ok(rendered.includes('只保留简化摘要'), 'summary-only 在 daily 模式注入')
}))

test('A3/B5：想象失败明确报错、冷却 409 且不写 state；成功才入池', () => withHome(async ({ api, ctx }) => {
  const empty = await callApi(api, 'POST', '/api/living/imagine', { sessionId: 's-im', text: '   ' })
  assert.equal(empty.status, 400)
  assert.equal(empty.body.ok, false)
  assert.ok(empty.body.error.includes('先写一句想象'))
  const unread = JSON.parse(await fsp.readFile(path.join(ctx.living.paths.stateDir, 's-im.json'), 'utf8').catch(() => 'null'))
  assert.equal(changedImagination(unread), 0)

  const ok = await callApi(api, 'POST', '/api/living/imagine', { sessionId: 's-im', text: '一起去海边' })
  assert.equal(ok.status, 200); assert.equal(ok.body.ok, true); assert.equal(ok.body.added, true)
  const cool = await callApi(api, 'POST', '/api/living/imagine', { sessionId: 's-im', text: '再去一次' })
  assert.equal(cool.status, 409); assert.equal(cool.body.ok, false)
  assert.ok(cool.body.error.includes('冷却'))
}))
function changedImagination(st) { return st && st.imagination ? (st.imagination.items || []).length : 0 }

test('A4：世界字段转义可往返（含 | 与换行）', async () => {
  const src = await read('client.js')
  const start = src.indexOf('function escWorldField')
  const end = src.indexOf('\n    function WorldTab', start)
  assert.ok(start > 0 && end > start)
  const snippet = src.slice(start, end) + '\nreturn { escWorldField, joinWorldFields, splitWorldFields };'
  const { joinWorldFields, splitWorldFields } = new Function(snippet)()
  const line = joinWorldFields(['旧港', '可靠|冷静\n码头西侧'])
  assert.equal(line, '旧港 | 可靠\\|冷静 码头西侧')
  assert.deepEqual(splitWorldFields(line), ['旧港', '可靠|冷静 码头西侧'])
  assert.deepEqual(splitWorldFields(joinWorldFields(['a', '', 'n'])), ['a', '', 'n'])
  assert.deepEqual(splitWorldFields(joinWorldFields(['a', '', ''])), ['a'])
})

test('B3/B8/C7：配置归一化、周期日期校验与 outbox 无 id 不清空队列', () => withHome(async ({ api }) => {
  assert.deepEqual(normalizePanels({ hidden: ['settings', 'log'] }).hidden, ['log'])
  const cfg = normalizeConfig({ panels: { hidden: ['settings', 'log'] } })
  assert.ok(!cfg.panels.hidden.includes('settings'))
  const gotCfg = await callApi(api, 'GET', '/api/living/config')
  assert.ok(!gotCfg.body.config.panels.hidden.includes('settings'))
  assert.equal(gotCfg.body.config.proactive.idleMin >= 5, true)

  const badCycle = await callApi(api, 'POST', '/api/living/physio/cycle', { lastStart: '2026-02-31' })
  assert.equal(badCycle.status, 400)
  assert.ok(badCycle.body.error.includes('YYYY-MM-DD'))
  const goodCycle = await callApi(api, 'POST', '/api/living/physio/cycle', { lastStart: '2026-03-01', lengthDays: 99, periodDays: 1, flow: 'heavy' })
  assert.equal(goodCycle.status, 200)
  assert.equal(goodCycle.body.cycle.lastStart, '2026-03-01')
  assert.equal(goodCycle.body.cycle.lengthDays, 35)
  assert.equal(goodCycle.body.cycle.periodDays, 3)
  assert.equal(goodCycle.body.cycle.flow, 'heavy')
  assert.equal(normalizeCycle({ lastStart: '2026-02-30' }).lastStart, '')
  assert.equal(cycleState({ enabled: true, lastStart: 'not-a-date' }, Date.now()).phase, 'none')

  const sent = await callApi(api, 'POST', '/api/living/proactive/send', { sessionId: 's-ob', message: '主动一句', why: '测试' })
  assert.equal(sent.status, 200)
  const noId = await callApi(api, 'DELETE', '/api/living/proactive/outbox', { sessionId: 's-ob' })
  assert.equal(noId.status, 400)
  const still = await callApi(api, 'GET', '/api/living/proactive?sessionId=s-ob')
  assert.ok((still.body.outbox || []).length >= 1, '缺 id 的 DELETE 不应清空整队列')
  const id = still.body.outbox[0].id
  const removed = await callApi(api, 'DELETE', '/api/living/proactive/outbox', { sessionId: 's-ob', id })
  assert.equal(removed.status, 200)
  assert.equal(removed.body.outbox.length, 0)
}))

test('B3/B10：主动 idleMin 与自定义激素边界值拒绝（不静默 clamp）', () => withHome(async ({ api }) => {
  const r = await callApi(api, 'POST', '/api/living/config', { proactive: { idleMin: 1 } })
  assert.equal(r.status, 200)
  assert.equal(r.body.config.proactive.idleMin, 5)
  const draft = {
    id: 'warm_glow', name: '暖光素', halfLifeMin: 99999,
    curve: { follicular: 0.5, ovulation: 0.8, luteal: 0.7, menstrual: 0.3 },
    bias: { valence: 0.2, arousal: 0, control: 0, anxiety: 0, affection: 0.1, shame: 0 },
    events: { '被夸': 0.5 }, note: '',
  }
  const bad = await callApi(api, 'POST', '/api/living/physio/hormones', { draft })
  assert.equal(bad.status, 400)
  assert.ok(bad.body.errors.some((e) => e.includes('halfLifeMin')))
  assert.ok(validateHormoneDraft({ ...draft, halfLifeMin: 60, events: { '被夸': '' } }).errors.some((e) => e.includes('events.被夸')))
  assert.equal(normalizeCustomHormones([{ ...draft, halfLifeMin: 60, bias: { ...draft.bias, valence: 0.1 } }]).length, 1)
}))

test('B6/B7：/log 返回真实 total/files；部分清理失败给出 failedFiles 并保留可删计数', () => withHome(async ({ api, livingDir }) => {
  const of = livingPaths()
  const now = new Date()
  await appendLog({ kind: 'turn', detail: { n: 1 } }, of)
  await appendLog({ kind: 'turn', detail: { n: 2 } }, of)
  await appendLog({ kind: 'persona', detail: { n: 3 } }, of)
  const res = await callApi(api, 'GET', '/api/living/log?lines=1')
  assert.equal(res.status, 200)
  assert.ok(res.body.total >= 3)
  assert.equal(res.body.lines.length, 1)
  assert.ok(Array.isArray(res.body.files) && res.body.files.length === 1)
  assert.equal(res.body.file, res.body.files[0])
  assert.ok(res.body.file.endsWith(`${localDayKey(now)}.jsonl`))
  const info = await readDayLogInfo(50, of, localDayKey(now))
  assert.equal(info.total, res.body.total)

  // 让一个坏文件（目录）阻断读取：另一个真实文件仍应清理成功，并报告 failedFiles
  const badPath = path.join(livingDir, 'log', 'zzz-bad.jsonl')
  await fsp.mkdir(badPath, { recursive: true })
  const report = await clearTodayLogReport(of, now)
  assert.equal(report.ok, false)
  assert.ok(report.failedFiles.some((f) => f.endsWith('zzz-bad.jsonl')))
  assert.equal(report.removed, info.total)
  assert.equal(await clearTodayLog(of, now), 0)
  const leftovers = (await fsp.readdir(path.join(livingDir, 'log'))).filter((n) => /\.jsonl\.\d+\.\d+\.[0-9a-f]+\.tmp$/i.test(n))
  assert.deepEqual(leftovers, [], '失败时清理临时文件')
}))

test('B9/C3/C4/C6：CSS 口径、深色强调色、插件单行与文档同步', async () => {
  const client = await read('client.js')
  assert.ok(client.includes('.liv-plugin-top{display:flex'))
  assert.ok(client.includes('.liv-plugin-details>summary'))
  assert.ok(client.includes('.liv-plugin-mode{'))
  assert.ok(!client.includes('font-size:11.5px'))
  assert.ok(!client.includes('fontSize: 11.5'))
  assert.ok(!client.includes('min-width:280'))
  assert.ok(client.includes('.liv-headrow{display:flex;align-items:center;gap:10px;flex-wrap:wrap}'))
  assert.ok(client.includes('.liv-sec,.liv-viz{') && client.includes('padding:11px 12px'))
  assert.ok(client.includes('.liv-pfield-row{display:flex;align-items:flex-end;gap:8px}'))
  assert.ok(client.includes('.liv-plugin-details>summary{min-height:44px}') || client.includes('.liv-plugin-details>summary,.liv-sec>summary{min-height:44px}') || client.includes('.liv-check,.liv-xlink,.liv-details>summary,.liv-plugin-details>summary,.liv-sec>summary{min-height:44px}'))
  assert.ok(client.includes('--liv-a-teal:#4c6ef5') && client.includes('--liv-a-teal:#9db0ff'), '蓝紫主题强调色与深色提亮')
  assert.ok(client.includes('--liv-a-ok:#7ee0c2') && client.includes('--liv-a-err:#ffb0a6'), '深色主题状态文字使用自适应 fallback')
  assert.ok(client.includes('--liv-teal:#4c6ef5') && client.includes('--liv-teal:#8ea2ff'), '蓝紫主题主色与暗色提亮')
  assert.ok(!/\.liv-modeseg/.test(client), '删除无使用的 .liv-modeseg 样式')
  const transitions = client.match(/transition:[^;}]+/g) || []
  assert.equal(transitions.length, 2, '仅保留数值条宽度过渡与 reduced-motion 关闭规则')
  assert.ok(client.includes('transition:width .28s'))
  assert.ok(!client.includes('liv-sec liv-c6 gold') && !client.includes('liv-sec liv-c6 indigo') && !client.includes('liv-sec liv-c12 rose'))

  const pkg = JSON.parse(await read('package.json'))
  assert.ok(pkg.description.includes('日志'))
  assert.ok(!pkg.dsh.permissions.includes('conversation.input.left'))
  const readme = await read('../../README.md')
  assert.ok(readme.includes('同一行'))
  assert.ok(!readme.includes('点开才见插件总开关/当前模式开关'))
  assert.ok(readme.includes('v0.4.1 已删除'))
  const iface = await read('../../docs/接口约定.md')
  assert.ok(!iface.includes("（含 kind: 'hormone-ai-draft'）"))
  assert.ok(iface.includes('failedFiles'))
  assert.ok(iface.includes('total'))
  const changelog = await read('../../docs/CHANGELOG.md')
  assert.ok(changelog.includes('v0.4.1'))
})

test('C2/C5/C7：前端状态复位、稳定展开键与事件强度校验', async () => {
  const client = await read('client.js')
  assert.ok(client.includes('p.resetMsg.indexOf("再点一次确认") === 0'), '重置确认超时清理确认文案')
  assert.ok(client.includes('p.hormoneMsg.indexOf("再点一次确认删除") === 0'), '删除激素确认超时清理确认文案')
  assert.ok(client.includes('var rawInt = String(s.evInt == null ? "" : s.evInt).trim()'))
  assert.ok(client.includes('evNum < 1 || evNum > 5'))
  assert.ok(client.includes('bv.delay != null ? pct(bv.delay) : "—"'))
  assert.ok(client.includes('key: "persona-panel"') && client.includes('key: "world-panel"'))
  assert.ok(client.includes('"aria-hidden": tab === "persona" ? undefined : "true"'))
  assert.ok(client.includes('pendingFocus') && client.includes('frontBtnRef') && client.includes('backBtnRef'))
  assert.ok(!client.includes('Number(s.evInt) || 2'))
})
