// 聊天原型的“大脑”：把你说的话或点的按钮，变成分身的回复和原型状态的变化。
// 文字消息先交给后端的 AI 判断意图并用分身口吻回一句（SPEC 补充 v1.18），再由这里的代码执行动作；
// AI 不可用时（演示模式、额度用完、网络失败）退回关键词猜意图。
import { hasCrisisSignal } from '../../../functions/safety.mjs'
import { FEELING_LABELS, GAP_OTHER, STATUS_LABELS, dayReply, gapQuestion, recordGuess } from '../../../functions/days.mjs'
import { blocksAvoiding, coursesForWeek } from './courses.ts'
import { REALITY, SAMPLE_BLOCKS, SAMPLE_COURSES, SAMPLE_HABIT, SAMPLE_MESSAGE, SAMPLE_TASKS, SKIP_REASONS, TODAY, TODAY_WEEKDAY, WEEK_DAYS } from './sample.ts'
import type { TimeBlock } from './sample.ts'
import type { BlockResult, ChatMessage, DayEntry, PrototypeState } from './types.ts'
import { answerEvent, eventLines } from '../story/events.ts'
import type { EventId } from '../story/events.ts'
import { demoNext } from '../story/demo.ts'
import { addDays } from '../../../functions/days.mjs'

export type Voice = 'dj' | 'generic'

export type Action =
  | { type: 'open' }
  | { type: 'text'; text: string }
  | { type: 'useSampleCourses' }
  | { type: 'useSampleMessage'; withHabit?: boolean }
  | { type: 'confirmTasks' }
  | { type: 'choose'; option: string }
  | { type: 'startPack' }
  | { type: 'result'; result: BlockResult }
  | { type: 'fastForward' }
  | { type: 'today' }
  | { type: 'week' }
  | { type: 'direction' }
  // 发来一张照片：还没有课表时当成课表截图，有了以后当成通知截图（原型里都返回示例结果）
  | { type: 'image'; image: string }
  // 每天的循环（SPEC 补充 v1.25 §1.7）：回答晚上一问、落空追问选了原因、聊天里顺手记的那句不记
  | { type: 'recordDay'; entry: Omit<DayEntry, 'createdAt'> }
  | { type: 'gapReason'; blockId: string; reason: string }
  | { type: 'dismissRecord'; id: string }
  // 卡片里写的一句话命中危机信号：不保存，跳出角色
  | { type: 'crisisNote' }
  // 发一个 TA 的表情包（v1.28）
  | { type: 'sticker'; id: string }
  // 小事件的按钮（v1.30）
  | { type: 'eventAnswer'; key: string; id: EventId; option: string }
  // 演示：现在就问晚上那一问（v1.48）。真的“晚上一问”要到设置里的时间（默认 21:30）才来，白天的评委等不到
  | { type: 'askEvening' }

export interface Reply {
  messages: ChatMessage[]
  patch: Partial<PrototypeState>
  // 回复发出后，主界面右栏切到哪一项（v1.46：排好时间后切到“本周”）
  focus?: 'week'
}

export interface Suggestion {
  label: string
  action?: Action
}

interface Lines {
  greet: string[]
  coursesDone: string[]
  alreadyCourses: string[]
  askInbox: string[]
  tasksFound: (count: number, pending: number) => string[]
  // 原型还不会读你自己发的消息和截图：先说清楚，再拿示例演示（SPEC 补充 v1.47）
  ownInbox: string[]
  ownCourses: string[]
  tasksConfirmed: string[]
  reality: (available: number, needed: number) => string[]
  chosen: Record<string, string[]>
  planned: string[]
  push: (block: TimeBlock) => string[]
  done: string[]
  skipped: string[]
  allDoneToday: string[]
  // 做完今天的第一件、还剩别的：告诉你可以直接快进（v1.46，评委路线更短）
  skipAhead: string[]
  fastForward: string[]
  fallback: string[]
  direction: string[]
  week: string[]
  needCourses: string[]
  needTasks: string[]
  today: (items: string[]) => string[]
  // 宠物趴着时偶尔冒出的气泡
  idle: string[]
  // 第一次出现、还没聊过时的招呼
  hello: string[]
  // 桌宠到点提醒：气泡第一行是事情，第二行是怎么开始
  remind: (block: TimeBlock, minutes: number) => string[]
  // 晚上一问、补问昨天、落空选了“去做别的”、聊天里顺手记
  dayAsk: string[]
  catchup: string[]
  gapOther: string[]
  recordAsk: string[]
  recordNo: string[]
}

