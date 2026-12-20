import assert from 'node:assert/strict'
import { test } from 'node:test'
import { STRIKABLE, answerEvent, deliverEvent, dueEvent, eventLines, eventOptions, pendingEvent } from '../../src/client/story/events.ts'
import { pendingAsk } from '../../src/client/prototype/chat.ts'
import { TODAY, WEEK_DAYS } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE, INITIAL_STORY } from '../../src/client/prototype/types.ts'

// 小事件（SPEC 补充 v1.30）
const base = (patch = {}, story = {}) => ({ ...INITIAL_STATE, chat: [{ id: 'g', from: 'pet', text: '嗨' }], ...patch, story: { ...INITIAL_STORY, ...story } })
const other = (day, note, extra = {}) => ({ day, status: 'chosen_other', note, source: 'evening', createdAt: '', ...extra })

test('第一幕：第 1 天不来，第 2 天问背单词，第 8 天说记不清；一天最多一个', () => {
  assert.equal(dueEvent(base(), { chapter: 1, day: 1 }), null)
  assert.equal(dueEvent(base(), { chapter: 1, day: 2 }), 'words')
  const delivered = { ...base(), ...deliverEvent(base(), 'words') }
  assert.equal(dueEvent(delivered, { chapter: 1, day: 8 }), null, '今天已经来过一个')
  assert.equal(dueEvent(delivered, { chapter: 1, day: 8, today: '2099-01-01' }), 'forget')
  assert.equal(dueEvent(base({}, { events: ['words', 'forget'] }), { chapter: 1, day: 9, today: '2099-01-01' }), null, '每个只来一次')
})

test('第一次“换成了别的想做的事”最先回应；模拟的日子不算', () => {
  const real = base({ dayLog: { '2026-11-10': other('2026-11-10', '去滑雪了') } })
  assert.equal(dueEvent(real, { chapter: 1, day: 3 }), 'offList')
  assert.deepEqual(eventLines('offList', real), ['去滑雪了？', '……清单上没有这一项。'])
  const simulated = base({ dayLog: { '2026-11-10': other('2026-11-10', '模拟', { isSimulated: true }) } })
  assert.equal(dueEvent(simulated, { chapter: 1, day: 3 }), 'words')
})

test('事件来了：TA 说话、跟一张按钮卡片；气泡提醒还没回答的', () => {
  const state = base()
  const next = { ...state, ...deliverEvent(state, 'words') }
  const card = next.chat.at(-1)
  assert.equal(card.card, 'event')
  assert.equal(card.ref, 'words')
  assert.deepEqual(next.story.events, ['words'])
  assert.equal(next.story.eventDay, TODAY)
  assert.deepEqual(pendingEvent(next), { key: 'words', id: 'words' })
  assert.deepEqual(pendingAsk(next, 'generic'), ['清单第二条：背 50 个单词。', '今天背了吗？'])
})

test('点了按钮：你的选择在右边，TA 回一句；只能答一次', () => {
  const state = { ...base(), ...deliverEvent(base(), 'words') }
  const reply = answerEvent(state, 'words', 'words', 'dont')
  assert.equal(reply.messages[0].text, '我不想背单词')
  assert.equal(reply.messages[1].text, '……可是清单上写着。')
  const answered = { ...state, ...reply.patch }
  assert.equal(answered.story.answers.words, 'dont')
  assert.deepEqual(answerEvent(answered, 'words', 'words', 'yes').messages, [])
  assert.equal(pendingEvent(answered), null)
})

test('第二幕：没有过“换成了别的”先问一次；划掉清单每周一次', () => {
  assert.equal(dueEvent(base(), { chapter: 2, day: 15 }), 'why')
  const asked = { ...base(), ...deliverEvent(base(), 'why') }
  assert.equal(asked.story.askedWhy, true)
  const hadOther = base({ dayLog: { '2026-11-10': other('2026-11-10', '去滑雪了') } })
  assert.equal(dueEvent(hadOther, { chapter: 2, day: 15 }), 'strike')
  assert.equal(dueEvent(hadOther, { chapter: 2, day: 22 }), 'notOnList')
  // 这周划过了，下周再来
  const thisWeek = base({ dayLog: hadOther.dayLog }, { events: [`strike:${WEEK_DAYS[0]}`] })
  assert.notEqual(dueEvent(thisWeek, { chapter: 2, day: 16 }), 'strike')
  // 第一幕、第三幕都不划
  assert.notEqual(dueEvent(hadOther, { chapter: 1, day: 15 }), 'strike')
  assert.equal(dueEvent(hadOther, { chapter: 3, day: 30 }), null)
})

test('划掉一行：清单上画横线，TA 回那一行的话；划过的不再出现；都留着也行', () => {
  const state = { ...base(), ...deliverEvent(base(), 'strike') }
  const key = `strike:${WEEK_DAYS[0]}`
  assert.equal(eventOptions('strike', state).length, STRIKABLE.length + 1)
  const reply = answerEvent(state, key, 'strike', '周末也别停')
  assert.deepEqual(reply.messages.map(m => m.text), ['划掉“周末也别停”', '那周末，你想干嘛？'])
  const struck = { ...state, ...reply.patch }
  assert.deepEqual(struck.story.struck, ['周末也别停'])
  assert.ok(!eventOptions('strike', struck).some(option => option.id === '周末也别停'))
  const keep = answerEvent(state, key, 'strike', 'keep')
  assert.deepEqual(keep.patch.story.struck, [])
  // 全划完了就不再来
  assert.equal(dueEvent(base({}, { struck: [...STRIKABLE], askedWhy: true }), { chapter: 2, day: 16 }), null)
})
