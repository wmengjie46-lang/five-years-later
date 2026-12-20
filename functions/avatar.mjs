import { readJsonBody } from './http.mjs'
import {
  AVATAR_STATES,
  STYLE_DESC,
  generateImage,
  imageBytes,
  parsePhoto,
  photoPrompt,
  statePrompt,
  textPrompt,
  toDataUrl,
} from './image.mjs'
import { clientIp, reserveImageCalls, reserveNewUsers, reserveRedraws } from './limits.mjs'
import { MAX_AVATAR_DESCRIPTION_LENGTH, PRESET_AVATARS } from './options.mjs'
import { CRISIS_RESOURCES, hasCrisisSignal } from './safety.mjs'

const MAX_PHOTO_BYTES = 3 * 1024 * 1024
// base64 会把体积放大约 4/3，再留出其他字段的余量。
const MAX_AVATAR_BODY_BYTES = 4 * 1024 * 1024 + 16 * 1024
const PRESET_PREFIX = 'preset:'
const STORED_BASE = 'stored:base'
const ALL_STATES = ['base', ...AVATAR_STATES]

export async function avatarSummary(supabase, userId) {
  const { data: avatar, error } = await supabase.from('avatar').select('base_image_url,created_at').eq('user_id', userId).maybeSingle()
  if (error) throw new Error('avatar_read_failed')
  if (!avatar) return null

  const url = avatar.base_image_url
  const presetId = url.startsWith(PRESET_PREFIX) ? url.slice(PRESET_PREFIX.length) : null
  // 只查状态列，不把图片内容读出来。
  const { data: rows, error: rowsError } = await supabase.from('avatar_image').select('state,status').eq('user_id', userId)
  if (rowsError) throw new Error('avatar_read_failed')

  const statusOf = new Map((rows || []).map((row) => [row.state, row.status]))
  const states = Object.fromEntries(AVATAR_STATES.map((state) => [state, statusOf.get(state) ?? 'waiting']))
  return {
    presetId,
    // 图片地址带上它：重画后地址变了，浏览器不会继续显示缓存里的旧图（SPEC 补充 v1.20）
    version: String(avatar.created_at ?? ''),
    states,
    total: AVATAR_STATES.length,
    // 预设形象不生成状态图，界面用基础形象加表情角标。
    remaining: presetId ? 0 : AVATAR_STATES.filter((state) => !statusOf.has(state)).length,
  }
}

function validateCreate(body) {
  const { mode, photoConsent, description, presetId } = body
  if (mode === 'preset') {
    return PRESET_AVATARS.some((preset) => preset.id === presetId) ? { mode, presetId } : null
  }
  if (mode === 'text') {
    const text = typeof description === 'string' ? description.trim() : ''
    return text && text.length <= MAX_AVATAR_DESCRIPTION_LENGTH ? { mode, description: text } : null
  }
  if (mode === 'photo') {
    if (photoConsent !== true) return null
    const photo = parsePhoto(body.photo, MAX_PHOTO_BYTES)
    // 可以附一段穿搭描述（可选），长度限制和文字描述一样。
    const outfit = typeof description === 'string' ? description.trim() : ''
    if (description !== undefined && description !== null && typeof description !== 'string') return null
    if (outfit.length > MAX_AVATAR_DESCRIPTION_LENGTH) return null
    return photo ? { mode, photo, outfit } : null
  }
  return null
}

// 重画形象（SPEC 补充 v1.20）：新形象生成成功后才删旧的，失败时旧形象保持不变。
async function removeAvatar(supabase, userId) {
  const { error: imagesError } = await supabase.from('avatar_image').delete().eq('user_id', userId)
  if (imagesError) throw new Error('avatar_write_failed')
  const { error } = await supabase.from('avatar').delete().eq('user_id', userId)
  if (error) throw new Error('avatar_write_failed')
}

async function saveGenerated(supabase, userId, image) {
  const { error } = await supabase.from('avatar').insert({ user_id: userId, base_image_url: STORED_BASE, style_desc: STYLE_DESC })
  if (error) {
    // 并发的重复提交：另一个请求已经生成好了。
    if (error.code === '23505') return
    throw new Error('avatar_write_failed')
  }
  const { error: imageError } = await supabase.from('avatar_image').insert({
    user_id: userId,
    state: 'base',
    status: 'ready',
    mime: image.mime,
    data: image.base64,
  })
  if (imageError) {
    await supabase.from('avatar').delete().eq('user_id', userId)
    throw new Error('avatar_write_failed')
  }
}

