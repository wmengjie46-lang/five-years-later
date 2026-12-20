import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { handleApp } from '../../functions/handler.mjs'
import { DEFAULT_SETTINGS, inQuietHours, readSettings } from '../../functions/settings.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

async function setup() {
  const supabase = await openLocalDb(tempDbPath())
  const env = envFrom()
  const call = (method, path, body, headers = {}) => handleApp({
    request: new Request(`http://local.test/api${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }),
    supabase,
    env,
  })
  const userId = randomUUID()
  assert.equal((await supabase.from('app_user').insert({ id: userId, goal_5y: '设计师' })).error, null)
  return { supabase, call, userId }
}

test('网页生成配对码，桌宠用它换到同一个用户；码只能用一次', async () => {
  const { call, userId } = await setup()
  const created = await call('POST', '/pair', { userId })
  assert.equal(created.status, 200)
  const { data } = await created.json()
  assert.match(data.code, /^\d{6}$/)
  assert.ok(Date.parse(data.expiresAt) > Date.now())

  const redeemed = await call('POST', '/pair/redeem', { code: data.code })
  assert.equal(redeemed.status, 200)
  assert.equal((await redeemed.json()).data.userId, userId)

  const again = await call('POST', '/pair/redeem', { code: data.code })
  assert.equal(again.status, 404)
  assert.equal((await again.json()).error, 'invalid_code')
})

test('过期的码不能用，并且会被删掉', async () => {
  const { supabase, call, userId } = await setup()
  await supabase.from('pair_code').insert({ code: '123456', user_id: userId, expires_at: new Date(Date.now() - 1000).toISOString() })
  const response = await call('POST', '/pair/redeem', { code: '123456' })
  assert.equal(response.status, 404)
  const { data } = await supabase.from('pair_code').select('code').eq('code', '123456')
  assert.deepEqual(data, [])
})

test('生成新码后旧码作废', async () => {
  const { call, userId } = await setup()
  const first = (await (await call('POST', '/pair', { userId })).json()).data.code
  const second = (await (await call('POST', '/pair', { userId })).json()).data.code
  if (first !== second) assert.equal((await call('POST', '/pair/redeem', { code: first })).status, 404)
  assert.equal((await call('POST', '/pair/redeem', { code: second })).status, 200)
})

test('没建档的用户不能生成配对码；格式不对的请求被拒绝', async () => {
  const { call } = await setup()
  assert.equal((await call('POST', '/pair', { userId: randomUUID() })).status, 404)
  assert.equal((await call('POST', '/pair', { userId: 'not-a-uuid' })).status, 400)
  for (const code of ['12345', '1234567', 'abcdef', 123456, undefined]) {
    assert.equal((await call('POST', '/pair/redeem', { code })).status, 400, String(code))
  }
})

test('同一个 IP 猜错太多次会被拦下，猜对的码也不再放行', async () => {
  const { call, userId } = await setup()
  const { code } = (await (await call('POST', '/pair', { userId })).json()).data
  const wrong = code === '000000' ? '000001' : '000000'
  const ip = { 'x-real-ip': '203.0.113.9' }
  for (let i = 0; i < 30; i++) assert.equal((await call('POST', '/pair/redeem', { code: wrong }, ip)).status, 404)
  assert.equal((await call('POST', '/pair/redeem', { code }, ip)).status, 429)
  // 换一个 IP 不受影响
  assert.equal((await call('POST', '/pair/redeem', { code }, { 'x-real-ip': '198.51.100.7' })).status, 200)
})

test('设置：没改过时是默认值；可以只改一部分；非法值整次拒绝', async () => {
  const { call, userId } = await setup()
  const read = async () => (await (await call('GET', `/settings/${userId}`)).json()).data
  assert.deepEqual(await read(), DEFAULT_SETTINGS)

  const saved = await call('POST', '/settings', { userId, settings: { remindLead: 10, chatter: false } })
  assert.equal(saved.status, 200)
  assert.deepEqual(await read(), { ...DEFAULT_SETTINGS, remindLead: 10, chatter: false })

  for (const settings of [{ remindLead: 7 }, { quietStart: '25:00' }, { petSize: 'huge' }, { maxReminders: 0 }, { unknown: 1 }, { chatter: false, remindLead: 'x' }, {}, null, []]) {
    assert.equal((await call('POST', '/settings', { userId, settings })).status, 400, JSON.stringify(settings))
  }
  assert.deepEqual(await read(), { ...DEFAULT_SETTINGS, remindLead: 10, chatter: false }, '被拒绝的修改一个字段都没写进去')

  assert.equal((await call('GET', `/settings/${randomUUID()}`)).status, 404)
  assert.equal((await call('POST', '/settings', { userId: randomUUID(), settings: { chatter: true } })).status, 404)
})

test('存坏了的设置读出来用默认值', () => {
  assert.deepEqual(readSettings('not json'), DEFAULT_SETTINGS)
  assert.deepEqual(readSettings(JSON.stringify({ remindLead: 99, petSize: 'small' })), { ...DEFAULT_SETTINGS, petSize: 'small' })
})

test('免打扰时段可以跨午夜', () => {
  const night = { quietStart: '23:00', quietEnd: '08:00' }
  assert.equal(inQuietHours('23:30', night), true)
  assert.equal(inQuietHours('07:59', night), true)
  assert.equal(inQuietHours('08:00', night), false)
  assert.equal(inQuietHours('14:00', night), false)
  const nap = { quietStart: '12:30', quietEnd: '13:30' }
  assert.equal(inQuietHours('13:00', nap), true)
  assert.equal(inQuietHours('14:00', nap), false)
})
