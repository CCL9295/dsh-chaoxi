/**
 * dsh-chaoxi · 宿主入口（单包整合：核心 + 人设 + 界面）
 * 职责：每轮注入编排点（systemPrompt.context → 运行时上下文快照）、会话级状态读写、
 *       /api/living/* 同源 HTTP 路由、事件总线；人设在 persona.js 里挂到 ctx.living，
 *       界面在 client.js（dsh.client = web）。
 * 插件注册表负责发现/校验/装载，槽位表负责把插件挂到能力槽；某槽用谁 = 第一个已启用的提供者。
 * 没有「内置 / 自定义 / 关闭」三选一：关掉一个能力就停用对应插件。
 */

import { readFileSync, promises as fsp } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { writeConfig, writePhysiology, readPhysiologySync, readState, readStateOrNew, writeState, removeState, appendLog, readTailLog, readDayLogInfo, clearTodayLogReport, readPortrait, writePortrait, removePortrait, livingPaths, livingHome, safeSessionId, readMemory, writeMemory, removeMemory, atomicWriteJSON, readWorkMemory, writeWorkMemory, readMemoryModes, writeMemoryModes, readWorld, writeWorld, readContinuity, writeContinuity, readOutbox, writeOutbox, localDayKey, imageSizeFromBuffer } from './shared/store.js'
import { normalizeConfig, normalizeState, isMode, MODE, MODES, SCHEMA_VERSION } from './shared/schema.js'
import { describeMood, ensureAffectV2, applyAffectEvent, advanceAffect } from './shared/affect.js'
import { padOf } from './shared/occ.js'
import { applyEventToPhysio, advancePhysio, formatTideLine, normalizePhysioConfig, createPhysio, validateHormoneDraft, hormoneBias } from './shared/physiology.js'
import { HORMONE_LABEL, HORMONE_HALF_LIFE_MIN } from './shared/hormones.js'
import { outbound, influences } from './shared/behavior.js'
import { ATTITUDE_SLOTS, WEAK_THINKING } from './shared/workguard.js'
import * as recall from './shared/recall.js'
import { traitCandidates, listTraits, confirmTrait, refuteTrait, ageTraits } from './shared/traits.js'
import { closePromise, addPromise, extractPromises, expirePromises } from './shared/promises.js'
import { desireOf } from './shared/desire.js'
import { applyBirth } from './shared/birth.js'
import { formatContinuityLine, selfModeFor, ensureSelf, appendAutobiography, selfSnapshot } from './shared/self.js'
import { ensureVirtue, VIRTUE_LABEL, VIRTUE_AXES } from './shared/virtue.js'
import { ensureGrowth } from './shared/growth.js'
import { addImagination, fadeImagination } from './shared/imagine.js'
import { INVARIANTS } from './shared/invariants.js'
import { qualifyProactive } from './shared/proactive.js'
import { normalizeWorld, setWorldview, advanceWorld, todayEvents, recentDays } from './shared/world.js'
import { normalizeCycle } from './shared/cycle.js'
import { THINKING_ANALYZER_SYSTEM, addAnalyzerPrinciple } from './shared/thinking.js'
import { attachPersona, summarizePersona, ageFromBirthday, zodiacFromBirthday } from './persona.js'
import { callLLM, parseModelJSON } from './shared/llm.js'
import { createSlotRegistry } from './plugins/slots.js'
import { createPluginRegistry } from './plugins/registry.js'
import { officialPluginDefs, learnThinking } from './plugins/official/index.js'

export const name = 'living'
export const inject = ['systemPrompt', 'webServer']
export const VERSION = '0.4.1.1'

/** v0.4.1：输入框模式切换 chip 已废弃，宿主侧开关恒为关闭。 */
export function modeChipEnabled() { return false }

/** 注入槽位的拼接顺序（tone 通道里按这个顺序排；guard 走 task 通道）。 */
const TONE_SLOTS = ['physiology', 'affect', 'body', 'memory', 'traits', 'relationship', 'empathy', 'thinking', 'self']
/** 观察（状态推进）顺序：记忆暗涌先于激素推进，其余顺序无强依赖。 */
const OBSERVE_SLOTS = ['memory', 'physiology', 'affect', 'body', 'traits', 'relationship', 'empathy', 'proactive', 'self']

/** 每轮动态上下文的名字与排序（运行时上下文快照里按 order 升序拼接）。 */
const CONTEXT_NAME = 'living:turn'
const CONTEXT_ORDER = 900

/** 路由挂在 /api/living 下；全部走 webServer 的同源鉴权（默认 auth required）。 */
const API_PREFIX = '/api/living'

function stripText(obj) {
  if (!obj || typeof obj !== 'object') return obj
  const { text, ...rest } = obj
  return rest
}

function json(res, status, body) {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

function httpError(status, message, code = '') {
  const err = new Error(message)
  err.status = status
  if (code) err.code = code
  return err
}

/**
 * 读取并解析 JSON 请求体。超限/坏 JSON 通过 reject 交给路由外层统一返回 413/400，
 * 不销毁 socket，也不提前结束响应，保证真实 HTTP 客户端能收到错误响应。
 */
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    let tooLarge = false
    let settled = false
    const chunks = []
    const finish = (fn, v) => { if (!settled) { settled = true; fn(v) } }
    req.on('data', (c) => {
      if (tooLarge) return
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(String(c), 'utf8')
      size += buf.length
      if (size > limit) {
        tooLarge = true
        chunks.length = 0
        return
      }
      chunks.push(buf)
    })
    req.on('end', () => {
      if (tooLarge) return finish(reject, httpError(413, `请求体超过上限（${limit} 字节）`, 'BODY_TOO_LARGE'))
      try { finish(resolve, JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')) } catch {
        finish(reject, httpError(400, 'bad request', 'BODY_INVALID'))
      }
    })
    req.on('error', () => finish(reject, httpError(400, 'bad request', 'BODY_INVALID')))
    req.on('close', () => { if (!settled) finish(reject, httpError(400, 'bad request', 'BODY_INVALID')) })
  })
}

/** 从宿主消息对象里抽纯文本（content 可能是字符串或 text 块数组）。 */
function textOfMessage(message) {
  try {
    if (typeof message?.content === 'string') return message.content.trim()
    const blocks = Array.isArray(message?.content) ? message.content : []
    return blocks
      .filter((b) => b && typeof b.text === 'string' && (b.type === undefined || b.type === 'text'))
      .map((b) => b.text)
      .join('\n')
      .trim()
  } catch { return '' }
}