// 大J本人账号的语气：照 digital-twin 的说话规则写，短句、不用逗号句号、停顿用空格、不说教。
const DJ: Lines = {
  greet: ['嘿嘿 我是未来的你', '就是你 只不过多走了一段路 😛', '最近有啥要做的 群消息直接丢给我 我来拆'],
  coursesDone: [`收到 这周 ${SAMPLE_COURSES.length} 节课`, '上课和睡觉的时间我都空出来了'],
  alreadyCourses: ['课表已经有啦'],
  askInbox: ['最近有啥要做的', '群消息直接转发给我就行 我来拆'],
  tasksFound: (count, pending) => [`找到 ${count} 件事`, pending ? `有 ${pending} 件截止时间我拿不准 标了待确认 你看看` : '你看看对不对'],
  ownInbox: ['你自己发的消息 这一版我还读不懂（原型）', '先拿一段示例群消息拆给你看'],
  ownCourses: ['截图我还认不出来（原型） 先用示例课表', '自己的课可以在本周标签里手填 或者导入 .ics'],
  tasksConfirmed: ['欧了 我去排一下'],
  reality: (available, needed) => [`我算了一下 这周能用 ${available} 小时`, `这些事要 ${needed} 小时 差 ${needed - available} 小时`, '你想咋办'],
  chosen: {
    cut: ['行 英语这周先练 2 次 下周补回来'],
    delay: ['可以可以 开题报告那个记得跟导师说一声'],
    help: ['好 给组员的消息我写好了 到时候点一下就能复制'],
  },
  planned: ['排好了 今天就两件'],
  push: block => [`${block.start} 的「${block.title}」`, '点开就行 都给你准备好了'],
  done: ['欧了！', '一点点来 就是这样'],
  skipped: ['没事 记下了', '下次我切小一点 排到你更容易开始的时候'],
  allDoneToday: ['今天的都处理完了', '想看看一周后的样子 可以快进一下'],
  skipAhead: ['还剩一件 想先看看一周后的样子 也可以直接快进'],
  fastForward: ['周日啦 这周我给你写了封信', '这是快进出来的模拟数据 不算真的'],
  fallback: ['这个我还不太会 嘿嘿', '现在能帮你的是 收群消息 排时间 到点陪你开始'],
  direction: ['想换方向很正常', '点这里换就行'],
  week: ['这周的安排在这儿'],
  needCourses: ['排之前 先把课表给我', '我才知道你啥时候有空'],
  needTasks: ['还没收到要做的事 群消息转发给我就行'],
  today: items => (items.length ? ['今天还有', ...items] : ['今天的都处理完了']),
  idle: ['在呢', '今天想先搞定哪件', '有新的群消息丢给我就行', '累了就歇会儿 我等你', '嘿嘿 点我聊天'],
  hello: ['嘿 点我一下', '把这周要做的事交给我'],
  remind: (block, minutes) => [minutes > 0 ? `${minutes} 分钟后「${block.title}」` : `该「${block.title}」啦`, '点开始就行 都准备好了'],
  dayAsk: ['今天是你选的吗'],
  catchup: ['昨天呢', '是你选的吗'],
  gapOther: ['想做的事就好', '去干嘛啦'],
  recordAsk: ['听起来是今天的事 要记上吗'],
  recordNo: ['好 不记'],
}

