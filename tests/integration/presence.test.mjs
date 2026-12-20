import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { handleApp } from '../../functions/handler.mjs'
import { PRESENCE_TTL_MS, deskShouldShow, webIsHere } from '../../functions/presence.mjs'
import { DEFAULT_SETTINGS, mergeSettings, readSettings } from '../../functions/settings.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

async function setup() {
  const supabase = await openLocalDb(tempDbPath())
  const env = envFrom()
  const call = (method, path, body) => handleApp({
    request: new Request(`http://local.test/api${path}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }),
    supabase,
    env,
  })
  const userId = randomUUID()
  assert.equal((await supabase.from('app_user').insert({ id: userId, goal_5y: '设计师' })).error, null)
  return { supabase, call, userId }
}

const read = async (call, userId) => (await (await call('GET', `/presence/${userId}`)).json()).data

test('网页在不在：报过“在”的 75 秒内算在，太久没报或报了“不在”就不在', () => {
  const now = Date.parse('2026-11-20T10:00:00Z')
  assert.equal(webIsHere(new Date(now - 10_000).toISOString(), now), true)
  assert.equal(webIsHere(new Date(now - PRESENCE_TTL_MS - 1).toISOString(), now), false)
  assert.equal(webIsHere(null, now), false)
  assert.equal(webIsHere('坏的时间', now), false)
  assert.equal(deskShouldShow({ here: true, deskOnLeave: true }), false)
  assert.equal(deskShouldShow({ here: false, deskOnLeave: true }), true)
  assert.equal(deskShouldShow({ here: false, deskOnLeave: false }), false)
})

test('设置：离开网站时大J到桌面，默认开，只认布尔值', () => {
  assert.equal(DEFAULT_SETTINGS.deskOnLeave, true)
  assert.equal(readSettings(JSON.stringify({ deskOnLeave: false })).deskOnLeave, false)
  assert.equal(readSettings(JSON.stringify({ deskOnLeave: 'no' })).deskOnLeave, true)
  assert.equal(mergeSettings(DEFAULT_SETTINGS, { deskOnLeave: 1 }), null)
})

test('网页报在 → 桌宠藏起来；网页报不在 → 桌宠出来；关掉开关 → 不出来', async () => {
  const { call, userId } = await setup()
  assert.deepEqual(await read(call, userId), { here: false, deskOnLeave: true, show: true })

  assert.equal((await call('POST', '/presence', { userId, here: true })).status, 200)
  assert.deepEqual(await read(call, userId), { here: true, deskOnLeave: true, show: false })

  assert.equal((await call('POST', '/presence', { userId, here: false })).status, 200)
  assert.equal((await read(call, userId)).show, true)

  assert.equal((await call('POST', '/settings', { userId, settings: { deskOnLeave: false } })).status, 200)
  assert.deepEqual(await read(call, userId), { here: false, deskOnLeave: false, show: false })
})

test('格式不对的请求被拒绝；没有这个用户读不到', async () => {
  const { call, userId } = await setup()
  assert.equal((await call('POST', '/presence', { userId: 'x', here: true })).status, 400)
  assert.equal((await call('POST', '/presence', { userId, here: 'yes' })).status, 400)
  assert.equal((await call('GET', '/presence/not-a-uuid')).status, 400)
  assert.equal((await call('GET', `/presence/${randomUUID()}`)).status, 404)
})