// 原始照片只存在于这次请求的变量里，发给生成接口后随请求结束而丢弃，不写入数据库、文件或日志。
export async function handleCreateAvatar({ request, supabase, config, fetchImpl, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_AVATAR_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)

  if (hasCrisisSignal(body.description)) {
    return json({ success: true, crisis: true, data: { resources: CRISIS_RESOURCES } })
  }

  const { userId } = body
  const input = validateCreate(body)
  if (!isUserId(userId) || !input) return json({ error: 'invalid_request' }, 400)

  const { data: user, error: userError } = await supabase.from('app_user').select('id').eq('id', userId).maybeSingle()
  if (userError) throw new Error('user_read_failed')
  if (!user) {
    // 建档改版后先生成形象、再答问题（SPEC 补充 v1.14）：先建一行空档案挂形象，答完问题再补内容。
    const quota = await reserveNewUsers(supabase, config, { userId, ip: clientIp(request) })
    if (!quota.allowed) return json({ error: 'rate_limited' }, 429)
    const { error: insertError } = await supabase.from('app_user').insert({ id: userId })
    if (insertError && insertError.code !== '23505') throw new Error('user_write_failed')
  }

  // 已有形象时默认直接返回（重复提交不重复花钱）；明确要求重画（replace: true）才重新生成。
  const existing = await avatarSummary(supabase, userId)
  const replace = body.replace === true && Boolean(existing)
  if (existing && !replace) return json({ success: true, generated: true, avatar: existing })
  if (replace) {
    const redraw = await reserveRedraws(supabase, config, { userId, ip: clientIp(request) })
    if (!redraw.allowed) return json({ error: 'rate_limited' }, 429)
  }

  if (input.mode === 'preset') {
    if (replace) await removeAvatar(supabase, userId)
    const { error } = await supabase.from('avatar').insert({
      user_id: userId,
      base_image_url: `${PRESET_PREFIX}${input.presetId}`,
      style_desc: STYLE_DESC,
    })
    if (error && error.code !== '23505') throw new Error('avatar_write_failed')
    return json({ success: true, generated: true, avatar: await avatarSummary(supabase, userId) })
  }

  if (!config.image.configured) return json({ success: true, generated: false, reason: 'unavailable' })

  const quota = await reserveImageCalls(supabase, config, { userId, ip: clientIp(request) }, 1)
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  const { image, error } = await generateImage(config, {
    prompt: input.mode === 'photo' ? photoPrompt(input.outfit) : textPrompt(input.description),
    reference: input.photo,
    fetchImpl,
  })
  // 生成失败不留下半成品；界面让用户重试或选预设形象。被审核拦下时提示换一张照片或换个说法。
  if (!image) return json({ success: true, generated: false, reason: error === 'rejected' ? 'rejected' : 'unavailable' })

  if (replace) await removeAvatar(supabase, userId)
  await saveGenerated(supabase, userId, image)
  return json({ success: true, generated: true, avatar: await avatarSummary(supabase, userId) })
}

// 每次请求生成一张状态图，由页面逐张调用。这样不依赖函数返回后的后台任务，中断后也能接着做。
export async function handleNextState({ request, supabase, config, fetchImpl, json, userId }) {
  const summary = await avatarSummary(supabase, userId)
  if (!summary) return json({ error: 'not_found' }, 404)

  // 成长阶段图要画出五年目标，还没选目标时先只画表情图，阶段图等建档后再画。
  const { data: user, error: userError } = await supabase.from('app_user').select('goal_5y').eq('id', userId).maybeSingle()
  if (userError) throw new Error('user_read_failed')
  const state = AVATAR_STATES.find((name) => summary.states[name] === 'waiting' && (user?.goal_5y || !name.startsWith('stage')))
  // 接口暂时没配置时不认领，否则这张图会被永久记为失败。
  if (summary.presetId || !state || !config.image.configured) return json({ success: true, avatar: summary })

  const quota = await reserveImageCalls(supabase, config, { userId, ip: clientIp(request) }, 1)
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  // 主键保证同一张图只有一个请求能认领，其他请求不会重复调用付费接口。
  const { error: claimError } = await supabase.from('avatar_image').insert({ user_id: userId, state, status: 'pending' })
  if (claimError) {
    if (claimError.code === '23505') return json({ success: true, avatar: await avatarSummary(supabase, userId) })
    throw new Error('avatar_write_failed')
  }

  const { data: base, error: baseError } = await supabase
    .from('avatar_image').select('mime,data').eq('user_id', userId).eq('state', 'base').eq('status', 'ready').maybeSingle()
  if (baseError) throw new Error('avatar_read_failed')
  const { image } = base
    ? await generateImage(config, {
        prompt: statePrompt(state, user?.goal_5y),
        reference: toDataUrl({ mime: base.mime, base64: base.data }),
        purpose: 'state',
        fetchImpl,
      })
    : {}

  // 状态图只生成一次：失败后不再重试，界面继续用基础形象加角标。
  const { error: updateError } = await supabase
    .from('avatar_image')
    .update(image ? { status: 'ready', mime: image.mime, data: image.base64 } : { status: 'failed' })
    .eq('user_id', userId)
    .eq('state', state)
  if (updateError) throw new Error('avatar_write_failed')

  return json({ success: true, avatar: await avatarSummary(supabase, userId) })
}

export async function handleAvatarImage({ supabase, json, cors, userId, state }) {
  if (!ALL_STATES.includes(state)) return json({ error: 'not_found' }, 404)
  const { data: row, error } = await supabase
    .from('avatar_image').select('mime,data').eq('user_id', userId).eq('state', state).eq('status', 'ready').maybeSingle()
  if (error) throw new Error('avatar_read_failed')
  if (!row) return json({ error: 'not_found' }, 404)
  return new Response(imageBytes(row.data), {
    headers: {
      'content-type': row.mime,
      'cache-control': 'private, max-age=86400',
      'x-content-type-options': 'nosniff',
      ...cors,
    },
  })
}
