/**
 * dsh-chaoxi · 共享存储层（纯函数 + 原子写）
 * 目录：$DSH_HOME/living/  （缺省 ~/.dsh/living）
 *   state/<sessionId>.json
 *   config.json
 *   log/YYYY-MM-DD.jsonl
 * 不碰 prime-memory 的 ~/.dsh/memory、不碰 persona-studio 的文件。
 */

import { promises as fsp, readFileSync } from 'node:fs'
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
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`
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

function logFile(of, day) {
  return path.join(of.logDir, `${day}.jsonl`)
}

export async function appendLog(entry, of = livingPaths()) {
  try {
    await fsp.mkdir(of.logDir, { recursive: true })
    const at = new Date()
    const day = at.toISOString().slice(0, 10)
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
      const content = await fsp.readFile(path.join(of.logDir, names[i]), 'utf8')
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

/** 删掉当日日志文件，返回被删掉的行数（文件不存在返回 0）。 */
export async function clearTodayLog(of = livingPaths()) {
  const day = new Date().toISOString().slice(0, 10)
  const file = logFile(of, day)
  try {
    const content = await fsp.readFile(file, 'utf8')
    const count = content.split('\n').filter(Boolean).length
    await fsp.rm(file, { force: true })
    return count
  } catch {
    return 0
  }
}

/** 读立绘：{ dataUrl, mime, width, height, updatedAt }；不存在返回 null。 */
export async function readPortrait(of = livingPaths()) {
  try {
    const raw = await fsp.readFile(of.portraitFile, 'utf8')
    const j = JSON.parse(raw.replace(/^\uFEFF/, ''))
    if (!j || typeof j.dataUrl !== 'string' || !j.dataUrl) return null
    return {
      dataUrl: j.dataUrl,
      mime: typeof j.mime === 'string' ? j.mime : '',
      width: Number(j.width) || 0,
      height: Number(j.height) || 0,
      updatedAt: typeof j.updatedAt === 'string' ? j.updatedAt : null,
    }
  } catch {
    return null
  }
}

/** 写立绘（调用方已校验 dataUrl 合法性与体积上限）。 */
export async function writePortrait(dataUrl, of = livingPaths()) {
  await fsp.mkdir(of.root, { recursive: true })
  const mime = /^data:([^;,]+)[;,]/.exec(dataUrl)?.[1] || ''
  const value = { dataUrl, mime, width: 0, height: 0, updatedAt: new Date().toISOString() }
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