// 其他用户：SPEC 里通用的“过来人”语气。
const GENERIC: Lines = {
  greet: ['你好，我是未来的你。', '最近有什么要做的？群消息直接丢给我，我来拆成任务。'],
  coursesDone: [`收到，这周 ${SAMPLE_COURSES.length} 节课。`, '上课和睡觉的时间我都空出来了。'],
  alreadyCourses: ['课表已经有了。'],
  askInbox: ['最近有什么要做的？群消息直接转发给我就行，我来拆成任务。'],
  tasksFound: (count, pending) => [`找到 ${count} 件事。`, pending ? `其中 ${pending} 件的截止时间我拿不准，标了“待确认”，你看看。` : '你看看对不对。'],
  ownInbox: ['你自己发来的消息，这一版还读不懂（原型）。先拿一段示例群消息拆给你看。'],
  ownCourses: ['截图我还认不出来（原型），先用示例课表。', '自己的课可以在本周标签里手填，或者导入 .ics。'],
  tasksConfirmed: ['好，我去排一下。'],
  reality: (available, needed) => [`我算了一下，这周能用 ${available} 小时，这些事要 ${needed} 小时，差 ${needed - available} 小时。`, '你想怎么办？'],
  chosen: {
    cut: ['好，英语这周先练 2 次，下周再补回来。'],
    delay: ['好，开题报告记得和导师说一声。'],
    help: ['好，给组员的消息我写好了，到时候一键复制。'],
  },
  planned: ['排好了，今天就两件。'],
  push: block => [`${block.start} 的「${block.title}」。`, '点开就能直接开始，都准备好了。'],
  done: ['做完了！✨', '一点点来，就是这样。'],
  skipped: ['没关系，记下了。下次我把它切小一点，排到你更容易开始的时间。'],
  allDoneToday: ['今天的都处理完了。想看看一周后的样子，可以快进一下。'],
  skipAhead: ['还剩一件。想先看看一周后的样子，也可以直接快进。'],
  fastForward: ['周日了，这周我给你写了一封信。', '这是快进出来的模拟数据，不计入真实统计。'],
  fallback: ['这个我暂时还不会。', '现在我能帮你：收群消息、排时间、到点陪你开始。'],
  direction: ['想换方向很正常，点这里就能换。'],
  week: ['这周的安排在这里。'],
  needCourses: ['排之前先把课表给我，我才知道你什么时候有空。'],
  needTasks: ['还没有要做的事。群消息直接转发给我就行。'],
  today: items => (items.length ? ['今天还有：', ...items] : ['今天的都处理完了。']),
  idle: ['我在这儿。', '今天想先完成哪一件？', '有新的群消息可以直接发我。', '累了就休息一下，我等你。', '点我聊天。'],
  hello: ['你好，点我一下。', '把这周要做的事交给我吧。'],
  remind: (block, minutes) => [minutes > 0 ? `${minutes} 分钟后：「${block.title}」` : `该开始「${block.title}」了。`, '点“开始”就行，都准备好了。'],
  dayAsk: ['今天是你选的吗？'],
  catchup: ['昨天呢？是你选的吗？'],
  gapOther: ['是想做的事就好。去做了什么？'],
  recordAsk: ['听起来是今天的事。要记上吗？'],
  recordNo: ['好，不记。'],
}

export const VOICES: Record<Voice, Lines> = { dj: DJ, generic: GENERIC }

