/**
 * dsh-chaoxi · 人设加载
 * 来源优先级：~/.dsh/living/persona.json 的 full（用户自定义）> ~/.dsh/persona-studio/config.json 的原文。
 * 简化人设：~/.dsh/living/persona.json 的 summary（可手写，也可由「AI精简」生成），日常模式优先使用。
 * 不写 persona-studio 的文件，不碰 prime-memory。
 */

import { promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { splitSections, classifySection, renderPersona } from './shared/sections.js'
import { livingPaths, atomicWriteJSON } from './shared/store.js'

const SOURCE_REL = 'persona-studio/config.json'

/** 人物资料字段白名单（顺序即面板展示顺序）。 */
export const PROFILE_TEXT_KEYS = Object.freeze([
  'name', 'nickname', 'birthday', 'zodiac', 'cup', 'bloodType', 'hair', 'eyes', 'note',
])
export const PROFILE_NUM_KEYS = Object.freeze([
  'age', 'heightCm', 'weightKg', 'bustCm', 'waistCm', 'hipCm', 'legCm', 'armCm',
  'shoulderCm', 'thighCm', 'footCm',
])
export const PROFILE_KEYS = Object.freeze([...PROFILE_TEXT_KEYS, ...PROFILE_NUM_KEYS])

function emptyProfile() {
  const p = {}
  for (const k of PROFILE_TEXT_KEYS) p[k] = ''
  for (const k of PROFILE_NUM_KEYS) p[k] = null
  return p
}

/** 真实日历生日校验：YYYY-MM-DD 格式、合理年份（≥1900）、Date 往返一致且不晚于今天。 */
export function isValidBirthday(birthday, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthday || ''))
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (y < 1900 || y > 2200 || mo < 1 || mo > 12 || d < 1 || d > 31) return false
  const dt = new Date(y, mo - 1, d)
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return false
  return dt.getTime() <= now.getTime()
}

/** 白名单键、trim ≤200、数值有限且 0–999、生日必须是真实日历且不晚于今天。 */
export function normalizeProfile(raw) {
  const out = emptyProfile()
  if (!raw || typeof raw !== 'object') return out
  for (const k of PROFILE_TEXT_KEYS) {
    const v = raw[k]
    if (v === undefined || v === null) continue
    out[k] = String(v).trim().slice(0, 200)
  }
  if (out.birthday && !isValidBirthday(out.birthday)) out.birthday = ''
  for (const k of PROFILE_NUM_KEYS) {
    const v = raw[k]
    if (v === undefined || v === null || v === '') continue
    const n = Number(v)
    out[k] = Number.isFinite(n) && n >= 0 && n <= 999 ? Math.round(n * 10) / 10 : null
  }
  return out
}

/** 人物资料 20 键的中文标签、单位与推荐展示顺序（也是提示词注入顺序）。 */
const PROFILE_LABELS = Object.freeze({
  name: '姓名', nickname: '昵称', birthday: '生日', age: '年龄', heightCm: '身高', weightKg: '体重',
  zodiac: '星座', bloodType: '血型', cup: '罩杯', bustCm: '胸围', waistCm: '腰围', hipCm: '臀围',
  legCm: '腿长', armCm: '手长', shoulderCm: '肩宽', thighCm: '大腿围', footCm: '脚码',
  hair: '发色', eyes: '瞳色', note: '备注',
})
const PROFILE_UNITS = Object.freeze({
  age: '岁', heightCm: 'cm', weightKg: 'kg', bustCm: 'cm', waistCm: 'cm', hipCm: 'cm',
  legCm: 'cm', armCm: 'cm', shoulderCm: 'cm', thighCm: 'cm', footCm: 'cm',
})
const PROFILE_ORDER = Object.freeze([
  'name', 'nickname', 'birthday', 'age', 'heightCm', 'weightKg', 'zodiac', 'bloodType', 'cup',
  'bustCm', 'waistCm', 'hipCm', 'legCm', 'armCm', 'shoulderCm', 'thighCm', 'footCm', 'hair', 'eyes', 'note',
])

/**
 * 把人物资料压成一行注入文本：`【人物资料】姓名：…；年龄：…；…`。
 * - 只输出 fieldFlags 未关闭的字段（眼睛开关控制是否随人设注入提示词；仅背面 12 键同时控制人物卡背面显示）；
 * - 生日存在而年龄/星座缺失时按生日推算；
 * - 总长受 cap 限制（默认 600 字），没有可注入字段时返回空串。
 */
