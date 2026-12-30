/**
 * dsh-chaoxi · 共享 schema
 * 三档模式（daily / roleplay / girlfriend）、每插件每模式 enabled/intensity/injectCap、
 * 面板排布（panels）、潮汐生理配置（physio）。
 */

import { normalizePhysioConfig, normalizePhysio } from './physiology.js'
import { ensureAffectV2 } from './affect.js'

export const SCHEMA_VERSION = 4

export const DEFAULT_PHYSIO_CONFIG = Object.freeze(normalizePhysioConfig({}))

/** 三档模式：日常（默认、优先）= 有脸色但不影响办公；角色扮演 = 完整入戏、没有自己的世界；女友 = 全天候仿真。 */
export const MODE = Object.freeze({
  DAILY: 'daily',
  ROLEPLAY: 'roleplay',
  GIRLFRIEND: 'girlfriend',
})

export const MODES = Object.freeze([MODE.DAILY, MODE.ROLEPLAY, MODE.GIRLFRIEND])

export const MODE_LABEL = Object.freeze({
  daily: '日常',
  roleplay: '角色扮演',
  girlfriend: '女友',
})

export function isMode(v) {
  return v === MODE.DAILY || v === MODE.ROLEPLAY || v === MODE.GIRLFRIEND
}

const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i

function clampNumber(v, min, max, fallback) {
  const n = Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function normalizeModeOverride(v) {
  const out = {}
  if (!v || typeof v !== 'object') return out
  if (typeof v.enabled === 'boolean') out.enabled = v.enabled
  if (v.intensity !== undefined) out.intensity = clampNumber(v.intensity, 0, 1, 0.5)
  if (v.injectCap !== undefined) out.injectCap = Math.round(clampNumber(v.injectCap, 0, 4000, 80))
  return out
}

/** 每插件覆盖：{ installed?: boolean, modes?: { daily|roleplay|girlfriend: {enabled?,intensity?,injectCap?} } } */
export function normalizePlugins(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    if (!PLUGIN_ID_RE.test(id) || !v || typeof v !== 'object') continue
    const rec = {}
    if (typeof v.installed === 'boolean') rec.installed = v.installed
    if (v.modes && typeof v.modes === 'object') {
      const modes = {}
      for (const m of MODES) {
        if (v.modes[m] === undefined) continue
        const o = normalizeModeOverride(v.modes[m])
        if (Object.keys(o).length) modes[m] = o
      }
      if (Object.keys(modes).length) rec.modes = modes
    }
    out[id] = rec
  }
  return out
}

/** 面板排布：{ order: string[], hidden: string[] }。设置页始终可见，不允许被写入 hidden。 */
export function normalizePanels(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const arr = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string' && x.length <= 160))].slice(0, 200) : [])
  return { order: arr(r.order), hidden: arr(r.hidden).filter((id) => id !== 'settings') }
}

export const DEFAULT_CONFIG = Object.freeze({
  /** 新会话继承的默认模式（改它不动已存在的会话）。 */
  defaultMode: MODE.DAILY,
  /** 对话框 chip 显隐（v0.4.1 起固定 false：输入栏不再挂模式 chip）。 */
  ui: Object.freeze({ composerChip: false }),
  /** 每插件每模式覆盖。{} 表示全用插件自带的 modeDefaults。 */
  plugins: Object.freeze({}),
  /** 面板排布（排序 / 隐藏）。 */
  panels: Object.freeze({ order: [], hidden: [] }),
  /** v0.3.1：潮汐生理配置。 */
  physio: DEFAULT_PHYSIO_CONFIG,
  /** v0.3.2：关系/性格/共情/主动 等的注入开关（都默认关，只采集）。 */
  traits: Object.freeze({ inject: false }),
  promises: Object.freeze({ inject: false }),
  ledger: Object.freeze({ inject: false }),
  empathy: Object.freeze({ inject: false }),
  topics: Object.freeze({ inject: false }),
  continuity: Object.freeze({ inject: false }),
  proactive: Object.freeze({
    enabled: false, trial: true, quietStart: 23, quietEnd: 7,
    idleMin: 120, baseProb: 0.2,
  }),
  thinking: Object.freeze({ learn: false }),
  /** 注入文本是否加 `<living:...>` 边界标签。 */
  markers: true,
  /** 日志开关（排查用，默认开）。 */
  log: true,
  /** v0.4：统一记忆配置（角色 + 工作双域；默认纯本地规则，不调模型）。 */
  memory: Object.freeze({ injectWork: true, maxHits: 8, dailyWrites: 8, distillLLM: false }),
  /** v0.4：世界层（覆盖/补充；是否注入仍由 world.native 插件按模式开关决定）。 */
  world: Object.freeze({ inject: true }),
})

function optBool(v, fb) { return typeof v === 'boolean' ? v : fb }
function optNum(v, min, max, fb) { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb }

