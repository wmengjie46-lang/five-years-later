import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  PAPER_PACK,
  REALITY,
  SAMPLE_BLOCKS,
  SAMPLE_COURSES,
  SAMPLE_HABIT,
  SAMPLE_MESSAGE,
  SAMPLE_TASKS,
  SIM_LETTER,
  SIM_STATS,
  SLEEP_WINDOW,
  TRY_SLOT,
  WEEK_DATES,
} from '../../src/client/prototype/sample.ts'

// 原型的示例数据也要说真话：不重叠、不编原文、周信数字有来源、论文包不写正文。
const minutes = (time) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}
const overlaps = (a, b) => minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end)

test('时间块：日期和星期对得上，不和课表、彼此重叠，都在醒着的时间', () => {
  for (const block of SAMPLE_BLOCKS) {
    assert.equal(WEEK_DATES[block.weekday], block.date, block.id)
    assert.ok(minutes(block.start) < minutes(block.end), block.id)
    assert.ok(minutes(block.start) >= minutes(SLEEP_WINDOW.end) && minutes(block.end) <= minutes(SLEEP_WINDOW.start), block.id)
    for (const course of SAMPLE_COURSES.filter((c) => c.weekday === block.weekday)) {
      assert.ok(!overlaps(block, course), `${block.id} 和 ${course.title} 重叠`)
    }
    for (const other of SAMPLE_BLOCKS.filter((b) => b.weekday === block.weekday && b.id !== block.id)) {
      assert.ok(!overlaps(block, other), `${block.id} 和 ${other.id} 重叠`)
    }
  }
})

test('“试一试”的空档不和课、其他时间块重叠，在醒着的时间', () => {
  assert.ok(minutes(TRY_SLOT.start) >= minutes(SLEEP_WINDOW.end) && minutes(TRY_SLOT.end) <= minutes(SLEEP_WINDOW.start))
  for (const other of [...SAMPLE_COURSES, ...SAMPLE_BLOCKS].filter((item) => item.weekday === TRY_SLOT.weekday)) {
    assert.ok(!overlaps(TRY_SLOT, other), `试一试和 ${other.title} 重叠`)
  }
})

test('时间块都对应真实的示例任务；砍和延拿掉的块存在', () => {
  const taskIds = new Set(SAMPLE_TASKS.map((t) => t.id))
  assert.ok(SAMPLE_BLOCKS.every((b) => taskIds.has(b.taskId)))
  for (const option of REALITY.options) {
    if (option.removes) assert.ok(SAMPLE_BLOCKS.some((b) => b.id === option.removes), option.id)
  }
})

test('任务的原文出处一字不差地来自粘贴的内容；没有日期的标为待确认', () => {
  for (const task of SAMPLE_TASKS) {
    const source = task.isHabit ? SAMPLE_HABIT : SAMPLE_MESSAGE
    assert.ok(source.includes(task.quote), task.title)
    if (task.deadline === null && !task.isHabit) assert.equal(task.deadlineConfirmed, false, task.title)
  }
})

test('周信里的每个数字都来自本周统计，统计本身前后一致', () => {
  const pushed = SIM_STATS.bySlot.reduce((sum, s) => sum + s.pushed, 0)
  const started = SIM_STATS.bySlot.reduce((sum, s) => sum + s.started, 0)
  assert.equal(pushed, SIM_STATS.pushed)
  assert.equal(started, SIM_STATS.started)
  assert.ok(SIM_STATS.completed <= SIM_STATS.started)
  const known = new Set([
    SIM_STATS.pushed, SIM_STATS.started, SIM_STATS.completed, SIM_STATS.newEvidence,
    ...SIM_STATS.bySlot.flatMap((s) => [s.pushed, s.started]),
  ])
  const numbers = (SIM_LETTER.match(/\d+/g) || []).map(Number)
  assert.ok(numbers.length > 0)
  for (const n of numbers) assert.ok(known.has(n), `周信里的 ${n} 没有出处`)
})

test('论文启动包只有提纲和要点，没有成段的正文', () => {
  for (const line of [...PAPER_PACK.outline, ...PAPER_PACK.notes]) {
    assert.ok(line.length <= 40, line)
  }
})

test('示例课表里的课两两不重叠，时间块也不和课冲突', async () => {
  const { SAMPLE_BLOCKS, SAMPLE_COURSES } = await import('../../src/client/prototype/sample.ts')
  const overlap = (a, b) => a.weekday === b.weekday && a.start < b.end && b.start < a.end
  for (let i = 0; i < SAMPLE_COURSES.length; i++) {
    for (let j = i + 1; j < SAMPLE_COURSES.length; j++) assert.ok(!overlap(SAMPLE_COURSES[i], SAMPLE_COURSES[j]), `${SAMPLE_COURSES[i].title} 和 ${SAMPLE_COURSES[j].title}`)
    for (const block of SAMPLE_BLOCKS) assert.ok(!overlap(SAMPLE_COURSES[i], block), `${SAMPLE_COURSES[i].title} 和 ${block.title}`)
  }
})
