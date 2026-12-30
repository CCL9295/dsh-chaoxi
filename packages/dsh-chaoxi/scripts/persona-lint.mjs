#!/usr/bin/env node
/**
 * dsh-chaoxi · 人设体检（只报告，不改文件）
 * 用法：
 *   node scripts/persona-lint.mjs                       # 默认检查 ~/.dsh/living/persona.json（full 优先）
 *   node scripts/persona-lint.mjs <file>                # 检查任意文本或 JSON（{full, summary}）文件
 *   node scripts/persona-lint.mjs <file> --json         # 机器可读输出
 * 规则来自 shared/invariants.js 的 lintPersona：空文本 / 过长（>12000 字）/ 缺核心节（姓名·年龄·口吻）/
 * 疑似手机号·身份证号·银行卡号·住址 / 疑似未成年设定。退出码：0 通过，1 有警告，2 读不到文件。
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { lintPersona } from '../shared/invariants.js'
import { livingPaths } from '../shared/store.js'

function arg(name, fallback = null) {
  const i = process.argv.indexOf(name)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
const asJson = process.argv.includes('--json')
const fileArg = process.argv.slice(2).find((a) => !a.startsWith('--') && a !== arg('--out') && a !== arg('--persona'))
const file = path.resolve(fileArg || livingPaths().personaFile)

async function main() {
  let raw
  try { raw = await readFile(file, 'utf8') } catch (err) {
    if (asJson) console.log(JSON.stringify({ ok: false, file, error: `读不到文件：${err.message}` }))
    else console.error(`[persona-lint] 读不到文件：${file}\n（先准备人设文件，或用参数指定路径）`)
    process.exit(2)
  }
  let text = raw
  if (file.toLowerCase().endsWith('.json')) {
    try {
      const j = JSON.parse(raw.replace(/^\uFEFF/, ''))
      if (j && typeof j === 'object') text = typeof j.full === 'string' && j.full.trim() ? j.full : (typeof j.summary === 'string' ? j.summary : '')
    } catch { /* 不是 JSON 就按纯文本 */ }
  }
  const res = lintPersona(text)
  if (asJson) { console.log(JSON.stringify({ file, chars: text.length, ...res }, null, 2)); process.exit(res.ok ? 0 : 1) }
  console.log(`人设体检：${file}`)
  console.log(`  字数 ${res.stats.chars} · 行数 ${res.stats.lines} · 分节 ${res.stats.sections}`)
  if (res.ok) console.log('  ✓ 通过：未发现问题')
  else {
    console.log(`  ！ ${res.warnings.length} 条提醒（只提醒，不会改动文件）：`)
    for (const w of res.warnings) console.log(`    - ${w}`)
  }
  process.exit(res.ok ? 0 : 1)
}
main()