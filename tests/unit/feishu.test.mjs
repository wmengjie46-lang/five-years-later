import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleFeishuCourses, localParts, resetFeishuCache, toCourses } from '../../functions/feishu.mjs'

// 飞书「课表」日历当课表（SPEC 补充 v1.31）
const OWNER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const ENV = { FEISHU_APP_ID: 'cli_test', FEISHU_APP_SECRET: 'secret', FEISHU_OWNER_USER_ID: OWNER }
const ts = (iso) => String(Date.parse(iso) / 1000)
const EVENTS = [
  { event_id: 'e1', summary: '设计数据分析基础', location: { name: '运筹楼204' }, start_time: { timestamp: ts('2026-11-26T10:00:00+08:00') }, end_time: { timestamp: ts('2026-11-26T11:35:00+08:00') } },
  { event_id: 'e2', summary: '人智协同绿色设计', start_time: { timestamp: ts('2026-11-27T13:30:00+08:00') }, end_time: { timestamp: ts('2026-11-27T17:00:00+08:00') } },
  { event_id: 'e3', summary: '取消了', status: 'cancelled', start_time: { timestamp: ts('2026-11-25T08:00:00+08:00') }, end_time: { timestamp: ts('2026-11-25T09:00:00+08:00') } },
  { event_id: 'e4', summary: '下周的', start_time: { timestamp: ts('2026-12-01T08:00:00+08:00') }, end_time: { timestamp: ts('2026-12-01T09:00:00+08:00') } },
]

function feishuStub({ calendars = [{ summary: '课表', calendar_id: 'cal1' }], tokenCode = 0 } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push(url)
    const body = url.includes('tenant_access_token') ? { code: tokenCode, msg: 'x', tenant_access_token: 't', expire: 7200 }
      : url.includes('/events') ? { code: 0, data: { items: EVENTS, has_more: false } }
      : { code: 0, data: { calendar_list: calendars, has_more: false } }
    return new Response(JSON.stringify(body), { status: 200 })
  }
  return { fetchImpl, calls }
}

const ask = async ({ env = ENV, userId = OWNER, from = '2026-11-23', to = '2026-11-30', stub = feishuStub() } = {}) => {
  resetFeishuCache()
  const request = new Request(`http://x/api/calendar/feishu?userId=${userId}&from=${from}&to=${to}`)
  const response = await handleFeishuCourses({ request, env: (name) => env[name], fetchImpl: stub.fetchImpl, json: (b, s = 200) => Response.json(b, { status: s }), isUserId: (id) => /^[0-9a-f-]{36}$/.test(id ?? '') })
  return { status: response.status, body: await response.json(), calls: stub.calls }
}

test('北京时间：时间戳转成日期和时刻；取消的、跨天的不算课', () => {
  assert.deepEqual(localParts(ts('2026-11-26T10:00:00+08:00')), { date: '2026-11-26', time: '10:00' })
  assert.deepEqual(localParts(ts('2026-11-26T00:30:00+08:00')), { date: '2026-11-26', time: '00:30' })
  const overnight = { event_id: 'n', summary: '通宵', start_time: { timestamp: ts('2026-11-26T22:00:00+08:00') }, end_time: { timestamp: ts('2026-11-27T02:00:00+08:00') } }
  assert.deepEqual(toCourses([...EVENTS, overnight]).map(c => c.id), ['e1', 'e2', 'e4'])
})

test('主人能读到这一周的课', async () => {
  const { status, body } = await ask()
  assert.equal(status, 200)
  assert.equal(body.success, true)
  assert.deepEqual(body.courses, [
    { id: 'e1', title: '设计数据分析基础', location: '运筹楼204', date: '2026-11-26', start: '10:00', end: '11:35' },
    { id: 'e2', title: '人智协同绿色设计', location: '', date: '2026-11-27', start: '13:30', end: '17:00' },
  ])
})

test('不是主人、没配飞书、没设主人：都当作没接飞书，不去请求飞书', async () => {
  for (const options of [{ userId: OTHER }, { env: {} }, { env: { ...ENV, FEISHU_OWNER_USER_ID: '' } }]) {
    const { body, calls } = await ask(options)
    assert.deepEqual(body, { configured: false })
    assert.equal(calls.length, 0)
  }
})

test('日期范围不对返回 400；找不到日历、飞书报错时说明错误，不带出原文', async () => {
  assert.equal((await ask({ from: '2026-11-30', to: '2026-11-23' })).status, 400)
  assert.equal((await ask({ to: '2027-03-01' })).status, 400)
  const missing = await ask({ stub: feishuStub({ calendars: [{ summary: '别的', calendar_id: 'c' }] }) })
  assert.equal(missing.body.error, 'calendar_not_found')
  const failed = await ask({ stub: feishuStub({ tokenCode: 10014 }) })
  assert.equal(failed.status, 502)
  assert.deepEqual(failed.body, { configured: true, success: false, error: 'feishu_failed', code: 10014 })
})
