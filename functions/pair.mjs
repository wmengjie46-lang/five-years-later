// 桌宠配对和设置。
// 现在的账号就是浏览器里的用户 ID，它本身就是凭证；配对码只是把它安全地带到桌宠上：
// 6 位数字，10 分钟有效，用一次就删，按 IP 限制尝试次数，防止被逐个试出来。
import { readJsonBody } from './http.mjs'
import { clientIp, reservePairCodes, reservePairTries } from './limits.mjs'
import { mergeSettings, readSettings } from './settings.mjs'

const MAX_BODY_BYTES = 4 * 1024
const CODE = /^\d{6}$/
export const PAIR_TTL_MS = 10 * 60 * 1000

function newCode() {
  const [value] = crypto.getRandomValues(new Uint32Array(1))
  return String(value % 1_000_000).padStart(6, '0')
}

export async function handleCreatePair({ request, supabase, config, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid || !isUserId(body.userId)) return json({ error: 'invalid_request' }, 400)

  const { data: user, error } = await supabase.from('app_user').select('id').eq('id', body.userId).maybeSingle()
  if (error) throw new Error('user_read_failed')
  if (!user) return json({ error: 'not_found' }, 404)

  const quota = await reservePairCodes(supabase, config, { userId: body.userId, ip: clientIp(request) })
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  // 同一时间只留最新的一个码。
  const { error: deleteError } = await supabase.from('pair_code').delete().eq('user_id', body.userId)
  if (deleteError) throw new Error('pair_write_failed')

  const expiresAt = new Date(Date.now() + PAIR_TTL_MS).toISOString()
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = newCode()
    const { error: insertError } = await supabase.from('pair_code').insert({ code, user_id: body.userId, expires_at: expiresAt })
    if (!insertError) return json({ success: true, data: { code, expiresAt } })
    // 和别人正在用的码撞了，换一个再试。
    if (insertError.code !== '23505') throw new Error('pair_write_failed')
  }
  throw new Error('pair_write_failed')
}

export async function handleRedeemPair({ request, supabase, config, json }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid || typeof body.code !== 'string' || !CODE.test(body.code)) return json({ error: 'invalid_request' }, 400)

  // 先扣尝试次数再查，猜错也算一次。
  const quota = await reservePairTries(supabase, config, { ip: clientIp(request) })
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  const { data: row, error } = await supabase.from('pair_code').select('code,user_id,expires_at').eq('code', body.code).maybeSingle()
  if (error) throw new Error('pair_read_failed')
  if (!row) return json({ error: 'invalid_code' }, 404)

  const { error: deleteError } = await supabase.from('pair_code').delete().eq('code', body.code)
  if (deleteError) throw new Error('pair_write_failed')
  if (Date.parse(row.expires_at) <= Date.now()) return json({ error: 'invalid_code' }, 404)

  return json({ success: true, data: { userId: row.user_id } })
}

export async function handleGetSettings({ supabase, json, userId }) {
  const { data: user, error } = await supabase.from('app_user').select('settings').eq('id', userId).maybeSingle()
  if (error) throw new Error('user_read_failed')
  if (!user) return json({ error: 'not_found' }, 404)
  return json({ success: true, data: readSettings(user.settings) })
}

export async function handleSaveSettings({ request, supabase, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid || !isUserId(body.userId)) return json({ error: 'invalid_request' }, 400)

  const { data: user, error } = await supabase.from('app_user').select('settings').eq('id', body.userId).maybeSingle()
  if (error) throw new Error('user_read_failed')
  if (!user) return json({ error: 'not_found' }, 404)

  const next = mergeSettings(readSettings(user.settings), body.settings)
  if (!next) return json({ error: 'invalid_request' }, 400)
  const { error: updateError } = await supabase.from('app_user').update({ settings: JSON.stringify(next) }).eq('id', body.userId)
  if (updateError) throw new Error('user_write_failed')
  return json({ success: true, data: next })
}
