import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEFAULT_SETTINGS } from '../../functions/settings.mjs'
import { atTime, dueReminder, planReminders } from '../../src/client/pet/reminders.ts'
import { remindReply } from '../../src/client/prototype/chat.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

const DAY = new Date(2026, 10, 10)
const at = (hhmm) => atTime(DAY, hhmm)
const block = (id, start, end) => ({ id, taskId: 't', date: '11-10', weekday: 1, start, end, title: `事情${id}`, pack: 'english' })
const BLOCKS = [block('a', '14:00', '14:20'), block('b', '19:30', '19:55')]
const base = { blocks: BLOCKS, logs: {}, courses: [], settings: DEFAULT_SETTINGS, now: at('09:00') }

test('按设置提前几分钟提醒，按时间排好', () => {
  const plan = planReminders(base)
  assert.deepEqual(plan.map((r) => [r.blockId, r.at]), [['a', at('13:55')], ['b', at('19:25')]])
  assert.equal(planReminders({ ...base, settings: { ...DEFAULT_SETTINGS, remindLead: 0 } })[0].at, at('14:00'))
})

test('时间到了才冒出来，并说清楚还有几分钟', () => {
  assert.equal(dueReminder({ ...base, now: at('13:54') }), null)
  assert.deepEqual(dueReminder({ ...base, now: at('13:55') }), { blockId: 'a', at: at('13:55'), minutes: 5 })
  // 开始后、结束前打开电脑，也会马上提醒，说“该开始了”
  assert.equal(dueReminder({ ...base, now: at('14:05') }).minutes, 0)
  // 已经结束的不再提醒
  assert.equal(planReminders({ ...base, now: at('14:20') }).some((r) => r.blockId === 'a'), false)
})

test('有结果的、今天已经提醒过的不再提醒', () => {
  assert.deepEqual(planReminders({ ...base, logs: { a: { result: 'done' } } }).map((r) => r.blockId), ['b'])
  assert.deepEqual(planReminders({ ...base, sent: ['a'] }).map((r) => r.blockId), ['b'])
})

test('推迟 10 分钟后会再提醒一次', () => {
  const snoozed = { a: at('14:05') }
  const input = { ...base, sent: ['a'], snoozed }
  assert.equal(dueReminder({ ...input, now: at('14:00') }), null)
  assert.equal(dueReminder({ ...input, now: at('14:05') }).blockId, 'a')
})

test('免打扰时段和上课时间不打扰', () => {
  const quiet = { ...DEFAULT_SETTINGS, quietStart: '19:00', quietEnd: '20:00' }
  assert.deepEqual(planReminders({ ...base, settings: quiet }).map((r) => r.blockId), ['a'])

  const courses = [{ weekday: 1, start: '13:00', end: '14:00', title: '课' }]
  assert.deepEqual(planReminders({ ...base, courses }).map((r) => r.blockId), ['b'], '13:55 在上课')
  const noSkip = { ...DEFAULT_SETTINGS, skipDuringClass: false }
  assert.deepEqual(planReminders({ ...base, courses, settings: noSkip }).map((r) => r.blockId), ['a', 'b'])
})

test('每天最多提醒几次；推迟后的再次提醒不另算', () => {
  const one = { ...DEFAULT_SETTINGS, maxReminders: 1 }
  assert.deepEqual(planReminders({ ...base, settings: one }).map((r) => r.blockId), ['a'])
  assert.deepEqual(planReminders({ ...base, settings: one, sent: ['a'] }).map((r) => r.blockId), [])
  assert.deepEqual(
    planReminders({ ...base, settings: one, sent: ['a'], snoozed: { a: at('14:05') }, now: at('14:00') }).map((r) => r.blockId),
    ['a'],
  )
})

test('提醒后点“开始”：聊天里补上推送和启动包卡片，只补一次', () => {
  const reply = remindReply(INITIAL_STATE, 'b1', 'generic')
  assert.equal(reply.patch.lastPushed, 'b1')
  assert.equal(reply.messages.at(-1).card, 'pack')
  assert.equal(reply.messages.at(-1).ref, 'b1')
  assert.deepEqual(remindReply({ ...INITIAL_STATE, lastPushed: 'b1' }, 'b1', 'generic').messages, [])
  assert.deepEqual(remindReply({ ...INITIAL_STATE, logs: { b1: { result: 'done' } } }, 'b1', 'generic').messages, [])
  assert.deepEqual(remindReply(INITIAL_STATE, 'nope', 'generic').messages, [])
})
