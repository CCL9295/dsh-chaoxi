/**
 * dsh-chaoxi · imagine 想象（纯函数，零模型）
 * 她自己瞎想的小事：与回忆严格隔离（永不进 recall 的 claims/episodes），2 小时冷却、6 小时淡出。
 */

const HOUR = 3600000

function iso(now) { return new Date(typeof now === 'number' ? now : Date.now()).toISOString() }
function clip(s, n) { const a = [...String(s ?? '')]; return a.length <= n ? a.join('') : a.slice(0, n).join('') }

export function ensureImagination(raw) {
  const i = raw && typeof raw === 'object' ? raw : {}
  return { pool: Array.isArray(i.pool) ? i.pool.filter((x) => x && typeof x === 'object').slice(-10) : [], lastAt: Number.isFinite(Number(i.lastAt)) ? Number(i.lastAt) : 0 }
}

/** 淡出：超过 6 小时的想象自动消失。 */
export function fadeImagination(raw, now = Date.now()) {
  const im = ensureImagination(raw)
  const nowMs = typeof now === 'number' ? now : Date.parse(now)
  im.pool = im.pool.filter((x) => !x.expiresAt || nowMs < x.expiresAt)
  return im
}

/**
 * 记一条想象：受冷却（默认 2 小时）约束；ttl 默认 6 小时。
 * @returns {{imagination:object, ok:boolean, reason:string}}
 */
export function addImagination(raw, text, now = Date.now(), opts = {}) {
  const im = fadeImagination(raw, now)
  const nowMs = typeof now === 'number' ? now : Date.parse(now)
  const body = clip(String(text || '').trim(), 60)
  if (!body) return { imagination: im, ok: false, reason: 'empty' }
  const cooldown = Number(opts.cooldownMs ?? 2 * HOUR)
  if (im.lastAt && nowMs - im.lastAt < cooldown) return { imagination: im, ok: false, reason: '冷却中' }
  const ttl = Number(opts.ttlMs ?? 6 * HOUR)
  im.pool = [...im.pool, { id: `im_${nowMs.toString(36)}`, text: body, at: iso(now), expiresAt: nowMs + ttl }].slice(-10)
  im.lastAt = nowMs
  return { imagination: im, ok: true, reason: 'ok' }
}