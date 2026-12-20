// 自己的课表和 .ics 导入（SPEC 补充 v1.32）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  blocksAvoiding,
  conflicts,
  coursesForWeek,
  describeWeeks,
  mergeCourses,
  mondayOf,
  parseWeeks,
  weekNumber,
  weeksToInput,
} from '../../src/client/prototype/courses.ts'
import { coursesFromIcs } from '../../src/client/prototype/icsImport.ts'
import { SAMPLE_BLOCKS, SAMPLE_COURSES } from '../../src/client/prototype/sample.ts'
import { suggestSlots } from '../../src/client/prototype/slots.ts'

const TERM = '2026-09-07' // 周一

test('第几周、单双周：写进去再读出来是一样的', () => {
  assert.equal(mondayOf('2026-09-10'), '2026-09-07')
  assert.equal(mondayOf('2026-09-13'), '2026-09-07') // 周日算这一周
  assert.equal(weekNumber(TERM, '2026-09-14'), 2)
  assert.equal(weekNumber('2026-09-09', '2026-09-07'), 1) // 学期开始写的不是周一也行

  const odd = parseWeeks('1-15', 'odd', TERM)
  assert.equal(odd.weeks.length, 8)
  assert.equal(odd.weeks[1], '2026-09-21')
  assert.deepEqual(weeksToInput(odd.weeks, TERM), { text: '1-15', parity: 'odd' })
  assert.equal(describeWeeks(odd.weeks, TERM), '第 1-15 周 · 单周')

  const gaps = parseWeeks('1-8，10至12', 'all', TERM)
  assert.deepEqual(weeksToInput(gaps.weeks, TERM), { text: '1-8,10-12', parity: 'all' })

  assert.deepEqual(parseWeeks('', 'all', null), { weeks: null })
  assert.ok(parseWeeks('1-16', 'all', null).error)
  assert.ok(parseWeeks('16-1', 'all', TERM).error)
  assert.ok(parseWeeks('一到三', 'all', TERM).error)
  assert.equal(describeWeeks(null, TERM), '每周')
  // 没填学期开始时显示日期范围
  assert.match(describeWeeks(['2026-11-09', '2026-11-16'], null), /11\/9 – 11\/22/)
})

test('这一周的课：没填用示例课表，填了只放这周要上的', () => {
  assert.equal(coursesForWeek({ myCourses: null }, '2026-11-16'), SAMPLE_COURSES)
  const mine = [
    { id: 'a', weekday: 0, start: '08:00', end: '09:40', title: '每周的课', weeks: null },
    { id: 'b', weekday: 2, start: '10:00', end: '11:40', title: '双周的课', weeks: ['2026-11-09', '2026-11-23'] },
  ]
  assert.deepEqual(coursesForWeek({ myCourses: mine }, '2026-11-16').map(c => c.id), ['a'])
  assert.deepEqual(coursesForWeek({ myCourses: mine }, '2026-11-23').map(c => c.id), ['a', 'b'])
  assert.deepEqual(coursesForWeek({ myCourses: [] }, '2026-11-16'), [])
})

test('换成自己的课表：撞课的示例时间块不排，建议的空档也避开自己的课', () => {
  const mine = [{ weekday: 0, start: '10:00', end: '12:00', title: '早上的课' }]
  const kept = blocksAvoiding(mine)
  assert.ok(!kept.some(b => b.id === 'b9')) // b9 是周一 10:30
  assert.equal(kept.length, SAMPLE_BLOCKS.length - 1)

  const busy = [{ weekday: 5, start: '08:00', end: '22:00', title: '周六一整天' }, { weekday: 6, start: '08:00', end: '22:00', title: '周日一整天' }]
  const slots = suggestSlots({ fromWeekday: 0, courses: busy })
  assert.ok(slots.length > 0)
  assert.ok(slots.every(slot => slot.weekday < 5))
})

test('撞课提示：同一周同一时间才算，单双周轮换的不算', () => {
  const a = { id: 'a', weekday: 1, start: '08:00', end: '09:40', title: 'A', weeks: ['2026-09-07'] }
  const b = { id: 'b', weekday: 1, start: '09:00', end: '10:00', title: 'B', weeks: ['2026-09-14'] }
  const c = { id: 'c', weekday: 1, start: '09:30', end: '10:30', title: 'C', weeks: null }
  assert.deepEqual(conflicts([a, b]), [])
  assert.equal(conflicts([a, b, c]).length, 2)
})

