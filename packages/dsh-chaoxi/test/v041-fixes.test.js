/**
 * v0.4.1 修复回归：情绪/激素集成、本地日日志、fieldFlags 局部 patch、
 * 自定义激素校验一致性、立绘真实宽高、真实 HTTP 超限 413、页签排布保护。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../index.js'
import { advanceAffect, ensureAffectV2 } from '../shared/affect.js'
import { advancePhysio, createPhysio, hormoneBias, normalizeCustomHormones, validateHormoneDraft } from '../shared/physiology.js'
import { localDayKey, readDayLog, clearTodayLog, imageSizeFromBuffer } from '../shared/store.js'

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
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-v041-fix-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { ctx, routes } = makeCtx()
    await apply(ctx)
    return await fn({ home, api: routes[0], livingDir: path.join(home, 'living') })
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
    await new Promise((resolve) => setTimeout(resolve, 30))
    await fsp.rm(home, { recursive: true, force: true, maxRetries: 3, retryDelay: 30 }).catch(() => {})
  }
}

const DRAFT = {
  id: 'warm_glow', name: '暖光素', halfLifeMin: 60,
  curve: { follicular: 0.4, ovulation: 0.5, luteal: 0.5, premenstrual: 0.4 },
  bias: { valence: 0.08, arousal: 0.03, control: 0, anxiety: -0.02, affection: 0.06, shame: 0 },
  events: { '被夸': 0.5 }, note: '回归测试',
}

test('情绪 + 自定义激素：advancePhysio → hormoneBias → advanceAffect 偏置与衰减', () => {
  const now = new Date(2026, 5, 15, 10, 0, 0).getTime()
  const custom = normalizeCustomHormones([DRAFT])
  assert.equal(custom.length, 1)
  const cfg = { cycle: { enabled: false }, customHormones: custom }
  const p0 = createPhysio(now, cfg)
  p0.hormones.warm_glow = 1
  const p1 = advancePhysio(p0, now + 5 * 60000, cfg)
  assert.ok(p1.hormones.warm_glow > 0.5 && p1.hormones.warm_glow < 1, '自定义激素按半衰期衰减')

  const withCustom = hormoneBias(p1.hormones, p1.cycle, p1.needs, custom)
  const without = hormoneBias(p1.hormones, p1.cycle, p1.needs, [])
  assert.ok(withCustom.valence > without.valence, '自定义激素正偏置抬高愉悦底色')
  assert.ok(withCustom.affection > without.affection, '自定义激素亲密度偏置生效')

  const a0 = ensureAffectV2(null, now)
  const aNoCustom = advanceAffect(JSON.parse(JSON.stringify(a0)), now + 30 * 60000, { bias: without })
  const aWithCustom = advanceAffect(JSON.parse(JSON.stringify(a0)), now + 30 * 60000, { bias: withCustom })
  assert.ok(aWithCustom.valence > aNoCustom.valence, '同生理状态下自定义激素偏置抬高推进后的情绪')
  assert.equal(typeof aWithCustom.episode?.label, 'string')
  assert.ok(Array.isArray(aWithCustom.curve), '情绪曲线继续推进')

  const high = { ...JSON.parse(JSON.stringify(a0)), valence: 0.9 }
  const later = advanceAffect(high, now + 6 * 3600000, {})
  assert.ok(later.valence < 0.9 && later.valence > a0.valence, '情绪向 baseline 衰减回归')
})

test('日志按本地自然日：跨旧文件读取、清空只删今日并保留其它日期', async () => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-logday-'))
  try {
    const now = new Date()
    const todayKey = localDayKey(now)
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0)
    const todayNoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0)
    const yKey = localDayKey(y)
    const line = (t, kind, i) => JSON.stringify({ t: t.toISOString(), kind, detail: { i } })
    // 旧 UTC 文件名里混有今日与昨日；另一个昨日文件只含昨日
    await fsp.writeFile(path.join(dir, '2000-01-01.jsonl'), `${line(y, 'turn', 1)}\n${line(todayNoon, 'persona', 2)}\n`, 'utf8')
    await fsp.writeFile(path.join(dir, `${yKey}.jsonl`), `${line(y, 'error', 3)}\n`, 'utf8')

    const todayLines = await readDayLog(100, { logDir: dir }, todayKey)
    assert.equal(todayLines.length, 1)
    assert.equal(todayLines[0].kind, 'persona')
    const yLines = await readDayLog(100, { logDir: dir }, yKey)
    assert.equal(yLines.length, 2)
    assert.deepEqual(yLines.map((x) => x.kind), ['turn', 'error'], '跨文件按时间排序')

    const removed = await clearTodayLog({ logDir: dir }, now)
    assert.equal(removed, 1)
    assert.equal((await readDayLog(100, { logDir: dir }, todayKey)).length, 0)
    assert.equal((await readDayLog(100, { logDir: dir }, yKey)).length, 2, '其它日期条目保留')
    const oldFile = await fsp.readFile(path.join(dir, '2000-01-01.jsonl'), 'utf8')
    assert.ok(!oldFile.includes('persona'))
    assert.ok(oldFile.includes('"turn"'))
  } finally {
    await fsp.rm(dir, { recursive: true, force: true })
  }
})

test('fieldFlags 局部 patch：保留历史 false，只改提交键', () => withHome(async ({ api, livingDir }) => {
  const a = await callApi(api, 'POST', '/api/living/persona', { fieldFlags: { weightKg: false, bustCm: false } })
  assert.equal(a.status, 200)
  const b = await callApi(api, 'POST', '/api/living/persona', { fieldFlags: { name: false } })
  assert.equal(b.status, 200)
  assert.equal(b.body.fieldFlags.name, false)
  assert.equal(b.body.fieldFlags.weightKg, false, '历史 false 不被重置为 true')
  assert.equal(b.body.fieldFlags.bustCm, false)
  assert.equal(b.body.fieldFlags.heightCm, true)
  const disk = JSON.parse(await fsp.readFile(path.join(livingDir, 'persona.json'), 'utf8'))
  assert.equal(disk.fieldFlags.weightKg, false)
  assert.equal(disk.fieldFlags.name, false)
}))

test('自定义激素：validate 与 normalize 同口径，非法输入明确报错', () => {
  const strict = validateHormoneDraft({ ...DRAFT, halfLifeMin: 99999, curve: { ovulation: 9 }, bias: { ...DRAFT.bias, valence: -9 }, events: { '被夸': 2 } })
  assert.ok(strict.errors.length >= 4, '越界字段逐项报错，不静默裁剪')
  assert.ok(strict.errors.some((e) => e.includes('halfLifeMin')))
  assert.ok(strict.errors.some((e) => e.includes('curve.ovulation')))
  assert.ok(strict.errors.some((e) => e.includes('bias.valence')))
  assert.ok(strict.errors.some((e) => e.includes('events.被夸')))
  const ok = validateHormoneDraft(DRAFT)
  assert.deepEqual(ok.errors, [])
  assert.deepEqual(normalizeCustomHormones([{ ...DRAFT, halfLifeMin: 99999, curve: { ovulation: 9 }, bias: { ...DRAFT.bias, valence: -9 }, events: { '被夸': 2 } }]).length, 0, '越界项归一化时被丢弃')
  assert.deepEqual(normalizeCustomHormones([DRAFT])[0], ok.draft)

  const badCases = [
    { ...DRAFT, id: 'Bad Id' },
    { ...DRAFT, id: 'cortisol' },
    { ...DRAFT, name: '   ' },
    { ...DRAFT, events: { ['x'.repeat(33)]: 0.2 } },
    { ...DRAFT, events: { '被夸': '0.5' } },
    { ...DRAFT, events: { '被夸': true } },
    { ...DRAFT, bias: {}, events: { '被夸': 0 } },
    { ...DRAFT, bias: {}, events: { '': 0.2 } },
    { ...DRAFT, curve: [] },
  ]
  for (const bad of badCases) assert.ok(validateHormoneDraft(bad).errors.length > 0, `应报错：${JSON.stringify(bad).slice(0, 80)}`)
  assert.equal(normalizeCustomHormones([...badCases, DRAFT]).length, 1, '归一化丢弃全部非法项')
  const capped = validateHormoneDraft({ ...DRAFT, name: '名'.repeat(30), note: '注'.repeat(200) })
  assert.equal([...capped.draft.name].length, 20)
  assert.equal([...capped.draft.note].length, 160)
})

test('/physio/hormones API：非法 400、保存可查询、同 id 覆盖、删除', () => withHome(async ({ api }) => {
  const bad = await callApi(api, 'POST', '/api/living/physio/hormones', { draft: { ...DRAFT, id: 'Bad Id' } })
  assert.equal(bad.status, 400)
  assert.ok(Array.isArray(bad.body.errors) && bad.body.errors.length > 0)
  const saved = await callApi(api, 'POST', '/api/living/physio/hormones', { draft: DRAFT })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.customHormones.length, 1)
  const updated = await callApi(api, 'POST', '/api/living/physio/hormones', { draft: { ...DRAFT, name: '暖光素二版', bias: { ...DRAFT.bias, valence: 0.1 } } })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.customHormones.length, 1, '同 id 覆盖而非追加')
  assert.equal(updated.body.customHormones[0].name, '暖光素二版')
  const got = await callApi(api, 'GET', '/api/living/physio/hormones')
  assert.equal(got.body.ok, true)
  assert.equal(got.body.customHormones[0].id, 'warm_glow')
  const del = await callApi(api, 'DELETE', '/api/living/physio/hormones', { id: 'warm_glow' })
  assert.equal(del.status, 200)
  assert.equal(del.body.customHormones.length, 0)
}))

test('立绘尺寸：PNG/JPEG/WebP 头解析与 POST/GET 真实宽高', async () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0x02, 0x00, 0x03, 0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01, 0xff, 0xd9])
  assert.deepEqual(imageSizeFromBuffer(jpeg), { width: 3, height: 2 })
  const webp = Buffer.alloc(30)
  webp.write('RIFF', 0, 'ascii'); webp.write('WEBP', 8, 'ascii'); webp.write('VP8X', 12, 'ascii')
  webp[24] = 0x7f; webp[25] = 0x02; webp[26] = 0x00 // 640
  webp[27] = 0xdf; webp[28] = 0x01; webp[29] = 0x00 // 480
  assert.deepEqual(imageSizeFromBuffer(webp), { width: 640, height: 480 })
  const vp8l = Buffer.alloc(30)
  vp8l.write('RIFF', 0, 'ascii'); vp8l.write('WEBP', 8, 'ascii'); vp8l.write('VP8L', 12, 'ascii')
  vp8l[20] = 0x2f
  const bits = 3 | (2 << 14) // 宽 4、高 3
  vp8l[21] = bits & 0xff; vp8l[22] = (bits >>> 8) & 0xff; vp8l[23] = (bits >>> 16) & 0xff; vp8l[24] = (bits >>> 24) & 0xff
  assert.deepEqual(imageSizeFromBuffer(vp8l), { width: 4, height: 3 })
  assert.deepEqual(imageSizeFromBuffer(Buffer.from('not-an-image')), { width: 0, height: 0 })

  await withHome(async ({ api }) => {
    const r1 = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}` })
    assert.equal(r1.status, 200)
    assert.equal(r1.body.width, 3)
    assert.equal(r1.body.height, 2)
    const g1 = await callApi(api, 'GET', '/api/living/portrait')
    assert.equal(g1.body.width, 3)
    assert.equal(g1.body.height, 2)
    const r2 = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: `data:image/webp;base64,${webp.toString('base64')}` })
    assert.equal(r2.status, 200)
    assert.equal(r2.body.width, 640)
    assert.equal(r2.body.height, 480)
  })
})

test('真实 HTTP：readBody 超限返回 413 JSON，坏 JSON 返回 400，不销毁连接', () => withHome(async ({ api }) => {
  const srv = http.createServer((req, res) => { api.handler(req, res) })
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve))
  const port = srv.address().port
  const post = (bodyText) => new Promise((resolve, reject) => {
    const req = http.request({
      host: '127.0.0.1', port, path: '/api/living/config', method: 'POST',
      headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(bodyText), connection: 'close' },
    }, (res) => {
      let text = ''
      res.on('data', (c) => { text += c })
      res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(text || 'null') }))
    })
    req.on('error', reject)
    req.end(bodyText)
  })
  try {
    const tooLarge = await post(JSON.stringify({ markers: 'x'.repeat(70 * 1024) }))
    assert.equal(tooLarge.status, 413)
    assert.equal(tooLarge.body.ok, false)
    assert.equal(tooLarge.body.code, 'BODY_TOO_LARGE')
    const badJson = await post('{')
    assert.equal(badJson.status, 400)
    assert.equal(badJson.body.code, 'BODY_INVALID')
    const ok = await post(JSON.stringify({ defaultMode: 'daily' }))
    assert.equal(ok.status, 200)
    assert.equal(ok.body.ok, true)
  } finally {
    await new Promise((resolve) => srv.close(resolve))
  }
}))

test('页签排布：隐藏设置页签/隐藏全部页签被拒绝，合法隐藏成功', () => withHome(async ({ api }) => {
  const st = await callApi(api, 'GET', '/api/living/state?sessionId=s1')
  const ids = st.body.panels.map((p) => p.id)
  const hideSettings = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids, hidden: ['settings'] })
  assert.equal(hideSettings.status, 400)
  assert.match(hideSettings.body.error, /设置页签不能隐藏/)
  const hideAll = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids, hidden: ids })
  assert.equal(hideAll.status, 400)
  assert.match(hideAll.body.error, /设置页签不能隐藏|至少保留一个可见页签/)
  const onlySettings = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids, hidden: ids.filter((id) => id !== 'settings') })
  assert.equal(onlySettings.status, 200)
  assert.equal(onlySettings.body.panels.filter((p) => p.visible !== false).map((p) => p.id).join(','), 'settings', '仅剩设置页签可见')
  const hideLast = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids, hidden: ids })
  assert.equal(hideLast.status, 400, '最后一个可见页签不能被隐藏')
  const ok = await callApi(api, 'POST', '/api/living/panels/layout', { order: ids, hidden: ['memory'] })
  assert.equal(ok.status, 200)
  assert.equal(ok.body.panels.find((p) => p.id === 'memory').visible, false)
  assert.equal(ok.body.panels.find((p) => p.id === 'settings').visible, true)
}))

test('插件配置更新串行化：并发批量启停不互相覆盖', () => withHome(async ({ api }) => {
  const list0 = await callApi(api, 'GET', '/api/living/plugins')
  const ids = list0.body.plugins.filter((p) => p.status === 'loaded').slice(0, 3).map((p) => p.id)
  assert.ok(ids.length >= 2, '至少有 2 个已加载内置插件')
  const results = await Promise.all(ids.map((id) => callApi(api, 'POST', '/api/living/plugins/toggle', { id, installed: false })))
  for (const r of results) assert.equal(r.status, 200)
  const list1 = await callApi(api, 'GET', '/api/living/plugins')
  for (const id of ids) assert.equal(list1.body.plugins.find((p) => p.id === id).installed, false, `${id} 停用结果未被并发覆盖`)
}))
