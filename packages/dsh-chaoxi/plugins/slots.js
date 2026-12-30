/**
 * dsh-chaoxi · 槽位注册表（骨架的一部分，不含任何具体实现）
 * 槽位 = 一种能力；提供者 = 填充该槽的插件。单源槽取第一个「已启用插件」的提供者，多源槽可并存。
 * 没有「内置 / 自定义 / 关闭」三选一：只想关掉某能力，直接停用对应插件。
 */

const SLOT_NAME_RE = /^[a-z][a-z0-9_-]{0,31}$/i

const DEFAULT_SLOT_META = Object.freeze({
  affect: { multi: false, label: '情绪' },
  body: { multi: false, label: '生理' },
  physiology: { multi: false, label: '生理' },
  hormones: { multi: false, label: '激素' },
  memory: { multi: true, label: '记忆' },
  recall: { multi: false, label: '记忆（旧名）' },
  proactive: { multi: false, label: '主动' },
  traits: { multi: false, label: '性格证据' },
  relationship: { multi: false, label: '关系' },
  empathy: { multi: false, label: '共情' },
  self: { multi: false, label: '自我' },
  thinking: { multi: false, label: '思考链' },
  guard: { multi: false, label: '工作守卫' },
  continuity: { multi: false, label: '延续' },
  channel: { multi: true, label: '频道' },
  activity: { multi: true, label: '活动' },
  inject: { multi: true, label: '注入段' },
})

export function createSlotRegistry() {
  /** slot -> { name, multi, label, providers: Map<id, provider> } */
  const slots = new Map()

  function define(name, meta = {}) {
    if (typeof name !== 'string' || !SLOT_NAME_RE.test(name)) throw new Error(`living: bad slot name ${String(name)}`)
    if (!slots.has(name)) {
      const d = DEFAULT_SLOT_META[name] || {}
      slots.set(name, {
        name,
        multi: meta.multi === true || d.multi === true,
        label: typeof meta.label === 'string' ? meta.label : (d.label || name),
        providers: new Map(),
      })
    }
    return slots.get(name)
  }

  return {
    define,
    /** 往槽里放一个提供者；provider.id 必填。返回注销函数。 */
    provide(slot, provider) {
      if (!provider || typeof provider !== 'object') throw new Error('living: provider must be an object')
      const id = String(provider.id || '')
      if (!id) throw new Error('living: provider.id is required')
      const s = define(slot)
      s.providers.set(id, provider)
      return () => { if (s.providers.get(id) === provider) s.providers.delete(id) }
    },
    /** get(name) → 该槽第一个提供者；get(name, id) → 指定提供者。 */
    get(slot, id) {
      const s = slots.get(slot)
      if (!s) return null
      if (id === undefined) return s.providers.values().next().value || null
      return s.providers.get(id) || null
    },
    /** 该槽的全部提供者对象（按注册顺序）。 */
    providers(slot) {
      return [...(slots.get(slot)?.providers.values() ?? [])]
    },
    list(slot) {
      return [...(slots.get(slot)?.providers.keys() ?? [])]
    },
    names() {
      return [...slots.keys()]
    },
    meta(slot) {
      const s = slots.get(slot)
      return s ? { name: s.name, multi: s.multi, label: s.label } : null
    },
    /** 给设置面板用：每个槽的元信息 + 现有提供者 id。 */
    describe() {
      return [...slots.values()].map((s) => ({
        slot: s.name,
        label: s.label,
        multi: s.multi,
        providers: [...s.providers.keys()],
      }))
    },
    clear() { slots.clear() },
  }
}
