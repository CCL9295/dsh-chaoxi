/**
 * dsh-chaoxi · 插件注册表（骨架的一部分）
 * 官方插件（作者写的、随包默认安装）与第三方/用户插件（~/.dsh/living/plugins/<id>/）走同一套 manifest、
 * 同一套权限与错误隔离。注册表只负责「发现 / 校验 / 装载 / 状态」，不负责决定哪个槽位启用谁（那是宿主 + 配置的事）。
 */

import { promises as fsp } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export const MANIFEST_FILE = 'living.plugin.json'

const ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/i
const PAGE_ID_RE = /^[a-z0-9][a-z0-9._-]{0,31}$/i
const SLOT_RE = /^[a-z][a-z0-9_-]{0,31}$/i

/** 官方保留命名空间：第三方插件不得占用。 */
export const RESERVED_PREFIXES = Object.freeze(['tide.', 'recall.', 'mind.', 'trait.', 'relation.', 'self.', 'guard.', 'inject.', 'official.'])

/** 权限白名单（声明了未知权限 → 校验失败，避免静默提权）。 */
export const KNOWN_PERMISSIONS = Object.freeze([
  'network', 'fs-read', 'fs-write', 'shell', 'env', 'llm',
  'inject', 'state:read', 'state:write', 'state:plugin', 'notify',
])

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)

/** 校验并规整 manifest；不合法抛 Error。official=true 允许保留前缀。 */
export function validateManifest(raw, { official = false } = {}) {
  if (!isObj(raw)) throw new Error('manifest 必须是对象')
  const id = typeof raw.id === 'string' ? raw.id.trim() : ''
  if (!ID_RE.test(id)) throw new Error(`manifest.id 非法：${JSON.stringify(raw.id)}`)
  if (!official && RESERVED_PREFIXES.some((p) => id.startsWith(p))) throw new Error(`id 占用官方保留前缀：${id}`)
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 80) : id
  const version = typeof raw.version === 'string' && raw.version.trim() ? raw.version.trim().slice(0, 32) : '0.0.0'
  const description = typeof raw.description === 'string' ? raw.description.slice(0, 500) : ''
  const living = typeof raw.living === 'string' ? raw.living.slice(0, 40) : ''

  const permissions = []
  if (raw.permissions !== undefined) {
    if (!Array.isArray(raw.permissions)) throw new Error('permissions 必须是数组')
    for (const p of raw.permissions) {
      if (typeof p !== 'string' || !KNOWN_PERMISSIONS.includes(p)) throw new Error(`未知权限：${String(p)}`)
      if (!permissions.includes(p)) permissions.push(p)
    }
  }

  const strList = (v, re, label) => {
    if (v === undefined) return []
    if (!Array.isArray(v)) throw new Error(`${label} 必须是数组`)
    const out = []
    for (const x of v) {
      if (typeof x !== 'string' || !re.test(x)) throw new Error(`${label} 含非法项：${JSON.stringify(x)}`)
      if (!out.includes(x)) out.push(x)
    }
    return out
  }
  const provides = strList(raw.provides, SLOT_RE, 'provides')
  const consumes = strList(raw.consumes, SLOT_RE, 'consumes')
  if (!official && provides.length === 0) throw new Error('第三方插件必须声明 provides（至少填一个槽位）')

  const pages = []
  if (raw.pages !== undefined) {
    if (!Array.isArray(raw.pages)) throw new Error('pages 必须是数组')
    const seenPages = new Set()
    for (const pg of raw.pages) {
      if (!isObj(pg) || typeof pg.id !== 'string' || !PAGE_ID_RE.test(pg.id)) throw new Error('pages[].id 非法')
      if (seenPages.has(pg.id)) throw new Error(`pages[].id 重复：${pg.id}`)
      seenPages.add(pg.id)
      pages.push({
        id: pg.id,
        title: typeof pg.title === 'string' && pg.title.trim() ? pg.title.trim().slice(0, 40) : pg.id,
        order: Number.isFinite(Number(pg.order)) ? Number(pg.order) : 100,
      })
    }
  }

  const modeDefaults = {}
  if (raw.modeDefaults !== undefined) {
    if (!isObj(raw.modeDefaults)) throw new Error('modeDefaults 必须是对象')
    for (const mode of ['daily', 'roleplay', 'girlfriend']) {
      const d = raw.modeDefaults[mode]
      if (d === undefined) continue
      if (!isObj(d)) throw new Error(`modeDefaults.${mode} 必须是对象`)
      const o = {}
      if (typeof d.enabled === 'boolean') o.enabled = d.enabled
      if (Number.isFinite(Number(d.intensity))) o.intensity = Math.min(1, Math.max(0, Number(d.intensity)))
      if (Number.isFinite(Number(d.injectCap))) o.injectCap = Math.round(Math.min(4000, Math.max(0, Number(d.injectCap))))
      modeDefaults[mode] = o
    }
  }

  const entry = typeof raw.entry === 'string' && raw.entry.trim() ? raw.entry.trim() : './index.js'
  return { id, name, version, description, living, permissions, provides, consumes, pages, modeDefaults, entry, official }
}