export function formatProfileLine(profile, fieldFlags, opts = {}) {
  const p = normalizeProfile(profile)
  if (p.birthday) {
    if (p.age === null) p.age = ageFromBirthday(p.birthday)
    if (!p.zodiac) p.zodiac = zodiacFromBirthday(p.birthday)
  }
  const flags = normalizeFieldFlags(fieldFlags)
  const parts = []
  for (const k of PROFILE_ORDER) {
    if (flags[k] === false) continue
    const v = p[k]
    if (v === null || v === undefined || v === '') continue
    const text = String(v).trim()
    if (!text) continue
    parts.push(`${PROFILE_LABELS[k] || k}：${text}${PROFILE_UNITS[k] || ''}`)
  }
  if (!parts.length) return ''
  const cap = Math.max(40, Number(opts.cap) || 600)
  const out = `【人物资料】${parts.join('；')}`
  const chars = [...out]
  return chars.length <= cap ? out : `${chars.slice(0, cap - 1).join('')}…`
}

export function normalizeFieldFlags(raw) {
  const out = {}
  for (const k of PROFILE_KEYS) out[k] = raw && typeof raw === 'object' && k in raw ? raw[k] !== false : true
  return out
}

/** 生日 → 年龄（没过生日按整年减一）。 */
export function ageFromBirthday(birthday, now = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(birthday || ''))
  if (!m || !isValidBirthday(birthday, now)) return null
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  let age = now.getFullYear() - y
  const before = now.getMonth() + 1 < mo || (now.getMonth() + 1 === mo && now.getDate() < d)
  if (before) age -= 1
  return age >= 0 && age <= 200 ? age : null
}

const ZODIAC = Object.freeze([
  [1, 20, '水瓶座'], [2, 19, '双鱼座'], [3, 21, '白羊座'], [4, 20, '金牛座'],
  [5, 21, '双子座'], [6, 22, '巨蟹座'], [7, 23, '狮子座'], [8, 23, '处女座'],
  [9, 23, '天秤座'], [10, 24, '天蝎座'], [11, 23, '射手座'], [12, 22, '摩羯座'],
])

/** 生日 → 星座；3-21 白羊、12-22 摩羯这类边界按表（当日即换座）。 */
export function zodiacFromBirthday(birthday) {
  if (!isValidBirthday(birthday)) return ''
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(birthday || ''))
  if (!m) return ''
  const mo = Number(m[1]), d = Number(m[2])
  const cur = ZODIAC[mo - 1]
  if (d >= cur[1]) return cur[2]
  return ZODIAC[(mo - 2 + 12) % 12][2]
}

function dshHome(env = process.env) {
  return env.DSH_HOME && env.DSH_HOME.trim() ? env.DSH_HOME.trim() : path.join(os.homedir(), '.dsh')
}

function personaSourceFile() {
  return path.join(dshHome(), SOURCE_REL)
}

/** 读 persona-studio 人设原文；文件不存在返回 null（不报错）。 */
export async function readPersonaSource() {
  const file = personaSourceFile()
  try {
    // 去掉 BOM：Windows 上别的程序写 UTF-8 常带前后 BOM，JSON.parse 会直接抛。
    let raw = await fsp.readFile(file, 'utf8')
    raw = raw.replace(/^\uFEFF/, '')
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) return null
    return { file, text: parsed.text, enabled: parsed.enabled !== false }
  } catch {
    return null
  }
}

/** 读用户自定义人设文件（living/persona.json）：{ full, summary, profile, fieldFlags }。 */
export async function readPersonaStore() {
  try {
    const raw = await fsp.readFile(livingPaths().personaFile, 'utf8')
    const j = JSON.parse(raw.replace(/^\uFEFF/, ''))
    return {
      full: j && typeof j.full === 'string' ? j.full : '',
      summary: j && typeof j.summary === 'string' ? j.summary : '',
      profile: normalizeProfile(j && j.profile),
      fieldFlags: normalizeFieldFlags(j && j.fieldFlags),
      updatedAt: j && typeof j.updatedAt === 'string' ? j.updatedAt : null,
    }
  } catch {
    return { full: '', summary: '', profile: normalizeProfile(null), fieldFlags: normalizeFieldFlags(null), updatedAt: null }
  }
}

let personaWriteChain = Promise.resolve()

/** 写 living/persona.json（只写传进来的字段，未传的保持原值；profile 按传入对象整体覆盖键）。串行化避免并发读-改-写互相覆盖。 */
export function writePersonaStore(patch = {}) {
  const run = async () => {
    const cur = await readPersonaStore()
    const next = {
      full: patch.full !== undefined ? String(patch.full) : cur.full,
      summary: patch.summary !== undefined ? String(patch.summary) : cur.summary,
      profile: patch.profile !== undefined ? normalizeProfile({ ...cur.profile, ...patch.profile }) : cur.profile,
      fieldFlags: patch.fieldFlags !== undefined ? normalizeFieldFlags({ ...cur.fieldFlags, ...patch.fieldFlags }) : cur.fieldFlags,
      updatedAt: new Date().toISOString(),
    }
    const of = livingPaths()
    await fsp.mkdir(of.root, { recursive: true })
    await atomicWriteJSON(of.personaFile, next)
    return next
  }
  const pending = personaWriteChain.then(run, run)
  personaWriteChain = pending.catch(() => {})
  return pending
}

