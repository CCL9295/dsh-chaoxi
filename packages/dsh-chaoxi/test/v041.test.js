/**
 * dsh-chaoxi v0.4.1 单测：立绘 / 人物资料 / 世界层大文本 / 日志清空 / 页签顺序 / 废弃能力
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { apply, modeChipEnabled, VERSION } from '../index.js'
import { normalizeConfig, SCHEMA_VERSION } from '../shared/schema.js'
import { normalizeProfile, normalizeFieldFlags, ageFromBirthday, zodiacFromBirthday, formatProfileLine, PROFILE_KEYS } from '../persona.js'
import { formatWorldLine } from '../shared/world.js'
import { localDayKey } from '../shared/store.js'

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
  const home = await fsp.mkdtemp(path.join(os.tmpdir(), 'living-v041-'))
  const prev = process.env.DSH_HOME
  process.env.DSH_HOME = home
  try {
    const { ctx, routes } = makeCtx()
    await apply(ctx)
    return await fn({ home, api: routes[0], ctx, livingDir: path.join(home, 'living') })
  } finally {
    if (prev === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = prev
  }
}

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

test('版本与输入框 chip：0.4.1、modeChipEnabled=false、normalizeConfig 强制关闭 composerChip', () => {
  assert.equal(VERSION, '0.4.1')
  assert.equal(SCHEMA_VERSION, 4)
  assert.equal(modeChipEnabled(), false)
  assert.equal(normalizeConfig({ ui: { composerChip: true } }).ui.composerChip, false)
})

test('人物资料：默认 profile 完整、fieldFlags 全开、数字与生日校验', () => {
  const p = normalizeProfile({ name: ' 小澄 ', heightCm: 158.34, weightKg: '50.5', birthday: '2000-03-21', bogus: 1 })
  assert.equal(p.name, '小澄')
  assert.equal(p.heightCm, 158.3)
  assert.equal(p.weightKg, 50.5)
  assert.equal(p.bogus, undefined)
  assert.equal(p.birthday, '2000-03-21')
  assert.equal(normalizeProfile({ heightCm: 2000 }).heightCm, null)
  assert.equal(normalizeProfile({ birthday: '2000/03/21' }).birthday, '')
  const flags = normalizeFieldFlags({ weightKg: false })
  assert.equal(flags.weightKg, false)
  assert.equal(flags.name, true)
  assert.equal(Object.keys(flags).length, PROFILE_KEYS.length)
})

test('生日推算：年龄过生日边界、星座 3-21 白羊 / 12-22 摩羯', () => {
  assert.equal(ageFromBirthday('2000-03-21', new Date(2026, 2, 20)), 25)
  assert.equal(ageFromBirthday('2000-03-21', new Date(2026, 2, 21)), 26)
  assert.equal(ageFromBirthday('bad', new Date(2026, 0, 1)), null)
  assert.equal(zodiacFromBirthday('2000-03-21'), '白羊座')
  assert.equal(zodiacFromBirthday('2000-03-20'), '双鱼座')
  assert.equal(zodiacFromBirthday('2000-12-22'), '摩羯座')
  assert.equal(zodiacFromBirthday('2000-12-21'), '射手座')
})

test('/portrait：空态 → 写入 → 读取扁平字段 → 删除 → 回到空态', () => withHome(async ({ api }) => {
  const empty = await callApi(api, 'GET', '/api/living/portrait')
  assert.equal(empty.status, 200)
  assert.equal(empty.body.ok, true)
  assert.equal(empty.body.dataUrl, '')
  assert.equal('portrait' in empty.body, false, '不再重复返回 portrait 负载')

  const saved = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: PNG })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.ok, true)
  assert.equal(saved.body.mime, 'image/png')
  assert.equal(saved.body.dataUrl, PNG)
  assert.equal('portrait' in saved.body, false, 'POST 不再重复返回 portrait 负载')

  const got = await callApi(api, 'GET', '/api/living/portrait')
  assert.equal(got.status, 200)
  assert.equal(got.body.dataUrl, PNG)
  assert.equal(got.body.mime, 'image/png')
  assert.equal(got.body.width, 1)
  assert.equal(got.body.height, 1)
  assert.equal(got.body.updatedAt, saved.body.updatedAt)
  assert.equal('portrait' in got.body, false)

  const del = await callApi(api, 'DELETE', '/api/living/portrait')
  assert.equal(del.status, 200)
  assert.equal(del.body.ok, true)
  const after = await callApi(api, 'GET', '/api/living/portrait')
  assert.equal(after.body.dataUrl, '')
}))

test('/portrait：非法 dataUrl（非图片/不支持 MIME/空串）一律 400', () => withHome(async ({ api }) => {
  for (const bad of ['', 'hello', 'data:text/plain;base64,aGk=', 'data:image/gif;base64,R0lGODlhAQABAAAAACw=']) {
    const r = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: bad })
    assert.equal(r.status, 400, `bad dataUrl should be 400: ${bad.slice(0, 24)}`)
    assert.equal(r.body.ok, false)
  }
  const empty = await callApi(api, 'GET', '/api/living/portrait')
  assert.equal(empty.body.dataUrl, '')
}))

test('/portrait：base64 解码后超过 2MB 返回 400 且不落盘', () => withHome(async ({ api }) => {
  const pngHead = Buffer.from(PNG.split(',')[1], 'base64')
  const big = Buffer.alloc(2 * 1024 * 1024 + 1024, 0)
  pngHead.copy(big)
  const huge = `data:image/png;base64,${big.toString('base64')}`
  const r = await callApi(api, 'POST', '/api/living/portrait', { dataUrl: huge })
  assert.equal(r.status, 400)
  assert.match(String(r.body.error || ''), /2MB/)
  const got = await callApi(api, 'GET', '/api/living/portrait')
  assert.equal(got.body.dataUrl, '')
}))

test('persona 旧文件迁移：缺 profile/fieldFlags 自动补默认，profileInject 为 true', () => withHome(async ({ api, livingDir }) => {
  await fsp.mkdir(livingDir, { recursive: true })
  await fsp.writeFile(path.join(livingDir, 'persona.json'), JSON.stringify({ full: '旧版全量人设', summary: '旧版简化人设' }), 'utf8')
  const r = await callApi(api, 'GET', '/api/living/persona')
  assert.equal(r.status, 200)
  assert.equal(r.body.full, '旧版全量人设')
  assert.equal(r.body.summary, '旧版简化人设')
  assert.equal(r.body.profileInject, true)
  assert.equal(r.body.profile.name, '')
  assert.equal(r.body.profile.heightCm, null)
  assert.equal(r.body.fieldFlags.name, true)
  assert.equal(r.body.fieldFlags.weightKg, true)
  const raw = JSON.parse(await fsp.readFile(path.join(livingDir, 'persona.json'), 'utf8'))
  assert.equal(raw.full, '旧版全量人设', 'GET 不破坏旧文件')
}))

test('POST /persona：profile 落盘、后续局部更新不丢 fieldFlags 与其它 profile 键', () => withHome(async ({ api, livingDir }) => {
  const first = await callApi(api, 'POST', '/api/living/persona', { profile: { name: '小澄', heightCm: 150, birthday: '1999-03-21' } })
  assert.equal(first.status, 200)
  assert.equal(first.body.profile.heightCm, 150)
  assert.equal(first.body.profile.age, ageFromBirthday('1999-03-21'))
  assert.equal(first.body.profile.zodiac, '白羊座')
  assert.equal(first.body.profileInject, true)

  const flag = await callApi(api, 'POST', '/api/living/persona', { fieldFlags: { weightKg: false, bustCm: false } })
  assert.equal(flag.status, 200)
  assert.equal(flag.body.fieldFlags.weightKg, false)
  assert.equal(flag.body.fieldFlags.bustCm, false)

  const second = await callApi(api, 'POST', '/api/living/persona', { profile: { heightCm: 155 } })
  assert.equal(second.status, 200)
  assert.equal(second.body.profile.heightCm, 155)
  assert.equal(second.body.profile.name, '小澄', '未传的 profile 键保留')
  assert.equal(second.body.fieldFlags.weightKg, false, 'fieldFlags 不丢')
  assert.equal(second.body.fieldFlags.bustCm, false)

  const disk = JSON.parse(await fsp.readFile(path.join(livingDir, 'persona.json'), 'utf8'))
  assert.equal(disk.profile.heightCm, 155)
  assert.equal(disk.profile.name, '小澄')
  assert.equal(disk.fieldFlags.weightKg, false)
  assert.equal(disk.fieldFlags.bustCm, false)
}))

test('POST /world：20KB 设定原样保存不截断，注入文本仍被压到 ≤240 字', () => withHome(async ({ api }) => {
  const setting = '海'.repeat(20 * 1024)
  const r = await callApi(api, 'POST', '/api/living/world', { worldview: { setting, places: [{ name: '旧书店' }] } })
  assert.equal(r.status, 200)
  assert.equal(r.body.world.worldview.setting.length, 20 * 1024)
  const got = await callApi(api, 'GET', '/api/living/world')
  assert.equal(got.body.world.worldview.setting.length, 20 * 1024)
  const line = formatWorldLine(got.body.world, Date.now())
  assert.ok([...line].length <= 240, `注入长度 ${[...line].length} 应 ≤240`)
  assert.ok(line.startsWith('【她的世界】'))
}))

test('panelList：包含 log 且排在 settings 之后', () => withHome(async ({ api }) => {
  const r = await callApi(api, 'GET', '/api/living/state?sessionId=test-sid')
  assert.equal(r.status, 200)
  const ids = r.body.panels.map((p) => p.id)
  assert.ok(ids.includes('log'))
  assert.ok(ids.indexOf('settings') >= 0 && ids.indexOf('log') > ids.indexOf('settings'))
}))

test('DELETE /log：返回删除条数，二次删除为 0，GET 变空', () => withHome(async ({ api, livingDir }) => {
  const dir = path.join(livingDir, 'log')
  await fsp.mkdir(dir, { recursive: true })
  const day = localDayKey(new Date())
  const lines = ['turn', 'persona', 'error'].map((kind, i) => JSON.stringify({ t: new Date().toISOString(), kind, detail: { i } })).join('\n') + '\n'
  await fsp.writeFile(path.join(dir, `${day}.jsonl`), lines, 'utf8')
  const before = await callApi(api, 'GET', '/api/living/log?lines=200')
  assert.equal(before.status, 200)
  assert.ok(before.body.lines.length >= 3)
  assert.ok(String(before.body.file).endsWith(`${day}.jsonl`))

  const del1 = await callApi(api, 'DELETE', '/api/living/log')
  assert.equal(del1.status, 200)
  assert.ok(del1.body.removed >= 3)
  const after = await callApi(api, 'GET', '/api/living/log?lines=200')
  assert.equal(after.body.lines.length, 0)
  const del2 = await callApi(api, 'DELETE', '/api/living/log')
  assert.equal(del2.body.removed, 0)
}))

test('人物资料注入：formatProfileLine 只输出开启字段并带单位/推算，renderPersona 追加到人设后', () => withHome(async ({ api, ctx }) => {
  const line = formatProfileLine(
    { name: '小澄', birthday: '2000-06-01', heightCm: 160, cup: 'C', hair: '墨黑', note: '安静' },
    { cup: false, note: false },
  )
  assert.ok(line.startsWith('【人物资料】'))
  assert.ok(line.includes('姓名：小澄'))
  assert.ok(line.includes('年龄：26岁'))
  assert.ok(line.includes('星座：双子座'))
  assert.ok(line.includes('身高：160cm'))
  assert.ok(line.includes('发色：墨黑'))
  assert.ok(!line.includes('罩杯'), '关闭的字段不注入')
  assert.ok(!line.includes('备注'), '关闭的字段不注入')
  assert.equal(formatProfileLine({}, {}), '')
  assert.ok([...formatProfileLine({ note: '长'.repeat(900) }, {})].length <= 600)

  await callApi(api, 'POST', '/api/living/persona', { full: '- 说话方式：简短\n- 性格：安静', summary: '小澄，话少。', profile: { name: '小澄', birthday: '2000-06-01', heightCm: 160, hair: '墨黑', eyes: '金橙' }, fieldFlags: { eyes: false } })
  const text = await ctx.living.renderPersona('daily', '')
  assert.ok(text.includes('小澄，话少。'))
  assert.ok(text.includes('【人物资料】'))
  assert.ok(text.includes('身高：160cm'))
  assert.ok(text.includes('发色：墨黑'))
  assert.ok(!text.includes('瞳色'), '眼睛开关关闭后不注入')
  const rp = await ctx.living.renderPersona('roleplay', '')
  assert.ok(rp.includes('【人物资料】') && rp.includes('发色：墨黑'))
}))

test('废弃能力：DELETE /schema/hormone/ai-draft 已移除并返回 404', () => withHome(async ({ api }) => {
  const r = await callApi(api, 'DELETE', '/api/living/schema/hormone/ai-draft')
  assert.equal(r.status, 404)
}))