const ics = (...events) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', ...events.flatMap(e => ['BEGIN:VEVENT', ...e, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n')

test('.ics：每周重复、次数、排除日期、改过的单次、UTC 时间、全天和取消的', () => {
  const text = ics(
    // 每周一 08:00，10 次，第 3 次（9/21）不上，第 4 次（9/28）改到 10:00
    ['UID:ux', 'SUMMARY:用户研究', 'LOCATION:设计楼 A301', 'DTSTART;TZID=Asia/Shanghai:20260907T080000', 'DTEND;TZID=Asia/Shanghai:20260907T094000', 'RRULE:FREQ=WEEKLY;COUNT=10', 'EXDATE;TZID=Asia/Shanghai:20260921T080000'],
    ['UID:ux', 'RECURRENCE-ID;TZID=Asia/Shanghai:20260928T080000', 'SUMMARY:用户研究', 'LOCATION:设计楼 A301', 'DTSTART;TZID=Asia/Shanghai:20260928T100000', 'DTEND;TZID=Asia/Shanghai:20260928T114000'],
    // 隔周周三、周五，到 10/9 为止；用 UTC 写的（北京时间 13:30–15:10），课名很长要折行
    ['UID:ds', 'SUMMARY:设计心理学与', ' 行为研究', 'DTSTART:20260909T053000Z', 'DURATION:PT1H40M', 'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=WE,FR;UNTIL=20261009T155959Z'],
    // 全天、跨天、取消的都不算
    ['UID:hol', 'SUMMARY:国庆', 'DTSTART;VALUE=DATE:20261001', 'DTEND;VALUE=DATE:20261008'],
    ['UID:trip', 'SUMMARY:夜车', 'DTSTART:20261010T220000', 'DTEND:20261011T060000'],
    ['UID:gone', 'SUMMARY:取消的课', 'STATUS:CANCELLED', 'DTSTART:20260908T080000', 'DTEND:20260908T094000'],
  )
  const result = coursesFromIcs(text, 480)
  assert.equal(result.skipped, 2)
  assert.equal(result.firstWeek, '2026-09-07')

  const ux = result.courses.filter(c => c.title === '用户研究')
  const regular = ux.find(c => c.start === '08:00')
  assert.equal(regular.weeks.length, 8) // 10 次里去掉排除的和改过的
  assert.ok(!regular.weeks.includes('2026-09-21'))
  assert.ok(!regular.weeks.includes('2026-09-28'))
  assert.equal(regular.location, '设计楼 A301')
  assert.deepEqual(ux.find(c => c.start === '10:00').weeks, ['2026-09-28'])

  const ds = result.courses.filter(c => c.title === '设计心理学与行为研究')
  assert.deepEqual(ds.map(c => [c.weekday, c.start, c.end]), [[2, '13:30', '15:10'], [4, '13:30', '15:10']])
  assert.deepEqual(ds[0].weeks, ['2026-09-07', '2026-09-21', '2026-10-05'])
  assert.ok(!result.courses.some(c => c.title === '取消的课' || c.title === '国庆' || c.title === '夜车'))
  assert.equal(result.sessions, 8 + 1 + 6)
})

test('.ics：没写结束的重复当每周都上；同一节课再导入一次不重复', () => {
  const text = ics(['UID:pe', 'SUMMARY:体育', 'DTSTART:20260908T155000', 'DTEND:20260908T173000', 'RRULE:FREQ=WEEKLY'])
  const first = coursesFromIcs(text)
  assert.equal(first.courses.length, 1)
  assert.equal(first.courses[0].weeks, null)
  assert.equal(first.courses[0].weekday, 1)
  const merged = mergeCourses(first.courses, coursesFromIcs(text).courses)
  assert.equal(merged.length, 1)

  const once = coursesFromIcs(ics(['UID:x', 'SUMMARY:讲座', 'DTSTART:20261112T190000', 'DTEND:20261112T203000']))
  const twice = mergeCourses(once.courses, coursesFromIcs(ics(['UID:y', 'SUMMARY:讲座', 'DTSTART:20261119T190000', 'DTEND:20261119T203000'])).courses)
  assert.deepEqual(twice[0].weeks, ['2026-11-09', '2026-11-16'])
  assert.deepEqual(coursesFromIcs('不是日历').courses, [])
})
