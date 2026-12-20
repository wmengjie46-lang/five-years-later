// 网页在不在（SPEC 补充 v1.45）：用户在网页上时，桌宠不用出来；离开网页（切走、关掉）后，
// 如果设置里选了“离开网站时，大J到桌面上”，桌宠再出来。
// 网页在前台时每 30 秒报一次“在”，切走或关掉时马上报“不在”；超过 PRESENCE_TTL_MS 没报也算不在（比如浏览器崩了）。
import { readJsonBody } from './http.mjs'
import { readSettings } from './settings.mjs'

const MAX_BODY_BYTES = 1024
export const PRESENCE_BEAT_MS = 30_000
export const PRESENCE_TTL_MS = 75_000

// 网页现在算不算“在”
export function webIsHere(seenAt, now = Date.now()) {
  const at = typeof seenAt === 'string' ? Date.parse(seenAt) : NaN
  return Number.isFinite(at) && now - at < PRESENCE_TTL_MS && at - now < PRESENCE_TTL_MS
}

// 桌宠该不该出来：网页在就不出来；不在时看设置
export function deskShouldShow({ here, deskOnLeave }) {
  return !here && deskOnLeave
}

export async function handleSavePresence({ request, supabase, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid || !isUserId(body.userId) || typeof body.here !== 'boolean') return json({ error: 'invalid_request' }, 400)
  const { error } = await supabase.from('app_user').update({ web_seen_at: body.here ? new Date().toISOString() : null }).eq('id', body.userId)
  if (error) throw new Error('user_write_failed')
  return json({ success: true })
}

export async function handleGetPresence({ supabase, json, userId }) {
  const { data: user, error } = await supabase.from('app_user').select('settings,web_seen_at').eq('id', userId).maybeSingle()
  if (error) throw new Error('user_read_failed')
  if (!user) return json({ error: 'not_found' }, 404)
  const here = webIsHere(user.web_seen_at)
  const { deskOnLeave } = readSettings(user.settings)
  return json({ success: true, data: { here, deskOnLeave, show: deskShouldShow({ here, deskOnLeave }) } })
}
