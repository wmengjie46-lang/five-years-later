import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ADVENTURES, ADVENTURE_POINTS, SAFETY_NOTE, WANT_PREFIX, cleanAdventureNote, drawAdventure } from '../../functions/adventures.mjs'
import { isKeepsake } from '../../functions/keepsakes.mjs'
import { WARDROBE } from '../../functions/rewards.mjs'
import { adventureDue, cardOf, decodeSlot, declineAdventure, demoAdventures, offerAdventure, recordAdventure, scheduleAdventure, swapAdventure } from '../../src/client/prototype/adventure.ts'
import { TODAY, WEEK_DAYS } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

const base = (patch = {}) => ({ ...INITIAL_STATE, chat: [{ id: 'hello', from: 'pet', text: '你好' }], ...patch })
const lastCard = (state) => [...state.chat].reverse().find((message) => message.card === 'adventure')

test('小冒险卡库：图标都是随身物、衣服都在衣柜里、不重名、都有安全提示', () => {
  assert.ok(ADVENTURES.length >= 15)
  assert.equal(new Set(ADVENTURES.map((item) => item.id)).size, ADVENTURES.length)
  for (const item of ADVENTURES) {
    assert.ok(isKeepsake(item.icon), item.id)
    if (item.outfit) assert.ok(WARDROBE.some((outfit) => outfit.id === item.outfit), item.id)
    assert.ok(item.title.length <= 18, item.title)
    assert.ok(item.minutes > 0 && item.minutes <= 180)
  }
  assert.match(SAFETY_NOTE, /白天/)
  assert.equal(cleanAdventureNote('  好  玩 '), '好 玩')
  assert.equal(cleanAdventureNote('x'.repeat(100)).length, 60)
})

test('抽卡：想做清单优先一部分，去过和跳过的不抽，都去过了可以重复', () => {
  const wants = [{ id: 'w1', title: '去滑雪' }]
  assert.equal(drawAdventure({ wants }, 0.1), `${WANT_PREFIX}w1`)
  assert.notEqual(drawAdventure({ wants }, 0.5), `${WANT_PREFIX}w1`)
  const done = ADVENTURES.slice(1).map((item) => item.id)
  assert.equal(drawAdventure({ done }, 0.9), ADVENTURES[0].id)
  assert.ok(ADVENTURES.some((item) => item.id === drawAdventure({ done: ADVENTURES.map((item) => item.id) }, 0.3)))
  assert.notEqual(drawAdventure({ skip: [ADVENTURES[0].id] }, 0), ADVENTURES[0].id)
})

test('周五到周日、这周没约过、今天没有小事件，TA 才主动约', () => {
  const state = base({ gapChoice: 'cut' })
  assert.equal(adventureDue(state, { today: TODAY, weekday: 4, week: 'w' }), true)
  assert.equal(adventureDue(state, { today: TODAY, weekday: 2, week: 'w' }), false)
  assert.equal(adventureDue({ ...state, adventureWeek: 'w' }, { today: TODAY, weekday: 5, week: 'w' }), false)
  assert.equal(adventureDue({ ...state, story: { ...state.story, eventDay: TODAY } }, { today: TODAY, weekday: 5, week: 'w' }), false)
  assert.equal(adventureDue({ ...state, chat: [] }, { today: TODAY, weekday: 5, week: 'w' }), false)
  // v1.53：这周的事还没排好（刚建完档）不约
  assert.equal(adventureDue({ ...state, gapChoice: null }, { today: TODAY, weekday: 5, week: 'w' }), false)
})

test('约一次：对话里多一句话和一张卡，空档在周末，记下这周约过了', () => {
  const state = base()
  const next = { ...state, ...offerAdventure(state, { random: 0.5 }) }
  const message = lastCard(next)
  assert.ok(message && cardOf(next, message.ref))
  assert.equal(next.adventureWeek, WEEK_DAYS[0])
  const slot = decodeSlot(message.label)
  if (slot) assert.ok(slot.weekday >= 5 && slot.start < slot.end)
})

test('去过了：地图多一个点，今天算自己选的日子，光点每天只给一次，同一张卡不记两次', () => {
  const state = base()
  const offered = { ...state, ...offerAdventure(state, { random: 0.5 }) }
  const message = lastCard(offered)
  const done = { ...offered, ...recordAdventure(offered, message, '  风很大  ', new Date('2026-11-20T10:00:00Z'), TODAY) }
  assert.equal(done.adventures.length, 1)
  assert.equal(done.adventures[0].note, '风很大')
  assert.equal(done.dayLog[TODAY].status, 'chosen_other')
  assert.equal(done.wallet.ledger[`adv:${TODAY}`], ADVENTURE_POINTS)
  assert.ok(done.adventureClosed.includes(message.id))
  assert.deepEqual(recordAdventure(done, message, '再记一次'), {})

  // 今天已经记过日子：不改那天的记录；第二次小冒险不再给光点
  const again = { ...done, ...swapAdventure({ ...done, adventureClosed: [] }, 'other', 0.7) }
  const second = lastCard(again)
  const twice = { ...again, ...recordAdventure(again, second, '', new Date(), TODAY) }
  assert.equal(twice.adventures.length, 2)
  assert.equal(twice.dayLog[TODAY].note, '风很大')
  assert.equal(Object.keys(twice.wallet.ledger).filter((key) => key.startsWith('adv:')).length, 1)
})

test('排进周末：放进想做清单和本周，只排一次；换一张不会再抽到刚才那张；这周不了就收起', () => {
  const state = base()
  const offered = { ...state, ...offerAdventure(state, { random: 0.5 }) }
  const message = lastCard(offered)
  if (message.label) {
    const scheduled = { ...offered, ...scheduleAdventure(offered, message) }
    assert.equal(scheduled.wants.length, 1)
    assert.equal(scheduled.wantBlocks.length, 1)
    assert.equal(scheduled.wantBlocks[0].week, WEEK_DAYS[0])
    assert.deepEqual(scheduleAdventure(scheduled, message), {})
  }
  const swapped = { ...offered, ...swapAdventure(offered, message.id, 0.5) }
  assert.notEqual(lastCard(swapped).ref, message.ref)
  assert.ok(swapped.adventureClosed.includes(message.id))
  const declined = { ...offered, ...declineAdventure(offered, message.id) }
  assert.ok(declined.adventureClosed.includes(message.id))
})

test('演示补的地方标“模拟”，不给光点，不记日子', () => {
  const state = base()
  const demo = { ...state, ...demoAdventures(state) }
  assert.equal(demo.adventures.length, 3)
  assert.ok(demo.adventures.every((item) => item.isSimulated))
  assert.deepEqual(demo.wallet.ledger, {})
  assert.deepEqual(demo.dayLog, {})
})
