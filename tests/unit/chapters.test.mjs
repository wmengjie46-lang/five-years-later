import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ADVANCE,
  CHAPTERS,
  DEFAULT_LIGHT,
  LIGHT_COLORS,
  SEGMENT_DAYS,
  abilitiesUpTo,
  brightnessOfRatio,
  demoForward,
  lightOf,
  moodOfRatio,
  nextChapter,
  segmentOf,
  stageOf,
} from '../../functions/chapters.mjs'
import { addDays, chosenCount } from '../../functions/days.mjs'
import { KEEPSAKES, LIGHT_ID, START_KEEPSAKES, brightestDay, isKeepsake, keepsakeOf, pickKeepsake } from '../../functions/keepsakes.mjs'
import { demoNext, demoRestart } from '../../src/client/story/demo.ts'
import { memoryText, storyInfo, thirdActLetter } from '../../src/client/story/story.ts'
import { TODAY } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

const START = '2026-11-01'
const logOf = (days, status = 'chosen_plan', extra = {}) =>
  Object.fromEntries(days.map((day) => [day, { day, status, source: 'evening', createdAt: '', ...extra }]))
const daysFrom = (start, n) => Array.from({ length: n }, (_, i) => addDays(start, i))

test('第一幕 → 第二幕：第 15 天起，且选过的日子 ≥ 5，两个都要满足', () => {
  const five = logOf(daysFrom(START, 5))
  assert.equal(nextChapter({ chapter: 1, startDay: START, today: addDays(START, 13), dayLog: five }), 1, '第 14 天，日子够了也不进')
  assert.equal(nextChapter({ chapter: 1, startDay: START, today: addDays(START, 14), dayLog: five }), 2, '第 15 天')
  assert.equal(nextChapter({ chapter: 1, startDay: START, today: addDays(START, 40), dayLog: logOf(daysFrom(START, 4)) }), 1, '时间够了，日子不够')
  assert.equal(nextChapter({ chapter: 1, startDay: START, today: addDays(START, 40), dayLog: logOf(daysFrom(START, 20), 'pushed') }), 1, '被推着过完的不算')
})

test('第二幕 → 第三幕：第 29 天起，且选过的日子 ≥ 12；第三幕读完信才进“之后”；章节不往回退', () => {
  const twelve = logOf(daysFrom(START, 12))
  assert.equal(nextChapter({ chapter: 2, startDay: START, today: addDays(START, 27), dayLog: twelve }), 2)
  assert.equal(nextChapter({ chapter: 2, startDay: START, today: addDays(START, 28), dayLog: twelve }), 3)
  assert.equal(nextChapter({ chapter: 1, startDay: START, today: addDays(START, 28), dayLog: twelve }), 3, '一次走过两章')
  assert.equal(nextChapter({ chapter: 3, startDay: START, today: addDays(START, 90), dayLog: twelve }), 3)
  assert.equal(nextChapter({ chapter: 3, startDay: START, today: addDays(START, 90), dayLog: twelve, letterRead: true }), 4)
  assert.equal(nextChapter({ chapter: 3, startDay: START, today: addDays(START, 1), dayLog: {} }), 3, '删了记录也不退回')
  assert.deepEqual(ADVANCE, { 1: { fromDay: 15, chosen: 5 }, 2: { fromDay: 29, chosen: 12 } })
})

test('之后：每 28 天一段路', () => {
  assert.equal(segmentOf('2026-12-01', '2026-12-01'), 1)
  assert.equal(segmentOf('2026-12-01', addDays('2026-12-01', 27)), 1)
  assert.equal(segmentOf('2026-12-01', addDays('2026-12-01', 28)), 2)
  assert.equal(segmentOf(null, '2026-12-01'), 1)
})

test('形象阶段、表情和亮度', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(stageOf), ['prologue', 'act1', 'act2', 'act3', 'after'])
  assert.equal(moodOfRatio(1), 'happy')
  assert.equal(moodOfRatio(2 / 3), 'happy')
  assert.equal(moodOfRatio(1 / 3), 'focus')
  assert.equal(moodOfRatio(0), 'tired')
  assert.ok(brightnessOfRatio(1) > brightnessOfRatio(0))
  assert.equal(brightnessOfRatio(1), 1)
})

