import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../../functions/days.mjs'
import { respond, suggestions, todayBlocks, VOICES } from '../../src/client/prototype/chat.ts'
import { SAMPLE_BLOCKS, SAMPLE_MESSAGE, SAMPLE_TASKS, TODAY, evidenceFor } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'
import { demoAccountState } from '../../src/client/story/demoAccount.ts'
import { INTROS, introDuration } from '../../src/client/story/intros.ts'

// 3 分钟评委路线（SPEC 补充 v1.46）的几处改动
const step = (state, action, voice = 'generic') => {
  const reply = respond(action, state, voice)
  return { state: { ...state, ...reply.patch, chat: [...state.chat, ...reply.messages] }, reply }
}
const ready = () => {
  let state = { ...INITIAL_STATE }
  for (const action of [{ type: 'useSampleMessage' }, { type: 'confirmTasks' }, { type: 'useSampleCourses' }]) ({ state } = step(state, action))
  return state
}

test('示例群消息的日期跟着今天算：任务一出来不会已经过期', () => {
  const year = TODAY.slice(0, 4)
  for (const task of SAMPLE_TASKS.filter((t) => t.deadline)) {
    const day = `${year}-${task.deadline.slice(0, 5)}`
    assert.ok(day >= TODAY, `${task.title} 的截止 ${day} 早于今天 ${TODAY}`)
    assert.ok(SAMPLE_MESSAGE.includes(task.quote) || task.isHabit, `${task.title} 的原文要在群消息里`)
  }
  assert.ok(!/11月13日|11月18日/.test(SAMPLE_MESSAGE))
})

test('能力证据跟着做完的那件事走', () => {
  const english = SAMPLE_BLOCKS.find((b) => b.pack === 'english')
  const paper = SAMPLE_BLOCKS.find((b) => b.pack === 'paper')
  assert.ok(evidenceFor(english.id).summary.includes(english.title))
  assert.notEqual(evidenceFor(english.id).resumeLine, evidenceFor(paper.id).resumeLine)
  let state = ready()
  ;({ state } = step(state, { type: 'choose', option: 'cut' }))
  const first = todayBlocks(state)[0]
  const { reply } = step(state, { type: 'result', result: { result: 'done' } })
  assert.equal(reply.messages.find((m) => m.card === 'evidence').ref, first.id)
})

test('排好时间后右栏切到本周；做完第一件就能快进，并提示一句', () => {
  let state = ready()
  let reply
  ;({ state, reply } = step(state, { type: 'choose', option: 'cut' }))
  assert.equal(reply.focus, 'week')
  ;({ state, reply } = step(state, { type: 'result', result: { result: 'done' } }))
  assert.ok(todayBlocks(state).some((b) => !state.logs[b.id]), '今天还剩别的')
  assert.ok(reply.messages.some((m) => m.text === VOICES.generic.skipAhead[0]))
  const chips = suggestions(state).map((s) => s.action?.type)
  // v1.48 起后面可能跟一个“晚上那一问（演示）”
  assert.deepEqual(chips.slice(0, 2), ['startPack', 'fastForward'])
})

test('快进一周：第一幕的人补上模拟的日子，够进第二幕；之后的快进不动章节', () => {
  let state = ready()
  ;({ state } = step(state, { type: 'choose', option: 'cut' }))
  ;({ state } = step(state, { type: 'result', result: { result: 'done' } }))
  const { state: after, reply } = step(state, { type: 'fastForward' })
  assert.equal(after.fastForwarded, true)
  assert.ok(reply.messages.some((m) => m.card === 'review'))
  assert.ok(after.story.demoDays >= 14)
  assert.ok(Object.values(after.dayLog).filter((e) => e.isSimulated).length >= 5)
  const later = { ...state, story: { ...state.story, chapter: 2 } }
  assert.deepEqual(step(later, { type: 'fastForward' }).state.story, later.story)
})

