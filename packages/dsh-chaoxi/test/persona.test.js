/**
 * dsh-chaoxi · 纯函数单测（node --test）
 * 覆盖：分节（含续行归属）、分类、日常 vs 角色扮演 渲染、触发词命中。
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { splitSections, classifySection, renderPersona, matchDetailHits } from '../shared/sections.js'
import { classifySection as c2 } from '../shared/sections.js'

const SAMPLE = [
  '姓名：绯月·绫',
  '年龄：22岁',
  '种族：人类',
  '外貌：身高150cm，体重41kg，约5.5头身。',
  '身材特征：150cm娇小玲珑。',
  '衣着：',
  '•  外衣层次：偏爱洛丽塔、JK制服。',
  '•  内裤层次：粉嫩系的棉质三角裤。',
  '背景：出身旧城区的古董世家。',
].join('\n')

test('分节：顶格「字段：」成节，带缩进的 • 续行归上一节', () => {
  const r = splitSections(SAMPLE)
  assert.equal(r.degraded, false)
  const titles = r.sections.map((s) => s.title)
  assert.deepEqual(titles, ['姓名', '年龄', '种族', '外貌', '身材特征', '衣着', '背景'])
  const clothing = r.sections.find((s) => s.title === '衣着')
  assert.ok(clothing.body.includes('外衣层次'))
  assert.ok(clothing.body.includes('内裤层次'))
})

test('分节：切不出来时整体降级为单节全文', () => {
  const r = splitSections('就是一段没有任何字段名的普通文本，没有冒号也没有分段。')
  assert.equal(r.sections.length, 1)
  assert.equal(r.degraded, true)
})

test('分类：core / detail / lore / intimacy', () => {
  assert.equal(classifySection('姓名'), 'core')
  assert.equal(classifySection('外貌'), 'detail')
  assert.equal(classifySection('背景'), 'lore')
  assert.equal(classifySection('性方面补充'), 'intimacy')
  assert.equal(c2('说话方式'), 'core')
})

test('触发词：腿 / 穿 / 无关键词', () => {
  assert.ok(matchDetailHits('你腿多长呀').includes('身材特征'))
  assert.ok(matchDetailHits('表姐今天穿什么').includes('衣着'))
  assert.deepEqual(matchDetailHits('今天天气不错'), [])
})

test('渲染：日常只进 core，命中才带细节；角色扮演全量', () => {
  const r = splitSections(SAMPLE)
  const secs = r.sections.map((s) => ({ ...s, class: classifySection(s.title) }))
  const daily = renderPersona({ mode: 'daily', sections: secs, userText: '' })
  assert.ok(daily.text.includes('绯月·绫'))
  assert.ok(!daily.text.includes('洛丽塔'))
  const hit = renderPersona({ mode: 'daily', sections: secs, userText: '你腿多长' })
  assert.ok(hit.text.includes('150cm娇小玲珑'))
  assert.ok(hit.chars > daily.chars)
  const rp = renderPersona({ mode: 'roleplay', sections: secs })
  assert.ok(rp.text.includes('洛丽塔'))
  assert.equal(rp.included.length, secs.length)
})

test('渲染：markers 开关加边界标签', () => {
  const r = splitSections(SAMPLE)
  const secs = r.sections.map((s) => ({ ...s, class: classifySection(s.title) }))
  const withMark = renderPersona({ mode: 'daily', sections: secs, markers: true })
  assert.ok(withMark.text.includes('<living:persona mode="daily">'))
})

