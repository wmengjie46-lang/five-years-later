// 成长线和换装的好处（SPEC 补充 v1.36）
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { actMaterial, actRange, actStatus, fallbackStory, growthPayload } from '../../src/client/story/growth.ts'
import { addWish, hasWish, wearMessages } from '../../src/client/prototype/outfits.ts'
import { readGrowth, isValidGrowth } from '../../functions/growth.mjs'
import { WARDROBE } from '../../functions/rewards.mjs'

const entry = (day, status, note = null, isSimulated = false) => ({ day, status, note, source: 'evening', createdAt: `${day}T21:00:00Z`, isSimulated })
const story = (chapter, enteredAt = {}, struck = []) => ({ chapter, enteredAt, seen: [], demoDays: 0, letterRead: false, askedWhy: false, shownKeepsake: null, events: [], eventDay: null, answers: {}, struck })

test('每一幕的日期：有进入下一幕的日子就用它，没有按 14 天算', () => {
  const state = { story: story(3, { '2': '2026-11-15', '3': '2026-11-29' }) }
  assert.deepEqual(actRange(state, 1, '2026-11-01'), { from: '2026-11-01', to: '2026-11-14' })
  assert.deepEqual(actRange(state, 2, '2026-11-01'), { from: '2026-11-15', to: '2026-11-28' })
  assert.deepEqual(actRange({ story: story(2) }, 1, '2026-11-01'), { from: '2026-11-01', to: '2026-11-14' })
  assert.equal(actStatus(state, 1), 'done')
  assert.equal(actStatus(state, 3), 'current')
  assert.equal(actStatus({ story: story(1) }, 2), 'locked')
})

test('一幕的材料：只算这一幕的日子；有真实的就不用模拟的；带危机信号的话不放', () => {
  const state = {
    story: story(3, { '2': '2026-11-15', '3': '2026-11-29' }, ['周末也别停']),
    dayLog: {
      '2026-11-02': entry('2026-11-02', 'chosen_other', '去看海了'),
      '2026-11-03': entry('2026-11-03', 'pushed'),
      '2026-11-04': entry('2026-11-04', 'chosen_plan', '不想活了'),
      '2026-11-05': entry('2026-11-05', 'chosen_plan', '模拟的一天', true),
      '2026-11-20': entry('2026-11-20', 'chosen_other', '和室友去看展', true),
    },
  }
  const act1 = actMaterial(state, 1, '2026-11-01')
  assert.equal(act1.days, 3)
  assert.equal(act1.chosen, 2)
  assert.equal(act1.pushed, 1)
  assert.deepEqual(act1.notes.map(n => n.text), ['去看海了'])
  assert.equal(act1.simulated, false)

  const act2 = actMaterial(state, 2, '2026-11-01')
  assert.equal(act2.simulated, true) // 这一幕只有模拟的日子
  assert.equal(act2.struck, '周末也别停')
  const text = fallbackStory(act2)
  assert.match(text, /周末也别停/)
  assert.match(text, /和室友去看展/)
  assert.ok(!/当年|五年后/.test(fallbackStory(act1) + text + fallbackStory(actMaterial(state, 3, '2026-11-01'))))
  assert.deepEqual(growthPayload(act1, ['自由']).material.notes, ['去看海了'])
})

test('后端只收允许的材料，危机话不发给 AI', () => {
  const isUserId = id => id === 'u1'
  assert.equal(readGrowth({ userId: 'x', act: 1 }, isUserId), null)
  assert.equal(readGrowth({ userId: 'u1', act: 4 }, isUserId), null)
  const input = readGrowth({ userId: 'u1', act: 2, material: { days: 5, chosen: 3, notes: ['去看海了', '想死', '<b>x</b>'], struck: '周末也别停', keywords: ['自由'] } }, isUserId)
  assert.equal(input.material.notes.length, 2)
  assert.equal(input.material.notes[0], '去看海了')
  assert.ok(!input.material.notes.includes('想死'))
  assert.ok(input.material.notes.every(note => !/[<>]/.test(note)))
  assert.ok(isValidGrowth({ story: '一段话' }))
  assert.ok(!isValidGrowth({ story: '' }))
  assert.ok(!isValidGrowth({ story: 'x'.repeat(201) }))
})

test('换装：每套衣服都有一句话和一件想做的事，放进想做只放一次', () => {
  for (const item of WARDROBE) assert.ok(item.line && item.wish, item.id)
  const messages = wearMessages('ski')
  assert.equal(messages.length, 2)
  assert.match(messages[0].text, /滑雪服/)
  assert.equal(messages[1].card, 'outfit')
  const state = { wants: [] }
  const once = addWish(state, 'ski')
  assert.equal(once.wants[0].title, '去滑一次雪')
  assert.ok(hasWish(once, 'ski'))
  assert.equal(addWish(once, 'ski'), null)
  assert.deepEqual(wearMessages('nope'), [])
})
