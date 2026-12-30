/**
 * dsh-chaoxi · 共享存储层（纯函数 + 原子写）
 * 目录：$DSH_HOME/living/  （缺省 ~/.dsh/living）
 *   state/<sessionId>.json
 *   config.json
 *   log/YYYY-MM-DD.jsonl
 * 不碰 prime-memory 的 ~/.dsh/memory、不碰 persona-studio 的文件。
 */

import { promises as fsp, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { normalizeState, newState, SCHEMA_VERSION } from './schema.js'

export function livingHome(env = process.env) {
  const home = env.DSH_HOME && env.DSH_HOME.trim() ? env.DSH_HOME.trim() : path.join(os.homedir(), '.dsh')
  return path.join(home, 'living')
}

export function livingPaths(root = livingHome()) {
  return {
    root,
    stateDir: path.join(root, 'state'),
    memoryDir: path.join(root, 'memory'),
    configFile: path.join(root, 'config.json'),
    physiologyFile: path.join(root, 'physiology.json'),
    personaFile: path.join(root, 'persona.json'),
    portraitFile: path.join(root, 'portrait.json'),
    workMemoryFile: path.join(root, 'work-memory.json'),
    memoryModesFile: path.join(root, 'memory-modes.json'),
    worldFile: path.join(root, 'world.json'),
    continuityFile: path.join(root, 'continuity.json'),
    outboxFile: path.join(root, 'proactive-outbox.json'),
    logDir: path.join(root, 'log'),
  }
}

/** sessionId 只允许 [A-Za-z0-9_-]，防止路径穿越。 */
export function safeSessionId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)
}

function stateFile(of, sessionId) {
  return path.join(of.stateDir, `${sessionId}.json`)
}

