/**
 * dsh-chaoxi · 官方插件包（作者写、随包默认安装并默认启用）
 * 地位与第三方插件完全相同：走同一套 manifest / 槽位接口 / 权限 / 启停；只是默认装好、装好即用。
 * v0.3.2：D0–D5 官方插件全开——潮汐引擎、思考链、工作守卫、自研 recall、性格证据、关系账本、共情、主动、自我自传。
 */

import { applyAffectEvent, advanceAffect, ensureAffectV2 } from '../../shared/affect.js'
import { advancePhysio, applyEventToPhysio, formatTideLine, normalizePhysioConfig, hormoneBias } from '../../shared/physiology.js'
import { classifyEvent } from '../../shared/classify.js'
import { HORMONE_KEYS, HORMONE_LABEL, HORMONE_HALF_LIFE_MIN, softDelta } from '../../shared/hormones.js'
import { buildThinkingLine, diffExperience, learnPrinciples } from '../../shared/thinking.js'
import { classifyTurn, workguardTaskText } from '../../shared/workguard.js'
import * as recall from '../../shared/recall.js'
import { observeTraits, formatTraitsLine, ageTraits } from '../../shared/traits.js'
import { extractPromises, expirePromises, formatPromiseLine } from '../../shared/promises.js'
import { observeTopics, formatTopicLine } from '../../shared/topics.js'
import { observeEmpathy, formatEmpathyLine } from '../../shared/empathy.js'
import { observeLedger, formatLedgerLine } from '../../shared/ledger.js'
import { qualifyProactive, recordProactive, recordProactiveMiss, proactiveContent } from '../../shared/proactive.js'
import { formatSelfLine, selfModeFor, ensureSelf, appendAutobiography, touchContinuity, formatContinuityLine, SELF_MODE } from '../../shared/self.js'
import { ensureVirtue } from '../../shared/virtue.js'
import { shouldReview, makeReview, applyReview } from '../../shared/growth.js'
import { formatWorldLine } from '../../shared/world.js'

export const OFFICIAL_VERSION = '0.4.0'

function cfgOf(host) { return typeof host.getConfig === 'function' ? (host.getConfig() || {}) : {} }

/**
 * @param {{ getState:(sid:string)=>Promise<object>, saveState:(sid:string,st:object)=>Promise<object>, getConfig?:()=>object,
 *   readMemory?:(sid:string)=>Promise<object>, writeMemory?:(sid:string,mem:object)=>Promise<object>, deliverProactive?:Function, log?:Function }} host
 */