function normalizeImpl(mod) {
  const impl = mod && (mod.default && typeof mod.default === 'object' ? mod.default : mod.plugin && typeof mod.plugin === 'object' ? mod.plugin : mod)
  if (!isObj(impl)) throw new Error('插件入口必须导出一个对象')
  return impl
}

export function createPluginRegistry({ dir, log = () => {} } = {}) {
  /** id -> record {id, official, runtime, dir, manifest, impl, status, error} */
  const records = new Map()
  /** pluginId -> 额外页面（ctx.living.registerPage 动态登记） */
  const extraPages = new Map()
  let lastScan = null

  /** 运行时注册插件（ctx.living.plugins.register）：重复 id 拒绝，权限/槽位照常校验。 */
  function register(def) {
    if (!isObj(def)) throw new Error('插件定义必须是对象')
    const manifest = validateManifest(def, { official: def.official === true })
    if (records.has(manifest.id)) throw new Error(`插件 id 已存在：${manifest.id}`)
    const impl = isObj(def.impl) ? def.impl : def
    const rec = { id: manifest.id, official: manifest.official, runtime: true, dir: null, manifest, impl, status: 'loaded', error: null }
    records.set(manifest.id, rec)
    log({ kind: 'plugin-register', detail: { id: manifest.id, provides: manifest.provides } })
    return rec
  }

  function unregister(id) {
    const rec = records.get(String(id || ''))
    if (!rec || !rec.runtime) return false
    records.delete(rec.id)
    extraPages.delete(rec.id)
    return true
  }

  /** 给已注册插件追加页面（ctx.living.registerPage）：{ id, title, order, render? }。 */
  function registerPage(pluginId, page) {
    const rec = records.get(String(pluginId || ''))
    if (!rec) throw new Error(`插件未注册：${pluginId}`)
    if (!isObj(page) || typeof page.id !== 'string' || !PAGE_ID_RE.test(page.id)) throw new Error('page.id 非法')
    const list = extraPages.get(rec.id) || []
    if (list.some((p) => p.id === page.id)) throw new Error(`页面 id 已存在：${page.id}`)
    const p = {
      id: page.id,
      title: typeof page.title === 'string' && page.title.trim() ? page.title.trim().slice(0, 40) : page.id,
      order: Number.isFinite(Number(page.order)) ? Number(page.order) : 100,
      render: typeof page.render === 'function' ? page.render : null,
    }
    list.push(p)
    extraPages.set(rec.id, list)
    log({ kind: 'plugin-register-page', detail: { id: rec.id, page: p.id } })
    return p
  }

  function registerOfficial(def) {
    const manifest = validateManifest(def, { official: true })
    const impl = def.impl
    if (!isObj(impl)) throw new Error(`官方插件 ${manifest.id} 的 impl 非法`)
    const rec = { id: manifest.id, official: true, dir: null, manifest, impl, status: 'loaded', error: null }
    records.set(manifest.id, rec)
    return rec
  }

  async function loadUserDir(fullDir, dirName) {
    const mf = path.join(fullDir, MANIFEST_FILE)
    let raw
    try {
      raw = JSON.parse((await fsp.readFile(mf, 'utf8')).replace(/^\uFEFF/, ''))
    } catch (err) {
      records.set(`!${dirName}`, { id: dirName, official: false, dir: fullDir, manifest: null, impl: null, status: 'error', error: `manifest 读取失败：${err.message}` })
      return
    }
    let manifest
    try {
      manifest = validateManifest(raw, { official: false })
    } catch (err) {
      records.set(`!${dirName}`, {
        id: typeof raw.id === 'string' ? raw.id : dirName, official: false, dir: fullDir,
        manifest: { id: typeof raw.id === 'string' ? raw.id : dirName, name: dirName, version: '?', provides: [], pages: [], permissions: [] },
        impl: null, status: 'error', error: `manifest 校验失败：${err.message}`,
      })
      return
    }
    const existing = records.get(manifest.id)
    if (existing && (existing.official || existing.runtime)) {
      records.set(`!${dirName}`, { id: manifest.id, official: false, dir: fullDir, manifest, impl: null, status: 'error', error: `id 与已注册插件冲突：${manifest.id}` })
      return
    }
    if (existing && existing.dir && path.resolve(existing.dir) !== path.resolve(fullDir)) {
      records.set(`!${dirName}`, { id: manifest.id, official: false, dir: fullDir, manifest, impl: null, status: 'error', error: `id 与用户目录插件重复：${manifest.id}` })
      return
    }
    const entryPath = path.resolve(fullDir, manifest.entry)
    if (!(entryPath === path.resolve(fullDir) || entryPath.startsWith(path.resolve(fullDir) + path.sep))) {
      records.set(`!${dirName}`, { id: manifest.id, official: false, dir: fullDir, manifest, impl: null, status: 'error', error: 'entry 越出插件目录' })
      return
    }
    try {
      const url = `${pathToFileURL(entryPath).href}?t=${Date.now()}${Math.random().toString(36).slice(2, 7)}`
      const mod = await import(url)
      const impl = normalizeImpl(mod)
      records.set(manifest.id, { id: manifest.id, official: false, dir: fullDir, manifest, impl, status: 'loaded', error: null })
    } catch (err) {
      records.set(`!${dirName}`, { id: manifest.id, official: false, dir: fullDir, manifest, impl: null, status: 'error', error: `装载失败：${String(err?.message || err)}` })
    }
  }

  /** 重新扫描用户插件目录（官方与运行期注册插件保留；运行期插件绑定的额外页面一并保留）。 */
  async function scan() {
    for (const [id, rec] of [...records.entries()]) {
      if (rec.official || rec.runtime) continue
      records.delete(id)
      extraPages.delete(id)
    }
    let entries = []
    try { entries = await fsp.readdir(dir, { withFileTypes: true }) } catch { entries = [] }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue
      try { await loadUserDir(path.join(dir, ent.name), ent.name) } catch (err) { log({ kind: 'plugin-scan-error', detail: { dir: ent.name, message: String(err?.message || err) } }) }
    }
    lastScan = new Date().toISOString()
    return list()
  }

  function get(id) { return records.get(id) || null }

  function list() {
    return [...records.values()].map((r) => ({
      id: r.id,
      name: r.manifest?.name || r.id,
      version: r.manifest?.version || '0.0.0',
      description: r.manifest?.description || '',
      official: r.official,
      dir: r.dir,
      status: r.status,
      error: r.error,
      permissions: r.manifest?.permissions || [],
      provides: r.manifest?.provides || [],
      consumes: r.manifest?.consumes || [],
      pages: [...(r.manifest?.pages || []).map((p) => ({ id: p.id, title: p.title, order: p.order })), ...((extraPages.get(r.id) || []).map((p) => ({ id: p.id, title: p.title, order: p.order })))],
      modeDefaults: r.manifest?.modeDefaults || {},
    }))
  }

  /** 插件页面 → { pluginId, pageId }。panelId 形如 `plugin:<pluginId>:<pageId>`。 */
  function findPage(panelId) {
    const m = /^plugin:([^:]+):(.+)$/.exec(String(panelId || ''))
    if (!m) return null
    const rec = records.get(m[1])
    if (!rec || rec.status !== 'loaded' || !rec.impl) return null
    const extra = (extraPages.get(rec.id) || []).find((p) => p.id === m[2])
    if (extra) return { record: rec, page: extra }
    const page = (rec.manifest.pages || []).find((p) => p.id === m[2])
    if (!page) return null
    return { record: rec, page }
  }

  function clearRuntime() {
    for (const [id, rec] of [...records.entries()]) if (rec.runtime) records.delete(id)
    extraPages.clear()
  }

  /** 从本地文件夹导入一个用户插件：校验 → 复制到插件目录（不动原目录）。 */
  async function importFromDir(srcDir) {
    const src = path.resolve(String(srcDir || ''))
    const raw = JSON.parse((await fsp.readFile(path.join(src, MANIFEST_FILE), 'utf8')).replace(/^\uFEFF/, ''))
    const manifest = validateManifest(raw, { official: false })
    const prev = records.get(manifest.id)
    if (prev?.official) throw new Error(`id 与官方插件冲突：${manifest.id}`)
    if (prev?.runtime) throw new Error(`id 与运行期插件冲突：${manifest.id}`)
    const dest = path.join(dir, manifest.id)
    if (path.resolve(src) === path.resolve(dest)) throw new Error('导入目录与插件目标目录相同，无需重复导入')
    await fsp.mkdir(dir, { recursive: true })
    const nonce = `${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`
    const stage = path.join(dir, `.${manifest.id}.staging.${nonce}`)
    const backup = path.join(dir, `.${manifest.id}.backup.${nonce}`)
    let hadOld = false
    try {
      await fsp.cp(src, stage, { recursive: true })
      try {
        await fsp.rename(dest, backup)
        hadOld = true
      } catch (err) {
        if (err?.code !== 'ENOENT') throw err
      }
      try {
        await fsp.rename(stage, dest)
      } catch (err) {
        if (hadOld) { try { await fsp.rename(backup, dest) } catch { /* 回滚失败保留 backup */ } }
        throw err
      }
      if (hadOld) await fsp.rm(backup, { recursive: true, force: true }).catch(() => {})
    } catch (err) {
      await fsp.rm(stage, { recursive: true, force: true }).catch(() => {})
      throw err
    }
    // 只装载刚导入的这一个，不触发全目录二次扫描。
    if (prev && !prev.official && !prev.runtime) extraPages.delete(manifest.id)
    records.delete(manifest.id)
    extraPages.delete(manifest.id)
    await loadUserDir(dest, manifest.id)
    lastScan = new Date().toISOString()
    return { id: manifest.id, manifest }
  }

  return { registerOfficial, register, unregister, registerPage, clearRuntime, scan, get, list, findPage, importFromDir, get lastScan() { return lastScan } }
}
