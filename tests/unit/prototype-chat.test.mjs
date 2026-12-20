import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyResult, respond, suggestions, todayBlocks, VOICES } from '../../src/client/prototype/chat.ts'
import { REALITY, SAMPLE_BLOCKS, SAMPLE_MESSAGE, SKIP_REASONS } from '../../src/client/prototype/sample.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

// 和页面一样：把回复里的消息追加进聊天记录，再合并状态变化。
function step(state, action, voice = 'generic') {
  const reply = respond(action, state, voice)
  return { state: { ...state, ...reply.patch, chat: [...state.chat, ...reply.messages] }, reply }
}
const cardsOf = (reply) => reply.messages.filter((m) => m.card).map((m) => m.card)
const textOf = (reply) => reply.messages.filter((m) => m.text).map((m) => m.text).join('\n')
const firstChip = (state) => suggestions(state).find((s) => s.action)

for (const voice of ['generic', 'dj']) {
  test(`只点快捷按钮就能走完评委路线（${voice}）`, () => {
    let state = INITIAL_STATE
    let r
    ;({ state, reply: r } = step(state, { type: 'open' }, voice))
    assert.ok(r.messages.length > 0)

    // 评委路线的顺序（SPEC 补充 v1.33 §5）：先丢杂事，再排进本周
    assert.equal(firstChip(state).action.type, 'useSampleMessage')
    assert.ok(firstChip(state).label.startsWith('丢杂事'))
    ;({ state, reply: r } = step(state, firstChip(state).action, voice))
    assert.deepEqual(cardsOf(r), ['tasks'])
    assert.equal(state.tasks, null, '确认之前不算收进来')

    ;({ state, reply: r } = step(state, { type: 'confirmTasks' }, voice))
    assert.equal(state.tasks.length, 5)
    assert.deepEqual(cardsOf(r), [], '没有课表时先要课表，不做现实检查')
    assert.ok(textOf(r).includes(VOICES[voice].needCourses[0]))

    assert.equal(firstChip(state).action.type, 'useSampleCourses')
    assert.ok(firstChip(state).label.startsWith('排进本周'))
    ;({ state, reply: r } = step(state, firstChip(state).action, voice))
    assert.equal(state.coursesConfirmed, true)
    assert.deepEqual(cardsOf(r), ['courses', 'reality'])
    assert.ok(textOf(r).includes(String(REALITY.neededHours - REALITY.availableHours)))
    assert.deepEqual(suggestions(state), [], '现实检查要在卡片上选')

    ;({ state, reply: r } = step(state, { type: 'choose', option: 'cut' }, voice))
    assert.equal(state.gapChoice, 'cut')
    // 示例周跟着真实日期走：今天是星期几都至少有两块
    const today = todayBlocks(state)
    assert.ok(today.length >= 2, '今天至少两块')
    const [first, second] = today
    assert.equal(r.messages.find((m) => m.card === 'pack').ref, first.id)
    assert.equal(state.lastPushed, first.id)

    assert.equal(firstChip(state).label, '做完了')
    ;({ state, reply: r } = step(state, firstChip(state).action, voice))
    assert.deepEqual(state.logs[first.id], { result: 'done' })
    assert.equal(state.evidenceCount, 1)
    assert.ok(cardsOf(r).includes('evidence'))

    assert.equal(firstChip(state).action.type, 'startPack')
    assert.equal(firstChip(state).label, '帮我开头')
    ;({ state, reply: r } = step(state, firstChip(state).action, voice))
    assert.equal(r.messages.find((m) => m.card === 'pack').ref, second.id)
    ;({ state, reply: r } = step(state, { type: 'text', text: '没做 太累了' }, voice))
    assert.deepEqual(state.logs[second.id], { result: 'skipped', reason: SKIP_REASONS[1] })
    assert.equal(state.evidenceCount, 1)
    // 剩下的块（周末多一块）都标完，才算今天的都处理完了
    for (const block of today.slice(2)) ({ state, reply: r } = step(state, { type: 'result', result: { result: 'done' } }, voice))
    assert.ok(textOf(r).includes(VOICES[voice].allDoneToday[0]))

    assert.equal(firstChip(state).action.type, 'fastForward')
    ;({ state, reply: r } = step(state, firstChip(state).action, voice))
    assert.equal(state.fastForwarded, true)
    assert.deepEqual(cardsOf(r), ['review'])
    assert.ok(suggestions(state).some((s) => s.action?.type === 'direction'))
  })
}

