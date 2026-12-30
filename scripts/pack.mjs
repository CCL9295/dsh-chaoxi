#!/usr/bin/env node
/**
 * 把单包 dsh-chaoxi 用 npm pack 打成 tgz，输出到 dist/。
 * 用法: node scripts/pack.mjs
 */
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PKGS = ['dsh-chaoxi']
const DIST = path.join(ROOT, 'dist')
const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
const useNpmCli = existsSync(npmCli)

rmSync(DIST, { recursive: true, force: true })
mkdirSync(DIST, { recursive: true })

let failed = 0
for (const pkg of PKGS) {
  const cwd = path.join(ROOT, 'packages', pkg)
  if (!existsSync(path.join(cwd, 'package.json'))) {
    console.error(`跳过 ${pkg}：找不到 ${cwd}`)
    failed += 1
    continue
  }
  const args = ['pack', '--pack-destination', DIST, '--json']
  const res = useNpmCli
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd, encoding: 'utf8' })
    : spawnSync('npm', args, { cwd, encoding: 'utf8', shell: true })
  if (res.status !== 0) {
    console.error(`打包 ${pkg} 失败:\n${res.stderr || res.stdout || res.error || ''}`)
    failed += 1
    continue
  }
  let filename = ''
  try {
    const parsed = JSON.parse(res.stdout)
    filename = parsed?.[0]?.filename || ''
  } catch { /* 用 dist 列表兜底 */ }
  if (!filename || !existsSync(path.join(DIST, filename))) {
    filename = readdirSync(DIST).find((f) => f.startsWith(pkg) && f.endsWith('.tgz')) || ''
  }
  if (filename) {
    const size = statSync(path.join(DIST, filename)).size
    console.log(`  ${filename}  (${(size / 1024).toFixed(1)} KB)`)
  } else {
    console.error(`  ${pkg}: npm pack 未产出 tgz`)
    failed += 1
  }
}
if (failed) {
  console.error(`\n打包结束：${failed} 个包失败`)
  process.exit(1)
}
console.log(`\n打包完成 → ${DIST}`)