import { callLLM } from './shared/llm.js'

/** 显式触发：让模型把全量人设压成简化人设。 */
export async function summarizePersona(ctx, fullText) {
  const system = '你是角色人设整理助手。把用户给出的完整人设精简为「日常模式」使用的简化人设：保留姓名、年龄、种族、自称与称呼、说话方式与口吻特点、性格核心、与用户的关系、关键喜好与日常运行规则；删去大段外貌、身体与衣着细节描写。用角色设定档案的口吻输出纯文本，1200 字以内，不要解释、不要寒暄。'
  return callLLM(ctx, { system, userText: fullText, maxTokens: 2000, temperature: 0.4 })
}

/** 给分节打上类别（core / detail / lore / intimacy）。 */
function withClass(sections) {
  return sections.map((s) => ({ ...s, class: classifySection(s.title) }))
}

/**
 * 把 ctx.living.renderPersona / personaSections / personaInfo / personaData / savePersona 挂上去。
 * 由 index.js 在 ctx.provide('living') 之后调用。
 */
export function attachPersona(ctx) {
  let cache = { raw: null, sections: [], degraded: false }
  let loadCache = { at: 0, value: null }

  async function load() {
    if (loadCache.value && Date.now() - loadCache.at < 300) return loadCache.value
    const src = await readPersonaSource()
    const store = await readPersonaStore()
    const srcActive = Boolean(src && src.enabled)
    const customFull = store.full.trim() ? store.full : ''
    const full = customFull || (srcActive ? src.text : '')
    const value = {
      found: Boolean(full && full.trim()),
      full,
      summary: store.summary.trim(),
      source: customFull ? 'custom' : (srcActive ? 'persona-studio' : ''),
      sourceFile: src ? src.file : personaSourceFile(),
      profile: store.profile,
      fieldFlags: store.fieldFlags,
      updatedAt: store.updatedAt,
    }
    loadCache = { at: Date.now(), value }
    return value
  }

  function sectionsOf(full) {
    if (cache.raw === full) return cache
    const { sections, degraded } = splitSections(full)
    cache = { raw: full, sections: withClass(sections), degraded }
    return cache
  }

  /** core 在每轮 composeTurn 里调用它。 */
  async function render(mode, userText = '') {
    const cfg = ctx.living.config
    const st = await load()
    const profileLine = formatProfileLine(st.profile, st.fieldFlags)
    const withProfile = (text) => (text ? (profileLine ? `${text}\n${profileLine}` : text) : profileLine)
    const markers = Boolean(cfg.markers)
    if (mode === 'daily' && st.summary) {
      const body = markers ? `<living:persona mode="daily">\n${st.summary}\n</living:persona>` : st.summary
      return withProfile(body)
    }
    if (!st.found) return profileLine
    const { sections } = sectionsOf(st.full)
    if (!sections.length) return withProfile('')
    const out = renderPersona({ mode, sections, userText, between: '\n\n', markers })
    return withProfile(out.text)
  }

  ctx.living.renderPersona = render

  // 供 UI/调试读取：当前分节概览（不含全文，避免大）。
  ctx.living.personaSections = async () => {
    const st = await load()
    const { sections, degraded } = st.found ? sectionsOf(st.full) : { sections: [], degraded: false }
    return {
      found: st.found,
      source: st.source,
      degraded,
      total: sections.length,
      summaryChars: st.summary.length,
      sections: sections.map((s) => ({ id: s.id, title: s.title, class: s.class, chars: s.chars })),
    }
  }
  // 同时挂一个别名给 /api/living/state 用
  ctx.living.personaInfo = ctx.living.personaSections

  // 人设页：读写全量/简化人设
  ctx.living.personaData = async () => {
    const st = await load()
    const profile = { ...st.profile }
    if (profile.birthday) {
      if (profile.age === null) profile.age = ageFromBirthday(profile.birthday)
      if (!profile.zodiac) profile.zodiac = zodiacFromBirthday(profile.birthday)
    }
    return {
      found: st.found,
      source: st.source,
      sourceFile: st.sourceFile,
      full: st.found ? st.full : '',
      summary: st.summary,
      profile,
      fieldFlags: st.fieldFlags,
      profileInject: true,
      updatedAt: st.updatedAt,
      chars: { full: st.found ? st.full.length : 0, summary: st.summary.length },
    }
  }
  ctx.living.savePersona = async (patch = {}) => {
    await writePersonaStore(patch)
    cache = { raw: null, sections: [], degraded: false }
    loadCache = { at: 0, value: null }
    return ctx.living.personaData()
  }
}
