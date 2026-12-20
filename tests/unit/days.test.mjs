import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  addDays,
  chosenCount,
  cleanNote,
  dayMark,
  dayOfTimestamp,
  dayReply,
  daysBetween,
  eveningPrompt,
  gapPrompt,
  gapQuestion,
  recentChosenRatio,
  recordGuess,
} from '../../functions/days.mjs'
import { SAMPLE_BLOCKS, SAMPLE_COURSES, TRY_SLOT, WEEK_DATES, WEEK_DAYS } from '../../src/client/prototype/sample.ts'
import { freeGaps, suggestSlots } from '../../src/client/prototype/slots.ts'

const entry = (day, status, extra = {}) => ({ day, status, source: 'evening', createdAt: '', ...extra })

test('日期：加减天数跨月、跨年都对', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01')
  assert.equal(addDays('2027-01-01', -1), '2026-12-31')
  assert.equal(daysBetween('2026-11-18', '2026-12-02'), 14)
})

test('选过的日子：两种都算；模拟数据可以排除', () => {
  const log = {
    '2026-11-16': entry('2026-11-16', 'chosen_plan'),
    '2026-11-17': entry('2026-11-17', 'chosen_other', { note: '去滑雪了' }),
    '2026-11-18': entry('2026-11-18', 'pushed'),
    '2026-11-19': entry('2026-11-19', 'chosen_plan', { isSimulated: true }),
  }
  assert.equal(chosenCount(log), 3)
  assert.equal(chosenCount(log, { includeSimulated: false }), 2)
  assert.equal(recentChosenRatio(log, '2026-11-18'), 2 / 3)
  assert.equal(dayMark(log['2026-11-17']), '●')
  assert.equal(dayMark(log['2026-11-18']), '○')
  assert.equal(dayMark(undefined), '·')
})

test('晚上一问：到点才问，同一天只问一次，答过不问', () => {
  const base = { today: '2026-11-18', eveningAt: '21:30', since: '2026-11-18' }
  assert.equal(eveningPrompt({ ...base, now: '21:29' }), null)
  assert.deepEqual(eveningPrompt({ ...base, now: '21:30' }), { kind: 'evening', day: '2026-11-18' })
  assert.equal(eveningPrompt({ ...base, now: '22:00', prompted: ['evening:2026-11-18'] }), null)
  assert.equal(eveningPrompt({ ...base, now: '22:00', dayLog: { '2026-11-18': entry('2026-11-18', 'pushed') } }), null)
})

test('错过了：第二天打开补问“昨天呢？”，只补一天；建档那天之前不补', () => {
  const base = { today: '2026-11-18', now: '09:00', since: '2026-11-10' }
  assert.deepEqual(eveningPrompt(base), { kind: 'catchup', day: '2026-11-17' })
  assert.equal(eveningPrompt({ ...base, prompted: ['catchup:2026-11-17'] }), null)
  assert.equal(eveningPrompt({ ...base, dayLog: { '2026-11-17': entry('2026-11-17', 'undecided') } }), null)
  assert.equal(eveningPrompt({ ...base, since: '2026-11-18' }), null, '今天才建档，昨天不算')
})

test('落空追问：只问最近结束、还没开始的那个；每天最多一次；当天记过就不问', () => {
  const blocks = [
    { id: 'a', start: '09:00', end: '09:20' },
    { id: 'b', start: '14:00', end: '14:20' },
    { id: 'c', start: '19:30', end: '19:55' },
  ]
  const base = { blocks, today: '2026-11-18', now: '15:00' }
  assert.equal(gapPrompt(base)?.id, 'b')
  assert.equal(gapPrompt({ ...base, logs: { b: { result: 'done' } } })?.id, 'a')
  assert.equal(gapPrompt({ ...base, now: '08:00' }), null)
  assert.equal(gapPrompt({ ...base, prompted: ['gap:2026-11-18'] }), null)
  assert.equal(gapPrompt({ ...base, dayLog: { '2026-11-18': entry('2026-11-18', 'chosen_other') } }), null)
  assert.equal(gapQuestion({ start: '14:00', end: '14:20', title: '英语：读一篇短文' }), '下午那 20 分钟英语没动，去干嘛了？')
})