test('光的颜色跟着最看重的价值观；没有画像用默认光色', () => {
  assert.equal(lightOf(['安静的小城', '时间是自己的', '创作和表达']), LIGHT_COLORS.free)
  assert.equal(lightOf(['大城市', '心里踏实', '把问题想透']), LIGHT_COLORS.stable)
  assert.equal(lightOf(null), DEFAULT_LIGHT)
})

test('本事按章节累积；序章没有本事；每章都有语气和标题', () => {
  assert.deepEqual(abilitiesUpTo(0), [])
  assert.ok(abilitiesUpTo(2).length > abilitiesUpTo(1).length)
  for (const chapter of CHAPTERS) {
    assert.ok(chapter.tone && chapter.title && chapter.about, chapter.id)
  }
})

test('演示快进：第一幕 → 第二幕 → 第三幕，补的日子都标“模拟”、不覆盖真实记录', () => {
  const real = logOf([TODAY], 'chosen_other', { note: '去滑雪了', feeling: 'great' })
  let state = { ...INITIAL_STATE, dayLog: real }
  const startOf = (s) => storyInfo(s, `${TODAY} 00:00:00`).startDay

  state = { ...state, ...demoNext(state, startOf(state)) }
  const n1 = nextChapter({ chapter: 1, startDay: startOf(state), today: TODAY, dayLog: state.dayLog })
  assert.equal(n1, 2)
  assert.equal(state.dayLog[TODAY].note, '去滑雪了', '真实记录不动')
  const simulated = Object.values(state.dayLog).filter((entry) => entry.isSimulated)
  assert.ok(simulated.length > 0)
  assert.ok(simulated.every((entry) => entry.day < TODAY))
  assert.equal(chosenCount(state.dayLog, { includeSimulated: false }), 1, '模拟的不进统计')

  state = { ...state, story: { ...state.story, chapter: 2 } }
  state = { ...state, ...demoNext(state, startOf(state)) }
  assert.equal(nextChapter({ chapter: 2, startDay: startOf(state), today: TODAY, dayLog: state.dayLog }), 3)

  state = { ...state, story: { ...state.story, chapter: 3 } }
  assert.equal(demoNext(state, startOf(state)), 'letter', '第三幕要读信')

  // 之后：快进到下一段路
  state = { ...state, story: { ...state.story, chapter: 4, enteredAt: { 4: TODAY } } }
  assert.equal(storyInfo(state, `${TODAY} 00:00:00`).segment, 1)
  state = { ...state, ...demoNext(state, startOf(state)) }
  assert.equal(storyInfo(state, `${TODAY} 00:00:00`).segment, 2)

  // 回到第一幕：去掉模拟的日子和随身物
  const back = { ...state, ...demoRestart(state) }
  assert.equal(back.story.chapter, 1)
  assert.equal(back.story.demoDays, 0)
  assert.deepEqual(Object.keys(back.dayLog), [TODAY])
  assert.deepEqual(back.keepsakes, [])
})

test('demoForward 在真实日子很多是“被推着”时也补够选过的日子', () => {
  const pushed = logOf(daysFrom(addDays(TODAY, -20), 20), 'pushed')
  const result = demoForward({ chapter: 2, startDay: addDays(TODAY, -20), today: TODAY, dayLog: pushed })
  const all = { ...pushed, ...Object.fromEntries(result.simulated.map((entry) => [entry.day, entry])) }
  assert.ok(chosenCount(all) >= 12)
  assert.ok(result.extra >= 29 - 21, '至少挪到第 29 天')
  assert.ok(nextChapter({ chapter: 2, startDay: addDays(addDays(TODAY, -20), -result.extra), today: TODAY, dayLog: all }) === 3)
})

test('随身物：从那句话里挑，挑不到是一颗光点；挑过的优先换一件；都在库里', () => {
  assert.equal(pickKeepsake('去滑雪了'), 'goggles')
  assert.equal(pickKeepsake('去看了一场展'), 'ticket')
  assert.equal(pickKeepsake('在宿舍发呆'), 'moon')
  assert.equal(pickKeepsake('嗯'), LIGHT_ID)
  assert.equal(pickKeepsake(null), LIGHT_ID)
  assert.equal(pickKeepsake('在公园画画', ['brush']), 'leaf')
  assert.ok(KEEPSAKES.length >= 20)
  assert.equal(new Set(KEEPSAKES.map((item) => item.id)).size, KEEPSAKES.length)
  assert.ok(isKeepsake(pickKeepsake('听歌')))
  assert.equal(pickKeepsake('晚上去看星星'), 'star')
})