test('随手打字：分身能猜对意图', () => {
  const ready = { ...INITIAL_STATE, coursesConfirmed: true, tasks: [], gapChoice: 'help' }
  const cases = [
    [INITIAL_STATE, SAMPLE_MESSAGE, 'tasks'],
    [INITIAL_STATE, '我想每周练 3 次英语', 'tasks'],
    [INITIAL_STATE, '周五要交作业', 'tasks'],
    [INITIAL_STATE, '周五晚上要交用户研究的小组报告，下周三课上展示', 'tasks'],
    [INITIAL_STATE, '11月20号前把开题报告发给导师', 'tasks'],
    [INITIAL_STATE, '星期四下午考数据分析', 'tasks'],
    [INITIAL_STATE, '给你看看我的课表', 'courses'],
    [ready, '我想换个方向', 'link'],
    [ready, '看看本周', 'link'],
    [ready, '这周怎么样 快进一下', 'review'],
    [ready, '那就开始吧', 'pack'],
  ]
  for (const [state, text, card] of cases) {
    const reply = respond({ type: 'text', text }, state, 'generic')
    assert.ok(cardsOf(reply).includes(card), `${text} → ${cardsOf(reply)}`)
    assert.equal(reply.messages[0].text, text, '我说的原话显示在自己的气泡里')
  }
  const chitchat = respond({ type: 'text', text: '你好呀' }, INITIAL_STATE, 'generic')
  assert.deepEqual(cardsOf(chitchat), [])
  assert.ok(textOf(chitchat).includes(VOICES.generic.fallback[0]))
})

test('通知里带“完成”二字时当成收件箱，不会误判成打卡', () => {
  const state = { ...INITIAL_STATE, coursesConfirmed: true, tasks: [], gapChoice: 'cut', lastPushed: 'b1' }
  const reply = respond({ type: 'text', text: '各位同学请在本周五之前完成小组报告并提交到学习通 谢谢配合' }, state, 'generic')
  assert.deepEqual(cardsOf(reply), ['tasks'])
  assert.deepEqual(reply.patch, {})
})

test('还没有安排时说“做完了”：不记录，提示先把事情发过来', () => {
  const reply = respond({ type: 'text', text: '做完了' }, INITIAL_STATE, 'generic')
  assert.deepEqual(reply.patch, {})
  assert.ok(textOf(reply).includes(VOICES.generic.needTasks[0]))
})

test('危机信号：跳出角色给求助渠道，原话不保存，状态不变', () => {
  for (const voice of ['generic', 'dj']) {
    const text = '最近真的不想活了'
    const reply = respond({ type: 'text', text }, INITIAL_STATE, voice)
    assert.deepEqual(cardsOf(reply), ['crisis'])
    assert.ok(!JSON.stringify(reply.messages).includes(text))
    assert.equal(reply.messages.filter((m) => m.from === 'pet' && m.text).length, 0, '不用分身的口吻说话')
    assert.deepEqual(reply.patch, {})
  }
})

test('重复操作不会重复生效', () => {
  const ready = { ...INITIAL_STATE, coursesConfirmed: true, tasks: [], gapChoice: 'cut' }
  assert.deepEqual(respond({ type: 'choose', option: 'help' }, ready, 'generic').messages, [])
  assert.deepEqual(respond({ type: 'confirmTasks' }, ready, 'generic').messages, [])
  const done = { ...ready, logs: { b1: { result: 'done' } } }
  assert.deepEqual(applyResult(done, 'b1', { result: 'skipped', reason: 'x' }, 'generic').patch, {})
})