export function officialPluginDefs(host) {
  return [
    {
      id: 'tide.physiology',
      name: '潮汐 · 生理-情绪引擎（官方）',
      version: OFFICIAL_VERSION,
      description: '本地确定性潮汐引擎：17 项激素、经期周期、昼夜节律、需求体征、情绪 episode 与双层遮罩；激素偏置底色 + 软饱和习惯化；零模型调用。',
      living: '>=0.3.0',
      provides: ['physiology'],
      permissions: ['state:read', 'state:write', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 80 },
        roleplay: { enabled: true, intensity: 0.9, injectCap: 240 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 320 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format(st, turn) {
          const cap = Number.isFinite(Number(turn?.injectCap)) ? Number(turn.injectCap) : 80
          return formatTideLine(st?.physio, st?.affect, cap)
        },
        async observe({ sessionId, userText, now }) {
          const n = now ?? Date.now()
          const st = await host.getState(sessionId)
          const cfg = cfgOf(host)
          const pcfg = normalizePhysioConfig(cfg.physio)
          const custom = Array.isArray(pcfg.customHormones) ? pcfg.customHormones : []
          const evt = classifyEvent(userText)
          st.affect = ensureAffectV2(st.affect, n)
          st.physio = advancePhysio(st.physio, n, pcfg, st.affect)
          const bias = hormoneBias(st.physio?.hormones, st.physio?.cycle, st.physio?.needs, custom)
          st.affect = advanceAffect(st.affect, n, { bias })
          const beforeEvents = (st.affect.events || []).slice()
          st.affect = applyAffectEvent(st.affect, evt, n)
          st.physio = applyEventToPhysio(st.physio, evt.type, evt.intensity, n, { events: beforeEvents, customHormones: custom })
          await host.saveState(sessionId, st)
          return evt
        },
      },
    },
    {
      id: 'tide.hormones',
      name: '潮汐 · 激素数据（官方）',
      version: OFFICIAL_VERSION,
      description: '激素定义表（17 项名称/半衰期/参考值）与当前快照，只读数据插件，不注入；给面板与 AI 草拟自定义激素用。',
      living: '>=0.3.0',
      provides: ['hormones'],
      permissions: ['state:read'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 0 },
        roleplay: { enabled: true, intensity: 0.5, injectCap: 0 },
        girlfriend: { enabled: true, intensity: 0.5, injectCap: 0 },
      },
      impl: {
        async read(sessionId) {
          const st = await host.getState(sessionId)
          return { hormones: st.physio?.hormones || {}, cycle: st.physio?.cycle || {}, needs: st.physio?.needs || {}, label: HORMONE_LABEL, halfLifeMin: HORMONE_HALF_LIFE_MIN, keys: HORMONE_KEYS }
        },
        format() { return '' },
      },
    },
    {
      id: 'inject.thinking-chain',
      name: '思考链（弱档，官方）',
      version: OFFICIAL_VERSION,
      description: '1–2 句「心里冒出来的念头」，提示模型只是念头别照说；任务态自动降弱档；不改写推理。',
      living: '>=0.3.0',
      provides: ['thinking'],
      permissions: ['state:read', 'state:write', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 60 },
        roleplay: { enabled: true, intensity: 0.9, injectCap: 120 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 120 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format(st, turn) {
          const weak = turn?.task?.kind === 'task' || (Number(turn?.intensity ?? 0.5) < 0.6)
          const line = buildThinkingLine(st?.affect, st?.physio, { weak, intensity: turn?.intensity })
          return line
        },
        async observe() {},
      },
    },
    {
      id: 'guard.workguard',
      name: '工作守卫（官方）',
      version: OFFICIAL_VERSION,
      description: '每轮判定「办正事 / 闲聊」：任务态态度层暂停注入、思考链弱档、输出 living:task 通道；日常专属。',
      living: '>=0.3.0',
      provides: ['guard'],
      permissions: ['state:read', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 1, injectCap: 60 },
        roleplay: { enabled: false, intensity: 1, injectCap: 60 },
        girlfriend: { enabled: false, intensity: 1, injectCap: 60 },
      },
      impl: {
        classify(userText) { return classifyTurn(userText) },
        async read(sessionId) { return await host.getState(sessionId) },
        format(st, turn) { return turn?.task?.kind === 'task' ? workguardTaskText() : '' },
      },
    },
    {
      id: 'recall.builtin',
      name: '记忆 · 统一 recall（官方）',
      version: OFFICIAL_VERSION,
      description: '自研统一记忆（角色 + 工作双域）：L0 片段 / L1 原子记录 / L2 场景 / L3 摘要；同键合并、取代、30/90 天衰减归档；规则抽取 + 可选 LLM 蒸馏；命中才注入（默认 ≤800 字）。',
      living: '>=0.3.0',
      provides: ['memory', 'recall'],
      permissions: ['state:read', 'state:write', 'fs-read', 'fs-write', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 800 },
        roleplay: { enabled: true, intensity: 0.9, injectCap: 800 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 1200 },
      },
      impl: {
        async readMemory(sessionId) {
          const m = typeof host.readMemory === 'function' ? await host.readMemory(sessionId) : null
          return recall.normalizeMemory(m)
        },
        async readWork() {
          const m = typeof host.readWorkMemory === 'function' ? await host.readWorkMemory() : null
          return recall.normalizeMemory(m || recall.createWorkMemory())
        },
        async search({ sessionId, userText, now }) {
          const cfg = cfgOf(host)
          const memMode = typeof host.getMemoryMode === 'function' ? host.getMemoryMode(sessionId) : 'auto'
          if (memMode === 'off') return { hits: [], stats: recall.memorySummary(null), memMode }
          const max = Math.max(1, Number(cfg.memory?.maxHits) || 8)
          const hits = []
          if (memMode === 'auto' || memMode === 'character') {
            const mem = await this.readMemory(sessionId)
            for (const h of recall.search(mem, userText, { now, max })) hits.push({ ...h, scope: 'character' })
          }
          const wantWork = memMode === 'work' || (memMode === 'auto' && cfg.memory?.injectWork !== false)
          if (wantWork) {
            const work = await this.readWork()
            for (const h of recall.search(work, userText, { now, max, scope: 'work', enhanced: true })) hits.push({ ...h, scope: 'work' })
          }
          // 分数归一：角色与工作域各自用不同公式，合并时按域内名次交错，避免某一域独占
          const chars = hits.filter((h) => h.scope === 'character')
          const works = hits.filter((h) => h.scope === 'work')
          const merged = []
          const cw = chars.length && works.length ? Math.ceil(max / 2) : max
          for (const h of chars.slice(0, cw)) merged.push(h)
          for (const h of works.slice(0, max - merged.length)) merged.push(h)
          for (const h of chars.slice(cw)) if (merged.length < max) merged.push(h)
          return { hits: merged.slice(0, max), stats: recall.memorySummary(null), memMode }
        },
        async read(sessionId) { return { st: await host.getState(sessionId) } },
        format(_snap, turn) {
          const hits = Array.isArray(turn?.memoryHits) ? turn.memoryHits : []
          if (!hits.length) return ''
          const cap = Number.isFinite(Number(turn?.injectCap)) ? Number(turn.injectCap) : 800
          return recall.formatRecall(hits, cap)
        },
        async observe({ sessionId, userText, now, turn }) {
          const n = now ?? Date.now()
          const cfg = cfgOf(host)
          const memMode = typeof host.getMemoryMode === 'function' ? host.getMemoryMode(sessionId) : 'auto'
          if (memMode === 'off') return { skipped: 'off' }
          const isTask = turn?.task?.kind === 'task'
          let mem = await this.readMemory(sessionId)
          // 1) 暗涌：只由角色记忆命中触发（工作记忆不牵动激素）
          if (memMode === 'auto' || memMode === 'character') {
            const hits = recall.search(mem, userText, { now: n, max: 3, scope: 'character' })
            const st = await host.getState(sessionId)
            st.nudge = st.nudge && typeof st.nudge === 'object' ? st.nudge : { seen: {} }
            st.nudge.seen = st.nudge.seen && typeof st.nudge.seen === 'object' ? st.nudge.seen : {}
            let nudged = false
            for (const h of hits) {
              const last = Number(st.nudge.seen[h.id] || 0)
              if (last && n - last < 24 * 3600000) continue
              const d = recall.nudgeOf(h)
              const hh = { ...(st.physio?.hormones || {}) }
              for (const k of ['oxytocin', 'dopamine']) {
                if (Number.isFinite(Number(hh[k]))) hh[k] = Math.round(softDelta(hh[k], d[k] * 100) * 1000) / 1000
              }
              st.physio = { ...(st.physio || {}), hormones: hh }
              st.nudge.seen[h.id] = n
              nudged = true
              break
            }
            if (nudged) await host.saveState(sessionId, st)
          }
          const daily = Math.max(1, Number(cfg.memory?.dailyWrites) || recall.DAILY_WRITES)
          // 2) 角色域：任务态不写（工作内容进工作域），闲聊时收集陈述 + 经历
          if ((memMode === 'auto' || memMode === 'character') && !isTask) {
            let left = recall.dailyWritesLeft(mem, n, daily)
            for (const c of recall.extractClaims(userText, n)) {
              if (left <= 0) break
              const before = mem.claims.length
              const r = recall.addClaim(mem, { ...c, source: 'user_said', now: n })
              mem = r.mem
              if (mem.claims.length > before) { mem = recall.bumpDailyWrites(mem, n, 1); left -= 1 }
            }
            const ep = recall.salientEpisode(userText)
            if (ep && left > 0) {
              const before = mem.episodes.length
              mem = recall.addEpisode(mem, { text: ep, now: n, scene: turn?.scene || '' }).mem
              if (mem.episodes.length > before) mem = recall.bumpDailyWrites(mem, n, 1)
            }
            mem = recall.ageMemory(mem, n).mem
            mem.updatedAt = new Date(n).toISOString()
            if (typeof host.writeMemory === 'function') await host.writeMemory(sessionId, mem)
          }
          // 3) 工作域：自动捕获决定/任务/交付物/项目/事实，全局共享，每日上限单独计
          if (memMode === 'work' || memMode === 'auto') {
            let work = await this.readWork()
            let left = recall.dailyWritesLeft(work, n, daily)
            const recs = recall.extractWorkMemory(userText, { scene: turn?.scene || '' })
            for (const rec of recs) {
              if (left <= 0) break
              const before = work.claims.length
              const r = recall.addWorkRecord(work, { ...rec, source: 'user_said', now: n })
              work = r.mem
              if (work.claims.length > before) { work = recall.bumpDailyWrites(work, n, 1); left -= 1 }
            }
            work = recall.ageMemory(work, n).mem
            work.updatedAt = new Date(n).toISOString()
            if (typeof host.writeWorkMemory === 'function') await host.writeWorkMemory(work)
          }
          return { ok: true, memMode }
        },
        async remember(sessionId, entry, now = Date.now()) {
          const scope = entry?.scope === 'work' ? 'work' : 'character'
          const imp = entry.importance ?? (entry.important === true ? 0.8 : 0.7)
          if (scope === 'work') {
            let work = await this.readWork()
            const r = recall.addWorkRecord(work, { type: entry.type || 'fact', text: entry.text, important: entry.important === true, importance: imp, source: 'user_said', now, scene: entry.scene || '', meta: { manual: true } })
            work = r.mem
            if (typeof host.writeWorkMemory === 'function') await host.writeWorkMemory(work)
            return { scope: 'work', summary: recall.workSummary(work), claim: r.claim }
          }
          let mem = await this.readMemory(sessionId)
          const kind = entry?.kind === 'episode' ? 'episode' : 'claim'
          let rec
          if (kind === 'episode') { const r = recall.addEpisode(mem, { text: entry.text, importance: entry.importance ?? 0.6, now }); mem = r.mem; rec = r.episode }
          else { const r = recall.addClaim(mem, { text: entry.text, predicate: entry.predicate || 'note', object: entry.object || '', importance: imp, important: entry.important === true, now }); mem = r.mem; rec = r.claim }
          if (typeof host.writeMemory === 'function') await host.writeMemory(sessionId, mem)
          return { scope: 'character', summary: recall.memorySummary(mem), claim: rec }
        },
        async forget(sessionId, id, opts = {}) {
          if (opts?.scope === 'work') {
            const work = await this.readWork()
            const r = recall.forget(work, id)
            if (typeof host.writeWorkMemory === 'function') await host.writeWorkMemory(r.mem)
            return r
          }
          let mem = await this.readMemory(sessionId)
          const r = recall.forget(mem, id)
          if (typeof host.writeMemory === 'function') await host.writeMemory(sessionId, r.mem)
          return r
        },
      },
    },
    {
      id: 'trait.evidence',
      name: '性格证据（官方）',
      version: OFFICIAL_VERSION,
      description: '从对话里采集偏好/雷区/边界/事实证据，同一条 ≥3 次才算候选性格；默认只采集不注入（traits.inject=false）。',
      living: '>=0.3.0',
      provides: ['traits'],
      permissions: ['state:read', 'state:write'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 30 },
        roleplay: { enabled: true, intensity: 0.8, injectCap: 30 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 30 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format(st) { return cfgOf(host).traits?.inject === true ? formatTraitsLine(st?.traits) : '' },
        async observe({ sessionId, userText, now, turn }) {
          const n = now ?? Date.now()
          const st = await host.getState(sessionId)
          const extraEvidence = Array.isArray(turn?.recallHits)
            ? turn.recallHits.slice(0, 3).map((h) => ({ id: h.id, kind: h.kind === 'episode' ? 'fact' : (h.category === 'preference' ? 'preference' : (h.category === 'boundary' ? 'boundary' : 'fact')), quote: h.text, text: h.text }))
            : []
          st.traits = ageTraits(observeTraits(st.traits, userText, n, { sessionId, extraEvidence }), n)
          await host.saveState(sessionId, st)
        },
      },
    },
    {
      id: 'relation.ledger',
      name: '关系账本 · 约定/惦记/记仇 + 未完成话题 + 延续（官方）',
      version: OFFICIAL_VERSION,
      description: '抽取用户许下的约定、要紧事（惦记）、争吵疙瘩（安慰/亲近和解）、没说完的话题与跨会话延续；注入默认关。',
      living: '>=0.3.0',
      provides: ['relationship', 'continuity'],
      permissions: ['state:read', 'state:write'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 80 },
        roleplay: { enabled: true, intensity: 0.9, injectCap: 80 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 80 },
      },
      impl: {
        async read(sessionId) {
          const st = await host.getState(sessionId)
          if (typeof host.readContinuity === 'function') {
            const shared = await host.readContinuity()
            if (shared && typeof shared === 'object') st.continuity = shared
          }
          return st
        },
        format(st, turn) {
          const cfg = cfgOf(host)
          const now = turn?.now ?? Date.now()
          const lines = []
          if (cfg.promises?.inject === true) { const l = formatPromiseLine(st?.promises, now); if (l) lines.push(l) }
          if (cfg.ledger?.inject === true) { const l = formatLedgerLine(st?.ledger, now); if (l) lines.push(l) }
          if (cfg.topics?.inject === true) { const l = formatTopicLine(st?.topics); if (l) lines.push(l) }
          if (cfg.continuity?.inject === true || turn?.mode === 'girlfriend') { const l = formatContinuityLine(st?.continuity, now); if (l) lines.push(l) }
          return lines.join('\n')
        },
        async observe({ sessionId, userText, now, turn }) {
          const n = now ?? Date.now()
          const st = await host.getState(sessionId)
          const evt = classifyEvent(userText)
          st.promises = expirePromises(extractPromises(st.promises, userText, n), n)
          st.topics = observeTopics(st.topics, userText, n)
          st.ledger = observeLedger(st.ledger, userText, evt, n)
          let baseContinuity = st.continuity
          if (typeof host.readContinuity === 'function') {
            const shared = await host.readContinuity()
            if (shared && typeof shared === 'object') baseContinuity = shared
          }
          st.continuity = touchContinuity(baseContinuity, { userText, topics: st.topics, withName: typeof turn?.withName === 'string' ? turn.withName : '', now: n })
          if (typeof host.writeContinuity === 'function') await host.writeContinuity(st.continuity)
          await host.saveState(sessionId, st)
        },
      },
    },
    {
      id: 'mind.empathy',
      name: '共情（官方）',
      version: OFFICIAL_VERSION,
      description: '用户倒苦水时按她的状态选策略（听/陪/帮），下轮反馈回填命中；默认只记录不注入（empathy.inject=false）。',
      living: '>=0.3.0',
      provides: ['empathy'],
      permissions: ['state:read', 'state:write'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.5, injectCap: 20 },
        roleplay: { enabled: true, intensity: 0.9, injectCap: 20 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 20 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format(st) { return cfgOf(host).empathy?.inject === true ? formatEmpathyLine(st?.empathy) : '' },
        async observe({ sessionId, userText, now }) {
          const st = await host.getState(sessionId)
          st.empathy = observeEmpathy(st.empathy, userText, st, now ?? Date.now())
          await host.saveState(sessionId, st)
        },
      },
    },
    {
      id: 'mind.proactive',
      name: '主动（官方）',
      version: OFFICIAL_VERSION,
      description: '五道闸（总开关默认关 / 免打扰 / 间隔 / 日均额度按效价 5·3·1，困>70 再 −1 / 加权骰子，连续未中 +5% 上限 +20%，逾期约定必发），任务态屏蔽；试运行默认开＝只记录不发送；正式发送包 <living-proactive> 内容；每个 why 落日志。',
      living: '>=0.3.0',
      provides: ['proactive'],
      permissions: ['state:read', 'state:write', 'notify'],
      pages: [],
      modeDefaults: {
        daily: { enabled: true, intensity: 0.3, injectCap: 0 },
        roleplay: { enabled: false, intensity: 0.3, injectCap: 0 },
        girlfriend: { enabled: true, intensity: 0.8, injectCap: 0 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format() { return '' },
        async observe({ sessionId, userText, now, turn }) {
          const n = now ?? Date.now()
          const cfg = cfgOf(host)
          const st = await host.getState(sessionId)
          const task = turn?.task?.kind === 'task'
          const verdict = qualifyProactive(st, cfg, n, { task, rng: turn?.rng })
          if (!verdict.eligible) {
            // 骰子没过 → 连续未中 +1（下次命中线 +5%，上限 +20%）
            if (verdict.code === 'dice') { st.proactive = recordProactiveMiss(st.proactive, n, verdict); await host.saveState(sessionId, st) }
            return verdict
          }
          const trial = cfg.proactive?.trial !== false
          let delivered = false
          verdict.content = proactiveContent(verdict, n)
          if (!trial && typeof host.deliverProactive === 'function') {
            try { delivered = Boolean(await host.deliverProactive(sessionId, verdict.content, verdict.why)) } catch { delivered = false }
          }
          st.proactive = recordProactive(st.proactive, n, verdict, { trial, delivered })
          await host.saveState(sessionId, st)
          if (typeof host.log === 'function') host.log({ kind: 'proactive', sessionId, detail: { why: verdict.why, trial, delivered, code: verdict.code, forced: verdict.forced === true } })
          return verdict
        },
      },
    },
    {
      id: 'world.native',
      name: '世界 · 角色日常轨迹（官方）',
      version: OFFICIAL_VERSION,
      description: '角色不在对话时的确定性世界轨迹：世界观（时段安排/地点/人物/剧情弧）→ 每天 6 个时段事件；日常/扮演默认关，女友模式默认开并注入【她的世界】；新事件写入角色记忆，不占每日写入额度。',
      living: '>=0.4.0',
      provides: ['world'],
      permissions: ['state:read', 'state:write', 'fs-read', 'fs-write', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: false, intensity: 0.4, injectCap: 180 },
        roleplay: { enabled: false, intensity: 0.5, injectCap: 180 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 240 },
      },
      impl: {
        async read(sessionId) {
          const st = await host.getState(sessionId)
          const world = typeof host.readWorld === 'function' ? await host.readWorld() : null
          return { st, world }
        },
        format(snap, turn) {
          const cfg = cfgOf(host)
          if (turn?.mode !== 'girlfriend' || cfg.world?.inject === false) return ''
          const cap = Number.isFinite(Number(turn?.injectCap)) ? Number(turn.injectCap) : 240
          return formatWorldLine(snap?.world, turn?.now ?? Date.now(), cap)
        },
        async observe({ sessionId, now, turn }) {
          if (typeof host.worldTick !== 'function') return { skipped: true }
          const n = now ?? Date.now()
          const r = await host.worldTick(sessionId, n)
          if (r && Array.isArray(r.added) && r.added.length && typeof host.readMemory === 'function' && typeof host.writeMemory === 'function') {
            if (turn?.task?.kind === 'task') return { added: r.added.length, skippedMemory: true }
            let mem = recall.normalizeMemory(await host.readMemory(sessionId))
            for (const ev of r.added) {
              const text = `${ev.period || '日常'}：${ev.text || ''}`.slice(0, 80)
              if (!text.trim()) continue
              // 不占每日额度：world 事件是背景事实，importance 低，直接 addEpisode（refId 幂等）
              mem = recall.addEpisode(mem, { text, importance: 0.35, now: Date.parse(ev.at) || n, scene: ev.place || '她的世界', source: 'world', refId: ev.id, meta: { world: true } }).mem
            }
            await host.writeMemory(sessionId, mem)
          }
          return { added: r?.added?.length || 0 }
        },
      },
    },
    {
      id: 'self.autobiography',
      name: '自我 · 自传与成长（官方）',
      version: OFFICIAL_VERSION,
      description: '日常关闭；角色扮演只读（不注入不回写）；女友强档：读写自传、每 12 轮复盘一次并按主题漂移美德轴（±0.25，每周 ≤0.02）。',
      living: '>=0.3.0',
      provides: ['self'],
      permissions: ['state:read', 'state:write', 'inject'],
      pages: [],
      modeDefaults: {
        daily: { enabled: false, intensity: 0.5, injectCap: 0 },
        roleplay: { enabled: true, intensity: 0.5, injectCap: 0 },
        girlfriend: { enabled: true, intensity: 1.0, injectCap: 100 },
      },
      impl: {
        async read(sessionId) { return await host.getState(sessionId) },
        format(st, turn) {
          if (turn?.mode !== 'girlfriend') return ''
          return formatSelfLine(st, 'girlfriend')
        },
        async observe({ sessionId, userText, now, turn }) {
          const sm = selfModeFor(turn?.mode || 'daily')
          if (sm !== SELF_MODE.strong) return // 日常关闭 / 角色扮演只读不回写
          const n = now ?? Date.now()
          const st = await host.getState(sessionId)
          st.self = ensureSelf(st.self, n)
          st.virtue = ensureVirtue(st.virtue)
          // 值得记的事写入自传
          const evt = classifyEvent(userText)
          if (evt.type !== '互动' && evt.intensity >= 3) {
            st.self = appendAutobiography(st.self, `对方${evt.type}（${evt.intensity}）`, n, { kind: 'event' })
          }
          // 每 12 轮复盘 → 成长卡 → 美德轴漂移
          if (shouldReview(st, 12)) {
            let memory = null
            try { if (typeof host.readMemory === 'function') memory = await host.readMemory(sessionId) } catch { memory = null }
            const review = makeReview(st, n, memory)
            const r = applyReview(st, review, n)
            st.growth = r.growth
            if (r.virtue) st.virtue = r.virtue
            st.self = appendAutobiography(st.self, `复盘：${review.summary}`, n, { kind: 'review' })
          }
          await host.saveState(sessionId, st)
        },
      },
    },
  ]
}

/** 草稿/成稿差分学习（R2，默认关；由 API 显式调用）。 */
export function learnThinking(thinking, draft, final, now = Date.now()) {
  const t = thinking && typeof thinking === 'object' ? thinking : { draftFinal: [], principles: [], lastLearnAt: 0 }
  // 每日最多演化 1 次（0 次即零变化；跨自然日再放行）
  const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
  if (Number.isFinite(Number(t.lastLearnAt)) && Number(t.lastLearnAt) > 0 && dayOf(Number(t.lastLearnAt)) === dayOf(now)) {
    return { ...t, skipped: true, reason: '今日已演化 1 次' }
  }
  const exp = diffExperience(draft, final)
  if (!exp) return t
  t.draftFinal = [...(Array.isArray(t.draftFinal) ? t.draftFinal : []), exp].slice(-40)
  const lr = learnPrinciples(t, now)
  t.principles = lr.rules.slice(-12)
  t.lastLearnAt = now
  t.skipped = false
  return t
}