test('序章就带着的东西：在库里、有说明，但不会被挑中', () => {
  assert.ok(START_KEEPSAKES.length >= 3)
  for (const item of START_KEEPSAKES) {
    assert.ok(isKeepsake(item.id))
    assert.equal(keepsakeOf(item.id).name, item.name)
    assert.ok(item.note)
  }
  // “一颗光点”还是库里最后一件（查不到时的兜底）
  assert.equal(KEEPSAKES[KEEPSAKES.length - 1].id, LIGHT_ID)
  const startIds = START_KEEPSAKES.map((item) => item.id)
  for (const note of ['清单', '日程本', '校园卡', '去图书馆看书', '嗯']) assert.ok(!startIds.includes(pickKeepsake(note)))
})

test('最亮的日子：心情最好、有一句话、最早', () => {
  const entries = [
    { day: '2026-11-03', status: 'chosen_plan', feeling: 'great' },
    { day: '2026-11-05', status: 'chosen_other', feeling: 'great', note: '看展' },
    { day: '2026-11-06', status: 'chosen_other', feeling: 'great', note: '滑雪' },
    { day: '2026-11-01', status: 'pushed', feeling: 'great', note: '不算' },
  ]
  assert.equal(brightestDay(entries).day, '2026-11-05')
  assert.equal(brightestDay([]), null)
})

test('记忆碎片模板 ≤ 60 字，只用当天的那句话和心情', () => {
  assert.equal(memoryText({ status: 'chosen_other', note: '去滑雪了', feeling: 'great' }), '那天你去滑雪了，说感觉很开心。')
  assert.equal(memoryText({ status: 'chosen_plan', note: null, feeling: null }), '那天你按计划把事情做了。')
  assert.ok([...memoryText({ status: 'chosen_other', note: '字'.repeat(50), feeling: 'ok' })].length <= 60)
})

test('第三幕的信：分支 A 取心情最好的“换成了别的”（同样好取最早的），只用真实记录；没有时走分支 B', () => {
  const log = {
    ...logOf(['2026-11-10'], 'chosen_other', { note: '去看展', feeling: 'ok' }),
    ...logOf(['2026-11-14'], 'chosen_other', { note: '跑去滑雪，摔了三次', feeling: 'great' }),
    ...logOf(['2026-11-16'], 'chosen_other', { note: '吃了面', feeling: 'great' }),
    ...logOf(['2026-11-12'], 'chosen_other', { note: '模拟的', feeling: 'great', isSimulated: true }),
  }
  const letter = thirdActLetter(log).join('\n')
  assert.ok(letter.includes('11月14日，你说“跑去滑雪，摔了三次”'))
  assert.ok(!letter.includes('模拟的'))
  const plain = thirdActLetter(logOf(['2026-11-10'])).join('\n')
  assert.ok(plain.includes('哪怕只是按计划背完了单词'))
  assert.ok(!letter.includes('五年'))
})

test('故事信息：建档日跟着演示快进往前挪；第几天从 1 开始', () => {
  const state = { ...INITIAL_STATE, story: { ...INITIAL_STATE.story, demoDays: 10 } }
  const info = storyInfo(state, null, null, '2026-11-18')
  assert.equal(info.startDay, '2026-11-08')
  assert.equal(info.day, 11)
  assert.equal(info.stage, 'act1')
  assert.equal(SEGMENT_DAYS, 28)
})

test('形象、动作、服装图都在，而且是同一张画布（换衣服人物不跳，SPEC 补充 v1.29）', async () => {
  const { readFileSync } = await import('node:fs')
  const files = [
    ...['stage1-base', 'stage3-happy', 'stage3-focus', 'stage3-tired', 'pose-wave', 'pose-walk', 'pose-lie', 'pose-side'].map((name) => `story/${name}`),
    ...['hoodie', 'ski', 'uniform'].map((id) => `wardrobe/outfit-${id}`),
  ]
  const sizes = files.map((name) => {
    const png = readFileSync(new URL(`../../public/${name}.png`, import.meta.url))
    assert.equal(png.toString('ascii', 1, 4), 'PNG', name)
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`
  })
  assert.equal(new Set(sizes).size, 1, sizes.join(' '))
})
