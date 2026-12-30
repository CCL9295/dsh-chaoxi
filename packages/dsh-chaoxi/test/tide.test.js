/**
 * dsh-chaoxi · 潮汐单测（D1）：周期 / 昼夜 / 激素 / 生理推进 / 潮汐行 / 分类 / 行为参数 / 遮罩
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { cycleState, normalizeCycle, estradiolAt, progesteroneAt } from '../shared/cycle.js'
import { circadianState, isAsleep, normalizeCircadian } from '../shared/circadian.js'
import { HORMONE_KEYS, DEFAULT_HORMONES, softDelta, habitMultiplier, EVENT_HORMONE_DELTA } from '../shared/hormones.js'
import { createPhysio, advancePhysio, applyEventToPhysio, formatTideLine, normalizePhysioConfig, hormoneBias } from '../shared/physiology.js'
import { classifyEvent } from '../shared/classify.js'
import { outbound, influences } from '../shared/behavior.js'
import { outerWordOf, innerWordOf, softOf } from '../shared/mask.js'

const local = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime()
const CYC = { enabled: true, lastStart: '2026-12-01', lengthDays: 28, periodDays: 5, jitterDays: 0 }

test('周期：周期日 / 相位随日期推进；E2 排卵前峰、P4 黄体峰', () => {
  const d3 = cycleState(CYC, local(2026, 12, 3))
  assert.equal(d3.day, 3)
  assert.equal(d3.phase, 'menstrual')
  assert.ok(d3.flow > 0 && d3.pain > 0 && d3.prostaglandin > 0)
  const d10 = cycleState(CYC, local(2026, 12, 10))
  assert.equal(d10.phase, 'follicular')
  assert.ok(d10.estradiol > 0.3)
  const d14 = cycleState(CYC, local(2026, 12, 14))
  assert.equal(d14.phase, 'ovulation')
  assert.equal(d14.fertile, true)
  assert.ok(d14.lh > 0.5, 'LH 峰在排卵日附近')
  const d17 = cycleState(CYC, local(2026, 12, 17))
  assert.equal(d17.phase, 'luteal')
  assert.ok(d17.progesterone > 0.3, '黄体期孕酮上升')
  const d27 = cycleState(CYC, local(2026, 12, 27))
  assert.equal(d27.phase, 'premenstrual')
  assert.ok(d27.pms > 0, '经前综合征强度 > 0')
  assert.ok(estradiolAt(13) >= estradiolAt(3))
  assert.ok(progesteroneAt(21) > progesteroneAt(13))
})

test('周期：关闭 / lastStart 非法 / 未来日期都不崩', () => {
  const off = cycleState({ enabled: false, lastStart: '2026-12-01' }, local(2026, 12, 3))
  assert.equal(off.phase, 'none')
  assert.equal(off.estradiol, 0)
  const bad = cycleState({ enabled: true, lastStart: 'not-a-date' }, local(2026, 12, 3))
  assert.equal(bad.phase, 'none')
  const future = cycleState({ enabled: true, lastStart: '2027-01-01' }, local(2026, 12, 10))
  assert.ok(future.day >= 1 && future.day <= 28)
  assert.ok(future.estradiol >= 0 && future.estradiol <= 1)
  assert.equal(normalizeCycle({ lengthDays: 100, periodDays: -3 }).lengthDays, 35)
})

test('昼夜：皮质醇晨峰、褪黑素夜间高、清醒/睡着判定', () => {
  const cfg = normalizeCircadian({ wakeTime: '07:00', sleepTime: '23:30' })
  const morning = circadianState(cfg, local(2026, 12, 3, 7) + 35 * 60000)
  const night = circadianState(cfg, local(2026, 12, 3, 2))
  assert.ok(morning.cortisol > night.cortisol)
  assert.ok(night.melatonin > morning.melatonin)
  assert.equal(isAsleep(local(2026, 12, 3, 2), cfg), true)
  assert.equal(isAsleep(local(2026, 12, 3, 12), cfg), false)
})

test('激素：软饱和边际递减 + 习惯化 + 事件表覆盖核心事件', () => {
  const up1 = softDelta(0.3, 15) - 0.3
  const up2 = softDelta(0.7, 15) - 0.7
  assert.ok(up1 > 0 && up2 > 0 && up2 < up1, '越高越难升（软饱和）')
  const dn1 = 0.5 - softDelta(0.5, -15)
  assert.ok(dn1 > 0)
  assert.equal(softDelta(0.5, 0), 0.5)
  assert.equal(HORMONE_KEYS.length, 17)
  for (const k of ['被夸', '被批评', '安慰', '亲近', '性高潮', '争吵', '休息', '饿了']) assert.ok(EVENT_HORMONE_DELTA[k], '事件→激素：' + k)
  const now = local(2026, 12, 3)
  const events = [{ type: '被夸', at: new Date(now).toISOString() }, { type: '被夸', at: new Date(now).toISOString() }]
  assert.ok(habitMultiplier(events, '被夸', now) < 1)
  assert.equal(habitMultiplier(events, '被夸', now + 31 * 60000), 1, '超过 30 分钟窗口不习惯化')
})

test('生理：创建 / 推进（逐小时 == 一次推进）/ 事件增量 / 需求边界', () => {
  const t0 = local(2026, 12, 3, 10)
  const p = createPhysio(t0)
  assert.equal(Object.keys(p.hormones).length, 17)
  assert.equal(p.needs.energy, 60)
  assert.ok(p.vitals.tempC > 36)
  const once = advancePhysio(p, t0 + 2 * 3600000)
  const stepwise = advancePhysio(advancePhysio(p, t0 + 3600000), t0 + 2 * 3600000)
  assert.deepEqual(stepwise.needs, once.needs, '逐小时调用 == 一次调用（需求）')
  assert.deepEqual(stepwise.hormones, once.hormones, '逐小时调用 == 一次调用（激素）')
  assert.ok(once.needs.hunger > p.needs.hunger, '时间流逝会饿')
  const p2 = applyEventToPhysio(p, '被夸', 5, t0)
  assert.ok(p2.hormones.dopamine > p.hormones.dopamine)
  assert.ok(p2.hormones.dopamine <= 1)
  const p3 = applyEventToPhysio(p, '饿了', 2, t0)
  assert.ok(p3.needs.hunger > p.needs.hunger)
  const norm = normalizePhysioConfig({ baseline: { sleepNeedHours: 99, reactivity: 3 } })
  assert.equal(norm.baseline.sleepNeedHours, 12)
  assert.equal(norm.baseline.reactivity, 1)
})

test('激素偏置：有界（≤0.125）、方向合理', () => {
  const base = hormoneBias({ ...DEFAULT_HORMONES }, {}, { fatigue: 10 })
  for (const [k, v] of Object.entries(base)) assert.ok(Math.abs(v) <= 0.125, '偏置有界：' + k)
  const highCort = hormoneBias({ ...DEFAULT_HORMONES, cortisol: 0.9 }, {}, { fatigue: 10 })
  const lowCort = hormoneBias({ ...DEFAULT_HORMONES, cortisol: 0.15 }, {}, { fatigue: 10 })
  assert.ok(highCort.valence < lowCort.valence)
  assert.ok(highCort.anxiety > lowCort.anxiety)
  assert.ok(highCort.control < lowCort.control)
})

test('潮汐行：优先级 + 遮罩双层词 + 字数上限', () => {
  const t = local(2026, 12, 3)
  const p = createPhysio(t, CYC)
  p.cycle = { ...cycleState(CYC, t), pain: 0.5, phase: 'menstrual' }
  p.needs.pain = 80
  p.needs.hunger = 75
  p.needs.thirst = 70
  const a = { episode: { label: '委屈', inner: '委屈', outer: '没什么' }, security: 20, valence: -0.3, arousal: 0.3, control: 0.4, fatigue: 0.2, social: 0.3, affection: 0.3, passion: 0.05, playfulness: 0.1, shyness: 0.3, anxiety: 0.1, pride: 0.1, tender: 0.05 }
  const line = formatTideLine(p, a, 80)
  assert.ok(line.startsWith('【潮汐】'))
  assert.ok(line.includes('小腹坠痛'), '经期疼痛进潮汐行')
  assert.ok(line.includes('嘴上：没什么'), '遮罩外层词')
  assert.ok(line.includes('心里：委屈'), '遮罩内层词')
  assert.ok(line.includes('饿 75'), '超阈值数值')
  assert.ok(line.includes('渴 70'), '数值最多两个：饿与渴')
  assert.ok([...line].length <= 80)
  const shortLine = formatTideLine(p, a, 10)
  assert.equal([...shortLine].length, 10, 'cap 截断到码点数')
})

test('遮罩：三档外层词（80 直说 / 50 半嘴软 / 20 嘴硬）', () => {
  assert.equal(outerWordOf('委屈', 80), '委屈')
  assert.equal(outerWordOf('委屈', 50), '没事啦')
  assert.equal(outerWordOf('委屈', 20), '没什么')
  assert.equal(outerWordOf('想黏你', 80), '想黏你')
  assert.equal(outerWordOf('想黏你', 50), '才没有呢')
  assert.equal(outerWordOf('想黏你', 20), '才没有')
  assert.equal(innerWordOf('黏人'), '想黏你')
  assert.ok(softOf(80) > softOf(20), '安全感越低 soft 越低、嘴越硬')
})

test('事件分类：被夸要带对象，泛词不算；强度 1–5', () => {
  assert.equal(classifyEvent('你好厉害呀').type, '被夸')
  assert.equal(classifyEvent('今天天气不错').type, '互动', '泛词没有对象不算被夸')
  assert.equal(classifyEvent('抱抱').type, '亲近')
  assert.equal(classifyEvent('晚安').type, '休息')
  assert.equal(classifyEvent('哈哈哈哈！！！').intensity >= 3, true)
  assert.equal(classifyEvent('').type, '互动')
})

test('行为参数：四个量在 0–1 且方向合理；注解 ≤16 字', () => {
  const b = outbound({ valence: 0.3, arousal: 0.4, fatigue: 0.1, affection: 0.6, anxiety: 0.05, social: 0.6 }, { needs: { sleepiness: 30 } })
  for (const k of ['delay', 'verbosity', 'urge', 'cling']) assert.ok(b[k] >= 0 && b[k] <= 1, k)
  const sleepy = outbound({ valence: 0, arousal: 0.1, fatigue: 0.1, affection: 0.3, anxiety: 0.05, social: 0.4 }, { needs: { sleepiness: 85 } })
  assert.ok(sleepy.delay > b.delay)
  const inf = influences({ valence: 0, arousal: 0.2, fatigue: 0.1 }, { needs: { sleepiness: 85, hunger: 20 } })
  assert.ok(inf.length === 1 && [...inf[0]].length <= 16 && inf[0].includes('困到'))
})