test('超过 30 字的长消息一律先当收件箱，即使里面有“完成了”', () => {
  const state = { ...INITIAL_STATE, coursesConfirmed: true, tasks: [], gapChoice: 'cut', lastPushed: 'b1' }
  const text = '请已经完成了选课的同学忽略本消息 没完成的同学请在下周一中午前联系教务处 逾期不再受理'
  assert.ok(text.length >= 30)
  const reply = respond({ type: 'text', text }, state, 'generic')
  assert.deepEqual(cardsOf(reply), ['tasks'])
  assert.deepEqual(reply.patch, {}, '不会被当成“做完了”记录')
})

// 大J的说话规则（digital-twin 的 core.md 和 style_profile.md）：不用逗号句号，不说这些词。
const BANNED = ['哦', '唉', '呜呜', '啊这', '宝子', '家人们', '姐妹', '亲', '超级', '超爱', '超喜欢', '绝绝子', 'yyds', '救命', '好耶', '摸摸头', '乖乖', '饿饿', '细说细说', '嗯呢']

function allLines(lines) {
  const block = SAMPLE_BLOCKS[0]
  return [
    ...lines.greet, ...lines.coursesDone, ...lines.alreadyCourses, ...lines.askInbox, ...lines.tasksFound(5, 3), ...lines.tasksFound(5, 0),
    ...lines.tasksConfirmed, ...lines.reality(12, 14), ...Object.values(lines.chosen).flat(), ...lines.planned, ...lines.push(block),
    ...lines.done, ...lines.skipped, ...lines.allDoneToday, ...lines.skipAhead, ...lines.fastForward, ...lines.fallback, ...lines.direction, ...lines.week,
    ...lines.needCourses, ...lines.needTasks, ...lines.today([]), ...lines.today(['14:00 英语']),
    ...lines.idle, ...lines.hello, ...SAMPLE_BLOCKS.flatMap((b) => [...lines.remind(b, 5), ...lines.remind(b, 0)]),
  ]
}

test('大J的台词符合她的说话规则', () => {
  const lines = allLines(VOICES.dj)
  for (const line of lines) {
    assert.ok(!/[，。,]/.test(line), `有逗号或句号：${line}`)
    for (const word of BANNED) assert.ok(!line.includes(word), `出现了“${word}”：${line}`)
    assert.ok(line.length <= 35, `太长了：${line}`)
  }
  const emoji = lines.filter((line) => /\p{Extended_Pictographic}/u.test(line)).length
  assert.ok(emoji <= Math.ceil(lines.length / 5), 'emoji 大约每五句最多一次')
})

test('两种语气的台词都齐全', () => {
  assert.deepEqual(Object.keys(VOICES.dj).sort(), Object.keys(VOICES.generic).sort())
  for (const voice of ['dj', 'generic']) assert.ok(allLines(VOICES[voice]).every((line) => line.trim().length > 0))
})

test('发照片：按评委路线猜——先当通知截图，事情收好了还没课表时当课表截图；照片显示在自己的气泡里', () => {
  const image = 'data:image/jpeg;base64,AAAA'
  const first = respond({ type: 'image', image }, INITIAL_STATE, 'generic')
  assert.equal(first.messages[0].image, image)
  assert.equal(first.messages[0].from, 'me')
  assert.deepEqual(cardsOf(first), ['tasks'])
  assert.deepEqual(first.patch, {}, '确认之前不算收进来')

  const second = respond({ type: 'image', image }, { ...INITIAL_STATE, tasks: [] }, 'dj')
  assert.equal(second.messages[0].image, image)
  assert.ok(cardsOf(second).includes('courses'))
  assert.equal(second.patch.coursesConfirmed, true)

  const third = respond({ type: 'image', image }, { ...INITIAL_STATE, tasks: [], coursesConfirmed: true }, 'dj')
  assert.deepEqual(cardsOf(third), ['tasks'])
})