export function apply(ctx, rawConfig) {
  const paths = livingPaths()
  // 启动时读回持久化的 config.json（上次在面板里保存的配置），再叠加宿主传入的 rawConfig。
  let storedCfg = null
  try { storedCfg = JSON.parse(readFileSync(paths.configFile, 'utf8').replace(/^\uFEFF/, '')) } catch { storedCfg = null }
  const cfg = normalizeConfig({
    ...(storedCfg && typeof storedCfg === 'object' && !Array.isArray(storedCfg) ? storedCfg : {}),
    ...(rawConfig && typeof rawConfig === 'object' && !Array.isArray(rawConfig) ? rawConfig : {}),
  })
  // physiology.json 独立存生理配置（周期/昼夜/基线），优先于 config.json 里的旧 physio 字段。
  const storedPhys = readPhysiologySync(paths)
  if (storedPhys && typeof storedPhys === 'object') cfg.physio = normalizePhysioConfig({ ...cfg.physio, ...storedPhys })
  /** 会话作用域里的注入文本缓存（由编排器写，/api/living/state 读）。 */
  const lastInjection = new Map()

  // ── v0.3 插件骨架：槽位表 + 插件注册表 + 官方插件包 ────────────────────────
  const slotRegistry = createSlotRegistry()
  const pluginsDir = path.join(paths.root, 'plugins')
  const pluginRegistry = createPluginRegistry({
    dir: pluginsDir,
    log: (e) => { appendLog(e, paths).catch(() => {}) },
  })
  const pluginHost = {
    async getState(sessionId) { return readStateOrNew(sessionId, paths) },
    async saveState(sessionId, st) { return writeState(sessionId, normalizeState(st), paths) },
    getConfig() { return cfg },
    async readMemory(sessionId) { return readMemory(sessionId, paths) },
    async writeMemory(sessionId, mem) { return writeMemory(sessionId, mem, paths) },
    async readWorkMemory() { return readWorkMemory(paths) },
    async writeWorkMemory(mem) { return writeWorkMemory(mem, paths) },
    async getMemoryMode(sessionId) { return memoryModeOf(sessionId) },
    async readWorld() { return normalizeWorld(await readWorld(paths), Date.now()) },
    async writeWorld(w) { return writeWorld(normalizeWorld(w, Date.now()), paths) },
    async worldTick(sessionId, now = Date.now()) { return worldTick(sessionId, now) },
    async readContinuity() { return readContinuity(paths) },
    async writeContinuity(c) { return writeContinuity(c, paths) },
    log(entry) { appendLog(entry, paths).catch(() => {}) },
    /** 主动消息真发送：text hook（ctx.living.sendProactiveMessage）→ 内置 session 通道（写 outbox，下一次 pre-step 注入）→ 自定义 channel（如宿主/外部适配器注册）。 */
    async deliverProactive(sessionId, message, why, opts = {}) {
      if (!safeSessionId(sessionId)) return false
      try {
        const send = externalProactiveHook()
        if (typeof send === 'function') {
          const ok = Boolean(await send(sessionId, message, why))
          if (ok) return true
        }
      } catch { /* fallthrough */ }
      if (opts?.noOutbox === true) return false
      await pushOutbox(sessionId, message, why)
      return false
    },
    /** 插件私有数据文件：~/.dsh/living/plugins-data/<pluginId>/<sessionId>.json（不暴露给别的插件）。 */
    pluginDataFile(pluginId, sessionId) {
      const pid = String(pluginId || '').replace(/[^a-zA-Z0-9._-]/g, '_')
      if (!pid || !safeSessionId(sessionId)) return null
      return path.join(paths.root, 'plugins-data', pid, `${sessionId}.json`)
    },
    async readPluginData(pluginId, sessionId) {
      const f = pluginHost.pluginDataFile(pluginId, sessionId)
      if (!f) return null
      try { return JSON.parse((await fsp.readFile(f, 'utf8')).replace(/^\uFEFF/, '')) } catch { return null }
    },
    async writePluginData(pluginId, sessionId, data) {
      const f = pluginHost.pluginDataFile(pluginId, sessionId)
      if (!f) return false
      await fsp.mkdir(path.dirname(f), { recursive: true })
      await atomicWriteJSON(f, data ?? null)
      return true
    },
  }
  const officialDefs = officialPluginDefs(pluginHost)
  const officialRecords = officialDefs.map((d) => pluginRegistry.registerOfficial(d))
  /** 把一条插件记录的 impl 挂进它声明的全部槽位（幂等：同 id 覆盖）。 */
  const pluginDisposers = new Map()
  function unprovidePlugin(id) {
    for (const d of pluginDisposers.get(id) || []) { try { d() } catch { /* ignore */ } }
    pluginDisposers.delete(id)
  }
  function providePlugin(rec) {
    if (!rec || rec.status !== 'loaded' || !rec.impl) return
    unprovidePlugin(rec.id)
    const ds = []
    for (const slot of rec.manifest.provides || []) {
      ds.push(slotRegistry.provide(slot, { ...rec.impl, id: rec.id, pluginId: rec.id }))
    }
    pluginDisposers.set(rec.id, ds)
  }
  for (const rec of officialRecords) providePlugin(rec)
  // 扫描用户插件目录（不 await：apply 是同步函数；没人装就立刻空转完）。
  const pluginScan = pluginRegistry.scan().then(() => {
    for (const p of pluginRegistry.list()) providePlugin(pluginRegistry.get(p.id))
  }).catch(() => {})

  /** 每插件每模式的生效值 = 插件自带 modeDefaults ⊕ 用户覆盖（config.plugins）。 */
  function pluginModeState(id, mode) {
    const rec = pluginRegistry.get(id)
    const dv = rec?.manifest?.modeDefaults?.[mode] || {}
    const preset = { enabled: true, intensity: 0.5, injectCap: 80, ...dv }
    const ov = cfg.plugins?.[id]?.modes?.[mode] || {}
    const installed = cfg.plugins?.[id]?.installed !== false
    const enabled = installed && (ov.enabled !== undefined ? ov.enabled === true : preset.enabled !== false)
    const intensity = Number.isFinite(Number(ov.intensity)) ? Number(ov.intensity) : preset.intensity
    const injectCap = Number.isFinite(Number(ov.injectCap)) ? Number(ov.injectCap) : preset.injectCap
    return { installed, enabled, intensity, injectCap: Math.max(0, Math.round(injectCap)) }
  }

  /** 某槽当前给谁用：按注册顺序取第一个「已启用插件」的提供者。 */
  function bindingFor(slot, mode = cfg.defaultMode) {
    return resolveSlot(slot, mode).binding
  }

  function bindingMap(mode = cfg.defaultMode) {
    const out = {}
    for (const d of slotRegistry.describe()) out[d.slot] = bindingFor(d.slot, mode)
    return out
  }

  /** 按文本长度（码点）裁到上限；cap 0 表示不注入。 */
  function clipText(text, cap) {
    if (!Number.isFinite(cap)) return text
    if (cap <= 0) return ''
    const a = Array.from(text)
    return a.length <= cap ? text : a.slice(0, cap).join('')
  }

  /** 有效配置 = 默认值 + 用户写到 ~/.dsh/living/config.json 的覆盖。 */
  function effectiveConfig() {
    return cfg
  }

  /** 取一个会话的最终人设模式：状态里有值用值，否则继承全局默认。 */
  async function effectiveMode(sessionId) {
    const st = await readStateOrNew(sessionId, paths)
    return st.mode ?? cfg.defaultMode
  }

  /** 进程内按 key 串行互斥（Promise 链完成后自动清理，不泄漏 Map 项）。 */
  const locks = new Map()
  function withLock(key, fn) {
    const prev = locks.get(key) || Promise.resolve()
    const run = prev.catch(() => {}).then(fn)
    const tail = run.catch(() => {})
    locks.set(key, tail)
    return run.finally(() => { if (locks.get(key) === tail) locks.delete(key) })
  }

  /** 把所有需要落盘的配置一次写盘（config.json + physiology.json）；失败时回滚 config，成功后替换内存 cfg。 */
  async function persistConfig(next) {
    const prevSnapshot = JSON.parse(JSON.stringify(cfg))
    try {
      await writeConfig(next, paths)
      await writePhysiology(next.physio, paths)
    } catch (err) {
      try { await writeConfig(prevSnapshot, paths) } catch { /* 回滚失败保留错误给调用方 */ }
      throw err
    }
    Object.assign(cfg, next)
  }

  /** 统一推进一份会话状态：先推进生理，再把内置/自定义激素偏置注入情绪推进。 */
  function advanceTideState(st, now = Date.now()) {
    const pcfg = normalizePhysioConfig(cfg.physio)
    const custom = pcfg.customHormones || []
    const affect0 = ensureAffectV2(st.affect, now)
    const physio = advancePhysio(st.physio, now, pcfg, affect0)
    const bias = hormoneBias(physio?.hormones, physio?.cycle, physio?.needs, custom)
    const affect = advanceAffect(affect0, now, { bias })
    return { ...st, physio, affect }
  }

  /** 插件配置更新：串行执行，避免批量操作并发覆盖；写盘失败不会留下半改的内存配置。 */
  function updatePluginConfig(id, mutate) {
    return withLock('config', async () => {
      const draft = JSON.parse(JSON.stringify(cfg.plugins || {}))
      mutate(draft, id)
      const next = normalizeConfig({ ...cfg, plugins: draft })
      await persistConfig(next)
      composed.clear()
      lastInjection.clear()
      emit({ kind: 'plugins' })
      return listPlugins()
    })
  }

  // ── v0.4 统一记忆 / 世界 / 主动 outbox / 通道 ───────────────────────────────
  const MEMORY_MODES = ['auto', 'work', 'character', 'off']
  const memoryModesCache = { value: null }
  async function loadMemoryModes() {
    if (!memoryModesCache.value) memoryModesCache.value = await readMemoryModes(paths)
    return memoryModesCache.value
  }
  function getMemoryModeCached(sessionId) {
    const m = memoryModesCache.value?.[sessionId]
    return MEMORY_MODES.includes(m) ? m : 'auto'
  }
  async function memoryModeOf(sessionId) {
    if (!safeSessionId(sessionId)) return 'auto'
    await loadMemoryModes()
    return getMemoryModeCached(sessionId)
  }
  async function setMemoryMode(sessionId, mode) {
    if (!safeSessionId(sessionId) || !MEMORY_MODES.includes(mode)) throw new Error('bad memory mode')
    const map = await loadMemoryModes()
    const next = { ...map, [sessionId]: mode }
    await writeMemoryModes(next, paths)
    memoryModesCache.value = next
    composed.delete(sessionId)
    return mode
  }

  async function worldTick(sessionId, now = Date.now()) {
    return withLock('world', async () => {
      const cur = normalizeWorld(await readWorld(paths), now)
      const r = advanceWorld(cur, now)
      await writeWorld(r.world, paths)
      return { world: r.world, added: r.created, created: r.created }
    })
  }

  /** 主动 outbox：未送达消息按会话排队；下一次 pre-step 注入并移除。 */
  async function withOutbox(fn) {
    return withLock('outbox', async () => {
      const outbox = await readOutbox(paths)
      return await fn(outbox)
    })
  }
  async function pushOutbox(sessionId, message, why = '') {
    return withOutbox(async (outbox) => {
      const list = Array.isArray(outbox[sessionId]) ? outbox[sessionId] : []
      const entry = { id: `po_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, at: Date.now(), message: String(message || ''), why: String(why || '') }
      outbox[sessionId] = [...list, entry].slice(-30)
      await writeOutbox(outbox, paths)
      return entry
    })
  }
  async function readSessionOutbox(sessionId) {
    const outbox = await readOutbox(paths)
    return Array.isArray(outbox[sessionId]) ? outbox[sessionId] : []
  }
  async function dropOutbox(sessionId, id = '') {
    return withOutbox(async (outbox) => {
      const list = Array.isArray(outbox[sessionId]) ? outbox[sessionId] : []
      outbox[sessionId] = id ? list.filter((e) => e.id !== id) : []
      if (!outbox[sessionId].length) delete outbox[sessionId]
      await writeOutbox(outbox, paths)
      return outbox[sessionId] || []
    })
  }
  /** 已注入过、但宿主还没把它从 messages 里去掉的 outbox 消息 id（防同一轮重复注入）。 */
  const injectedIds = new Set()

  // 通道：供宿主/外部适配器注册（channel = { id, name, kind, send(sessionId, message, why) }）。
  const channels = new Map()
  function registerChannel(ch) {
    if (!ch || typeof ch !== 'object' || typeof ch.id !== 'string' || !ch.id.trim()) throw new Error('living: channel.id required')
    if (typeof ch.send !== 'function') throw new Error('living: channel.send required')
    const id = ch.id.trim().slice(0, 64)
    if (id === 'session') throw new Error('living: channel.id "session" is reserved')
    if (channels.has(id)) throw new Error(`living: channel.id already registered: ${id}`)
    const rec = { id, name: String(ch.name || id).slice(0, 80), kind: String(ch.kind || 'custom').slice(0, 32), send: ch.send }
    channels.set(rec.id, rec)
    return () => { if (channels.get(rec.id) === rec) channels.delete(rec.id) }
  }
  function listChannels() {
    return [{ id: 'session', name: '会话内（outbox → 下一次 pre-step 注入）', kind: 'builtin', available: true }, ...[...channels.values()].map((c) => ({ id: c.id, name: c.name, kind: c.kind, available: true }))]
  }
  async function sendViaChannel(channelId, sessionId, message, why = '') {
    if (!safeSessionId(sessionId)) throw new Error('bad sessionId')
    const text = String(message || '').slice(0, 2000)
    if (!text.trim()) throw new Error('message required')
    if (!channelId || channelId === 'session') {
      const entry = await pushOutbox(sessionId, text, why)
      return { ok: true, channel: 'session', delivered: false, queued: true, entry }
    }
    const ch = channels.get(channelId)
    if (!ch) throw new Error(`unknown channel: ${channelId}`)
    const r = await ch.send(sessionId, text, why)
    const delivered = r === true || r?.ok === true || r?.delivered === true
    appendLog({ kind: 'channel-send', sessionId, detail: { channel: channelId, ok: delivered } }, paths).catch(() => {})
    return { ok: delivered, channel: channelId, delivered, queued: false }
  }
  /** 立即投递：宿主的 ctx.living.sendProactiveMessage 钩子（注意避免自递归，调用方在 living 对象外）→ 指定 channel → 默认 outbox。 */
  async function sendProactiveNow(sessionId, message, why = '', opts = {}) {
    if (!safeSessionId(sessionId)) return { ok: false, delivered: false, queued: false, error: 'bad sessionId' }
    const channel = typeof opts.channel === 'string' ? opts.channel : ''
    if (channel && channel !== 'session') {
      try { return await sendViaChannel(channel, sessionId, message, why) } catch (err) { return { ok: false, delivered: false, queued: false, error: String(err?.message || err) } }
    }
    try {
      const hook = externalProactiveHook()
      if (typeof hook === 'function') {
        const ok = Boolean(await hook(sessionId, message, why))
        if (ok) return { ok: true, channel: 'hook', delivered: true, queued: false }
      }
    } catch { /* fallthrough to outbox */ }
    const entry = await pushOutbox(sessionId, String(message || '').slice(0, 2000), why)
    return { ok: true, channel: 'session', delivered: false, queued: true, entry }
  }
  /** 外部宿主钩子：ctx.__livingRawSendHook 或宿主在我们之后覆盖的 ctx.living.sendProactiveMessage（排除本包自己的方法）。 */
  function externalProactiveHook() {
    if (typeof ctx.__livingRawSendHook === 'function') return ctx.__livingRawSendHook
    try {
      const m = ctx.living?.sendProactiveMessage
      if (typeof m === 'function' && (!livingRef.current || m !== livingRef.current.sendProactiveMessage)) return m
    } catch { /* ignore */ }
    return null
  }
  const livingRef = { current: null }

  /**
   * 编排：给出这一轮要注入的系统提示文本（人设由本包 persona.js 通过 attachPersona 提供）。
   * 约定：ctx.living.renderPersona = (mode, userText) => string  由 attachPersona 覆盖。
   */
  async function composeTurn(sessionId, userText, modeOverride) {
    const st = await readStateOrNew(sessionId, paths)
    rememberState(sessionId, st)
    const mode = isMode(modeOverride) ? modeOverride : (st.mode ?? cfg.defaultMode)
    return composeTurnWith(sessionId, userText, mode)
  }

  /** 取某个槽位当前生效的 provider：按注册顺序第一个已启用的（没有就是空）。 */
  function resolveSlot(slot, mode) {
    for (const provider of slotRegistry.providers(slot)) {
      const pid = provider.pluginId || provider.id || ''
      const rec = pluginRegistry.get(pid)
      const eff = rec ? pluginModeState(rec.id, mode) : { installed: true, enabled: true, intensity: 0.5, injectCap: 80 }
      if (eff.installed && eff.enabled) return { binding: pid, provider, eff }
    }
    return { binding: '', provider: null, eff: null }
  }

  /** 这一轮是办正事还是闲聊（由 guard 槽位的插件判定；没有/没开则一律闲聊）。 */
  function classifyTurnFor(sessionId, userText, mode) {
    const { provider, eff } = resolveSlot('guard', mode)
    if (provider && eff && eff.enabled && typeof provider.classify === 'function') {
      try {
        const r = provider.classify(userText)
        if (r && (r.kind === 'task' || r.kind === 'chat')) return r
      } catch { /* 判定失败按闲聊 */ }
    }
    return { kind: 'chat', score: 0, chatScore: 0, reason: '', matched: [] }
  }

  /** 记忆检索（命中才注入）：遍历所有已启用 memory 槽提供者并合并去重；任何异常按 0 命中处理。 */
  async function searchMemoryFor(sessionId, userText, mode, now) {
    const max = Math.max(1, Math.min(20, Number(cfg.memory?.maxHits) || 8))
    const out = []
    const seen = new Set()
    for (const provider of slotRegistry.providers('memory')) {
      const pid = provider.pluginId || provider.id || ''
      const rec = pluginRegistry.get(pid)
      const eff = rec ? pluginModeState(rec.id, mode) : { installed: true, enabled: true, intensity: 0.5, injectCap: 80 }
      if (!eff.installed || !eff.enabled || typeof provider.search !== 'function') continue
      try {
        const r = await provider.search({ sessionId, userText, now })
        const hits = Array.isArray(r) ? r : (Array.isArray(r?.hits) ? r.hits : [])
        for (const h of hits) {
          const key = `${h?.scope || ''}:${h?.kind || ''}:${h?.id || h?.text || ''}`
          if (!h || seen.has(key)) continue
          seen.add(key)
          out.push(h)
          if (out.length >= max) return out
        }
      } catch (err) {
        appendLog({ kind: 'error', sessionId, detail: { where: 'memory.search', provider: pid, message: String(err?.message || err) } }, paths).catch(() => {})
      }
    }
    return out.slice(0, max)
  }

  async function composeTurnWith(sessionId, userText, mode) {
    const now = Date.now()
    const task = classifyTurnFor(sessionId, userText, mode)
    const isTask = task.kind === 'task'
    const turnCtx = {
      sessionId, mode, userText, now, task, isTask,
      intensity: 0.5, injectCap: 80,
      memoryHits: await searchMemoryFor(sessionId, userText, mode, now),
    }
    const toneParts = []
    const taskParts = []
    let thinkingText = ''

    if (typeof ctx.living.renderPersona === 'function') {
      try {
        const text = await ctx.living.renderPersona(mode, userText, { sessionId })
        if (text) toneParts.push(text)
      } catch (err) {
        appendLog({ kind: 'error', sessionId, detail: { where: 'persona', message: String(err?.message || err) } }, paths).catch(() => {})
      }
    }

    const seen = new Set()
    const slotNames = slotRegistry.describe().map((d) => d.slot)
    const dynamicSlots = slotNames.filter((s) => !TONE_SLOTS.includes(s) && s !== 'guard')
    const slots = [...TONE_SLOTS, ...dynamicSlots, 'guard']
    for (const slot of slots) {
      const isDynamic = dynamicSlots.includes(slot)
      // 动态槽：合并该槽全部已启用 provider；内置槽沿用第一个启用提供者（memory 通过 turnCtx.memoryHits 汇总多源）
      const candidates = isDynamic ? slotRegistry.providers(slot).filter((p) => {
        const rec = pluginRegistry.get(p.pluginId || p.id || '')
        const eff = rec ? pluginModeState(rec.id, mode) : { installed: true, enabled: true, intensity: 0.5, injectCap: 80 }
        return eff.installed && eff.enabled
      }).map((p) => {
        const rec = pluginRegistry.get(p.pluginId || p.id || '')
        return { binding: p.pluginId || p.id || '', provider: p, eff: rec ? pluginModeState(rec.id, mode) : { installed: true, enabled: true, intensity: 0.5, injectCap: 80 } }
      }) : [resolveSlot(slot, mode)]
      for (const { binding, provider, eff } of candidates) {
        if (!provider || !eff) continue
        if (!isDynamic && seen.has(provider)) continue
        if (!isDynamic) seen.add(provider)
        if (!eff.enabled) continue
        if (isTask && ATTITUDE_SLOTS.includes(slot)) continue
        if (typeof provider.read !== 'function') continue
        // 任务态：思考链降弱档（强度 0.25、字数 ≤40）
        const intensity = isTask && slot === 'thinking' ? Math.min(eff.intensity, WEAK_THINKING.intensity) : eff.intensity
        const cap = isTask && slot === 'thinking' ? Math.min(eff.injectCap, WEAK_THINKING.injectCap) : eff.injectCap
        turnCtx.intensity = intensity
        turnCtx.injectCap = cap
        try {
          const snap = await provider.read(sessionId)
          let text = provider.format ? await provider.format(snap, turnCtx) : ''
          if (text) text = clipText(String(text), cap)
          if (text) { if (slot === 'guard') taskParts.push(text); else { toneParts.push(text); if (slot === 'thinking') thinkingText = text } }
        } catch (err) {
          appendLog({ kind: 'error', sessionId, detail: { where: slot, provider: binding, message: String(err?.message || err) } }, paths).catch(() => {})
        }
      }
    }

    if (thinkingText) {
      try {
        const st2 = await readStateOrNew(sessionId, paths)
        st2.thinking = { ...(st2.thinking && typeof st2.thinking === 'object' ? st2.thinking : {}), lastPreview: thinkingText }
        await writeState(sessionId, st2, paths)
        rememberState(sessionId, st2)
      } catch { /* 预览落盘失败不影响注入 */ }
    }

    const markers = Boolean(cfg.markers)
    const tone = toneParts.filter(Boolean).join('\n')
    const taskText = taskParts.filter(Boolean).join('\n')
    const chunks = []
    if (tone) chunks.push(markers ? `<living:tone>\n${tone}\n</living:tone>` : tone)
    if (taskText) chunks.push(markers ? `<living:task>\n${taskText}\n</living:task>` : taskText)
    const text = chunks.join('\n\n')
    const result = {
      mode, text, chars: text.length, at: new Date(now).toISOString(),
      task, channels: { tone, task: taskText },
      memory: { hits: turnCtx.memoryHits.length },
    }
    rememberCompose(sessionId, userText, result)
    return result
  }

  /** 事件总线：别的包可以 ctx.living.on('event', fn)。 */
  const listeners = new Set()
  function emit(evt) {
    for (const fn of listeners) { try { fn(evt) } catch { /* 一个监听者挂了不影响别人 */ } }
  }

  const living = {
    version: VERSION,
    schemaVersion: SCHEMA_VERSION,
    paths,
    home: livingHome(),
    config: cfg,
    modes: MODES,
    MODE,
    isMode,
    /** 槽位表：get(name) 取某槽第一个提供者；define 走 registerSlot。 */
    slots: slotRegistry,
    /** 运行期注册自定义槽位（ctx.living.registerSlot(name, { multi, label })）。 */
    registerSlot(name, schema = {}) { return slotRegistry.define(name, schema) },
    /** 插件私有数据（plugins-data/<id>/<sessionId>.json，原子写）。 */
    store: {
      read: pluginHost.readPluginData,
      write: pluginHost.writePluginData,
      file: pluginHost.pluginDataFile,
    },
    /** v0.4 统一记忆：会话记忆档位（auto/work/character/off）与全局工作记忆。 */
    memory: {
      modes: MEMORY_MODES,
      modeOf: memoryModeOf,
      setMode: setMemoryMode,
      readWork: async () => recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory()),
      readProfile: async (sessionId) => recall.memoryProfile(recall.normalizeMemory(await readMemory(sessionId, paths)), recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory())),
    },
    /** v0.4 世界层：世界观与确定性日常轨迹。 */
    world: {
      get: async () => normalizeWorld(await readWorld(paths), Date.now()),
      tick: worldTick,
      setWorldview: async (patch, now = Date.now()) => {
        const cur = normalizeWorld(await readWorld(paths), now)
        const next = setWorldview(cur, patch, now)
        await writeWorld(next, paths)
        return next
      },
    },
    /** v0.4 主动消息 outbox 与通道。 */
    outbox: {
      list: readSessionOutbox,
      push: pushOutbox,
      drop: dropOutbox,
    },
    channels: {
      register: registerChannel,
      list: listChannels,
      send: sendViaChannel,
    },
    /** 立即投递一条主动消息：text hook → 指定 channel → 默认 outbox。 */
    async sendProactiveMessage(sessionId, message, why = '', opts = {}) {
      return sendProactiveNow(sessionId, message, why, opts)
    },
    plugins: {
      register(def) {
        const rec = pluginRegistry.register(def)
        providePlugin(rec)
        composed.clear()
        lastInjection.clear()
        emit({ kind: 'plugins' })
        return () => living.plugins.unregister(rec.id)
      },
      unregister(id) {
        const ok = pluginRegistry.unregister(id)
        if (ok) { unprovidePlugin(String(id)); composed.clear(); lastInjection.clear(); emit({ kind: 'plugins' }) }
        return ok
      },
      registerPage(a, b) {
        return b ? pluginRegistry.registerPage(a, b) : pluginRegistry.registerPage(a?.pluginId, a)
      },
      get: (id) => pluginRegistry.get(id),
      list: () => pluginRegistry.list(),
      scan: () => pluginRegistry.scan(),
      findPage: (id) => pluginRegistry.findPage(id),
    },
    /** 运行期给插件追加页面：registerPage(pluginId, page) 或 registerPage(page 带 pluginId)。 */
    registerPage(a, b) { return living.plugins.registerPage(a, b) },
    pluginModeState,
    bindingFor,
    bindingMap,
    /** on(fn) 或 on('event', fn) 都接受；返回取消订阅函数。 */
    on(evtOrFn, fn) {
      const f = typeof evtOrFn === 'function' ? evtOrFn : fn
      if (typeof f !== 'function') return () => {}
      listeners.add(f)
      return () => listeners.delete(f)
    },
    emit,
    effectiveConfig,
    effectiveMode,
    composeTurn,
    composeTurnWith,
    searchMemoryFor,
    observeProviders,
    primeTurn,
    // 以下为接口约定承诺的平铺兼容门面（保留命名空间 API：memory/world/outbox/channels）。
    readMemory: async (sessionId) => recall.normalizeMemory(await readMemory(sessionId, paths)),
    writeMemory: async (sessionId, mem) => writeMemory(sessionId, recall.normalizeMemory(mem || {}), paths),
    readWorkMemory: async () => recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory()),
    writeWorkMemory: async (mem) => writeWorkMemory(recall.normalizeMemory(mem || {}), paths),
    getMemoryMode: memoryModeOf,
    readWorld: async (now = Date.now()) => normalizeWorld(await readWorld(paths), now),
    writeWorld: async (w, now = Date.now()) => writeWorld(normalizeWorld(w, now), paths),
    worldTick,
    log(kind, detail = {}, sessionId = '') {
      return appendLog({ kind: String(kind || 'plugin'), ...(safeSessionId(sessionId) ? { sessionId } : {}), detail: detail && typeof detail === 'object' ? detail : { value: detail } }, paths)
    },
    /** 由本包 persona.js 的 attachPersona 覆盖：决定人设文本怎么拼。 */
    renderPersona: null,
    async state(sessionId) { return readStateOrNew(sessionId, paths) },
    async setMode(sessionId, mode) {
      if (!isMode(mode)) throw new Error(`living: unknown mode ${String(mode)}`)
      const st = await readStateOrNew(sessionId, paths)
      st.mode = mode
      const saved = await writeState(sessionId, st, paths)
      rememberState(sessionId, saved)
      composed.delete(sessionId)
      emit({ kind: 'mode', sessionId, mode })
      appendLog({ kind: 'set-mode', sessionId, detail: { mode } }, paths).catch(() => {})
      return saved
    },
    async stateOrNull(sessionId) { return readState(sessionId, paths) },
    async reset(sessionId) { return removeState(sessionId, paths) },
    async patchState(sessionId, patch) {
      const st = await readStateOrNew(sessionId, paths)
      const next = normalizeState({ ...st, ...patch })
      return writeState(sessionId, next, paths)
    },
  }

  livingRef.current = living
  ctx.provide('living', living)
  attachPersona(ctx)
  // 宿主面：living_birth 冷启动（从 persona 卡片生成初始德行/空性格证据/中性基线，不覆盖已有状态）。
  ctx.living.birth = async (sessionId, opts = {}) => {
    if (!safeSessionId(sessionId)) return { applied: false, reason: 'bad sessionId' }
    let personaText = typeof opts.personaText === 'string' ? opts.personaText : ''
    if (!personaText && typeof ctx.living.personaData === 'function') {
      try { const pd = await ctx.living.personaData(); personaText = String(pd?.persona?.full || pd?.full || '') } catch { /* ignore */ }
    }
    const st = await readStateOrNew(sessionId, paths)
    const r = applyBirth(st, { personaText, now: opts.now ?? Date.now(), force: opts.force === true })
    if (r.applied) await writeState(sessionId, r.state, paths)
    return { applied: r.applied, reason: r.reason, birth: r.birth || st.birth || null }
  }

  // ── 注入：每轮把用户原文进来，同步路径拿缓存；另外起一个微任务刷新给下一轮 ──────
  // 缓存：composeTurn 的结果按 (sessionId, userText, mode) 记住，section.text 同步取用。
  // 不维护单独的 lastInjection 文本，避免两处状态不同步。
  // 内存态镜像：写状态时同步更新，给 section.text 这类同步路径用。
  const stateCache = new Map()
  const syncState = (sessionId) => stateCache.get(sessionId) || { mode: null, turn: 0, lastUserAt: null }
  function rememberState(sessionId, st) { stateCache.set(sessionId, st || {}) }
  const composed = new Map()
  const inFlight = new Map()
  /** 最近一次编排用的用户原文（systemPrompt.context 的同步 text 靠它命中缓存）。 */
  const lastUserText = new Map()
  /** 已处理的用户消息 id（防 pre-step 与 session/event 双路径重复推进状态）。 */
  const processed = new Map()
  function histKey(t) { return String(t ?? '').slice(0, 200) }
  /** 同步取出本轮文本；没命中给空串（不在这里补算，避免在只读装配路径里写状态）。 */
  function syncInjectionText(sessionId) {
    const st = syncState(sessionId)
    const mode = st.mode ?? cfg.defaultMode
    const userText = lastUserText.get(sessionId) ?? ''
    const hit = composed.get(sessionId)
    if (hit && hit.key === histKey(userText) && hit.mode === mode && hit.text != null) return hit.text
    return ''
  }
  function rememberCompose(sessionId, userText, res) {
    const text = res.text ?? ''
    const meta = { mode: res.mode, chars: res.chars, at: res.at, preview: text.slice(0, 240), task: res.task || null, channels: res.channels || null, memory: res.memory || null }
    composed.set(sessionId, { key: histKey(userText), ...meta, text })
    lastUserText.set(sessionId, userText)
    lastInjection.set(sessionId, meta)
  }

  /**
   * 处理一条用户消息：推进供给方状态 → 编排本轮文本 → 写会话状态与缓存。
   * 主路径：agent/pre-step（await，保证同一轮 refreshContext 能同步取到文本）；
   * 兜底路径：session/event 的 user/message（异步，下一轮生效）。
   */
  async function primeTurn(sessionId, userText, opts = {}) {
    const id = opts.messageId
    if (id && processed.get(sessionId) === id) {
      const hit = composed.get(sessionId)
      if (hit && hit.key === histKey(userText)) return hit
    }
    if (id) processed.set(sessionId, id)
    lastUserText.set(sessionId, userText)
    const flightKey = sessionId + '\u0000' + histKey(userText) + '\u0000' + (id || '')
    if (inFlight.has(flightKey)) return inFlight.get(flightKey)
    const p = (async () => {
      const now = Date.now()
      const modeBefore = await effectiveMode(sessionId)
      const task = classifyTurnFor(sessionId, userText, modeBefore)
      // 性格证据可引用本轮记忆命中：先检索（只读），再推进各槽状态
      let recallHits = []
      try { recallHits = await searchMemoryFor(sessionId, userText, modeBefore, now) } catch { recallHits = [] }
      await observeProviders(sessionId, userText, now, { mode: modeBefore, task, recallHits, echo: opts.echo === true })
      const res = await composeTurn(sessionId, userText, opts.mode)
      const st = await readStateOrNew(sessionId, paths)
      st.turn = (st.turn || 0) + 1
      st.lastUserAt = new Date(now).toISOString()
      st.lastTurn = { at: new Date(now).toISOString(), kind: task.kind, reason: task.reason || '' }
      const saved = await writeState(sessionId, st, paths)
      rememberState(sessionId, saved)
      emit({ kind: 'turn', sessionId, mode: res.mode, chars: res.chars, userText })
      return res
    })().finally(() => { inFlight.delete(flightKey) })
    inFlight.set(flightKey, p)
    return p
  }

  /** 让各槽位感知这条用户消息（状态推进）。按 OBSERVE_SLOTS 顺序；内置槽同一 provider 只跑一次，动态槽合并全部已启用提供者；任务态跳过态度层。 */
  async function observeProviders(sessionId, userText, now, ctxTurn = {}) {
    const mode = ctxTurn.mode || await effectiveMode(sessionId)
    const task = ctxTurn.task || { kind: 'chat' }
    const turn = { sessionId, mode, userText, now, task, recallHits: Array.isArray(ctxTurn.recallHits) ? ctxTurn.recallHits : [], echo: ctxTurn.echo === true }
    const seen = new Set()
    const dynamicSlots = slotRegistry.describe().map((d) => d.slot).filter((s) => !OBSERVE_SLOTS.includes(s) && s !== 'guard')
    const slots = [...OBSERVE_SLOTS, ...dynamicSlots]
    for (const slot of slots) {
      const isDynamic = dynamicSlots.includes(slot)
      let cands = [resolveSlot(slot, mode)]
      if (isDynamic) {
        cands = slotRegistry.providers(slot).map((p) => {
          const pid = p.pluginId || p.id || ''
          const rec = pluginRegistry.get(pid)
          return { binding: pid, provider: p, eff: rec ? pluginModeState(rec.id, mode) : { installed: true, enabled: true, intensity: 0.5, injectCap: 80 } }
        })
      }
      for (const { binding, provider, eff } of cands) {
        if (!provider || !eff || !eff.enabled) continue
        if (!isDynamic && seen.has(provider)) continue
        if (!isDynamic) seen.add(provider)
        if (task.kind === 'task' && ATTITUDE_SLOTS.includes(slot)) continue
        if (slot === 'proactive' && turn.echo) continue
        if (typeof provider.observe !== 'function') continue
        try {
          await provider.observe({ sessionId, userText, now, turn })
        } catch (err) {
          appendLog({ kind: 'error', sessionId, detail: { where: `${slot}.observe`, provider: binding, message: String(err?.message || err) } }, paths).catch(() => {})
        }
      }
    }
  }

  /** 捕获她的回复：思考链弱档预览 vs 成稿差分 + 从回复里抽她许下的承诺。 */
  async function captureAssistant(sessionId, text, now = Date.now()) {
    if (!safeSessionId(sessionId)) return
    const finalText = String(text || '').trim()
    if (!finalText) return
    try {
      const st = await readStateOrNew(sessionId, paths)
      const th = st.thinking && typeof st.thinking === 'object' ? { ...st.thinking } : {}
      th.captures = Array.isArray(th.captures) ? th.captures.slice(-19) : []
      const preview = String(th.lastPreview || '').trim()
      if (preview) {
        th.captures.push({ at: new Date(now).toISOString(), draftChars: [...preview].length, finalChars: [...finalText].length, preview: preview.slice(0, 240), final: finalText.slice(0, 360) })
        if (cfg.thinking?.learn === true && cfg.thinking?.autoCapture !== false) {
          const r = learnThinking(th, preview, finalText, now)
          if (!r.skipped) th.principles = r.principles
        }
      }
      st.thinking = th
      // 她的承诺（“我等你”“我明天帮你问”）：按 by=her 抽取并做一次过期扫描
      st.promises = expirePromises(extractPromises(st.promises || [], finalText, now, { by: 'her' }), now)
      await writeState(sessionId, st, paths)
      rememberState(sessionId, st)
    } catch { /* 捕获失败不影响对话 */ }
  }
  const contextRegistration = ctx.systemPrompt.context({
    name: CONTEXT_NAME,
    order: CONTEXT_ORDER,
    interpolate: false,
    required: true,
    text: (assembly) => {
      const sessionId = assembly?.session?.id
      if (!sessionId) return ''
      return syncInjectionText(sessionId)
    },
  })

  // ── HTTP 路由（同源，默认 auth required）──────────────────────────────────
  const routes = []
  const register = (kind, path, handler) => {
    const dispose = ctx.webServer.register({ kind, path, handler })
    routes.push(dispose)
    return dispose
  }

  const server = () => (typeof ctx.webServer?.register === 'function' ? ctx.webServer : null)

  // ── 面板清单（内置页签 + 插件 pages，叠 config.panels.order / hidden）────────
  function panelList() {
    const builtin = [
      { id: 'tide', label: '潮汐', order: 10 },
      { id: 'memory', label: '记忆', order: 20 },
      { id: 'world', label: '世界', order: 22 },
      { id: 'proactive', label: '主动', order: 25 },
      { id: 'persona', label: '人设', order: 30 },
      { id: 'self', label: '自我', order: 35 },
      { id: 'plugins', label: '插件', order: 40 },
      { id: 'settings', label: '设置', order: 50 },
      { id: 'log', label: '日志', order: 52 },
    ]
    const pages = []
    for (const p of pluginRegistry.list()) {
      if (p.status !== 'loaded') continue
      for (const pg of p.pages || []) {
        pages.push({ id: `plugin:${p.id}:${pg.id}`, label: pg.title, order: 100 + (pg.order || 0), pluginId: p.id })
      }
    }
    const all = [...builtin, ...pages]
    const hidden = new Set(cfg.panels?.hidden || [])
    const order = cfg.panels?.order || []
    const rank = (p) => { const i = order.indexOf(p.id); return i >= 0 ? i : 1000 + (p.order || 1000) }
    return all.sort((a, b) => rank(a) - rank(b)).map((p) => ({ ...p, visible: !hidden.has(p.id) }))
  }

  function listPlugins() {
    return pluginRegistry.list().map((p) => {
      const modes = {}
      for (const m of MODES) modes[m] = pluginModeState(p.id, m)
      return { ...p, installed: cfg.plugins?.[p.id]?.installed !== false, modes, overrides: cfg.plugins?.[p.id]?.modes || {} }
    })
  }

  async function reloadPlugins() {
    // 先调用旧实现的 disposer，再保留运行期插件/自定义槽地重扫，最后逐个重新挂载。
    for (const id of [...pluginDisposers.keys()]) unprovidePlugin(id)
    await pluginRegistry.scan()
    for (const p of pluginRegistry.list()) providePlugin(pluginRegistry.get(p.id))
    composed.clear()
    lastInjection.clear()
    return listPlugins()
  }

  function mountRoutes() {
    if (!server()) return
    register('prefix', API_PREFIX, async (req, res) => {
      const url = new URL(req.url || '/', 'http://localhost')
      const sub = url.pathname.slice(API_PREFIX.length).replace(/\/+$/, '') || '/'
      const sessionId = url.searchParams.get('sessionId') || ''
      try {
        // GET /api/living/state?sessionId=...
        if (sub === '/state' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          const mode = st.mode ?? cfg.defaultMode
          let persona = null
          try { if (typeof ctx.living.personaInfo === 'function') persona = await ctx.living.personaInfo() } catch { /* ignore */ }
          return json(res, 200, {
            ok: true,
            sessionId,
            version: VERSION,
            mode,
            inherited: st.mode == null,
            defaultMode: cfg.defaultMode,
            turn: st.turn,
            state: st,
            mood: describeMood(st.affect),
            config: { ...cfg, paths: { root: paths.root } },
            injection: stripText(lastInjection.get(sessionId)),
            persona,
            panels: panelList(),
            plugins: listPlugins(),
            bindings: bindingMap(mode),
            memoryMode: await memoryModeOf(sessionId),
            outboxCount: (await readSessionOutbox(sessionId)).length,
          })
        }
        // GET /api/living/config
        if (sub === '/config' && req.method === 'GET') {
          return json(res, 200, {
            ok: true,
            version: VERSION,
            config: cfg,
            paths: { root: paths.root },
            plugins: listPlugins(),
            bindings: bindingMap(),
            panels: panelList(),
          })
        }
        // POST /api/living/config  （部分更新；写盘 → 清缓存 → 下一轮生效）
        if (sub === '/config' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const allowed = ['defaultMode', 'markers', 'log', 'ui', 'plugins', 'panels', 'physio', 'memory', 'world', 'traits', 'promises', 'ledger', 'empathy', 'topics', 'continuity', 'proactive', 'thinking']
          const patch = {}
          for (const k of allowed) if (Object.prototype.hasOwnProperty.call(body, k)) patch[k] = body[k]
          // 对嵌套配置做一层子字段合并：部分传 { proactive: { baseProb } } 不会重置 quietStart 等兄弟字段。
          const plain = (v) => v && typeof v === 'object' && !Array.isArray(v)
          await withLock('config', async () => {
            const merged = { ...cfg }
            for (const [k, v] of Object.entries(patch)) {
              merged[k] = plain(v) && plain(cfg[k]) ? { ...cfg[k], ...v } : v
            }
            const next = normalizeConfig(merged)
            await persistConfig(next)
            composed.clear()
            lastInjection.clear()
            emit({ kind: 'config' })
            appendLog({ kind: 'config', detail: { keys: Object.keys(patch) } }, paths).catch(() => {})
          })
          return json(res, 200, { ok: true, config: cfg })
        }
        // GET /api/living/persona  → 全量人设 + 简化人设
        if (sub === '/persona' && req.method === 'GET') {
          if (typeof ctx.living.personaData !== 'function') return json(res, 500, { ok: false, error: 'persona unavailable' })
          return json(res, 200, { ok: true, ...(await ctx.living.personaData()) })
        }
        // POST /api/living/persona { full?, summary? }  → 保存自定义全量 / 简化人设
        if (sub === '/persona' && req.method === 'POST') {
          if (typeof ctx.living.savePersona !== 'function') return json(res, 500, { ok: false, error: 'persona unavailable' })
          const body = await readBody(req, 1024 * 1024)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const patch = {}
          if (typeof body.full === 'string') patch.full = body.full
          if (typeof body.summary === 'string') patch.summary = body.summary
          if (body.profile && typeof body.profile === 'object' && !Array.isArray(body.profile)) patch.profile = body.profile
          if (body.fieldFlags && typeof body.fieldFlags === 'object' && !Array.isArray(body.fieldFlags)) {
            // 只提交传进来的布尔键；缺省键由 writePersonaStore 与旧 flags 合并，避免把历史 false 重置为 true。
            const partial = {}
            for (const [k, v] of Object.entries(body.fieldFlags)) if (typeof v === 'boolean') partial[k] = v
            patch.fieldFlags = partial
          }
          const data = await ctx.living.savePersona(patch)
          composed.clear()
          lastInjection.clear()
          emit({ kind: 'persona' })
          appendLog({ kind: 'persona', detail: { fullChars: data.chars.full, summaryChars: data.chars.summary } }, paths).catch(() => {})
          return json(res, 200, { ok: true, ...data })
        }
        // POST /api/living/persona/summarize { full? }  → 调宿主 LLM 生成简化人设并保存
        if (sub === '/persona/summarize' && req.method === 'POST') {
          if (typeof ctx.living.personaData !== 'function' || typeof ctx.living.savePersona !== 'function') return json(res, 500, { ok: false, error: 'persona unavailable' })
          const body = await readBody(req, 1024 * 1024)
          const current = await ctx.living.personaData()
          const full = body && typeof body.full === 'string' && body.full.trim() ? body.full : current.full
          if (!full || !full.trim()) return json(res, 400, { ok: false, error: '没有人设原文' })
          try {
            const summary = await summarizePersona(ctx, full)
            const patch = { summary }
            if (body && typeof body.full === 'string' && body.full.trim()) patch.full = body.full
            await ctx.living.savePersona(patch)
            composed.clear()
            lastInjection.clear()
            emit({ kind: 'persona' })
            appendLog({ kind: 'persona-summarize', detail: { chars: summary.length } }, paths).catch(() => {})
            const data = await ctx.living.personaData()
            return json(res, 200, { ok: true, summary, ...data })
          } catch (err) {
            return json(res, 503, { ok: false, error: String(err?.message || err) })
          }
        }
        // POST /api/living/mode  { sessionId, mode, scope?: 'session' | 'default' }
        if (sub === '/mode' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body) return json(res, 400, { ok: false, error: 'bad request' })
          const { mode, scope } = body
          if (!isMode(mode)) return json(res, 400, { ok: false, error: 'bad mode' })
          if (scope === 'default') {
            await withLock('config', async () => {
              const next = normalizeConfig({ ...cfg, defaultMode: mode })
              await persistConfig(next)
              composed.clear()
              lastInjection.clear()
              emit({ kind: 'mode-default', mode })
              appendLog({ kind: 'set-default-mode', detail: { mode } }, paths).catch(() => {})
            })
            return json(res, 200, { ok: true, defaultMode: mode })
          }
          if (!safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          const saved = await living.setMode(body.sessionId, mode)
          return json(res, 200, { ok: true, sessionId: body.sessionId, mode: saved.mode })
        }
        // POST /api/living/reset { sessionId }
        if (sub === '/reset' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          await removeState(body.sessionId, paths)
          if (body.memory === true) await removeMemory(body.sessionId, paths)
          stateCache.delete(body.sessionId)
          composed.delete(body.sessionId)
          lastInjection.delete(body.sessionId)
          lastUserText.delete(body.sessionId)
          processed.delete(body.sessionId)
          return json(res, 200, { ok: true })
        }
        // GET /api/living/log?lines=50&scope=today|all（默认仅本地自然日今天）
        if (sub === '/log' && req.method === 'GET') {
          const n = Math.min(500, Math.max(1, Number(url.searchParams.get('lines')) || 50))
          const scope = url.searchParams.get('scope') === 'all' ? 'all' : 'today'
          const now = new Date()
          const day = localDayKey(now)
          if (scope === 'all') {
            const lines = await readTailLog(n, paths)
            return json(res, 200, { ok: true, lines, scope, date: day, total: lines.length, files: [] })
          }
          const info = await readDayLogInfo(n, paths, day)
          const nominal = path.join(paths.logDir, `${day}.jsonl`)
          return json(res, 200, { ok: true, lines: info.lines, scope, date: day, total: info.total, file: info.files[0] || nominal, files: info.files })
        }
        // DELETE /api/living/log  → 删本地自然日今日日志，返回删除行数；部分失败明确报错
        if (sub === '/log' && req.method === 'DELETE') {
          const report = await clearTodayLogReport(paths, new Date())
          if (!report.ok) {
            return json(res, 500, { ok: false, removed: report.removed, date: localDayKey(new Date()), error: `部分日志清理失败：${report.error || '未知错误'}`, failedFiles: report.failedFiles })
          }
          return json(res, 200, { ok: true, removed: report.removed, date: localDayKey(new Date()), failedFiles: [] })
        }
        // ── 立绘 ────────────────────────────────────────────────────────────
        if (sub === '/portrait' && req.method === 'GET') {
          const p = await readPortrait(paths)
          const flat = p || { dataUrl: '', mime: '', width: 0, height: 0, updatedAt: null }
          return json(res, 200, {
            ok: true, dataUrl: flat.dataUrl || '', mime: flat.mime || '', width: flat.width || 0,
            height: flat.height || 0, updatedAt: flat.updatedAt || null,
          })
        }
        if (sub === '/portrait' && req.method === 'POST') {
          const body = await readBody(req, 4 * 1024 * 1024)
          const dataUrl = body && typeof body.dataUrl === 'string' ? body.dataUrl.trim() : ''
          if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
            return json(res, 400, { ok: false, error: '只接受 data:image/(png|jpeg|webp);base64,' })
          }
          const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
          if (b64.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b64)) {
            return json(res, 400, { ok: false, error: '立绘 base64 数据无效' })
          }
          const asked = /^data:image\/(png|jpeg|webp);/i.exec(dataUrl)[1].toLowerCase()
          let buf
          try { buf = Buffer.from(b64, 'base64') } catch { return json(res, 400, { ok: false, error: '立绘 base64 数据无效' }) }
          const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
          const isJpg = buf.length >= 12 && buf[0] === 0xff && buf[1] === 0xd8
          const isWebp = buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
          if ((asked === 'png' && !isPng) || (asked === 'jpeg' && !isJpg) || (asked === 'webp' && !isWebp)) {
            return json(res, 400, { ok: false, error: '立绘内容与声明的图片格式不一致' })
          }
          const size = imageSizeFromBuffer(buf)
          if (!(size.width > 0 && size.height > 0)) return json(res, 400, { ok: false, error: '立绘不是可解析的 PNG/JPEG/WebP 图片' })
          const bytes = buf.length
          if (bytes > 2 * 1024 * 1024) return json(res, 400, { ok: false, error: '立绘不能超过 2MB' })
          const saved = await writePortrait(dataUrl, paths)
          appendLog({ kind: 'portrait', detail: { bytes, width: saved.width, height: saved.height } }, paths).catch(() => {})
          return json(res, 200, { ok: true, ...(saved || {}) })
        }
        if (sub === '/portrait' && req.method === 'DELETE') {
          await removePortrait(paths)
          return json(res, 200, { ok: true })
        }
        // ── 潮汐（D1/D2）───────────────────────────────────────────────────
        if (sub === '/physio' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const now = Date.now()
          const raw = await readStateOrNew(sessionId, paths)
          const st = advanceTideState(raw, now)
          // 面板每 6 秒轮询；距上次落盘 ≥60 秒才写回，避免高频写盘但保证衰减/自动调节真实生效。
          if (now - (Number(raw.physio?.at) || 0) >= 60000) {
            await writeState(sessionId, st, paths)
            rememberState(sessionId, st)
          }
          const affect = ensureAffectV2(st.affect, now)
          return json(res, 200, {
            ok: true,
            physio: st.physio,
            affect: {
              episode: affect.episode, security: affect.security, baseline: affect.baseline,
              regulation: affect.regulation, lastEvent: affect.lastEvent,
              events: (affect.events || []).slice(-12), curve: (affect.curve || []).slice(-48),
              dims: {
                social: affect.social, affection: affect.affection, passion: affect.passion, playfulness: affect.playfulness,
                shyness: affect.shyness, anxiety: affect.anxiety, pride: affect.pride, fatigue: affect.fatigue, tender: affect.tender,
              },
              core: { valence: affect.valence, arousal: affect.arousal, control: affect.control },
              occ: affect.occ,
              pad: padOf(affect),
            },
            behavior: outbound(affect, st.physio),
            influences: influences(affect, st.physio),
            tideLine: formatTideLine(st.physio, affect, 240),
            desire: desireOf(st, now),
            thinkingPreview: st.thinking?.lastPreview || '',
            turn: st.lastTurn || null,
            hormoneMeta: { label: HORMONE_LABEL, halfLifeMin: HORMONE_HALF_LIFE_MIN },
            customHormones: normalizePhysioConfig(cfg.physio).customHormones,
          })
        }
        // 自定义激素（草稿校验后写入 physiology.json，参与注入渲染与事件权重；旧 AI 草稿流程已移除）
        if (sub === '/physio/hormones' && req.method === 'GET') {
          return json(res, 200, { ok: true, customHormones: normalizePhysioConfig(cfg.physio).customHormones })
        }
        if (sub === '/physio/hormones' && req.method === 'POST') {
          const body = await readBody(req)
          const raw = body?.draft ?? body
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return json(res, 400, { ok: false, error: 'bad request' })
          const { draft, errors } = validateHormoneDraft(raw)
          if (errors.length) return json(res, 400, { ok: false, error: errors.join('；'), errors })
          const saved = await withLock('config', async () => {
            const cur = normalizePhysioConfig(cfg.physio).customHormones
            const nextList = [...cur.filter((x) => x.id !== draft.id), draft]
            if (nextList.length > 12) return { error: '自定义激素最多 12 个' }
            const next = normalizeConfig({ ...cfg, physio: { ...cfg.physio, customHormones: nextList } })
            await persistConfig(next)
            composed.clear()
            return normalizePhysioConfig(cfg.physio).customHormones
          })
          if (saved && !Array.isArray(saved) && saved.error) return json(res, 400, { ok: false, error: saved.error })
          if (!saved.some((x) => x.id === draft.id)) return json(res, 400, { ok: false, error: '自定义激素未通过归一化校验' })
          appendLog({ kind: 'physio-hormone-save', detail: { id: draft.id, count: saved.length } }, paths).catch(() => {})
          return json(res, 200, { ok: true, customHormones: saved })
        }
        if (sub === '/physio/hormones' && req.method === 'DELETE') {
          const body = await readBody(req)
          const id = typeof body?.id === 'string' ? body.id : (url.searchParams.get('id') || '')
          if (!id) return json(res, 400, { ok: false, error: '缺少 id' })
          const saved = await withLock('config', async () => {
            const cur = normalizePhysioConfig(cfg.physio).customHormones
            const nextList = cur.filter((x) => x.id !== id)
            const next = normalizeConfig({ ...cfg, physio: { ...cfg.physio, customHormones: nextList } })
            await persistConfig(next)
            composed.clear()
            return normalizePhysioConfig(cfg.physio).customHormones
          })
          appendLog({ kind: 'physio-hormone-delete', detail: { id } }, paths).catch(() => {})
          return json(res, 200, { ok: true, customHormones: saved })
        }
        // POST /api/living/physio/cycle { lastStart?, length?, period? } → 改周期配置（全局）
        if (sub === '/physio/cycle' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const curCycle = normalizeCycle(cfg.physio?.cycle)
          const nextCycle = { ...curCycle }
          if (body.lastStart !== undefined && body.lastStart !== null) {
            if (typeof body.lastStart !== 'string') return json(res, 400, { ok: false, error: '上次开始日需为 YYYY-MM-DD 日期' })
            const trimmedDate = body.lastStart.trim()
            if (!trimmedDate) nextCycle.lastStart = ''
            else {
              const valid = normalizeCycle({ ...nextCycle, lastStart: trimmedDate }).lastStart
              if (!valid) return json(res, 400, { ok: false, error: '上次开始日需为有效的 YYYY-MM-DD 日期' })
              nextCycle.lastStart = valid
            }
          }
          const len = body.lengthDays ?? body.length
          const per = body.periodDays ?? body.period
          if (len !== undefined && Number.isFinite(Number(len))) nextCycle.lengthDays = Number(len)
          if (per !== undefined && Number.isFinite(Number(per))) nextCycle.periodDays = Number(per)
          if (typeof body.enabled === 'boolean') nextCycle.enabled = body.enabled
          if (body.jitterDays !== undefined && Number.isFinite(Number(body.jitterDays))) nextCycle.jitterDays = Number(body.jitterDays)
          if (body.painSensitivity !== undefined && Number.isFinite(Number(body.painSensitivity))) nextCycle.painSensitivity = Number(body.painSensitivity)
          if (body.pmsSensitivity !== undefined && Number.isFinite(Number(body.pmsSensitivity))) nextCycle.pmsSensitivity = Number(body.pmsSensitivity)
          if (typeof body.flow === 'string' && ['light', 'medium', 'heavy'].includes(body.flow)) nextCycle.flow = body.flow
          const savedCycle = await withLock('config', async () => {
            const next = normalizeConfig({ ...cfg, physio: { ...cfg.physio, cycle: nextCycle } })
            await persistConfig(next)
            composed.clear()
            if (safeSessionId(body.sessionId)) {
              const st = await readStateOrNew(body.sessionId, paths)
              const fresh = createPhysio(Date.now(), next.physio)
              st.physio = { ...st.physio, at: Date.now(), cycle: fresh.cycle, hormones: { ...st.physio.hormones, estradiol: fresh.hormones.estradiol, progesterone: fresh.hormones.progesterone, lh: fresh.hormones.lh, testosterone: fresh.hormones.testosterone, prostaglandin: fresh.hormones.prostaglandin } }
              await writeState(body.sessionId, st, paths)
            }
            return cfg.physio.cycle
          })
          return json(res, 200, { ok: true, cycle: savedCycle })
        }
        // POST /api/living/physio/event { sessionId, type, intensity } → 手动记一次事件
        if (sub === '/physio/event' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.type !== 'string' || !body.type.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          let intensity = 2
          if (body.intensity !== undefined) {
            if (typeof body.intensity !== 'number' || !Number.isFinite(body.intensity) || body.intensity < 1 || body.intensity > 5) {
              return json(res, 400, { ok: false, error: 'intensity 需为 1–5 的数字' })
            }
            intensity = body.intensity
          }
          const n = Date.now()
          const raw = await readStateOrNew(body.sessionId, paths)
          const st = advanceTideState(raw, n)
          const evt = { type: body.type, intensity, matched: [] }
          st.affect = ensureAffectV2(st.affect, n)
          const before = (st.affect.events || []).slice()
          st.affect = applyAffectEvent(st.affect, evt, n)
          st.physio = applyEventToPhysio(st.physio, evt.type, evt.intensity, n, { events: before, customHormones: normalizePhysioConfig(cfg.physio).customHormones })
          const saved = await writeState(body.sessionId, st, paths)
          rememberState(body.sessionId, saved)
          return json(res, 200, { ok: true, event: evt, episode: saved.affect.episode })
        }
        // ── 记忆（D4）──────────────────────────────────────────────────────
        if (sub === '/memory' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          const mem = recall.normalizeMemory(await readMemory(sessionId, paths))
          const work = recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory())
          const now = Date.now()
          const traitsNow = ageTraits(st.traits, now)
          const memoryMode = await memoryModeOf(sessionId)
          return json(res, 200, {
            ok: true,
            memory: { claims: mem.claims, episodes: mem.episodes, archive: mem.archive, stats: mem.stats, updatedAt: mem.updatedAt },
            work: { claims: work.claims, episodes: work.episodes, archive: work.archive, stats: work.stats, updatedAt: work.updatedAt, summary: recall.workSummary(work) },
            profile: recall.memoryProfile(mem, work),
            memoryMode,
            workTypes: recall.WORK_TYPES,
            traits: { candidates: traitCandidates(traitsNow, now), evidences: listTraits(traitsNow, now) },
            promises: st.promises || [], topics: st.topics || [], ledger: st.ledger || {}, empathy: st.empathy || [],
            archive: mem.archive || [], workArchive: work.archive || [],
          })
        }
        // POST /api/living/memory/mode { sessionId, mode } → 会话记忆档位 auto/work/character/off
        if (sub === '/memory/mode' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || !MEMORY_MODES.includes(body.mode)) return json(res, 400, { ok: false, error: 'bad request', modes: MEMORY_MODES })
          const mode = await setMemoryMode(body.sessionId, body.mode)
          appendLog({ kind: 'memory-mode', sessionId: body.sessionId, detail: { mode } }, paths).catch(() => {})
          return json(res, 200, { ok: true, sessionId: body.sessionId, memoryMode: mode })
        }
        // POST /api/living/memory/import-prime → 一次性导入 prime-memory 的 JSONL（只读源目录）
        if (sub === '/memory/import-prime' && req.method === 'POST') {
          const body = await readBody(req)
          const reqSid = safeSessionId(body?.sessionId) ? body.sessionId : (safeSessionId(sessionId) ? sessionId : '')
          const dshHome = process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME.trim() : path.join(os.homedir(), '.dsh')
          const dir = path.join(dshHome, 'memory', 'records')
          let files = []
          try { files = (await fsp.readdir(dir)).filter((n) => n.endsWith('.jsonl')).sort() } catch { files = [] }
          let records = 0
          let imported = 0
          let skipped = 0
          const perFile = []
          const work = await withLock('work-memory', async () => {
            let cur = recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory())
            for (const name of files) {
              try {
                const text = await fsp.readFile(path.join(dir, name), 'utf8')
                const recs = recall.parsePrimeRecords(text, { sourcePath: name })
                const r = recall.importPrimeIntoMemory(cur, recs, Date.now())
                cur = r.mem
                records += recs.length
                imported += r.added
                skipped += r.skipped
                perFile.push({ file: name, records: recs.length, imported: r.added, merged: r.merged, skipped: r.skipped })
              } catch (err) {
                perFile.push({ file: name, error: String(err?.message || err) })
              }
            }
            cur.updatedAt = new Date().toISOString()
            await writeWorkMemory(cur, paths)
            return cur
          })
          composed.clear()
          appendLog({ kind: 'memory-import-prime', detail: { dir, files: files.length, records, imported, skipped } }, paths).catch(() => {})
          if (!safeSessionId(reqSid)) return json(res, 200, { ok: true, dir, files: files.length, records, imported, skipped, perFile, work: { summary: recall.workSummary(work), stats: work.stats } })
          const mem = recall.normalizeMemory(await readMemory(reqSid, paths))
          return json(res, 200, { ok: true, dir, files: files.length, records, imported, skipped, perFile, work: { summary: recall.workSummary(work), stats: work.stats }, profile: recall.memoryProfile(mem, work) })
        }
        // POST /api/living/memory/correct { sessionId, id, text, predicate?, object?, scope? } → 纠正一条记忆（旧条写 validTo/supersededBy，新条 user_said 0.9）
        if (sub === '/memory/correct' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.id !== 'string' || typeof body.text !== 'string' || !body.text.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const scope = body.scope === 'work' ? 'work' : 'character'
          let mem = recall.normalizeMemory(scope === 'work' ? ((await readWorkMemory(paths)) || recall.createWorkMemory()) : await readMemory(body.sessionId, paths))
          const oldClaim = mem.claims.find((c) => c.id === body.id)
          const oldEp = mem.episodes.find((e) => e.id === body.id)
          if (!oldClaim && !oldEp) return json(res, 404, { ok: false, error: 'unknown memory id' })
          let corrected = null
          let correctedEpisode = null
          if (oldClaim) {
            const r = recall.addClaim(mem, {
              text: body.text.trim(),
              predicate: typeof body.predicate === 'string' && body.predicate ? body.predicate : oldClaim.predicate,
              object: typeof body.object === 'string' ? body.object : oldClaim.object,
              category: oldClaim.category || '',
              scope,
              importance: Math.max(0.8, oldClaim.importance),
              important: oldClaim.important,
              source: 'user_said',
              now,
              forceNew: true,
            })
            mem = r.mem
            corrected = r.claim
            const prev = mem.claims.find((c) => c.id === oldClaim.id)
            if (prev && prev.id !== r.claim?.id) { prev.validTo = new Date(now).toISOString(); prev.supersededBy = r.claim?.id || null }
          } else {
            // episode 直接替换文本，保留 id / hits / at，避免重复条目与统计重置
            const nextText = [...body.text.trim()].slice(0, 140).join('')
            oldEp.text = nextText
            oldEp.importance = Math.max(0.7, Number(oldEp.importance) || 0)
            mem.updatedAt = new Date(now).toISOString()
            correctedEpisode = oldEp
          }
          if (scope === 'work') await writeWorkMemory(mem, paths)
          else await writeMemory(body.sessionId, mem, paths)
          composed.delete(body.sessionId)
          return json(res, 200, { ok: true, scope, memory: scope === 'work' ? recall.workSummary(mem) : recall.memorySummary(mem), summary: scope === 'work' ? recall.workSummary(mem) : recall.memorySummary(mem), claim: corrected, episode: correctedEpisode })
        }
        // ── 性格证据（traits）/ 约定（promises）/ 出生（living_birth）──────────
        if (sub === '/traits' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          const now = Date.now()
          return json(res, 200, { ok: true, traits: { candidates: traitCandidates(st.traits, now), evidences: listTraits(st.traits, now) }, limits: { minIndependent: 3, maxDurable: 12 } })
        }
        if ((sub === '/traits/confirm' || sub === '/traits/refute') && req.method === 'POST') {
          const body = await readBody(req)
          const key = body && (body.key || body.id)
          if (!body || !safeSessionId(body.sessionId) || typeof key !== 'string' || !key) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const st = await readStateOrNew(body.sessionId, paths)
          const r = sub === '/traits/confirm'
            ? confirmTrait(st.traits, key, now)
            : refuteTrait(st.traits, key, typeof body.reason === 'string' ? body.reason : '用户否决', now, { otherKey: typeof body.otherKey === 'string' ? body.otherKey : '' })
          if (!r.ok) return json(res, 404, { ok: false, error: 'unknown trait' })
          st.traits = r.traits
          await writeState(body.sessionId, st, paths)
          composed.delete(body.sessionId)
          return json(res, 200, { ok: true, candidates: traitCandidates(st.traits, now), evidences: listTraits(st.traits, now) })
        }
        if (sub === '/promises' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          return json(res, 200, { ok: true, promises: st.promises || [] })
        }
        if (sub === '/promises/add' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.text !== 'string' || !body.text.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          const st = await readStateOrNew(body.sessionId, paths)
          st.promises = addPromise(st.promises || [], {
            by: body.by === 'her' ? 'her' : 'user',
            text: body.text,
            dueAt: body.dueAt !== undefined ? body.dueAt : null,
          }, Date.now())
          await writeState(body.sessionId, st, paths)
          composed.delete(body.sessionId)
          return json(res, 200, { ok: true, promises: st.promises })
        }
        if (sub === '/promises/close' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || !(typeof body.id === 'string' || typeof body.keyword === 'string')) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const st = await readStateOrNew(body.sessionId, paths)
          const status = ['kept', 'broken', 'dropped'].includes(body.status) ? body.status : 'kept'
          st.promises = closePromise(st.promises || [], { id: body.id, keyword: body.keyword, status, now })
          await writeState(body.sessionId, st, paths)
          composed.delete(body.sessionId)
          return json(res, 200, { ok: true, promises: st.promises })
        }
        if (sub === '/birth' && req.method === 'POST') {
          const body = await readBody(req, 512 * 1024)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          let personaText = typeof body.personaText === 'string' ? body.personaText : ''
          if (!personaText && typeof ctx.living.personaData === 'function') {
            try { const pd = await ctx.living.personaData(); personaText = String(pd?.persona?.full || pd?.full || '') } catch { /* ignore */ }
          }
          const st = await readStateOrNew(body.sessionId, paths)
          const r = applyBirth(st, { personaText, now: Date.now(), force: body.force === true })
          if (r.applied) { await writeState(body.sessionId, r.state, paths); composed.delete(body.sessionId) }
          appendLog({ kind: 'birth', detail: { sessionId: body.sessionId, applied: r.applied, reason: r.reason } }, paths).catch(() => {})
          return json(res, 200, { ok: true, applied: r.applied, reason: r.reason, birth: r.birth || st.birth || null })
        }
        if (sub === '/memory/add' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.text !== 'string' || !body.text.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          const scope = body.scope === 'work' ? 'work' : 'character'
          const memMode = await effectiveMode(body.sessionId)
          const rec = resolveSlot('memory', memMode)
          if (rec.provider && typeof rec.provider.remember === 'function') {
            try {
              const out = await rec.provider.remember(body.sessionId, {
                scope,
                text: body.text.trim(),
                kind: body.kind === 'episode' ? 'episode' : 'claim',
                type: typeof body.type === 'string' ? body.type : 'fact',
                scene: typeof body.scene === 'string' ? body.scene.slice(0, 60) : '',
                important: body.important === true,
              })
              composed.delete(body.sessionId)
              return json(res, 200, { ok: true, scope, memory: scope === 'character' ? (out?.summary || null) : undefined, summary: out?.summary || null, claim: out?.claim || null })
            } catch (err) {
              appendLog({ kind: 'error', sessionId: body.sessionId, detail: { where: 'memory.add', message: String(err?.message || err) } }, paths).catch(() => {})
            }
          }
          // 没有 recall 插件（或实现报错）也允许直接落盘
          if (scope === 'work') {
            let work = recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory())
            work = recall.addWorkRecord(work, { type: body.type || 'fact', text: body.text.trim(), important: body.important === true, importance: body.important === true ? 0.8 : 0.55, source: 'user_said', now: Date.now(), scene: body.scene || '', meta: { manual: true } }).mem
            await writeWorkMemory(work, paths)
            composed.delete(body.sessionId)
            return json(res, 200, { ok: true, scope, summary: recall.workSummary(work) })
          }
          const mem = recall.addClaim(recall.normalizeMemory(await readMemory(body.sessionId, paths)), { text: body.text.trim(), important: body.important === true, importance: body.important === true ? 0.8 : 0.5 }).mem
          await writeMemory(body.sessionId, mem, paths)
          composed.delete(body.sessionId)
          return json(res, 200, { ok: true, scope, memory: recall.memorySummary(mem), summary: recall.memorySummary(mem) })
        }
        if (sub === '/memory/forget' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.id !== 'string') return json(res, 400, { ok: false, error: 'bad request' })
          if (body.scope === 'work') {
            const work = recall.forget(recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory()), body.id).mem
            await writeWorkMemory(work, paths)
            composed.delete(body.sessionId)
            return json(res, 200, { ok: true, scope: 'work', summary: recall.workSummary(work) })
          }
          const mem = recall.forget(recall.normalizeMemory(await readMemory(body.sessionId, paths)), body.id).mem
          await writeMemory(body.sessionId, mem, paths)
          composed.delete(body.sessionId)
          const summary = recall.memorySummary(mem)
          return json(res, 200, { ok: true, scope: 'character', memory: summary, summary })
        }
        // ── 主动（D5）──────────────────────────────────────────────────────
        if (sub === '/proactive' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          const now = Date.now()
          // 预览：临时把总开关视为开，骰子必过（rng=0），看当前能不能、为什么
          const previewCfg = { ...cfg, proactive: { ...cfg.proactive, enabled: true, trial: true } }
          const preview = qualifyProactive(st, previewCfg, now, { rng: () => 0 })
          const outbox = await readSessionOutbox(sessionId)
          return json(res, 200, { ok: true, proactive: st.proactive, config: cfg.proactive, preview, outbox, channels: listChannels(), hookAvailable: Boolean(externalProactiveHook()) })
        }
        // POST /api/living/proactive/send { sessionId, message, why?, channel? } → 手动发送（hook → channel → 默认 outbox）
        if (sub === '/proactive/send' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.message !== 'string' || !body.message.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          const r = await sendProactiveNow(body.sessionId, body.message.trim(), typeof body.why === 'string' ? body.why : '手动发送', { channel: typeof body.channel === 'string' ? body.channel : '' })
          if (!r.delivered && r.queued) {
            const st = await readStateOrNew(body.sessionId, paths)
            if (st.proactive && typeof st.proactive === 'object') {
              st.proactive.lastSendAt = Date.now()
              await writeState(body.sessionId, st, paths)
            }
          }
          appendLog({ kind: 'proactive-manual-send', sessionId: body.sessionId, detail: { channel: r.channel || '', delivered: r.delivered === true, queued: r.queued === true } }, paths).catch(() => {})
          if (r.ok === false) return json(res, 400, { ok: false, error: r.error || '发送失败', result: r, outbox: await readSessionOutbox(body.sessionId) })
          return json(res, 200, { ok: true, result: r, outbox: await readSessionOutbox(body.sessionId) })
        }
        // POST /api/living/proactive/retry { sessionId, clear? } → 把 outbox 中待送达消息再走一次外部钩子；clear=true 直接清空
        if (sub === '/proactive/retry' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          if (body.clear === true) {
            await dropOutbox(body.sessionId)
            return json(res, 200, { ok: true, cleared: true, outbox: [] })
          }
          const hook = externalProactiveHook()
          let delivered = 0
          let remainingList = []
          await withOutbox(async (outbox) => {
            const list = Array.isArray(outbox[body.sessionId]) ? [...outbox[body.sessionId]] : []
            if (typeof hook !== 'function') { remainingList = list; return }
            const keep = []
            for (let i = 0; i < list.length; i++) {
              const e = list[i]
              try {
                if (await hook(body.sessionId, e.message, e.why)) { delivered += 1; continue }
              } catch { /* 钩子异常：保留该条及后续条目 */ }
              keep.push(...list.slice(i))
              break
            }
            if (!keep.length) delete outbox[body.sessionId]
            else outbox[body.sessionId] = keep
            await writeOutbox(outbox, paths)
            remainingList = keep
          })
          return json(res, 200, { ok: true, delivered, remaining: remainingList.length, outbox: remainingList })
        }
        if (sub === '/proactive/outbox' && req.method === 'DELETE') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          const id = typeof body.id === 'string' ? body.id.trim() : ''
          if (!id && body.clear !== true) return json(res, 400, { ok: false, error: '缺少要移除的消息 id；清空整队列请显式传 clear:true' })
          await dropOutbox(body.sessionId, body.clear === true ? '' : id)
          return json(res, 200, { ok: true, outbox: await readSessionOutbox(body.sessionId) })
        }
        // ── 通道（v0.4）：列出可注册通道 + 通过指定通道发送 ────────────────────────
        if (sub === '/channels' && req.method === 'GET') {
          return json(res, 200, { ok: true, channels: listChannels() })
        }
        if (sub === '/channels/send' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.message !== 'string' || !body.message.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          try {
            const r = await sendViaChannel(typeof body.channel === 'string' ? body.channel : '', body.sessionId, body.message.trim(), typeof body.why === 'string' ? body.why : '')
            return json(res, r.ok === false ? 502 : 200, { ...r })
          } catch (err) {
            return json(res, 400, { ok: false, error: String(err?.message || err) })
          }
        }
        // ── 世界层（v0.4）：世界观读写 + 推进 ─────────────────────────────────────
        if (sub === '/world' && req.method === 'GET') {
          const now = Date.now()
          const world = normalizeWorld(await readWorld(paths), now)
          return json(res, 200, { ok: true, world, today: todayEvents(world, now), recent: recentDays(world, now, 3), config: cfg.world || {} })
        }
        if (sub === '/world' && req.method === 'POST') {
          const body = await readBody(req, 512 * 1024)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const cur = normalizeWorld(await readWorld(paths), now)
          const wvIn = body.worldview && typeof body.worldview === 'object' ? body.worldview : body
          const next = setWorldview(cur, wvIn, now)
          // 保存报告：前端据此提示被丢弃（缺 name/title）、超上限截断与字段超长截断的条目。
          const auditList = (raw, limit, labelKey, maxLen) => {
            const arr = Array.isArray(raw) ? raw : []
            const labelOf = (x) => (typeof x === 'string' ? x : String(x?.[labelKey] || (labelKey === 'title' ? x?.name : '') || ''))
            const valid = arr.filter((x) => {
              if (typeof x === 'string') return Boolean(x.trim())
              return x && typeof x === 'object' && Boolean(labelOf(x).trim())
            })
            const kept = valid.slice(0, limit)
            const clipped = kept.filter((x) => [...labelOf(x).trim()].length > maxLen).length
            return { dropped: arr.length - valid.length, truncated: Math.max(0, valid.length - limit), clipped }
          }
          const report = {
            places: auditList(wvIn.places, 16, 'name', 24),
            people: auditList(wvIn.people, 16, 'name', 24),
            arcs: auditList(wvIn.arcs, 12, 'title', 40),
          }
          await writeWorld(next, paths)
          composed.clear()
          // 世界观变了：若会话给了 sessionId，清一次注入缓存让下一轮重新渲染
          if (safeSessionId(sessionId)) composed.delete(sessionId)
          appendLog({ kind: 'world-set', detail: { places: next.worldview.places.length, people: next.worldview.people.length, arcs: next.worldview.arcs.length } }, paths).catch(() => {})
          return json(res, 200, { ok: true, world: next, report, today: todayEvents(next, now), recent: recentDays(next, now, 3) })
        }
        if (sub === '/world/tick' && req.method === 'POST') {
          const body = await readBody(req)
          const rawSid = body?.sessionId !== undefined ? body.sessionId : (url.searchParams.get('sessionId') ?? '')
          if (rawSid !== '' && rawSid !== null && !safeSessionId(rawSid)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const now = Date.now()
          const sid = safeSessionId(rawSid) ? rawSid : ''
          const r = await worldTick(sid, now)
          composed.clear()
          return json(res, 200, { ok: true, world: r.world, added: r.added, today: todayEvents(r.world, now), recent: recentDays(r.world, now, 3) })
        }
        // ── 自我（R1/G1）───────────────────────────────────────────────────
        if (sub === '/self' && req.method === 'GET') {
          if (!safeSessionId(sessionId)) return json(res, 400, { ok: false, error: 'bad sessionId' })
          const st = await readStateOrNew(sessionId, paths)
          const mode = st.mode ?? cfg.defaultMode
          const sharedContinuity = await readContinuity(paths)
          const continuity = sharedContinuity && typeof sharedContinuity === 'object' ? sharedContinuity : (st.continuity || {})
          return json(res, 200, {
            ok: true, mode, selfMode: selfModeFor(mode),
            self: ensureSelf(st.self), snapshot: selfSnapshot(st),
            virtue: ensureVirtue(st.virtue), virtueLabels: VIRTUE_LABEL, virtueAxes: VIRTUE_AXES,
            growth: ensureGrowth(st.growth), continuity,
            continuityLine: formatContinuityLine(continuity, Date.now()),
            invariants: INVARIANTS, thinking: st.thinking || {}, imagination: fadeImagination(st.imagination, Date.now()),
          })
        }
        if (sub === '/self/note' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.text !== 'string' || !body.text.trim()) return json(res, 400, { ok: false, error: 'bad request' })
          const st = await readStateOrNew(body.sessionId, paths)
          const mode = st.mode ?? cfg.defaultMode
          if (selfModeFor(mode) !== 'strong') return json(res, 400, { ok: false, error: '只有女友模式（self 强档）才写自传' })
          st.self = appendAutobiography(ensureSelf(st.self), body.text.trim(), Date.now(), { kind: 'note' })
          await writeState(body.sessionId, st, paths)
          return json(res, 200, { ok: true, self: st.self, snapshot: selfSnapshot(st) })
        }
        if (sub === '/thinking/learn' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const st = await readStateOrNew(body.sessionId, paths)
          if (cfg.thinking?.learn !== true) {
            const th = st.thinking && typeof st.thinking === 'object' ? { ...st.thinking } : {}
            th.calls = [...(Array.isArray(th.calls) ? th.calls : []).slice(-19), { kind: 'learn', at: now, skipped: true, reason: 'thinking.learn=false' }]
            st.thinking = th
            await writeState(body.sessionId, st, paths)
            return json(res, 200, { ok: true, skipped: true, reason: 'thinking.learn=false（默认关，先记录不学习）' })
          }
          st.thinking = learnThinking(st.thinking, body.draft, body.final, now)
          const th = st.thinking && typeof st.thinking === 'object' ? { ...st.thinking } : {}
          th.calls = [...(Array.isArray(th.calls) ? th.calls : []).slice(-19), { kind: 'learn', at: now, skipped: th.skipped === true, count: Array.isArray(th.draftFinal) ? th.draftFinal.length : 0, chars: String(body.draft || '').length + String(body.final || '').length }]
          st.thinking = th
          await writeState(body.sessionId, st, paths)
          return json(res, 200, { ok: true, skipped: th.skipped === true, reason: th.reason || '', principles: th.principles, count: Array.isArray(th.draftFinal) ? th.draftFinal.length : 0, calls: th.calls.slice(-5) })
        }
        // POST /api/living/thinking/analyze { sessionId, sample? } → 显式调用宿主 LLM 做表达复盘（默认不自动跑；只产 1 条原则，记日志）
        if (sub === '/thinking/analyze' && req.method === 'POST') {
          const body = await readBody(req, 128 * 1024)
          if (!body || !safeSessionId(body.sessionId)) return json(res, 400, { ok: false, error: 'bad request' })
          const now = Date.now()
          const st = await readStateOrNew(body.sessionId, paths)
          const th0 = st.thinking && typeof st.thinking === 'object' ? st.thinking : {}
          let sample = typeof body.sample === 'string' ? body.sample.trim().slice(0, 4000) : ''
          if (!sample) {
            const caps = Array.isArray(th0.captures) ? th0.captures.slice(-4) : []
            sample = caps.map((c, i) => `#${i + 1} 预览：${c.preview || '（无）'}\n成稿：${c.final || ''}`).join('\n').slice(0, 4000)
          }
          if (!sample) return json(res, 400, { ok: false, error: '还没有可复盘的回复样本：先聊几轮，或传入 sample' })
          try {
            const raw = await callLLM(ctx, { system: THINKING_ANALYZER_SYSTEM, userText: sample, maxTokens: 400, temperature: 0.2 })
            let parsed = {}
            try { parsed = parseModelJSON(raw) } catch { parsed = {} }
            const principle = typeof parsed.principle === 'string' ? parsed.principle.trim() : ''
            const note = typeof parsed.note === 'string' ? parsed.note : ''
            // callLLM 等待期间可能有写入（自传、想象、状态推进），重新读盘后只合并 thinking，避免旧快照覆盖。
            const fresh = await readStateOrNew(body.sessionId, paths)
            const baseThinking = fresh.thinking && typeof fresh.thinking === 'object' ? fresh.thinking : {}
            let th = baseThinking
            let added = false
            if (principle) { const r = addAnalyzerPrinciple(baseThinking, principle, note, now); th = r.thinking; added = r.added }
            th.calls = [...(Array.isArray(th.calls) ? th.calls : []).slice(-19), { kind: 'analyze', at: now, ok: Boolean(principle), principle: principle.slice(0, 40), chars: raw.length }]
            fresh.thinking = th
            await writeState(body.sessionId, fresh, paths)
            composed.delete(body.sessionId)
            await appendLog({ kind: 'thinking-analyze', sessionId: body.sessionId, detail: { ok: Boolean(principle), principle: principle.slice(0, 40), chars: raw.length } }, paths).catch(() => {})
            if (!principle) {
              return json(res, 422, { ok: false, error: '模型没有提炼出可用的原则，请稍后重试', principle: '', note, added: false, principles: th.principles || [], calls: th.calls.slice(-5) })
            }
            return json(res, 200, { ok: true, principle, note, added, principles: th.principles || [], calls: th.calls.slice(-5) })
          } catch (err) {
            const errMsg = String(err?.message || err)
            try {
              const fresh = await readStateOrNew(body.sessionId, paths)
              const baseThinking = fresh.thinking && typeof fresh.thinking === 'object' ? fresh.thinking : {}
              const th = { ...baseThinking, calls: [...(Array.isArray(baseThinking.calls) ? baseThinking.calls : []).slice(-19), { kind: 'analyze', at: now, ok: false, error: errMsg.slice(0, 120) }] }
              fresh.thinking = th
              await writeState(body.sessionId, fresh, paths)
            } catch { /* 失败记录尽力而为，不覆盖原始错误 */ }
            await appendLog({ kind: 'thinking-analyze', sessionId: body.sessionId, detail: { ok: false, error: errMsg } }, paths).catch(() => {})
            return json(res, 503, { ok: false, error: errMsg })
          }
        }
        // POST /api/living/plugins/toggle { id, mode?, enabled?, installed? } → 快捷启停（与 /plugins/config 共用持久化逻辑）
        if (sub === '/plugins/toggle' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const id = body && typeof body.id === 'string' ? body.id : ''
          if (!id || !pluginRegistry.get(id)) return json(res, 404, { ok: false, error: 'unknown plugin' })
          if (body.mode !== undefined && !MODES.includes(body.mode)) return json(res, 400, { ok: false, error: 'bad mode' })
          if (body.enabled !== undefined && typeof body.enabled !== 'boolean') return json(res, 400, { ok: false, error: 'enabled 需为布尔值' })
          if (body.installed !== undefined && typeof body.installed !== 'boolean') return json(res, 400, { ok: false, error: 'installed 需为布尔值' })
          const plugins = await updatePluginConfig(id, (draft) => {
            const cur = draft[id] ? JSON.parse(JSON.stringify(draft[id])) : {}
            if (body.mode !== undefined) {
              cur.modes = cur.modes || {}
              cur.modes[body.mode] = { ...(cur.modes[body.mode] || {}), enabled: body.enabled === undefined ? !(pluginModeState(id, body.mode).enabled) : body.enabled }
            } else if (typeof body.installed === 'boolean') {
              cur.installed = body.installed
            } else if (typeof body.enabled === 'boolean') {
              cur.installed = body.enabled
            } else {
              cur.installed = cfg.plugins?.[id]?.installed === false
            }
            draft[id] = cur
          })
          return json(res, 200, { ok: true, plugins })
        }
        if (sub === '/imagine' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || !safeSessionId(body.sessionId) || typeof body.text !== 'string') return json(res, 400, { ok: false, error: 'bad request' })
          const st = await readStateOrNew(body.sessionId, paths)
          const r = addImagination(st.imagination, body.text, Date.now())
          if (!r.ok) {
            const error = r.reason === 'empty' ? '先写一句想象，再记下来' : '刚记过一条想象，冷却后再来（2 小时内只能记一条）'
            return json(res, r.reason === 'empty' ? 400 : 409, { ok: false, added: false, reason: r.reason, error, imagination: r.imagination })
          }
          st.imagination = r.imagination
          await writeState(body.sessionId, st, paths)
          return json(res, 200, { ok: true, added: true, reason: r.reason, imagination: r.imagination })
        }
        // ── v0.3 插件 / 槽位 / 面板 ────────────────────────────────────────
        if (sub === '/plugins' && req.method === 'GET') {
          return json(res, 200, { ok: true, plugins: listPlugins(), slots: slotRegistry.describe(), bindings: bindingMap(), dir: pluginsDir })
        }
        if (sub === '/plugins/config' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const id = String(body.id || '')
          if (!pluginRegistry.get(id)) return json(res, 404, { ok: false, error: 'unknown plugin' })
          if (body.mode !== undefined && !MODES.includes(body.mode)) return json(res, 400, { ok: false, error: 'bad mode' })
          if (body.installed !== undefined && typeof body.installed !== 'boolean') return json(res, 400, { ok: false, error: 'installed 需为布尔值' })
          if (body.enabled !== undefined && typeof body.enabled !== 'boolean') return json(res, 400, { ok: false, error: 'enabled 需为布尔值' })
          const badModePatch = (src) => {
            if (!src || typeof src !== 'object' || Array.isArray(src)) return '模式覆盖需为对象'
            if (src.enabled !== undefined && typeof src.enabled !== 'boolean') return 'enabled 需为布尔值'
            if (src.intensity !== undefined && (typeof src.intensity !== 'number' || !Number.isFinite(src.intensity) || src.intensity < 0 || src.intensity > 1)) return 'intensity 需在 0–1 之间'
            if (src.injectCap !== undefined && (typeof src.injectCap !== 'number' || !Number.isFinite(src.injectCap) || src.injectCap < 0 || src.injectCap > 4000)) return 'injectCap 需在 0–4000 之间'
            return ''
          }
          const topErr = badModePatch(body)
          if (topErr) return json(res, 400, { ok: false, error: topErr })
          if (body.modes !== undefined) {
            if (!body.modes || typeof body.modes !== 'object' || Array.isArray(body.modes)) return json(res, 400, { ok: false, error: 'modes 需为对象' })
            for (const [m, src] of Object.entries(body.modes)) {
              if (!MODES.includes(m)) return json(res, 400, { ok: false, error: `bad mode: ${m}` })
              const e = badModePatch(src)
              if (e) return json(res, 400, { ok: false, error: e })
            }
          }
          const plugins = await updatePluginConfig(id, (draft) => {
            if (body.reset === true) {
              delete draft[id]
              return
            }
            const cur = draft[id] ? JSON.parse(JSON.stringify(draft[id])) : {}
            if (typeof body.installed === 'boolean') cur.installed = body.installed
            const mergeMode = (m, src) => {
              if (!src || typeof src !== 'object') return
              cur.modes = cur.modes || {}
              const cm = cur.modes[m] || {}
              if (typeof src.enabled === 'boolean') cm.enabled = src.enabled
              if (src.intensity !== undefined && Number.isFinite(Number(src.intensity))) cm.intensity = Math.min(1, Math.max(0, Number(src.intensity)))
              if (src.injectCap !== undefined && Number.isFinite(Number(src.injectCap))) cm.injectCap = Math.round(Math.min(4000, Math.max(0, Number(src.injectCap))))
              cur.modes[m] = cm
            }
            if (body.mode !== undefined) mergeMode(body.mode, body)
            if (body.modes && typeof body.modes === 'object') {
              for (const m of MODES) if (body.modes[m]) mergeMode(m, body.modes[m])
            }
            draft[id] = cur
          })
          return json(res, 200, { ok: true, plugins })
        }
        if (sub === '/plugins/reload' && req.method === 'POST') {
          return json(res, 200, { ok: true, plugins: await reloadPlugins() })
        }
        if (sub === '/plugins/import' && req.method === 'POST') {
          const body = await readBody(req)
          const src = body && typeof body.path === 'string' ? body.path.trim() : ''
          if (!src) return json(res, 400, { ok: false, error: '缺少 path（插件文件夹的本地路径）' })
          try {
            const r = await pluginRegistry.importFromDir(src)
            await updatePluginConfig(r.id, (draft) => {
              // 首次导入默认停用、等用户启用；重复导入同一插件保留已有配置与启用状态
              if (!draft[r.id]) draft[r.id] = { installed: false }
            })
            // importFromDir 已装载该插件（单次）；这里只重挂它的 provider，不再全目录重扫。
            providePlugin(pluginRegistry.get(r.id))
            composed.clear()
            lastInjection.clear()
            const plugins = listPlugins()
            return json(res, 200, { ok: true, id: r.id, plugins })
          } catch (err) {
            return json(res, 400, { ok: false, error: String(err?.message || err) })
          }
        }
        // /api/living/plugin/<id>/<path> → 转发给插件 impl.route({ method, path, query, body, sessionId, host })
        {
          const m = /^\/plugin\/([^/]+)(?:\/(.*))?$/.exec(sub)
          if (m) {
            const id = decodeURIComponent(m[1])
            const rec = pluginRegistry.get(id)
            if (!rec || rec.status !== 'loaded' || !rec.impl) return json(res, 404, { ok: false, error: 'unknown plugin' })
            const routeFn = typeof rec.impl.route === 'function' ? rec.impl.route : (typeof rec.impl.handleRoute === 'function' ? rec.impl.handleRoute : null)
            if (!routeFn) return json(res, 404, { ok: false, error: 'plugin has no route handler' })
            const body = req.method === 'GET' || req.method === 'HEAD' ? {} : await readBody(req)
            if (body === null) return json(res, 400, { ok: false, error: 'bad request' })
            try {
              const out = await routeFn.call(rec.impl, {
                method: req.method || 'GET',
                path: m[2] ? decodeURIComponent(m[2]) : '',
                query: Object.fromEntries(url.searchParams.entries()),
                body,
                sessionId: safeSessionId(sessionId) ? sessionId : '',
                pluginId: id,
                host: pluginHost,
                ctx,
                living,
              })
              if (out && typeof out === 'object' && Number.isFinite(Number(out.status))) return json(res, Number(out.status), out.body ?? { ok: true })
              return json(res, 200, typeof out === 'string' ? { ok: true, text: out } : { ok: true, ...(out && typeof out === 'object' ? out : {}) })
            } catch (err) {
              appendLog({ kind: 'error', sessionId, detail: { where: `plugin.${id}`, message: String(err?.message || err) } }, paths).catch(() => {})
              return json(res, 500, { ok: false, error: String(err?.message || err) })
            }
          }
        }
        if (sub === '/panels' && req.method === 'GET') {
          return json(res, 200, { ok: true, panels: panelList() })
        }
        if (sub === '/panels/layout' && req.method === 'POST') {
          const body = await readBody(req)
          if (!body || typeof body !== 'object' || Array.isArray(body)) return json(res, 400, { ok: false, error: 'bad request' })
          const all = panelList()
          const validIds = new Set(all.map((p) => p.id))
          let rejected = ''
          await withLock('config', async () => {
            const order = (Array.isArray(body.order) ? body.order : cfg.panels?.order || []).filter((id) => validIds.has(id))
            const hidden = (Array.isArray(body.hidden) ? body.hidden : cfg.panels?.hidden || []).filter((id) => validIds.has(id))
            if (hidden.includes('settings')) { rejected = '设置页签不能隐藏'; return }
            if (all.every((p) => hidden.includes(p.id))) { rejected = '至少保留一个可见页签'; return }
            const next = normalizeConfig({ ...cfg, panels: { order, hidden } })
            await persistConfig(next)
          })
          if (rejected) return json(res, 400, { ok: false, error: rejected })
          return json(res, 200, { ok: true, panels: panelList() })
        }
        if (sub === '/panel' && req.method === 'GET') {
          const pid = url.searchParams.get('panel') || ''
          const hit = pluginRegistry.findPage(pid)
          if (!hit) return json(res, 404, { ok: false, error: 'unknown panel' })
          try {
            const render = typeof hit.page.render === 'function' ? hit.page.render : hit.record.impl.page
            if (typeof render !== 'function') return json(res, 200, { ok: true, text: '该插件未提供页面内容。' })
            const out = await render({ pageId: hit.page.id, panelId: pid, sessionId, pluginId: hit.record.id, ctx, host: pluginHost, living })
            return json(res, 200, typeof out === 'string' ? { ok: true, text: out } : { ok: true, ...out })
          } catch (err) {
            return json(res, 500, { ok: false, error: String(err?.message || err) })
          }
        }
        // GET /api/living/health
        if (sub === '/health' || sub === '/' || sub === '') {
          return json(res, 200, { ok: true, version: VERSION, home: paths.root, plugins: listPlugins().length })
        }
        return json(res, 404, { ok: false, error: 'not found', sub })
      } catch (err) {
        const status = Number.isFinite(Number(err?.status)) && Number(err.status) >= 400 ? Number(err.status) : 500
        return json(res, status, { ok: false, error: String(err?.message || err), ...(err?.code ? { code: err.code } : {}) })
      }
    })
    // 无 webServer 时也不崩：只是界面拉不到数据。
  }

  // 主路径：agent/pre-step（在组装本轮系统提示与运行时上下文之前）。先编排、等完成，再放行；并把 outbox 里待送达的主动消息注入本次消息列表。
  ctx.on('agent/pre-step', async (payload, next) => {
    let sid = ''
    try {
      const agent = payload?.agent
      sid = agent?.session?.id ?? agent?.id
      const messages = Array.isArray(payload?.messages) ? payload.messages : []
      if (sid) {
        for (const message of messages) {
          const sourceKind = message?.source?.kind
          // 主动开口写进会话的消息（source.kind='living-proactive'）同样推进状态与编排，但不触发新一轮主动。
          if (!message || (sourceKind !== 'user' && sourceKind !== 'living-proactive')) continue
          const userText = textOfMessage(message)
          if (!userText) continue
          await primeTurn(sid, userText, { messageId: message.id, echo: sourceKind === 'living-proactive' })
        }
      }
    } catch { /* 编排失败不影响对话 */ }
    let decision
    try { decision = await next() } catch (err) { throw err }
    if (!sid) return decision
    try {
      const pending = await readSessionOutbox(sid)
      if (!pending.length) return decision
      const existingIds = new Set((Array.isArray(payload?.messages) ? payload.messages : []).map((m) => m?.id).filter(Boolean))
      const toInject = []
      for (const e of pending) {
        const mid = `lp-${e.id}`
        if (injectedIds.has(e.id) || existingIds.has(mid) || existingIds.has(e.id)) { await dropOutbox(sid, e.id); continue }
        toInject.push(e)
      }
      if (!toInject.length) return decision
      const injectedMsgs = toInject.map((e) => ({
        id: `lp-${e.id}`,
        role: 'user',
        source: { kind: 'living-proactive', form: 'proactive' },
        content: [{ type: 'text', text: e.message }],
      }))
      for (const e of toInject) injectedIds.add(e.id)
      if (injectedIds.size > 200) { for (const k of [...injectedIds].slice(0, 100)) injectedIds.delete(k) }
      for (const e of toInject) await dropOutbox(sid, e.id)
      const base = decision && typeof decision === 'object' ? decision : { kind: 'enter' }
      return { ...base, kind: base.kind || 'enter', messages: [...injectedMsgs, ...(Array.isArray(base.messages) ? base.messages : [])] }
    } catch { return decision }
  })

  // 兜底 + 采集：user/message 未经 pre-step 时补算；assistant/message 捕获她的思考差分与承诺。
  ctx.on?.('session/event', (session, event) => {
    try {
      if (!event || typeof event !== 'object') return
      const sessionId = session?.id
      if (!sessionId) return
      const data = event.data?.message ?? event.data
      if (event.type === 'user/message') {
        const sourceKind = data?.source?.kind ?? event.data?.source?.kind
        if (sourceKind && sourceKind !== 'user' && sourceKind !== 'living-proactive') return
        const userText = textOfMessage(data)
        if (!userText) return
        const id = data?.id
        if (id && processed.get(sessionId) === id) return
        // 返回 Promise 不改变宿主行为（事件回调返回值被忽略），测试/调用方可等待兜底推进完成。
        return primeTurn(sessionId, userText, { messageId: id, echo: sourceKind === 'living-proactive' }).catch(() => {})
      }
      if (event.type === 'assistant/message') {
        const text = textOfMessage(data) || textOfMessage(event.data?.message) || textOfMessage(event.data)
        if (text) return captureAssistant(sessionId, text, Date.now()).catch(() => {})
      }
    } catch { /* ignore */ }
  })

  // ── v0.4 宿主工具：living_remember / living_recall（宿主支持 ctx.tools.register 时）────────
  function registerLivingTools() {
    const reg = ctx.tools?.register
    if (typeof reg !== 'function') return
    const sidOf = (exec) => {
      const sid = exec?.session?.id ?? exec?.agent?.session?.id ?? exec?.agent?.id ?? exec?.sessionId ?? ''
      return safeSessionId(sid) ? sid : ''
    }
    try {
      reg.call(ctx.tools, {
        name: 'living_remember',
        description: '写入 dsh-chaoxi 长期记忆：scope=character 写入当前会话角色记忆，scope=work 写入全局工作记忆（决定/任务/交付物/项目/事实/偏好/约束）。显式写入不占每日自动额度。',
        parameters: {
          type: 'object',
          properties: {
            text: { type: 'string', description: '要记住的内容' },
            scope: { type: 'string', enum: ['character', 'work'], description: '默认 character' },
            type: { type: 'string', description: '工作记忆类别：fact/decision/task/deliverable/project/preference/constraint' },
            kind: { type: 'string', enum: ['claim', 'episode'], description: '角色记忆类型，默认 claim' },
            scene: { type: 'string', description: '可选场景标签' },
            important: { type: 'boolean' },
          },
          required: ['text'],
          additionalProperties: false,
        },
        output: { schema: { type: 'object' }, render: (_a, v) => [{ type: 'text', text: JSON.stringify(v, null, 2) }] },
        async execute(args, exec) {
          const sid = sidOf(exec)
          if (!sid) return { ok: false, error: 'no session id' }
          const text = String(args?.text || '').trim()
          if (!text) return { ok: false, error: 'text required' }
          const scope = args?.scope === 'work' ? 'work' : 'character'
          const rec = resolveSlot('memory', await effectiveMode(sid))
          if (rec.provider && typeof rec.provider.remember === 'function') {
            const out = await rec.provider.remember(sid, { scope, text, type: args?.type || 'fact', kind: args?.kind === 'episode' ? 'episode' : 'claim', scene: typeof args?.scene === 'string' ? args.scene : '', important: args?.important === true })
            composed.delete(sid)
            return { ok: true, scope, summary: out?.summary || null, claim: out?.claim || null }
          }
          if (scope === 'work') {
            let work = recall.normalizeMemory((await readWorkMemory(paths)) || recall.createWorkMemory())
            work = recall.addWorkRecord(work, { type: args?.type || 'fact', text, important: args?.important === true, source: 'user_said', now: Date.now(), scene: args?.scene || '', meta: { manual: true } }).mem
            await writeWorkMemory(work, paths)
            composed.delete(sid)
            return { ok: true, scope, summary: recall.workSummary(work) }
          }
          const mem = recall.addClaim(recall.normalizeMemory(await readMemory(sid, paths)), { text, important: args?.important === true, now: Date.now() }).mem
          await writeMemory(sid, mem, paths)
          composed.delete(sid)
          return { ok: true, scope, summary: recall.memorySummary(mem) }
        },
      })
      reg.call(ctx.tools, {
        name: 'living_recall',
        description: '检索 dsh-chaoxi 统一记忆（角色 + 工作域，按命中才返回）。',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: '检索文本' },
            scope: { type: 'string', enum: ['auto', 'character', 'work'], description: '默认 auto' },
            max: { type: 'number', description: '最多返回条数，默认 8' },
          },
          required: ['query'],
          additionalProperties: false,
        },
        output: { schema: { type: 'object' }, render: (_a, v) => [{ type: 'text', text: JSON.stringify(v, null, 2) }] },
        async execute(args, exec) {
          const sid = sidOf(exec)
          if (!sid) return { ok: false, error: 'no session id', hits: [] }
          const query = String(args?.query || '').trim()
          if (!query) return { ok: false, error: 'query required', hits: [] }
          const mode = await effectiveMode(sid)
          let hits = await searchMemoryFor(sid, query, mode, Date.now())
          if (args?.scope === 'work') hits = hits.filter((h) => h.scope === 'work' || (h.kind === 'claim' && h.category))
          if (args?.scope === 'character') hits = hits.filter((h) => !h.scope || h.scope === 'character')
          const max = Math.max(1, Math.min(20, Number(args?.max) || 8))
          return { ok: true, hits: hits.slice(0, max) }
        },
      })
    } catch (err) {
      appendLog({ kind: 'error', detail: { where: 'tools.register', message: String(err?.message || err) } }, paths).catch(() => {})
    }
  }

  mountRoutes()
  registerLivingTools()

  ctx.effect?.(() => () => {
    for (const dispose of routes.splice(0)) { try { dispose() } catch { /* ignore */ } }
    try { contextRegistration?.dispose?.() } catch { /* ignore */ }
  })
  appendLog({ kind: 'core-ready', detail: { home: paths.root } }, paths).catch(() => {})
}

export default { name, inject, apply }
