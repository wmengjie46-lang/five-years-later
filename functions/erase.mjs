import { readJsonBody } from './http.mjs'

// 删除我的全部数据（SPEC「隐私、安全与边界」、补充 v1.48）：设置页一键清空。
// 表结构里都写了 ON DELETE CASCADE，但线上的受限 DDL 不一定保留外键，所以这里按依赖顺序逐张删，
// 不靠级联。额度记录里带用户 ID 的那几条（u:<用户 ID>，各种前缀）也一起删；按 IP 哈希和全站的记录不含用户信息，不动。

// 直接带 user_id 的表，先删引用别人的，最后删 app_user
export const USER_TABLES = [
  'evidence',
  'task',
  'inbox_item',
  'course_block',
  'skill',
  'weekly_review',
  'avatar_image',
  'avatar',
  'pair_code',
]

// limits.mjs 里每种额度的前缀（'' 是建档等通用 AI 调用）
export const USAGE_PREFIXES = ['', 'chat:', 'img:', 'new:', 'pair:', 'redraw:']
export const usageBuckets = (userId) => USAGE_PREFIXES.map((prefix) => `${prefix}u:${userId}`)

async function idsOf(supabase, table, column, values) {
  if (values.length === 0) return []
  const { data, error } = await supabase.from(table).select('id').in(column, values)
  if (error) throw new Error(`read_${table}_failed`)
  return (data || []).map((row) => row.id)
}

async function removeWhere(supabase, table, column, values) {
  if (values.length === 0) return
  const { error } = await supabase.from(table).delete().in(column, values)
  if (error) throw new Error(`delete_${table}_failed`)
}

export async function eraseUser(supabase, userId) {
  // 时间块和行动日志不带 user_id，要顺着任务找
  const taskIds = await idsOf(supabase, 'task', 'user_id', [userId])
  const blockIds = await idsOf(supabase, 'time_block', 'task_id', taskIds)
  await removeWhere(supabase, 'action_log', 'time_block_id', blockIds)
  await removeWhere(supabase, 'time_block', 'id', blockIds)
  for (const table of USER_TABLES) await removeWhere(supabase, table, 'user_id', [userId])
  await removeWhere(supabase, 'app_user', 'id', [userId])
  await removeWhere(supabase, 'ai_usage', 'bucket', usageBuckets(userId))
}

// POST /erase { userId }：没有这个人也算删干净了（重复点不报错）
export async function handleErase({ request, supabase, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, 1000)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid || !isUserId(body?.userId)) return json({ error: 'invalid_request' }, 400)
  try {
    await eraseUser(supabase, body.userId)
  } catch (error) {
    console.error('erase failed', error instanceof Error ? error.message : error)
    return json({ error: 'erase_failed' }, 500)
  }
  return json({ success: true, data: { erased: true } })
}