test('TA 的一句回应不超过 30 字，只引用你刚说的', () => {
  const notes = ['去滑雪了', '和组员把分工说清楚了，然后去吃了一碗很好吃的面', null]
  for (const status of ['chosen_plan', 'chosen_other', 'pushed', 'undecided']) {
    for (const feeling of ['great', 'ok', 'tired', 'unsure', null]) {
      for (const note of notes) {
        const line = dayReply({ status, feeling, note })
        assert.ok([...line].length <= 30, line)
        if (note && line.includes('“')) assert.ok(line.includes(note), line)
      }
    }
  }
  assert.equal(dayReply({ status: 'pushed' }), '辛苦了。那天我可能会记不太清。')
})

test('一句话：去掉换行和尖括号，最多 50 字', () => {
  assert.equal(cleanNote('  去滑雪了\n摔了三次 '), '去滑雪了 摔了三次')
  assert.equal(cleanNote('<b>好</b>'), 'b好/b')
  assert.equal([...cleanNote('字'.repeat(80))].length, 50)
  assert.equal(cleanNote('   '), null)
})

test('聊天里顺手采集：只认“今天做了什么”的说法', () => {
  assert.equal(recordGuess('今天去滑雪了'), '去滑雪了')
  assert.equal(recordGuess('刚刚和朋友吃了火锅'), '和朋友吃了火锅')
  assert.equal(recordGuess('今天有啥要做的'), null)
  assert.equal(recordGuess('明天去滑雪'), null)
})

test('建档时间换成本地日期', () => {
  assert.match(dayOfTimestamp('2026-11-18 03:00:00'), /^2026-11-1[78]$/)
  assert.equal(dayOfTimestamp(null), null)
  assert.equal(dayOfTimestamp('不是时间'), null)
})

test('示例周跟着真实日期：从周一开始的连续 7 天', () => {
  assert.equal(WEEK_DAYS.length, 7)
  const [y, m, d] = WEEK_DAYS[0].split('-').map(Number)
  assert.equal(new Date(y, m - 1, d).getDay(), 1)
  for (let i = 1; i < 7; i++) assert.equal(daysBetween(WEEK_DAYS[0], WEEK_DAYS[i]), i)
  assert.deepEqual(WEEK_DATES, WEEK_DAYS.map((day) => day.slice(5)))
})

const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
const overlaps = (a, b) => a.weekday === b.weekday && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)

test('想做的事的空档：不和课、时间块、试一试、已排的重叠；周末优先；不早于现在', () => {
  const slots = suggestSlots({ fromWeekday: 0 })
  assert.ok(slots.length > 0)
  assert.ok(slots[0].weekday >= 5, '周末排在前面')
  const busy = [...SAMPLE_COURSES, ...SAMPLE_BLOCKS, TRY_SLOT]
  for (const slot of slots) {
    assert.ok(toMin(slot.end) - toMin(slot.start) >= 60, '至少一小时')
    assert.ok(toMin(slot.start) >= 8 * 60 && toMin(slot.end) <= 22 * 60)
    for (const item of busy) assert.ok(!overlaps(slot, item), `${slot.weekday} ${slot.start} 和 ${item.title ?? item.start} 重叠`)
  }
  // 排进去一个以后，下次建议不再和它重叠
  const taken = [slots[0]]
  for (const slot of suggestSlots({ fromWeekday: 0, taken })) assert.ok(!overlaps(slot, taken[0]))
  // 今天只建议现在之后的
  for (const slot of suggestSlots({ fromWeekday: 6, now: '18:00' })) assert.ok(toMin(slot.start) >= 18 * 60)
  assert.deepEqual(freeGaps(6, [], 22 * 60), [])
})
