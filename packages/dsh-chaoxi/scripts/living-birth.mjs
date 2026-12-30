#!/usr/bin/env node
/**
 * dsh-chaoxi · living_birth 冷启动 CLI
 * 用法：node scripts/living-birth.mjs <sessionId> [--force] [--text <人设文本文件>]
 * 规则：只在冷启动（该会话没跑过对话、没出生过）时生效——从 persona-studio 卡片（或 --text 文件）
 *       生成初始德行六轴 / 空性格证据 traits(0) / 中性情绪基线 / 出生记录；已有状态一律不覆盖（除非 --force）。
 * 约定：DSH_HOME 环境变量可改根目录（缺省 ~/.dsh）；persona 源 = ~/.dsh/persona-studio/config.json（只读）。
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'
import { livingHome, livingPaths, readStateOrNew, writeState } from '../shared/store.js'
import { applyBirth } from '../shared/birth.js'

const args = process.argv.slice(2)
const sessionId = args.find((a) => !a.startsWith('--'))
const force = args.includes('--force')
const ti = args.indexOf('--text')
const textFile = ti >= 0 ? args[ti + 1] : ''

function fail(msg, code = 1) { console.error(`[living-birth] ${msg}`); process.exit(code) }

async function main() {
  if (!sessionId) fail('用法：living-birth.mjs <sessionId> [--force] [--text <文件>]')
  const root = livingHome()
  const paths = livingPaths(root)
  let personaText = ''
  if (textFile) {
    try { personaText = await fsp.readFile(path.resolve(textFile), 'utf8') } catch (err) { fail(`读不到 --text 文件：${err.message}`) }
  } else {
    const ps = path.join(root, 'persona-studio', 'config.json')
    try { personaText = await fsp.readFile(ps, 'utf8') } catch { personaText = '' }
  }
  const st = await readStateOrNew(sessionId, paths)
  const r = applyBirth(st, { personaText, now: Date.now(), force })
  if (r.applied) await writeState(sessionId, r.state, paths)
  console.log(JSON.stringify({ sessionId, applied: r.applied, reason: r.reason, birth: r.birth || st.birth || null }, null, 2))
}

main().catch((err) => fail(String(err?.message || err)))