/** 把用户/配置文件里的 config 揉进默认值，未知键原样保留。 */
export function normalizeConfig(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const pick = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {})
  const ui = pick(r.ui)
  const pro = pick(r.proactive)
  const {
    affect: _a, body: _b, recall: _c, slots: _d,
    ...rest
  } = r
  return {
    ...DEFAULT_CONFIG,
    ...rest,
    defaultMode: isMode(r.defaultMode) ? r.defaultMode : DEFAULT_CONFIG.defaultMode,
    ui: { ...DEFAULT_CONFIG.ui, ...ui, composerChip: false },
    plugins: normalizePlugins(r.plugins),
    panels: normalizePanels(r.panels),
    physio: normalizePhysioConfig(r.physio),
    traits: { inject: optBool(pick(r.traits).inject, false) },
    promises: { inject: optBool(pick(r.promises).inject, false) },
    ledger: { inject: optBool(pick(r.ledger).inject, false) },
    empathy: { inject: optBool(pick(r.empathy).inject, false) },
    topics: { inject: optBool(pick(r.topics).inject, false) },
    continuity: { inject: optBool(pick(r.continuity).inject, false) },
    proactive: {
      enabled: optBool(pro.enabled, false),
      trial: optBool(pro.trial, true),
      quietStart: optNum(pro.quietStart, 0, 23, 23),
      quietEnd: optNum(pro.quietEnd, 0, 23, 7),
      idleMin: optNum(pro.idleMin, 5, 720, 120),
      baseProb: optNum(pro.baseProb, 0, 1, 0.2),
    },
    thinking: { learn: optBool(pick(r.thinking).learn, false) },
    memory: {
      injectWork: optBool(pick(r.memory).injectWork, true),
      maxHits: Math.round(optNum(pick(r.memory).maxHits, 1, 16, 8)),
      dailyWrites: Math.round(optNum(pick(r.memory).dailyWrites, 1, 40, 8)),
      distillLLM: optBool(pick(r.memory).distillLLM, false),
    },
    world: { inject: optBool(pick(r.world).inject, true) },
    markers: typeof r.markers === 'boolean' ? r.markers : DEFAULT_CONFIG.markers,
    log: typeof r.log === 'boolean' ? r.log : DEFAULT_CONFIG.log,
  }
}

/** v0.3.2 每会话附带的子系统状态缺省（按模块拆开，缺失时由各模块自己 ensure）。 */
export function defaultAuxState() {
  return {
    traits: { counts: {}, evidences: [] },
    promises: [],
    topics: [],
    empathy: [],
    ledger: { expectations: [], threads: [], grievances: [] },
    proactive: { day: '', count: 0, lastAt: 0, lastWhy: '', missStreak: 0, log: [], pending: [], nextAllowedAt: 0 },
    continuity: { lastTopic: '', lastWith: '', lastAt: 0, openLoops: [] },
    self: { autobiography: '', history: [], bornAt: 0, lessons: [] },
    thinking: { draftFinal: [], principles: [], lastLearnAt: 0, lastPreview: '', captures: [], calls: [] },
    world: { seen: [], lastAt: 0 },
    virtue: { axes: null, born: null, history: [], lastDriftAt: 0 },
    imagination: { pool: [], lastAt: 0 },
    growth: { reviews: [], drifts: [] },
    nudge: { seen: {} },
    lastTurn: null,
  }
}

/** 每会话状态。mode 缺省（null）表示"继承全局默认"，首次写入时落成具体值。 */
export function createState(patch = {}) {
  const now = Number.isFinite(patch.now) ? patch.now : Date.now()
  return {
    version: SCHEMA_VERSION,
    mode: null,
    affect: {
      valence: 0, arousal: 0.15, control: 0.5, fatigue: 0.1, social: 0.4,
      affection: 0.3, passion: 0.05, playfulness: 0.1, shyness: 0.05, anxiety: 0.05, pride: 0.1, tender: 0.05,
      lastEvent: null,
    },
    body: { energy: 60, hunger: 20, sleepiness: 30, thirst: 20 },
    physio: normalizePhysio(null, now, undefined),
    turn: 0,
    lastUserAt: null,
    lastInjection: null,
    ...defaultAuxState(),
    ...patch,
  }
}

/** 把任意读到的旧状态补全成合法形状（向前兼容：缺字段补缺省）。 */
export function normalizeState(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const base = createState()
  const now = Date.now()
  const aux = defaultAuxState()
  const out = {
    ...base,
    ...r,
    version: SCHEMA_VERSION,
    mode: isMode(r.mode) ? r.mode : null,
    affect: ensureAffectV2({ ...base.affect, ...(r.affect && typeof r.affect === 'object' ? r.affect : {}) }, now),
    body: { ...base.body, ...(r.body && typeof r.body === 'object' ? r.body : {}) },
    physio: normalizePhysio(r.physio, now, undefined),
  }
  for (const k of Object.keys(aux)) {
    const d = aux[k]
    const v = r[k]
    if (Array.isArray(d)) out[k] = Array.isArray(v) ? v : d
    else if (d && typeof d === 'object') out[k] = { ...d, ...(v && typeof v === 'object' && !Array.isArray(v) ? v : {}) }
    else out[k] = v === undefined ? d : v
  }
  return out
}

export function newState() {
  return normalizeState({})
}