let counter = 0
const nextId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`
const pet = (lines: string[]): ChatMessage[] => lines.map(text => ({ id: nextId(), from: 'pet', text }))
const me = (text: string): ChatMessage => ({ id: nextId(), from: 'me', text })
const card = (kind: ChatMessage['card'], extra: Partial<ChatMessage> = {}): ChatMessage => ({ id: nextId(), from: 'pet', card: kind, ...extra })

// 晚上一问 / 补问昨天：TA 问一句，下面跟一张卡片
export function dayPromptMessages(kind: 'evening' | 'catchup', day: string, voice: Voice): ChatMessage[] {
  const lines = VOICES[voice]
  return [...pet(kind === 'evening' ? lines.dayAsk : lines.catchup), card('day', { ref: day, label: kind })]
}

// 落空追问：“下午那 20 分钟英语没动，去干嘛了？”
export function gapPromptMessages(block: TimeBlock): ChatMessage[] {
  return [...pet([gapQuestion(block)]), card('gap', { ref: block.id })]
}

// 聊天里还没回答的那一问（晚上一问、补问昨天、落空追问）：角落的宠物用气泡提醒一下
export function pendingAsk(state: PrototypeState, voice: Voice): string[] | null {
  for (let i = state.chat.length - 1; i >= 0; i--) {
    const message = state.chat[i]
    if (message.card === 'day' && message.ref && !state.dayLog[message.ref]) {
      const lines = VOICES[voice]
      return message.label === 'catchup' ? lines.catchup : message.label === 'other' ? lines.gapOther : lines.dayAsk
    }
    if (message.card === 'gap' && message.ref && !state.logs[message.ref]) {
      const block = SAMPLE_BLOCKS.find(b => b.id === message.ref)
      return block ? [gapQuestion(block)] : null
    }
    if (message.card === 'event' && message.ref && message.label && state.story.answers[message.ref] === undefined) {
      return eventLines(message.label as EventId, state)
    }
  }
  return null
}

// 你发表情包，TA 回一个表情包和一句话（v1.28；v1.29 换成大J的表情包）
const STICKER_REPLIES: Record<string, { sticker: string; generic: string; dj: string }> = {
  happy: { sticker: 'happy', generic: '看到你开心，我也开心。', dj: '嘿嘿 开心' },
  think: { sticker: 'think', generic: '在想什么？说给我听听。', dj: '想啥呢 说说' },
  sleepy: { sticker: 'sleepy', generic: '困了就先歇会儿，我等你。', dj: '困了就睡 我等你' },
  hi: { sticker: 'hi', generic: '嗨！我在。', dj: '嗨 在呢' },
  lazy: { sticker: 'lazy', generic: '那就一起趴一会儿。', dj: '一起趴会儿' },
}
const sticker = (from: 'pet' | 'me', id: string): ChatMessage => ({ id: nextId(), from, sticker: id })

// 你的回答显示在右边：“换成了别的想做的事：去滑雪了 · 很开心”
export function daySummary(entry: Pick<DayEntry, 'status' | 'note' | 'feeling'>) {
  const head = entry.status === 'chosen_other' && entry.note ? entry.note : STATUS_LABELS[entry.status]
  return entry.feeling ? `${head} · ${FEELING_LABELS[entry.feeling]}` : head
}

const withPrompt = (prompted: string[], key: string) => (prompted.includes(key) ? prompted : [...prompted, key])

export function todayBlocks(state: PrototypeState) {
  const removed = REALITY.options.find(o => o.id === state.gapChoice)?.removes
  // 换成自己的课表后，和课撞上的示例时间块不排
  return blocksAvoiding(coursesForWeek(state, WEEK_DAYS[0])).filter(b => b.weekday === TODAY_WEEKDAY && b.id !== removed)
}

export function nextBlock(state: PrototypeState) {
  return todayBlocks(state).find(b => !state.logs[b.id])
}

function realityOrNeeds(state: PrototypeState, lines: Lines): ChatMessage[] {
  if (!state.coursesConfirmed) return pet(lines.needCourses)
  if (state.tasks === null) return pet(lines.askInbox)
  if (state.gapChoice === null) return [...pet(lines.reality(REALITY.availableHours, REALITY.neededHours)), card('reality')]
  return []
}

function pushNext(state: PrototypeState, lines: Lines): Reply {
  const block = nextBlock(state)
  if (!block) return { messages: pet(state.fastForwarded ? lines.today([]) : lines.allDoneToday), patch: {} }
  return { messages: [...pet(lines.push(block)), card('pack', { ref: block.id })], patch: { lastPushed: block.id } }
}

// 桌宠到点提醒后点了“开始”：聊天记录里补上这次推送和启动包卡片，和在聊天里推送的效果一样。
export function remindReply(state: PrototypeState, blockId: string, voice: Voice): Reply {
  const block = SAMPLE_BLOCKS.find(b => b.id === blockId)
  if (!block || state.logs[blockId]) return { messages: [], patch: {} }
  if (state.lastPushed === blockId) return { messages: [], patch: {} }
  return { messages: [...pet(VOICES[voice].push(block)), card('pack', { ref: blockId })], patch: { lastPushed: blockId } }
}

// 记录一次完成或没做。聊天里回复“做完了”和启动包页面上的按钮都走这里。
export function applyResult(state: PrototypeState, blockId: string, result: BlockResult, voice: Voice): Reply {
  const lines = VOICES[voice]
  if (state.logs[blockId]) return { messages: [], patch: {} }
  const logs = { ...state.logs, [blockId]: result }
  const after: PrototypeState = { ...state, logs }
  // 没做的原因是“去做别的想做的事了”：接着问一句话和心情（SPEC 补充 v1.25 §1.7）
  const other = result.result === 'skipped' && result.reason === GAP_OTHER && !state.dayLog[TODAY]
  const messages =
    result.result === 'done'
      ? [me('做完了'), ...pet(lines.done), sticker('pet', 'happy'), card('evidence', { ref: blockId })]
      : other
        ? [me(`没做：${result.reason}`), ...pet(lines.gapOther), card('day', { ref: TODAY, label: 'other' })]
        : [me(`没做：${result.reason}`), ...pet(lines.skipped)]
  if (!nextBlock(after) && !state.fastForwarded) messages.push(...pet(lines.allDoneToday))
  else if (result.result === 'done' && !state.fastForwarded && Object.keys(state.logs).length === 0) messages.push(...pet(lines.skipAhead))
  return {
    messages,
    patch: {
      logs,
      evidenceCount: result.result === 'done' ? state.evidenceCount + 1 : state.evidenceCount,
      ...(other ? { prompted: withPrompt(state.prompted, `evening:${TODAY}`) } : {}),
    },
  }
}

function skipReason(text: string) {
  if (/累|困/.test(text)) return SKIP_REASONS[1]
  if (/大|不知道|无从/.test(text)) return SKIP_REASONS[0]
  if (/忘/.test(text)) return SKIP_REASONS[3]
  if (/不想/.test(text)) return SKIP_REASONS[4]
  return SKIP_REASONS[2]
}

// 像“要做的事”的说法：截止、交东西、考试、某天之前，或者“想学/想练”这类长期目标。
const INBOX_PATTERN =
  /截止|ddl|deadline|提交|要交|交(作业|报告|论文|材料)|通知|报名|作业|报告|论文|展示|答辩|考试|复习|(周|星期)[一二三四五六日天].{0,8}(前|交|考|展示|开会)|\d+\s*(月|号)|想.{0,4}(学|练)/i

const looksLikeInbox = (text: string) => text.length >= 30 || INBOX_PATTERN.test(text)

// 原型里用关键词猜意图。顺序有讲究：长文本先当成收件箱，避免通知里的“完成”被误判成打卡。
function intentOf(text: string): Action['type'] | 'inbox' | 'done' | 'skip' | 'record' | 'fallback' {
  if (text.length >= 30) return 'inbox'
  if (/课表/.test(text)) return 'useSampleCourses'
  if (/做完|完成了|搞定|写完|读完/.test(text)) return 'done'
  if (/没做|不想做|太累|太大|没时间|忘了/.test(text)) return 'skip'
  if (/换.{0,2}方向|换个目标|不想当/.test(text)) return 'direction'
  // 收件箱关键词要在“本周”之前判断：“本周五之前提交”是一条任务，不是想看本周安排。
  if (looksLikeInbox(text)) return 'inbox'
  // “今天去滑雪了”：顺手记进今天的日子（确认后才写）。要在“今天有啥”之前判断。
  if (recordGuess(text)) return 'record'
  if (/周会|周信|这周怎么样|快进/.test(text)) return 'fastForward'
  if (/本周|这周安排|一周/.test(text)) return 'week'
  if (/开始|现在做|来吧/.test(text)) return 'startPack'
  if (/今天|安排|干啥|做什么|要做啥/.test(text)) return 'today'
  return 'fallback'
}

// 不是示例原文的（自己的消息、截图）：任务还是示例里那几件，所以先说清楚，再把示例群消息原文摆出来，
// 免得你以为是从自己那段话里拆出来的。
export const isSampleInbox = (shown: string | ChatMessage) => shown === SAMPLE_MESSAGE || shown === SAMPLE_HABIT

function parseInbox(state: PrototypeState, lines: Lines, shown: string | ChatMessage): Reply {
  const pending = SAMPLE_TASKS.filter(t => !t.isHabit && !t.deadlineConfirmed).length
  const note = state.tasks !== null ? pet(['这些之前已经收进来了']) : []
  const own = isSampleInbox(shown) ? [] : pet([...lines.ownInbox, `示例群消息：\n${SAMPLE_MESSAGE}`])
  return {
    messages: [typeof shown === 'string' ? me(shown) : shown, ...own, ...note, ...pet(lines.tasksFound(SAMPLE_TASKS.length, pending)), card('tasks')],
    patch: {},
  }
}

// 快进一周时，第一幕也顺便走完（v1.46）：补上标“模拟”的日子，章节推进和第二幕的开场动画交给 StoryLoop。
// 原型里按“今天建档”算起点（演示用户都是当天建的）；只在第一幕时做，之后的快进不动章节。
function growUp(state: PrototypeState): Partial<PrototypeState> {
  if (state.story.chapter !== 1) return {}
  const patch = demoNext(state, addDays(TODAY, -state.story.demoDays))
  return patch === 'letter' ? {} : patch
}

export function respond(action: Action, state: PrototypeState, voice: Voice): Reply {
  const lines = VOICES[voice]
  switch (action.type) {
    case 'open':
      if (state.chat.length > 0) return { messages: [], patch: {} }
      return { messages: pet(lines.greet), patch: {} }

    case 'useSampleCourses': {
      if (state.coursesConfirmed) return { messages: [me('课表'), ...pet(lines.alreadyCourses)], patch: {} }
      const after = { ...state, coursesConfirmed: true }
      const follow = after.tasks === null ? pet(lines.askInbox) : realityOrNeeds(after, lines)
      return {
        messages: [me('（发来一张课表截图 · 示例）'), ...pet(lines.coursesDone), card('courses'), ...follow],
        patch: { coursesConfirmed: true },
      }
    }

    case 'image': {
      const photo: ChatMessage = { id: nextId(), from: 'me', image: action.image }
      // 原型还不识别图片内容：按评委路线的顺序猜（SPEC 补充 v1.33 §5）——事情收好了还没课表时当成课表截图，
      // 其余当成群消息或通知截图，都返回示例结果。
      if (state.tasks !== null && !state.coursesConfirmed) {
        const reply = respond({ type: 'useSampleCourses' }, state, voice)
        return { ...reply, messages: [photo, ...pet(lines.ownCourses), ...reply.messages.slice(1)] }
      }
      return parseInbox(state, lines, photo)
    }

    case 'askEvening': {
      if (state.dayLog[TODAY]) return { messages: [me('晚上那一问'), ...pet(['今天的日子已经记过了，想改可以去日记里改。'])], patch: {} }
      const key = `evening:${TODAY}`
      return {
        messages: [me('（演示）现在就问晚上那一问'), ...dayPromptMessages('evening', TODAY, voice)],
        patch: { prompted: state.prompted.includes(key) ? state.prompted : [...state.prompted, key] },
      }
    }

    case 'useSampleMessage':
      return parseInbox(state, lines, action.withHabit ? SAMPLE_HABIT : SAMPLE_MESSAGE)

    case 'confirmTasks': {
      if (state.tasks !== null) return { messages: [], patch: {} }
      const tasks = SAMPLE_TASKS.map(task => ({ ...task }))
      const after = { ...state, tasks }
      return { messages: [me('确认'), ...pet(lines.tasksConfirmed), ...realityOrNeeds(after, lines)], patch: { tasks } }
    }

    case 'choose': {
      const option = REALITY.options.find(o => o.id === action.option)
      if (!option || state.gapChoice !== null) return { messages: [], patch: {} }
      const after = { ...state, gapChoice: option.id }
      const push = pushNext(after, lines)
      return {
        messages: [me(option.label), ...pet(lines.chosen[option.id]), ...pet(lines.planned), ...push.messages],
        patch: { gapChoice: option.id, ...push.patch },
        focus: 'week',
      }
    }

    case 'startPack': {
      const needs = realityOrNeeds(state, lines)
      if (needs.length > 0) return { messages: [me('帮我开头'), ...needs], patch: {} }
      const push = pushNext(state, lines)
      return { messages: [me('帮我开头'), ...push.messages], patch: push.patch }
    }

    case 'result': {
      const blockId = state.lastPushed && !state.logs[state.lastPushed] ? state.lastPushed : nextBlock(state)?.id
      if (!blockId || state.gapChoice === null) {
        return { messages: [me(action.result.result === 'done' ? '做完了' : '没做'), ...pet(lines.needTasks)], patch: {} }
      }
      return applyResult(state, blockId, action.result, voice)
    }

    case 'fastForward':
      if (state.tasks === null) return { messages: [me('⏩ 快进一周'), ...pet(lines.needTasks)], patch: {} }
      return {
        messages: [me('⏩ 快进一周'), ...pet(lines.fastForward), card('review')],
        patch: { fastForwarded: true, ...growUp(state) },
      }

    case 'today': {
      if (state.tasks === null || state.gapChoice === null) return { messages: [me('今天有啥'), ...realityOrNeeds(state, lines)], patch: {} }
      const items = todayBlocks(state).filter(b => !state.logs[b.id]).map(b => `${b.start} ${b.title}`)
      return { messages: [me('今天有啥'), ...pet(lines.today(items))], patch: {} }
    }

    case 'recordDay': {
      const entry: DayEntry = { ...action.entry, createdAt: new Date().toISOString() }
      return {
        messages: [me(daySummary(entry)), ...pet([dayReply(entry)])],
        patch: { dayLog: { ...state.dayLog, [entry.day]: entry } },
      }
    }

    case 'gapReason': {
      if (state.logs[action.blockId]) return { messages: [], patch: {} }
      const logs = { ...state.logs, [action.blockId]: { result: 'skipped', reason: action.reason } as BlockResult }
      if (action.reason !== GAP_OTHER) return { messages: [me(action.reason), ...pet(lines.skipped)], patch: { logs } }
      // 去做别的想做的事了：接着问一句话和心情，写进今天的日子；当天晚上的一问自动跳过
      return {
        messages: [me(action.reason), ...pet(lines.gapOther), card('day', { ref: TODAY, label: 'other' })],
        patch: { logs, prompted: withPrompt(state.prompted, `evening:${TODAY}`) },
      }
    }

    case 'dismissRecord':
      return { messages: [me('不用'), ...pet(lines.recordNo)], patch: { prompted: withPrompt(state.prompted, `record-no:${action.id}`) } }

    case 'sticker': {
      const reply = STICKER_REPLIES[action.id]
      if (!reply) return { messages: [], patch: {} }
      return { messages: [sticker('me', action.id), sticker('pet', reply.sticker), ...pet([reply[voice]])], patch: {} }
    }

    case 'crisisNote':
      return { messages: [me('（这条消息没有保存）'), card('crisis')], patch: {} }

    case 'eventAnswer':
      return answerEvent(state, action.key, action.id, action.option)

    case 'week':
      return { messages: [me('看看本周'), ...pet(lines.week), card('link', { ref: '/week', label: '打开本周安排' })], patch: {} }

    case 'direction':
      return { messages: [me('我想换个方向'), ...pet(lines.direction), card('link', { ref: '/direction', label: '换个方向' })], patch: {} }

    case 'text': {
      const text = action.text.trim()
      if (!text) return { messages: [], patch: {} }
      // 危机信号：跳出角色，不用分身的口吻；这条消息不保存。
      if (hasCrisisSignal(text)) {
        return { messages: [me('（这条消息没有保存）'), card('crisis')], patch: {} }
      }
      const intent = intentOf(text)
      if (intent === 'fallback') return { messages: [me(text), ...pet(lines.fallback)], patch: {} }
      return actOn(intent, text, state, voice)
    }
  }
}

type TextIntent = Exclude<ReturnType<typeof intentOf>, 'fallback'>

// 按意图执行动作；你的原话代替按钮标签显示在右边。
function actOn(intent: TextIntent, text: string, state: PrototypeState, voice: Voice): Reply {
  const lines = VOICES[voice]
  if (intent === 'inbox') return parseInbox(state, lines, text)
  if (intent === 'record') {
    const note = recordGuess(text) ?? text.slice(0, 50)
    // 今天已经记过了就不再问
    if (state.dayLog[TODAY]) return { messages: [me(text), ...pet(['今天的日子已经记过了，想改可以去“日子”页。'])], patch: {} }
    return { messages: [me(text), ...pet(lines.recordAsk), card('record', { ref: note })], patch: {} }
  }
  const action: Action =
    intent === 'done' ? { type: 'result', result: { result: 'done' } }
    : intent === 'skip' ? { type: 'result', result: { result: 'skipped', reason: skipReason(text) } }
    : ({ type: intent } as Action)
  const reply = respond(action, state, voice)
  return { ...reply, messages: reply.messages.map((m, i) => (i === 0 && m.from === 'me' ? { ...m, text } : m)) }
}

// 后端 /chat 的回答
export type PetIntent = 'chat' | 'inbox' | 'courses' | 'done' | 'skip' | 'today' | 'week' | 'start' | 'direction' | 'record'
export interface PetAnswer {
  intent: PetIntent
  reply: string
}

const INTENT_OF_ANSWER: Record<Exclude<PetIntent, 'chat'>, TextIntent> = {
  inbox: 'inbox',
  courses: 'useSampleCourses',
  done: 'done',
  skip: 'skip',
  today: 'today',
  week: 'week',
  start: 'startPack',
  direction: 'direction',
  record: 'record',
}

// AI 判断出意图后的回复：闲聊直接用 AI 的话；要做事的先回 AI 的那句，再接原来的流程（收任务、排时间、记录）。
export function respondWithAnswer(text: string, answer: PetAnswer, state: PrototypeState, voice: Voice): Reply {
  const said = answer.reply.split('\n').map(line => line.trim()).filter(Boolean)
  if (answer.intent === 'chat') return { messages: [me(text), ...pet(said)], patch: {} }
  const reply = actOn(INTENT_OF_ANSWER[answer.intent], text, state, voice)
  const [mine, ...rest] = reply.messages
  return { ...reply, messages: [mine, ...pet(said.slice(0, 1)), ...rest] }
}

// 发给 /chat 的上下文：最近几句文字聊天和这周进度。
export const CHAT_HISTORY_SIZE = 8

export function chatContext(state: PrototypeState) {
  const history = state.chat
    .filter(m => m.text && !m.card)
    .slice(-CHAT_HISTORY_SIZE)
    .map(m => ({ from: m.from, text: (m.text as string).slice(0, 500) }))
  const today = state.tasks !== null && state.gapChoice !== null
    ? todayBlocks(state).filter(b => !state.logs[b.id]).map(b => `${b.start} ${b.title}`.slice(0, 100)).slice(0, 10)
    : []
  return { history, progress: { coursesConfirmed: state.coursesConfirmed, hasTasks: state.tasks !== null, today } }
}

// 输入框上方的快捷按钮：跟着评委路线的 5 步走，用户不用想该说什么。
// 今天还没记日子、也还没问过“今天是你选的吗”：可以提前问（v1.48）
export const canAskEvening = (state: PrototypeState) => !state.dayLog[TODAY] && !state.prompted.includes(`evening:${TODAY}`)
const EVENING_CHIP: Suggestion = { label: '🌙 晚上那一问（演示）', action: { type: 'askEvening' } }

// 主线按钮后面跟一个“晚上那一问”：问过、记过就不再出现；等你回答“做完了吗”、现实检查要在卡片上选时不加
export function suggestions(state: PrototypeState): Suggestion[] {
  const list = mainSuggestions(state)
  const waiting = list.length === 0 || (state.lastPushed !== null && !state.logs[state.lastPushed])
  return !waiting && canAskEvening(state) ? [...list, EVENING_CHIP] : list
}

function mainSuggestions(state: PrototypeState): Suggestion[] {
  // 自己的课表截图用输入框左边的图片按钮发
  // 按评委路线的顺序（SPEC 补充 v1.33 §5）：丢杂事 → 排进本周 → 帮我开头 → 快进一周
  if (state.tasks === null) {
    return [
      { label: '丢杂事 · 用示例群消息', action: { type: 'useSampleMessage' } },
      { label: SAMPLE_HABIT, action: { type: 'useSampleMessage', withHabit: true } },
    ]
  }
  if (!state.coursesConfirmed) return [{ label: '排进本周 · 用示例课表', action: { type: 'useSampleCourses' } }]
  if (state.gapChoice === null) return []
  if (state.lastPushed && !state.logs[state.lastPushed]) {
    return [
      { label: '做完了', action: { type: 'result', result: { result: 'done' } } },
      { label: '没做 太累了', action: { type: 'result', result: { result: 'skipped', reason: SKIP_REASONS[1] } } },
    ]
  }
  if (nextBlock(state)) {
    // 做完第一件就能快进（v1.46）：评委不用把今天的每一件都点完
    const second = Object.keys(state.logs).length > 0 && !state.fastForwarded ? { label: '⏩ 快进一周', action: { type: 'fastForward' } as Action } : { label: '今天有啥', action: { type: 'today' } as Action }
    return [{ label: '帮我开头', action: { type: 'startPack' } }, second]
  }
  if (!state.fastForwarded) return [{ label: '⏩ 快进一周', action: { type: 'fastForward' } }, { label: '看看本周', action: { type: 'week' } }]
  return [
    { label: '今天有啥', action: { type: 'today' } },
    { label: '看看本周', action: { type: 'week' } },
    { label: '我想换个方向', action: { type: 'direction' } },
  ]
}