test('演示账号：三幕走完、有随身物和模拟的日子，这周的事已经排好', () => {
  const state = demoAccountState('generic')
  assert.equal(state.story.chapter, 4)
  assert.ok(state.story.letterRead)
  for (const key of ['2', '3', '4']) assert.ok(state.story.enteredAt[key])
  assert.ok(state.keepsakes.some((k) => k.from === '第二幕'), '第二幕带回了一件东西')
  const days = Object.values(state.dayLog)
  assert.ok(days.length >= 28 && days.every((e) => e.isSimulated), '日子都标模拟')
  assert.ok(days.some((e) => e.note && e.memoryText))
  assert.ok(state.adventures.length >= 3 && state.adventures.every((a) => a.isSimulated))
  assert.equal(state.wallet.wearing.outfit, 'cardigan')
  assert.ok(state.chat[0].text.includes('演示'))
  assert.equal(suggestions(state)[0].action.type, 'startPack')
  assert.ok(Object.keys(state.dayLog).every((day) => day < TODAY && day >= addDays(TODAY, -60)))
})

test('开场动画缩短：序章 ≤ 16 秒，第一幕 ≤ 9 秒', () => {
  assert.ok(introDuration('prologue') <= 16000)
  assert.ok(introDuration('act1') <= 9000)
  assert.ok(INTROS.prologue.every((shot) => shot.durationMs === null || shot.durationMs >= 1500))
})

// v1.48：晚上一问白天也能演示；第三幕对话里有信的入口；第一封信是不是 AI 写的
test('晚上那一问（演示）：主线按钮后面多一个，点了马上问“今天是你选的吗”，回答后就不再出现', async () => {
  const { respond, suggestions, canAskEvening } = await import('../../src/client/prototype/chat.ts')
  const step = (state, action) => {
    const reply = respond(action, state, 'generic')
    return { ...state, ...reply.patch, chat: [...state.chat, ...reply.messages], _reply: reply }
  }
  let state = { ...INITIAL_STATE, chat: [{ id: 'hi', from: 'pet', text: '你好' }] }
  assert.ok(canAskEvening(state))
  const chips = suggestions(state)
  assert.equal(chips[0].action.type, 'useSampleMessage', '主线按钮还在最前面')
  assert.equal(chips.at(-1).action.type, 'askEvening')

  state = step(state, { type: 'askEvening' })
  const dayCard = state._reply.messages.find((m) => m.card === 'day')
  assert.ok(dayCard && dayCard.ref === TODAY && dayCard.label === 'evening')
  assert.ok(state.prompted.includes(`evening:${TODAY}`), '记下问过了，到点不会再问一遍')
  assert.ok(!suggestions(state).some((s) => s.action?.type === 'askEvening'))

  // 今天已经记过日子：不出按钮；硬点也只说记过了
  const recorded = { ...INITIAL_STATE, dayLog: { [TODAY]: { day: TODAY, status: 'chosen_plan', note: null, createdAt: 'x' } } }
  assert.ok(!canAskEvening(recorded))
  assert.ok(!respond({ type: 'askEvening' }, recorded, 'generic').messages.some((m) => m.card === 'day'))
  // 现实检查要在卡片上选时不加按钮
  assert.deepEqual(suggestions({ ...INITIAL_STATE, tasks: [], coursesConfirmed: true }), [])
})

test('第三幕：对话里有一张“打开 TA 写的信”的卡片', async () => {
  const { enterChapter } = await import('../../src/client/story/enter.ts')
  const patch = enterChapter({ ...INITIAL_STATE, story: { ...INITIAL_STATE.story, chapter: 3 } }, 'act3', 0, 'generic')
  assert.ok(patch.chat.some((m) => m.card === 'letter'))
})

test('第一封信：AI 写的才标“由 AI 写成”，备用信不标', async () => {
  const { FALLBACK_LETTER, isAiLetter } = await import('../../functions/letter.mjs')
  assert.equal(isAiLetter(FALLBACK_LETTER), false)
  assert.equal(isAiLetter(`  ${FALLBACK_LETTER}\n`), false)
  assert.equal(isAiLetter(''), false)
  assert.equal(isAiLetter('嗨，我是你未来的自己。'), true)
})
