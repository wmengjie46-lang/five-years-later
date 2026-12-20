import assert from 'node:assert/strict'
import { test } from 'node:test'
import { nextChapter } from '../../functions/chapters.mjs'
import { TODAY } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE, INITIAL_STORY } from '../../src/client/prototype/types.ts'
import { STORY_STEPS, advanceTo, answerInStory, walkOn } from '../../src/client/story/storyMode.ts'

// 故事模式（SPEC 补充 v1.30）
const start = () => ({
  ...INITIAL_STATE,
  story: { ...INITIAL_STORY, seen: ['act1'] },
  dayLog: { [TODAY]: { day: TODAY, status: 'chosen_other', note: '去滑雪了', feeling: 'great', source: 'evening', createdAt: '' } },
})

test('一路走到第三幕：补上模拟的日子，进幕时给随身物；你写的那句话还是真实的', () => {
  const act2 = advanceTo(start(), 2, TODAY, 'generic')
  assert.equal(act2.story.chapter, 2)
  assert.ok(act2.story.seen.includes('act2'))
  assert.equal(act2.keepsakes.length, 1)
  assert.equal(act2.keepsakes[0].itemId, 'goggles')
  assert.equal(act2.dayLog[TODAY].isSimulated, undefined)
  assert.ok(Object.values(act2.dayLog).some(entry => entry.isSimulated))

  const act3 = advanceTo(act2, 3, TODAY, 'generic')
  assert.equal(act3.story.chapter, 3)
  assert.ok(act3.story.seen.includes('act3'))

  const after = walkOn(act3, 'generic')
  assert.equal(after.story.chapter, 4)
  assert.equal(after.story.letterRead, true)
  assert.ok(after.story.seen.includes('after'))
  // 回到每天以后章节不会倒退
  assert.equal(nextChapter({ chapter: 4, startDay: TODAY, today: TODAY, dayLog: after.dayLog, letterRead: true }), 4)
})

test('故事模式里的小事件：记成来过、答过，划掉的那一行留着', () => {
  const state = advanceTo(start(), 2, TODAY, 'generic')
  const struck = answerInStory(state, 'strike', '周末也别停')
  assert.deepEqual(struck.lines, ['那周末，你想干嘛？'])
  assert.deepEqual(struck.patch.story.struck, ['周末也别停'])
  assert.ok(struck.patch.story.events.some(key => key.startsWith('strike:')))
  const words = answerInStory(start(), 'words', 'dont')
  assert.deepEqual(words.lines, ['……可是清单上写着。', '……好吧，我先记着。'])
  assert.ok(words.patch.story.events.includes('words'))
})

test('步骤按剧本：第 1 天 → 第 3 天 → 第 10 天 → 第二幕 → 划掉一行 → 第 22 天 → 第三幕 → 信 → 之后', () => {
  assert.deepEqual(STORY_STEPS.map(step => step.step), ['day1', 'day3', 'day10', 'act2', 'strike', 'day22', 'act3', 'letter', 'after', 'done'])
})