test('AI 判断为闲聊时，直接用 AI 的话回复，不碰原型状态', async () => {
  const { respondWithAnswer } = await import('../../src/client/prototype/chat.ts')
  const reply = respondWithAnswer('今天好累', { intent: 'chat', reply: '累了就先歇会儿。\n我在。' }, INITIAL_STATE, 'generic')
  assert.deepEqual(reply.messages.map((m) => [m.from, m.text]), [['me', '今天好累'], ['pet', '累了就先歇会儿。'], ['pet', '我在。']])
  assert.deepEqual(reply.patch, {})
})

test('AI 判断为要做事时，先回 AI 的一句，再走原来的流程', async () => {
  const { respondWithAnswer } = await import('../../src/client/prototype/chat.ts')
  const reply = respondWithAnswer('周五前交论文初稿', { intent: 'inbox', reply: '收到，我拆一下。' }, INITIAL_STATE, 'generic')
  assert.equal(reply.messages[0].text, '周五前交论文初稿')
  assert.equal(reply.messages[1].text, '收到，我拆一下。')
  assert.deepEqual(cardsOf(reply), ['tasks'])

  const courses = respondWithAnswer('我发一下课表', { intent: 'courses', reply: '好。' }, INITIAL_STATE, 'generic')
  assert.equal(courses.patch.coursesConfirmed, true)
})

test('发给 AI 的上下文只带文字消息，最多 8 句', async () => {
  const { chatContext } = await import('../../src/client/prototype/chat.ts')
  const chat = [
    ...Array.from({ length: 10 }, (_, i) => ({ id: `t${i}`, from: i % 2 ? 'pet' : 'me', text: `第${i}句` })),
    { id: 'c', from: 'pet', card: 'tasks' },
    { id: 'i', from: 'me', image: 'data:image/png;base64,AAAA' },
  ]
  const context = chatContext({ ...INITIAL_STATE, chat })
  assert.equal(context.history.length, 8)
  assert.equal(context.history.at(-1).text, '第9句')
  assert.deepEqual(context.progress, { coursesConfirmed: false, hasTasks: false, today: [] })
})

// 每天的循环（SPEC 补充 v1.25 §1.7）
test('晚上一问：选“换成了别的想做的事”写一句话和心情，当天日子里出现这一行，TA 回一句', async () => {
  const { dayPromptMessages, pendingAsk } = await import('../../src/client/prototype/chat.ts')
  const { TODAY } = await import('../../src/client/prototype/sample.ts')
  let state = { ...INITIAL_STATE, chat: dayPromptMessages('evening', TODAY, 'generic') }
  assert.deepEqual(pendingAsk(state, 'generic'), VOICES.generic.dayAsk)
  let r
  ;({ state, reply: r } = step(state, { type: 'recordDay', entry: { day: TODAY, status: 'chosen_other', note: '去滑雪了', feeling: 'great', feelingNote: null, source: 'evening' } }))
  assert.equal(state.dayLog[TODAY].note, '去滑雪了')
  assert.ok(textOf(r).includes('去滑雪了'))
  assert.equal(pendingAsk(state, 'generic'), null, '答过以后气泡不再提醒')
})

test('落空追问：选“去做别的想做的事了”接着问一句话，当晚不再问；其他原因记进没做的原因', async () => {
  const { GAP_OTHER } = await import('../../functions/days.mjs')
  const { TODAY } = await import('../../src/client/prototype/sample.ts')
  let { state, reply } = step(INITIAL_STATE, { type: 'gapReason', blockId: 'b1', reason: GAP_OTHER })
  assert.equal(state.logs.b1.reason, GAP_OTHER)
  assert.deepEqual(cardsOf(reply), ['day'])
  assert.ok(state.prompted.includes(`evening:${TODAY}`))
  ;({ state } = step(INITIAL_STATE, { type: 'gapReason', blockId: 'b1', reason: '太累了' }))
  assert.deepEqual(state.logs.b1, { result: 'skipped', reason: '太累了' })
  assert.equal(state.prompted.length, 0)
})