/** 原子写：先写 .tmp 再 rename，进程被杀不留半截 JSON。 */
export async function atomicWriteJSON(file, value) {
  const tmp = `${file}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
  const text = `${JSON.stringify(value, null, 2)}\n`
  await fsp.writeFile(tmp, text, 'utf8')
  try {
    await fsp.rename(tmp, file)
  } catch (err) {
    await fsp.rm(tmp, { force: true })
    throw err
  }
  return text
}

export async function readConfig(of = livingPaths()) {
  try {
    const raw = await fsp.readFile(of.configFile, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 独立生理配置文件（周期/昼夜/基线）；读不到返回 null。 */
export function readPhysiologySync(of = livingPaths()) {
  try {
    const raw = readFileSync(of.physiologyFile, 'utf8')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export async function writePhysiology(physio, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  await atomicWriteJSON(of.physiologyFile, physio)
  return physio
}

export async function writeConfig(cfg, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  await atomicWriteJSON(of.configFile, cfg)
  return cfg
}

export async function readState(sessionId, of = livingPaths()) {
  if (!safeSessionId(sessionId)) return null
  try {
    const raw = await fsp.readFile(stateFile(of, sessionId), 'utf8')
    return normalizeState(JSON.parse(raw))
  } catch {
    return null
  }
}

/** 读不到就返回一份内存里的默认状态（不落盘）。 */
export async function readStateOrNew(sessionId, of = livingPaths()) {
  return (await readState(sessionId, of)) || newState()
}

export async function writeState(sessionId, state, of = livingPaths()) {
  if (!safeSessionId(sessionId)) throw new Error(`living: bad sessionId ${String(sessionId)}`)
  await fsp.mkdir(of.stateDir, { recursive: true })
  const normalized = normalizeState(state)
  await atomicWriteJSON(stateFile(of, sessionId), normalized)
  return normalized
}

export async function removeState(sessionId, of = livingPaths()) {
  if (!safeSessionId(sessionId)) return false
  try {
    await fsp.unlink(stateFile(of, sessionId))
    return true
  } catch {
    return false
  }
}

function memoryFile(of, sessionId) {
  return path.join(of.memoryDir || path.join(of.root, 'memory'), `${sessionId}.json`)
}

/** 读会话记忆（不存在返回 null）。 */
export async function readMemory(sessionId, of = livingPaths()) {
  if (!safeSessionId(sessionId)) return null
  try {
    const raw = await fsp.readFile(memoryFile(of, sessionId), 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** 写会话记忆（原子写）。 */
export async function writeMemory(sessionId, mem, of = livingPaths()) {
  if (!safeSessionId(sessionId)) throw new Error(`living: bad sessionId ${String(sessionId)}`)
  const dir = of.memoryDir || path.join(of.root, 'memory')
  await fsp.mkdir(dir, { recursive: true })
  await atomicWriteJSON(memoryFile(of, sessionId), mem)
  return mem
}

export async function removeMemory(sessionId, of = livingPaths()) {
  if (!safeSessionId(sessionId)) return false
  try {
    await fsp.unlink(memoryFile(of, sessionId))
    return true
  } catch {
    return false
  }
}

/** 全局工作记忆（跨会话共享）。 */
export async function readWorkMemory(of = livingPaths()) {
  const file = of.workMemoryFile || path.join(of.root, 'work-memory.json')
  try {
    const raw = await fsp.readFile(file, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function writeWorkMemory(mem, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const file = of.workMemoryFile || path.join(of.root, 'work-memory.json')
  await atomicWriteJSON(file, { ...(mem && typeof mem === 'object' ? mem : {}), domain: 'work' })
  return mem
}

/** 每会话记忆档位：{ [sessionId]: 'auto'|'work'|'character'|'off' }。 */
export async function readMemoryModes(of = livingPaths()) {
  const file = of.memoryModesFile || path.join(of.root, 'memory-modes.json')
  try {
    const raw = JSON.parse(await fsp.readFile(file, 'utf8'))
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}

export async function writeMemoryModes(modes, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const file = of.memoryModesFile || path.join(of.root, 'memory-modes.json')
  await atomicWriteJSON(file, modes && typeof modes === 'object' ? modes : {})
  return modes
}

/** 世界层数据（全局单文件）。 */
export async function readWorld(of = livingPaths()) {
  const file = of.worldFile || path.join(of.root, 'world.json')
  try {
    const raw = await fsp.readFile(file, 'utf8')
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export async function writeWorld(world, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const file = of.worldFile || path.join(of.root, 'world.json')
  await atomicWriteJSON(file, world)
  return world
}

/** 跨会话连续性（全局单文件）：{ lastTopic, lastWith, lastAt, openLoops }。 */
export async function readContinuity(of = livingPaths()) {
  const file = of.continuityFile || path.join(of.root, 'continuity.json')
  try {
    const raw = JSON.parse((await fsp.readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null
  } catch {
    return null
  }
}

export async function writeContinuity(continuity, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const file = of.continuityFile || path.join(of.root, 'continuity.json')
  await atomicWriteJSON(file, continuity && typeof continuity === 'object' ? continuity : {})
  return continuity
}

/** 主动消息待送达队列（按会话）。 */
export async function readOutbox(of = livingPaths()) {
  const file = of.outboxFile || path.join(of.root, 'proactive-outbox.json')
  try {
    const raw = JSON.parse(await fsp.readFile(file, 'utf8'))
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  } catch {
    return {}
  }
}

export async function writeOutbox(outbox, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const file = of.outboxFile || path.join(of.root, 'proactive-outbox.json')
  await atomicWriteJSON(file, outbox && typeof outbox === 'object' ? outbox : {})
  return outbox
}

export async function listStates(of = livingPaths()) {
  try {
    const names = await fsp.readdir(of.stateDir)
    return names.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5))
  } catch {
    return []
  }
}

/** 本地自然日键（YYYY-MM-DD）；日志读写/清空都按用户本地时区切日。 */
export function localDayKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  const t = Number.isNaN(d.getTime()) ? new Date() : d
  const p2 = (n) => String(n).padStart(2, '0')
  return `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`
}

function logFile(of, day) {
  return path.join(of.logDir, `${day}.jsonl`)
}

export async function appendLog(entry, of = livingPaths()) {
  try {
    await fsp.mkdir(of.logDir, { recursive: true })
    const at = new Date()
    const day = localDayKey(at)
    const line = JSON.stringify({ t: at.toISOString(), ...entry })
    await fsp.appendFile(logFile(of, day), `${line}\n`, 'utf8')
  } catch {
    /* 日志失败不影响主流程 */
  }
}

export async function readTailLog(lines = 50, of = livingPaths()) {
  try {
    const names = (await fsp.readdir(of.logDir)).filter((n) => n.endsWith('.jsonl')).sort()
    const out = []
    for (let i = names.length - 1; i >= 0 && out.length < lines; i--) {
      const content = (await fsp.readFile(path.join(of.logDir, names[i]), 'utf8')).replace(/^\uFEFF/, '')
      const arr = content.split('\n').filter(Boolean)
      for (let j = arr.length - 1; j >= 0 && out.length < lines; j--) {
        try { out.push(JSON.parse(arr[j])) } catch { /* skip 坏行 */ }
      }
    }
    return out.reverse()
  } catch {
    return []
  }
}

/** 读取某个本地自然日的日志（跨全部日志文件按条目本地日期过滤，兼容旧的 UTC 文件名）。 */
export async function readDayLogInfo(lines = 50, of = livingPaths(), dayInput = new Date()) {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(dayInput)) ? String(dayInput) : localDayKey(dayInput)
  const limit = Math.max(1, Number(lines) || 50)
  const out = []
  const files = []
  try {
    const names = (await fsp.readdir(of.logDir)).filter((n) => n.endsWith('.jsonl')).sort()
    for (const name of names) {
      const content = (await fsp.readFile(path.join(of.logDir, name), 'utf8')).replace(/^\uFEFF/, '')
      let matched = false
      for (const raw of content.split('\n')) {
        if (!raw.trim()) continue
        try {
          const e = JSON.parse(raw)
          const t = new Date(e?.t)
          if (!Number.isNaN(t.getTime()) && localDayKey(t) === day) { out.push(e); matched = true }
        } catch { /* skip 坏行 */ }
      }
      if (matched) files.push(path.join(of.logDir, name))
    }
  } catch {
    return { lines: [], total: 0, files: [], day }
  }
  out.sort((a, b) => {
    const ta = Date.parse(a?.t)
    const tb = Date.parse(b?.t)
    return (Number.isNaN(ta) ? 0 : ta) - (Number.isNaN(tb) ? 0 : tb)
  })
  return { lines: out.slice(-limit), total: out.length, files, day }
}

export async function readDayLog(lines = 50, of = livingPaths(), dayInput = new Date()) {
  return (await readDayLogInfo(lines, of, dayInput)).lines
}

/**
 * 删除今天（本地自然日）的日志条目，跨旧文件精确清理并保留其它日期。
 * 返回 { removed, error, failedFiles, ok }；写入失败的临时文件会被清理，失败文件保留原内容。
 */
export async function clearTodayLogReport(of = livingPaths(), now = new Date()) {
  const day = localDayKey(now)
  const todayFile = `${day}.jsonl`
  let removed = 0
  const failedFiles = []
  let firstError = ''
  let names
  try {
    names = (await fsp.readdir(of.logDir)).filter((n) => n.endsWith('.jsonl')).sort()
  } catch (err) {
    return { ok: false, removed: 0, error: String(err?.message || err), failedFiles: [of.logDir] }
  }
  for (const name of names) {
    const file = path.join(of.logDir, name)
    let tmp = ''
    try {
      const content = (await fsp.readFile(file, 'utf8')).replace(/^\uFEFF/, '')
      const rawLines = content.split('\n').filter((l) => l.trim())
      const keep = []
      let fileRemoved = 0
      for (const raw of rawLines) {
        let parsed = null
        try { parsed = JSON.parse(raw) } catch { parsed = null }
        const t = parsed ? new Date(parsed.t) : null
        const hasTime = t && !Number.isNaN(t.getTime())
        const belongsToday = hasTime ? localDayKey(t) === day : name === todayFile
        if (belongsToday) fileRemoved += 1
        else keep.push(raw)
      }
      if (!fileRemoved) continue
      if (!keep.length) {
        await fsp.rm(file, { force: true })
      } else {
        tmp = `${file}.${process.pid}.${Date.now()}.${randomBytes(4).toString('hex')}.tmp`
        await fsp.writeFile(tmp, `${keep.join('\n')}\n`, 'utf8')
        await fsp.rename(tmp, file)
        tmp = ''
      }
      removed += fileRemoved
    } catch (err) {
      failedFiles.push(file)
      if (!firstError) firstError = String(err?.message || err)
      if (tmp) { try { await fsp.rm(tmp, { force: true }) } catch { /* ignore */ } }
    }
  }
  return { ok: failedFiles.length === 0, removed, error: firstError, failedFiles }
}

/** 兼容旧调用：只返回成功删除的条数。 */
export async function clearTodayLog(of = livingPaths(), now = new Date()) {
  return (await clearTodayLogReport(of, now)).removed
}

// ── 立绘尺寸解析（PNG / JPEG / WebP，不依赖第三方库）──────────────────────────
function u16le(b, o) { return b[o] | (b[o + 1] << 8) }
function u24le(b, o) { return b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) }
function u32be(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0 }

/** 从图片二进制解析宽高；无法识别时返回 0×0。 */
export function imageSizeFromBuffer(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return { width: 0, height: 0 }
  // PNG: signature + IHDR width/height (big-endian)
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a) {
    const width = u32be(buf, 16)
    const height = u32be(buf, 20)
    return width > 0 && height > 0 ? { width, height } : { width: 0, height: 0 }
  }
  // JPEG: SOI + scan SOF segment
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2
    while (i + 4 <= buf.length) {
      if (buf[i] !== 0xff) { i += 1; continue }
      let marker = buf[i + 1]
      while (marker === 0xff && i + 2 < buf.length) { i += 1; marker = buf[i + 1] }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue }
      if (marker === 0xd9 || marker === 0xda) break
      if (i + 3 >= buf.length) break
      const len = (buf[i + 2] << 8) | buf[i + 3]
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        if (i + 8 < buf.length) {
          const height = (buf[i + 5] << 8) | buf[i + 6]
          const width = (buf[i + 7] << 8) | buf[i + 8]
          return width > 0 && height > 0 ? { width, height } : { width: 0, height: 0 }
        }
        break
      }
      if (len < 2) break
      i += 2 + len
    }
    return { width: 0, height: 0 }
  }
  // WebP: RIFF....WEBP
  if (buf.length >= 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const fourcc = buf.toString('ascii', 12, 16)
    if (fourcc === 'VP8X') {
      const width = 1 + u24le(buf, 24)
      const height = 1 + u24le(buf, 27)
      return { width, height }
    }
    if (fourcc === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      return { width: u16le(buf, 26) & 0x3fff, height: u16le(buf, 28) & 0x3fff }
    }
    if (fourcc === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
      const bits = (buf[21] | (buf[22] << 8) | (buf[23] << 16) | (buf[24] << 24)) >>> 0
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 }
    }
  }
  return { width: 0, height: 0 }
}

/** 从 dataUrl 解析真实像素宽高。 */
export function imageSizeFromDataUrl(dataUrl) {
  const m = /^data:image\/(?:png|jpeg|webp);base64,(.+)$/i.exec(String(dataUrl || ''))
  if (!m) return { width: 0, height: 0 }
  try { return imageSizeFromBuffer(Buffer.from(m[1], 'base64')) } catch { return { width: 0, height: 0 } }
}

/** 读立绘：{ dataUrl, mime, width, height, updatedAt }；不存在返回 null。 */
export async function readPortrait(of = livingPaths()) {
  try {
    const raw = await fsp.readFile(of.portraitFile, 'utf8')
    const j = JSON.parse(raw.replace(/^\uFEFF/, ''))
    if (!j || typeof j.dataUrl !== 'string' || !j.dataUrl) return null
    let width = Number(j.width) || 0
    let height = Number(j.height) || 0
    if (width <= 0 || height <= 0) {
      const size = imageSizeFromDataUrl(j.dataUrl)
      width = size.width
      height = size.height
    }
    return {
      dataUrl: j.dataUrl,
      mime: typeof j.mime === 'string' ? j.mime : '',
      width,
      height,
      updatedAt: typeof j.updatedAt === 'string' ? j.updatedAt : null,
    }
  } catch {
    return null
  }
}

/** 写立绘（调用方已校验 dataUrl 合法性与体积上限）；写入时解析真实宽高。 */
export async function writePortrait(dataUrl, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const mime = /^data:([^;,]+)[;,]/.exec(dataUrl)?.[1] || ''
  const size = imageSizeFromDataUrl(dataUrl)
  const value = { dataUrl, mime, width: size.width, height: size.height, updatedAt: new Date().toISOString() }
  await atomicWriteJSON(of.portraitFile, value)
  return value
}

export async function removePortrait(of = livingPaths()) {
  try {
    await fsp.rm(of.portraitFile, { force: true })
    return true
  } catch {
    return false
  }
}

export { SCHEMA_VERSION }
