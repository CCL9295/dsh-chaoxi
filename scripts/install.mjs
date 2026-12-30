#!/usr/bin/env node
/**
 * dsh-chaoxi 安装 / 卸载脚本（单包 dsh-chaoxi）
 *
 * 安装：清理旧包残留（dsh-living / dsh-living-core / persona / ui）→ 把 packages/dsh-chaoxi 复制到
 *       $DSH_HOME/plugins/dsh-chaoxi，写入 profile 的 dependencies 与 dsh.profile.bundles，
 *       再调 DSH 自带的 pnpm 离线安装（失败则退回手动拷入 node_modules）。
 * 卸载：还原 profile package.json 备份（或只剔除 dsh-chaoxi 与旧三包条目），删除 plugins /
 *       node_modules 里的 dsh-chaoxi 与旧三包残留，可选 --purge-data 一并删除 $DSH_HOME/living。
 *
 * 用法：
 *   node scripts/install.mjs [--dry-run] [--no-pnpm] [--dsh-home <dir>] [--profile <name>] [--pnpm-cjs <file>]
 *   node scripts/install.mjs --uninstall [--purge-data] [--keep-plugins] [--dry-run] [--dsh-home <dir>] [--profile <name>]
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKGS = ['dsh-chaoxi']
const LEGACY = ['dsh-living', 'dsh-living-core', 'dsh-living-persona', 'dsh-living-ui']
const REQUIRED = ['package.json', 'cordis.patch.yml', 'index.js', 'persona.js', 'client.js']
const BACKUP = 'package.json.bak-dsh-living'
const SKIP = new Set(['test', 'node_modules', '.git'])

function usage() {
  console.log([
    '用法: node scripts/install.mjs [选项]',
    '  --dry-run            只打印将要做的改动，不写磁盘',
    '  --no-pnpm            不调用 pnpm install，直接把包拷入 profile/node_modules',
    '  --dsh-home <dir>     DSH 数据目录（默认 $DSH_HOME 或 ~/.dsh）',
    '  --profile <name>     profile 名（默认 desktop）',
    '  --pnpm-cjs <file>    显式指定 pnpm.cjs 路径',
    '  --uninstall          卸载',
    '  --purge-data         卸载时同时删除 $DSH_HOME/living（配置/状态/日志）',
    '  --keep-plugins       卸载时保留 $DSH_HOME/plugins 下的源码',
  ].join('\n'))
}

function parseArgs(argv) {
  const o = {
    dshHome: process.env.DSH_HOME && process.env.DSH_HOME.trim() ? process.env.DSH_HOME.trim() : path.join(os.homedir(), '.dsh'),
    profile: 'desktop',
    pnpm: true,
    dryRun: false,
    uninstall: false,
    purgeData: false,
    keepPlugins: false,
    pnpmCjs: '',
  }
  const need = (i, flag) => {
    const v = argv[i]
    if (!v || v.startsWith('--')) { console.error(`参数 ${flag} 缺少取值`); process.exit(2) }
    return v
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--dry-run') o.dryRun = true
    else if (a === '--no-pnpm') o.pnpm = false
    else if (a === '--uninstall') o.uninstall = true
    else if (a === '--purge-data') o.purgeData = true
    else if (a === '--keep-plugins') o.keepPlugins = true
    else if (a === '--dsh-home') o.dshHome = path.resolve(need(++i, a))
    else if (a === '--profile') o.profile = need(++i, a)
    else if (a === '--pnpm-cjs') o.pnpmCjs = path.resolve(need(++i, a))
    else if (a === '--help' || a === '-h') { usage(); process.exit(0) }
    else { console.error(`未知参数: ${a}\n`); usage(); process.exit(2) }
  }
  return o
}

function findPnpm(explicit) {
  const cands = []
  if (explicit) cands.push(explicit)
  if (process.env.DSH_PNPM_CJS) cands.push(process.env.DSH_PNPM_CJS)
  const roots = [process.env.DSH_ROOT, 'D:\\Apps\\DSH'].filter(Boolean)
  for (const r of roots) cands.push(path.join(r, 'resources', 'runtime', 'primary-runtime', 'dependencies', 'pnpm', 'bin', 'pnpm.cjs'))
  return cands.find((f) => existsSync(f)) || null
}

function copyPackage(srcDir, destDir) {
  rmSync(destDir, { recursive: true, force: true })
  mkdirSync(destDir, { recursive: true })
  for (const name of readdirSync(srcDir)) {
    if (SKIP.has(name)) continue
    cpSync(path.join(srcDir, name), path.join(destDir, name), { recursive: true })
  }
}

function readProfile(pj) {
  const text = readFileSync(pj, 'utf8')
  return { text, json: JSON.parse(text) }
}

function removeLegacyDirs(o, profileDir) {
  for (const pkg of LEGACY) {
    for (const dir of [path.join(o.dshHome, 'plugins', pkg), path.join(profileDir, 'node_modules', pkg)]) {
      if (!existsSync(dir)) continue
      console.log(`  ${o.dryRun ? '将删除旧包' : '删除旧包'} ${dir}`)
      if (!o.dryRun) rmSync(dir, { recursive: true, force: true })
    }
  }
}

function install(o) {
  const profileDir = path.join(o.dshHome, 'profiles', o.profile)
  const pj = path.join(profileDir, 'package.json')
  if (!existsSync(pj)) {
    console.error(`找不到 profile：${pj}\n请确认 DSH 已安装并启动过，或用 --dsh-home / --profile 指定正确位置。`)
    process.exit(1)
  }
  const { text: original, json } = readProfile(pj)
  console.log(`${o.dryRun ? '[dry-run] ' : ''}DSH 数据目录: ${o.dshHome}`)
  console.log(`profile: ${profileDir}`)

  // 0) 清理旧版三包拆分的残留（如果装过）
  removeLegacyDirs(o, profileDir)

  // 1) 复制源码包到 $DSH_HOME/plugins
  for (const pkg of PKGS) {
    const src = path.join(ROOT, 'packages', pkg)
    if (!existsSync(path.join(src, 'package.json'))) {
      console.error(`仓库不完整：缺少 ${src}`)
      process.exit(1)
    }
    const dest = path.join(o.dshHome, 'plugins', pkg)
    console.log(`  ${o.dryRun ? '将复制' : '复制'} packages/${pkg} → ${dest}`)
    if (!o.dryRun) copyPackage(src, dest)
  }

  // 2) 更新 profile package.json
  json.dependencies = json.dependencies && typeof json.dependencies === 'object' ? json.dependencies : {}
  for (const pkg of LEGACY) delete json.dependencies[pkg]
  for (const pkg of PKGS) json.dependencies[pkg] = `file:../../plugins/${pkg}`
  json.dsh = json.dsh && typeof json.dsh === 'object' ? json.dsh : {}
  json.dsh.profile = json.dsh.profile && typeof json.dsh.profile === 'object' ? json.dsh.profile : {}
  const bundles = (Array.isArray(json.dsh.profile.bundles) ? json.dsh.profile.bundles : []).filter((b) => !LEGACY.includes(b))
  for (const pkg of PKGS) if (!bundles.includes(pkg)) bundles.push(pkg)
  json.dsh.profile.bundles = bundles
  const nextText = `${JSON.stringify(json, null, 2)}\n`
  const bak = path.join(profileDir, BACKUP)
  console.log(`  ${o.dryRun ? '将备份' : '备份'} package.json → ${BACKUP}（若尚不存在）`)
  console.log(`  ${o.dryRun ? '将写入' : '写入'} dependencies（file:../../plugins/dsh-chaoxi）与 dsh.profile.bundles（并入 dsh-chaoxi，清掉旧三包条目）`)
  if (!o.dryRun) {
    if (!existsSync(bak)) writeFileSync(bak, original, 'utf8')
    writeFileSync(pj, nextText, 'utf8')
  }
  if (o.dryRun) {
    console.log('[dry-run] 未改动任何文件。')
    return
  }

  // 3) pnpm install（离线）或手动拷入 node_modules
  const lock = path.join(profileDir, 'pnpm-lock.yaml')
  const lockRaw = existsSync(lock) ? readFileSync(lock, 'utf8') : null
  const manual = (reason) => {
    console.log(`  ${reason} → 直接拷入 profile/node_modules`)
    for (const pkg of PKGS) {
      copyPackage(path.join(ROOT, 'packages', pkg), path.join(profileDir, 'node_modules', pkg))
    }
    if (lockRaw != null) writeFileSync(lock, lockRaw, 'utf8')
  }
  const pnpmCjs = o.pnpm ? findPnpm(o.pnpmCjs) : null
  let ok = false
  if (!o.pnpm) {
    manual('已指定 --no-pnpm')
    ok = true
  } else if (!pnpmCjs) {
    manual('未找到 DSH 自带的 pnpm.cjs')
    ok = true
  } else {
    console.log(`  使用 pnpm: ${pnpmCjs}`)
    const res = spawnSync(process.execPath, [pnpmCjs, 'install', '--offline', '--ignore-scripts', '--reporter=append-only'], {
      cwd: profileDir,
      stdio: 'inherit',
      env: { ...process.env, npm_config_update_notifier: 'false', PNPM_HOME: '' },
    })
    if (res.status === 0 && existsSync(path.join(profileDir, 'node_modules', PKGS[0]))) {
      console.log('  pnpm install 完成')
      // pnpm 的 lockfile 会缓存 file: 目录依赖的快照；包内改动（如 client.js）不一定会被重新拷入，
      // 所以每次都以 plugins 下的源码为准同步一遍。
      for (const pkg of PKGS) {
        const nmDir = path.join(profileDir, 'node_modules', pkg)
        const missing = REQUIRED.some((f) => !existsSync(path.join(nmDir, f)))
        console.log(`  ${missing ? '补齐缺少文件' : '同步最新源码'} → node_modules/${pkg}`)
        copyPackage(path.join(o.dshHome, 'plugins', pkg), nmDir)
      }
      // pnpm 有时不会立刻清掉已删除依赖的旧目录，兜底删一次旧三包
      removeLegacyDirs(o, profileDir)
      ok = true
    } else {
      console.warn(`  pnpm install 失败（exit ${res.status}）`)
      manual('回退')
      ok = true
    }
  }
  if (!ok) {
    console.error('安装未完成：pnpm 与手动回退都失败了，请检查上方的错误输出。')
    process.exit(1)
  }

  console.log('')
  console.log('安装完成。请重启 DeepSeek Harness 使插件生效。')
  console.log('重启后可验证：')
  console.log('  - 左侧导航出现「潮汐」面板（顶部页签：潮汐 / 记忆 / 人设 / 设置）；输入框左侧出现模式 chip')
  console.log('  - 打开任意会话后查看 ~/.dsh/living/state/<sessionId>.json 是否生成')
}

function uninstall(o) {
  const profileDir = path.join(o.dshHome, 'profiles', o.profile)
  const pj = path.join(profileDir, 'package.json')
  const bak = path.join(profileDir, BACKUP)
  const all = [...PKGS, ...LEGACY]
  console.log(`${o.dryRun ? '[dry-run] ' : ''}卸载 dsh-chaoxi（profile: ${profileDir}）`)
  if (existsSync(pj)) {
    if (existsSync(bak)) {
      console.log(`  ${o.dryRun ? '将还原' : '还原'} package.json ← ${BACKUP}`)
      if (!o.dryRun) writeFileSync(pj, readFileSync(bak, 'utf8'), 'utf8')
    } else {
      const { json } = readProfile(pj)
      if (json.dependencies) for (const pkg of all) delete json.dependencies[pkg]
      const bundles = json.dsh?.profile?.bundles
      if (Array.isArray(bundles)) json.dsh.profile.bundles = bundles.filter((b) => !all.includes(b))
      console.log(`  ${o.dryRun ? '将剔除' : '剔除'} package.json 中的 dsh-chaoxi（及旧三包）依赖与 bundles 条目`)
      if (!o.dryRun) writeFileSync(pj, `${JSON.stringify(json, null, 2)}\n`, 'utf8')
    }
  } else {
    console.log('  profile/package.json 不存在，跳过')
  }
  for (const pkg of all) {
    const nm = path.join(profileDir, 'node_modules', pkg)
    if (existsSync(nm)) {
      console.log(`  ${o.dryRun ? '将删除' : '删除'} ${nm}`)
      if (!o.dryRun) rmSync(nm, { recursive: true, force: true })
    }
    if (!o.keepPlugins) {
      const src = path.join(o.dshHome, 'plugins', pkg)
      if (existsSync(src)) {
        console.log(`  ${o.dryRun ? '将删除' : '删除'} ${src}`)
        if (!o.dryRun) rmSync(src, { recursive: true, force: true })
      }
    }
  }
  if (o.purgeData) {
    const data = path.join(o.dshHome, 'living')
    if (existsSync(data)) {
      console.log(`  ${o.dryRun ? '将删除' : '删除'} ${data}（配置/状态/日志）`)
      if (!o.dryRun) rmSync(data, { recursive: true, force: true })
    }
  } else if (existsSync(path.join(o.dshHome, 'living'))) {
    console.log(`  保留数据目录 ${path.join(o.dshHome, 'living')}（如需清除加 --purge-data）`)
  }
  if (existsSync(bak)) {
    console.log(`  保留备份 ${BACKUP}，确认无误后可手动删除`)
  }
  console.log(o.dryRun ? '[dry-run] 未改动任何文件。' : '卸载完成。请重启 DeepSeek Harness。')
}

const opts = parseArgs(process.argv.slice(2))
if (opts.uninstall) uninstall(opts)
else install(opts)