test('启动包选“去做别的想做的事了”也接到日子', () => {
  const state = { ...INITIAL_STATE, gapChoice: 'cut' }
  const reply = applyResult(state, 'b1', { result: 'skipped', reason: SKIP_REASONS.at(-1) }, 'generic')
  assert.ok(reply.messages.some((m) => m.card === 'day' && m.label === 'other'))
})

test('聊天里说“今天去滑雪了”：先问要不要记上，确认后才写入', () => {
  let { state, reply } = step(INITIAL_STATE, { type: 'text', text: '今天去滑雪了' })
  assert.deepEqual(cardsOf(reply), ['record'])
  assert.deepEqual(state.dayLog, {}, '还没确认，不写入')
  const card = reply.messages.find((m) => m.card === 'record')
  ;({ state } = step(state, { type: 'dismissRecord', id: card.id }))
  assert.ok(state.prompted.includes(`record-no:${card.id}`))
  assert.deepEqual(state.dayLog, {})
})

test('发 TA 的表情包：TA 回一个表情包和一句话；不存在的表情包不回', () => {
  const { reply } = step(INITIAL_STATE, { type: 'sticker', id: 'sleepy' })
  assert.deepEqual(reply.messages.map((m) => [m.from, m.sticker ?? m.text]), [['me', 'sleepy'], ['pet', 'sleepy'], ['pet', '困了就先歇会儿，我等你。']])
  assert.equal(step(INITIAL_STATE, { type: 'sticker', id: 'nope' }).reply.messages.length, 0)
})

test('表情包图片都在', async () => {
  const { existsSync } = await import('node:fs')
  for (const id of ['happy', 'think', 'sleepy', 'hi', 'lazy']) {
    assert.ok(existsSync(new URL(`../../public/stickers/${id}.png`, import.meta.url)), id)
  }
})

// SPEC 补充 v1.47：原型还读不懂自己的消息和截图，拆出来的是示例任务——要先说清楚，不能装作读懂了。
for (const voice of ['generic', 'dj']) {
  test(`自己发的消息：先说这一版读不懂，再摆出示例群消息（${voice}）`, () => {
    const own = respond({ type: 'text', text: '下周一前把实验报告交给助教，周四晚上组会' }, INITIAL_STATE, voice)
    assert.ok(cardsOf(own).includes('tasks'))
    const said = textOf(own)
    assert.ok(said.includes('原型'), said)
    assert.ok(said.includes(SAMPLE_MESSAGE), '示例原文要摆出来')
    // 说明要在“找到几件事”之前
    const texts = own.messages.map((m) => m.text ?? '')
    assert.ok(texts.findIndex((t) => t.includes('原型')) < texts.findIndex((t) => t.includes('找到')))

    const photo = respond({ type: 'image', image: 'data:image/png;base64,AAAA' }, INITIAL_STATE, voice)
    assert.ok(textOf(photo).includes('原型'))

    // 点示例按钮、示例原文：不多说
    for (const action of [{ type: 'useSampleMessage' }, { type: 'useSampleMessage', withHabit: true }, { type: 'text', text: SAMPLE_MESSAGE }]) {
      assert.ok(!textOf(respond(action, INITIAL_STATE, voice)).includes('原型'), JSON.stringify(action))
    }
  })

  test(`自己的课表截图：说先用示例课表、自己的课去本周标签填（${voice}）`, () => {
    const withTasks = { ...INITIAL_STATE, tasks: [] }
    const reply = respond({ type: 'image', image: 'data:image/png;base64,AAAA' }, withTasks, voice)
    assert.ok(cardsOf(reply).includes('courses'))
    assert.ok(textOf(reply).includes('原型'))
    assert.ok(textOf(reply).includes('.ics'))
    assert.ok(!textOf(respond({ type: 'useSampleCourses' }, withTasks, voice)).includes('原型'))
  })
}
