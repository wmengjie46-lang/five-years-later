async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// 优先用平台写入的地址；x-forwarded-for 取最后一段，因为前面几段可以被客户端伪造。
export function clientIp(request) {
  const realIp = request.headers.get('x-real-ip')
  if (realIp) return realIp.trim()
  const forwarded = request.headers.get('x-forwarded-for')
  return forwarded ? forwarded.split(',').pop().trim() : null
}

// 调用之前先预占 calls 次额度。userId 由客户端提供，可以更换，所以同时限制 IP 和全站总量。
// 这是“先读后写”，并发时可能略微超出上限；它的作用是防刷，不是精确计费。
async function reserve(supabase, { prefix, salt, limits: max }, { userId, ip }, calls) {
  const day = new Date().toISOString().slice(0, 10)
  const limits = [
    { bucket: `${prefix}global`, max: max.global },
    { bucket: `${prefix}u:${userId}`, max: max.perUser },
  ]
  if (ip) {
    // 盐来自服务端密钥和日期，不存原始 IP，跨天也无法关联。
    const hash = await sha256Hex(`${salt}:${day}:${ip}`)
    limits.push({ bucket: `${prefix}ip:${hash}`, max: max.perIp })
  }

  const { data, error } = await supabase
    .from('ai_usage')
    .select('bucket,calls')
    .eq('day', day)
    .in('bucket', limits.map((l) => l.bucket))
  if (error) throw new Error('usage_read_failed')

  const used = new Map((data || []).map((row) => [row.bucket, row.calls]))
  if (limits.some((l) => (used.get(l.bucket) || 0) + calls > l.max)) {
    return { allowed: false }
  }

  const rows = limits.map((l) => ({ bucket: l.bucket, day, calls: (used.get(l.bucket) || 0) + calls }))
  const { error: writeError } = await supabase.from('ai_usage').upsert(rows, { onConflict: 'bucket,day' })
  if (writeError) throw new Error('usage_write_failed')
  return { allowed: true }
}

export const reserveAiCalls = (supabase, config, who, calls) =>
  reserve(supabase, { prefix: '', salt: config.ai.apiKey, limits: config.limits }, who, calls)

// 配对码：生成和尝试分开限额。尝试按 IP 限得很紧，6 位码才不会被逐个试出来。
const PAIR_CODE_LIMITS = { perUser: 20, perIp: 50, global: 2000 }
const PAIR_TRY_LIMITS = { perUser: 5000, perIp: 30, global: 5000 }

export const reservePairCodes = (supabase, config, who) =>
  reserve(supabase, { prefix: 'pair:', salt: config.ai.apiKey, limits: PAIR_CODE_LIMITS }, who, 1)

// 建档前先生成形象时会先建一行空档案：按 IP 和全站限量，防止被刷出大量空档案。
const NEW_USER_LIMITS = { perUser: 5, perIp: 30, global: 3000 }
export const reserveNewUsers = (supabase, config, who) =>
  reserve(supabase, { prefix: 'new:', salt: config.ai.apiKey, limits: NEW_USER_LIMITS }, who, 1)

// 输入配对码时还不知道是谁，“每人”这一档按全站算。
export const reservePairTries = (supabase, config, { ip }) =>
  reserve(supabase, { prefix: 'pairtry:', salt: config.ai.apiKey, limits: PAIR_TRY_LIMITS }, { userId: 'any', ip }, 1)

// 图片比文字贵得多，额度单独计算。
export const reserveImageCalls = (supabase, config, who, calls) =>
  reserve(supabase, { prefix: 'img:', salt: config.image.apiKey, limits: config.image.limits }, who, calls)

// 和分身聊天（SPEC 补充 v1.18）：一句一次调用，比建档频繁得多，单独计额度，不挤占建档和测试的额度。
const CHAT_LIMITS = { perUser: 80, perIp: 200, global: 3000 }
export const reserveChatCalls = (supabase, config, who) =>
  reserve(supabase, { prefix: 'chat:', salt: config.ai.apiKey, limits: CHAT_LIMITS }, who, 1)

// 重画形象（SPEC 补充 v1.20）：每次重画会再花 1 张基础图 + 最多 6 张状态图，所以单独限次数。
const REDRAW_LIMITS = { perUser: 3, perIp: 10, global: 500 }
export const reserveRedraws = (supabase, config, who) =>
  reserve(supabase, { prefix: 'redraw:', salt: config.image.apiKey || config.ai.apiKey, limits: REDRAW_LIMITS }, who, 1)
