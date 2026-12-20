import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { usageBuckets } from '../../functions/erase.mjs'
import { handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

// 删除我的全部数据（SPEC「隐私、安全与边界」、补充 v1.48）
async function seed(supabase, userId) {
  const ok = async (table, row) => assert.equal((await supabase.from(table).insert(row)).error, null, table)
  await ok('app_user', { id: userId, goal_5y: '设计师', first_letter: '写给现在的你', settings: '{}' })
  await ok('skill', { id: `s-${userId}`, user_id: userId, name: '表达' })
  await ok('task', { id: `t-${userId}`, user_id: userId, title: '交报告', type: 'group', est_minutes: 30, skill_id: `s-${userId}` })
  await ok('time_block', { id: `b-${userId}`, task_id: `t-${userId}`, block_date: '2026-11-27', start_time: '10:00', end_time: '10:30' })
  await ok('action_log', { id: `l-${userId}`, time_block_id: `b-${userId}`, pushed_at: '2026-11-27T10:00:00Z', slot: 'morning', type: 'group', size_minutes: 30 })
  await ok('evidence', { id: `e-${userId}`, user_id: userId, task_id: `t-${userId}`, skill_id: `s-${userId}`, summary: '完成报告' })
  await ok('course_block', { id: `c-${userId}`, user_id: userId, weekday: 1, start_time: '08:00', end_time: '09:40', title: '设计方法论', source: 'manual' })
  await ok('pair_code', { code: userId.slice(0, 6), user_id: userId, expires_at: new Date(Date.now() + 60_000).toISOString() })
  for (const bucket of usageBuckets(userId)) await ok('ai_usage', { bucket, day: '2026-11-27', calls: 3 })
}

const count = async (supabase, table, column, value) => (await supabase.from(table).select('*').eq(column, value)).data.length

test('删除我的全部数据：这个人的档案、能力、任务、时间块、日志、证据、课表、配对码和额度记录都删掉，别人的不动', async () => {
  const supabase = await openLocalDb(tempDbPath())
  const call = (body) => handleApp({ request: new Request('http://local.test/api/erase', { method: 'POST', body: JSON.stringify(body) }), supabase, env: envFrom() })
  const me = randomUUID()
  const other = randomUUID()
  await seed(supabase, me)
  await seed(supabase, other)
  assert.equal((await supabase.from('ai_usage').insert({ bucket: 'global', day: '2026-11-27', calls: 9 })).error, null)

  const response = await call({ userId: me })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).data, { erased: true })

  for (const [table, column, value] of [
    ['app_user', 'id', me], ['skill', 'user_id', me], ['task', 'user_id', me], ['time_block', 'id', `b-${me}`],
    ['action_log', 'id', `l-${me}`], ['evidence', 'user_id', me], ['course_block', 'user_id', me], ['pair_code', 'user_id', me],
  ]) assert.equal(await count(supabase, table, column, value), 0, `${table} 还留着`)
  for (const bucket of usageBuckets(me)) assert.equal(await count(supabase, 'ai_usage', 'bucket', bucket), 0, bucket)

  // 别人的数据和全站计数不动
  assert.equal(await count(supabase, 'app_user', 'id', other), 1)
  assert.equal(await count(supabase, 'action_log', 'id', `l-${other}`), 1)
  assert.equal(await count(supabase, 'ai_usage', 'bucket', `chat:u:${other}`), 1)
  assert.equal(await count(supabase, 'ai_usage', 'bucket', 'global'), 1)

  // 再点一次、删一个从没建过档的 ID：都算删干净了
  assert.equal((await call({ userId: me })).status, 200)
  assert.equal((await call({ userId: randomUUID() })).status, 200)
  // 不是合法 ID：拒绝
  assert.equal((await call({ userId: 'not-a-uuid' })).status, 400)
  assert.equal((await call({})).status, 400)
})
