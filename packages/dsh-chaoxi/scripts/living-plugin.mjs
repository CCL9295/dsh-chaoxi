#!/usr/bin/env node
/**
 * dsh-chaoxi · 插件 CLI（不改内核，给用户插件用）
 * 用法（在仓库或包目录下）：
 *   node scripts/living-plugin.mjs list
 *   node scripts/living-plugin.mjs validate <插件目录>
 *   node scripts/living-plugin.mjs add <插件目录>        # 校验 → 复制到 ~/.dsh/living/plugins/<id>/ → 默认停用
 *   node scripts/living-plugin.mjs enable <id>          # config.plugins.<id>.installed = true
 *   node scripts/living-plugin.mjs disable <id>
 *   node scripts/living-plugin.mjs remove <id>          # 删插件目录 + 配置（官方保留前缀不允许）
 * 约定：DSH_HOME 环境变量可改根目录（缺省 ~/.dsh）；插件目录 = <living>/plugins/<id>/。
 * 启用/停用只改 config.json 的 plugins.<id>.installed；DES 宿主热加载走面板「插件 → 重载」或重启。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'
import { livingHome, livingPaths } from '../shared/store.js'
import { createPluginRegistry, validateManifest, MANIFEST_FILE, RESERVED_PREFIXES } from '../plugins/registry.js'

const args = process.argv.slice(2)
const cmd = args[0]
const root = livingHome()
const paths = livingPaths(root)
const pluginsDir = path.join(root, 'plugins')

function fail(msg, code = 1) { console.error(`[living-plugin] ${msg}`); process.exit(code) }

async function readCfg() {
  try { return JSON.parse(await fsp.readFile(paths.configFile, 'utf8')) } catch { return {} }
}
async function writeCfg(cfg) {
  await fsp.mkdir(root, { recursive: true })
  const tmp = `${paths.configFile}.${process.pid}.tmp`
  await fsp.writeFile(tmp, `${JSON.stringify(cfg, null, 2)}\n`, 'utf8')
  await fsp.rename(tmp, paths.configFile)
}

async function cmdList() {
  const reg = createPluginRegistry({ dir: pluginsDir })
  await reg.scan()
  const list = reg.list()
  const cfg = await readCfg()
  console.log(`插件目录：${pluginsDir}`)
  if (!list.length) { console.log('（还没有用户插件；官方插件随包内置，在面板「插件」页查看）'); return }
  for (const p of list) {
    const installed = cfg.plugins?.[p.id]?.installed !== false
    const state = p.status === 'loaded' ? (installed ? '已启用' : '已停用') : `错误：${p.error || 'unknown'}`
    console.log(`- ${p.id}${p.name && p.name !== p.id ? ' · ' + p.name : ''} v${p.version} [${state}]`)
    console.log(`    provides: ${(p.provides || []).join(', ') || '-'} | permissions: ${(p.permissions || []).join(', ') || '-'} | pages: ${(p.pages || []).map((x) => x.id).join(', ') || '-'}`)
  }
}

async function cmdValidate(dir) {
  if (!dir) fail('用法：living-plugin validate <插件目录>')
  const full = path.resolve(dir)
  let raw
  try { raw = JSON.parse((await fsp.readFile(path.join(full, MANIFEST_FILE), 'utf8')).replace(/^\uFEFF/, '')) } catch (err) { fail(`读不到 manifest：${err.message}`) }
  let m
  try { m = validateManifest(raw, { official: false }) } catch (err) { fail(`校验失败：${err.message}`) }
  try { await fsp.access(path.join(full, m.entry)) } catch { fail(`entry 不存在：${m.entry}`) }
  console.log(`✓ manifest 合法：${m.id} v${m.version} · ${m.name}`)
  console.log(`  provides: ${m.provides.join(', ')}${m.consumes.length ? ' | consumes: ' + m.consumes.join(', ') : ''}`)
  console.log(`  permissions: ${m.permissions.join(', ') || '（无）'}`)
  if (m.permissions.includes('network') || m.permissions.includes('shell')) console.log('  ！该插件声明了 network / shell 权限，启用前请确认来源可信')
  if (m.permissions.includes('llm')) console.log('  ！该插件会调用模型（llm 权限）')
  if (m.pages.length) console.log(`  pages: ${m.pages.map((p) => `${p.id}(${p.title})`).join(', ')}`)
}

async function cmdAdd(dir) {
  if (!dir) fail('用法：living-plugin add <插件目录>')
  const reg = createPluginRegistry({ dir: pluginsDir })
  let r
  try { r = await reg.importFromDir(dir) } catch (err) { fail(`导入失败：${err.message}`) }
  const cfg = await readCfg()
  cfg.plugins = cfg.plugins || {}
  cfg.plugins[r.id] = { ...(cfg.plugins[r.id] || {}), installed: false }
  await writeCfg(cfg)
  console.log(`✓ 已导入 ${r.id} → ${path.join(pluginsDir, r.id)}`)
  console.log(`  permissions: ${r.manifest.permissions.join(', ') || '（无）'}`)
  console.log(`  默认停用；确认无误后运行：node scripts/living-plugin.mjs enable ${r.id}（或在面板「插件」页勾总开关）`)
}

async function setInstalled(id, on) {
  if (!id) fail('缺少插件 id')
  if (RESERVED_PREFIXES.some((p) => id.startsWith(p))) fail(`官方保留前缀插件 ${id} 请到面板「插件」页开关`)
  let stat
  try { stat = await fsp.stat(path.join(pluginsDir, id)) } catch { fail(`没找到插件目录：${path.join(pluginsDir, id)}`) }
  if (!stat.isDirectory()) fail('不是目录')
  const cfg = await readCfg()
  cfg.plugins = cfg.plugins || {}
  cfg.plugins[id] = { ...(cfg.plugins[id] || {}), installed: on }
  await writeCfg(cfg)
  console.log(`✓ ${id} 已${on ? '启用' : '停用'}（config.json → plugins.${id}.installed=${on}）`)
  if (on) console.log('  提示：在面板「插件」页确认槽位/开关与权限；宿主下次编排生效。')
}

async function cmdRemove(id) {
  if (!id) fail('缺少插件 id')
  if (RESERVED_PREFIXES.some((p) => id.startsWith(p))) fail('官方保留前缀插件不允许用 CLI 删除')
  const dir = path.join(pluginsDir, id)
  let stat
  try { stat = await fsp.stat(dir) } catch { fail(`没找到插件目录：${dir}`) }
  if (!stat.isDirectory()) fail('不是目录')
  await fsp.rm(dir, { recursive: true, force: true })
  const cfg = await readCfg()
  if (cfg.plugins && cfg.plugins[id]) { delete cfg.plugins[id]; await writeCfg(cfg) }
  console.log(`✓ 已删除 ${id}（目录与配置项；插件数据 plugins-data/${id} 未动，回装可恢复）`)
}

async function main() {
  if (!cmd || cmd === '-h' || cmd === '--help' || cmd === 'help') {
    console.log('用法：living-plugin.mjs <list | validate <dir> | add <dir> | enable <id> | disable <id> | remove <id>>')
    console.log(`当前 living 根目录：${root}（可用 DSH_HOME 覆盖）`)
    return
  }
  if (cmd === 'list') return cmdList()
  if (cmd === 'validate') return cmdValidate(args[1])
  if (cmd === 'add') return cmdAdd(args[1])
  if (cmd === 'enable') return setInstalled(args[1], true)
  if (cmd === 'disable') return setInstalled(args[1], false)
  if (cmd === 'remove') return cmdRemove(args[1])
  fail(`未知子命令：${cmd}`)
}
main().catch((err) => fail(String(err?.stack || err)))