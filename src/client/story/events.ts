// 小事件（SPEC 补充 v1.30，剧本 doc/STORY.md §3.2、§4.2、§4.3）：每一幕中间 TA 主动说的几句话，下面跟几个按钮。
// 纯函数，不依赖 React，可以用 Node 直接测。什么时候该来哪个事件（dueEvent）、来的时候说什么（eventMessages）、
// 点了按钮之后 TA 怎么回、进度怎么变（answerEvent）都在这里。
//
// 规矩：每个事件只来一次（“划掉一行”和“排进周末”每周一次）；一天最多来一个；没打开就顺延，不补发、不催。
// 1-1（记下“是我选的”时光闪一下）在 StoryAvatar；1-4（第一张周小票）跟小票一起做；
// 2-3（被推着过完了）是晚上一问的回应（days.mjs 的 dayReply）。
import { STATUS_LABELS } from '../../../functions/days.mjs'
import { TODAY, TODAY_WEEKDAY, WEEK_DAYS, WEEKDAYS } from '../prototype/sample.ts'
import { coursesForWeek } from '../prototype/courses.ts'
import { suggestSlots } from '../prototype/slots.ts'
import type { ChatMessage, PrototypeState } from '../prototype/types.ts'
import { OPENING_LIST } from './intros.ts'

export type EventId = 'words' | 'offList' | 'forget' | 'why' | 'weekend' | 'strike' | 'notOnList'

export interface EventOption {
  id: string
  label: string
}

// 清单上能划掉的行（最后那行“……”不算）
export const STRIKABLE = OPENING_LIST.filter(line => line !== '……')

// 划掉每一行时 TA 说的话（第二幕：开始迟疑，不再拿清单说事）
export const STRIKE_REPLIES: Record<string, string[]> = {
  '06:30  起床': ['那就睡到自然醒吧。🌙'],
  '07:00  背 50 个单词': ['好。想背的时候再背。'],
  不刷短视频: ['……刷一会儿也没什么。', '看到好玩的，发给我看看。'],
  '每天读 20 页论文': ['那就读你想读的那几页。'],
  周末也别停: ['那周末，你想干嘛？'],
}

const KEEP_ALL = 'keep'

// 事件的 key：只来一次的就是 ID；每周一次的带上那一周的周一
const weekKey = (id: EventId) => `${id}:${WEEK_DAYS[0]}`
export const keyOf = (id: EventId) => (id === 'weekend' || id === 'strike' ? weekKey(id) : id)

const realEntries = (state: PrototypeState) => Object.values(state.dayLog).filter(entry => !entry.isSimulated)
const firstOther = (state: PrototypeState) =>
  realEntries(state)
    .filter(entry => entry.status === 'chosen_other')
    .sort((a, b) => a.day.localeCompare(b.day))[0] ?? null

// 周末的空档：排进想做清单的第一件
function weekendSlot(state: PrototypeState) {
  const taken = state.wantBlocks.filter(block => block.week === WEEK_DAYS[0])
  if (taken.length > 0) return null
  const want = state.wants.find(item => !taken.some(block => block.wantId === item.id))
  if (!want) return null
  const slot = suggestSlots({ fromWeekday: TODAY_WEEKDAY, taken, count: 1, courses: coursesForWeek(state, WEEK_DAYS[0]) })[0]
  return slot && slot.weekday >= 5 ? { want, slot } : null
}

export interface EventContext {
  // 现在第几幕（1～3，4 是之后）
  chapter: number
  // 建档后第几天
  day: number
  today?: string
}

// 现在该来哪个事件。按优先级排：先回应你刚做的事，再讲故事，最后是每周的。
export function dueEvent(state: PrototypeState, { chapter, day, today = TODAY }: EventContext): EventId | null {
  const story = state.story
  if (story.eventDay === today) return null
  const done = (id: EventId) => story.events.includes(keyOf(id))
  const can = (id: EventId, when: boolean) => when && !done(id)

  if (chapter === 1) {
    if (can('offList', firstOther(state) !== null)) return 'offList'
    if (can('words', day >= 2)) return 'words'
    if (can('forget', day >= 8)) return 'forget'
    return null
  }
  if (chapter === 2) {
    // 进入第二幕时还没有过“换成了别的想做的事”：问一次
    if (can('why', !story.askedWhy && !realEntries(state).some(entry => entry.status === 'chosen_other'))) return 'why'
    if (can('notOnList', day >= 22)) return 'notOnList'
    if (can('strike', STRIKABLE.some(line => !story.struck.includes(line)))) return 'strike'
    // 周四到周六，周末有空档、想做清单里有东西
    if (can('weekend', TODAY_WEEKDAY >= 3 && TODAY_WEEKDAY <= 5 && weekendSlot(state) !== null)) return 'weekend'
  }
  return null
}

// TA 说的话
export function eventLines(id: EventId, state: PrototypeState): string[] {
  switch (id) {
    case 'words':
      return ['清单第二条：背 50 个单词。', '今天背了吗？']
    case 'offList': {
      const entry = firstOther(state)
      const what = entry?.note ? `${entry.note}？` : `${entry ? STATUS_LABELS[entry.status] : '换成了别的事'}？`
      return [what, '……清单上没有这一项。']
    }
    case 'forget':
      return ['你问我那几年过得怎么样？', '……我其实记不太清了。可能是太忙了吧。']
    case 'why':
      return ['你是真的想做，还是因为我让你做？']
    case 'notOnList':
      return ['我发现一件事。', '亮起来的那些天……好像都不在清单上。']
    case 'strike':
      return ['我把清单又拿出来看了看。', '这周……有哪一行，你觉得可以不要了？']
    case 'weekend': {
      const found = weekendSlot(state)
      if (!found) return ['周末有空的话，想做清单里的事可以排进去。']
      return [`${WEEKDAYS[found.slot.weekday]} ${found.slot.start} 空着，你说想去${found.want.title}，要不要放这儿？`]
    }
  }
}

export function eventOptions(id: EventId, state: PrototypeState): EventOption[] {
  switch (id) {
    case 'words':
      return [{ id: 'yes', label: '背了' }, { id: 'no', label: '没背' }, { id: 'dont', label: '我不想背单词' }]
    case 'offList':
      return [{ id: 'want', label: '我就是想去' }, { id: 'next', label: '下次不了' }]
    case 'forget':
      return [{ id: 'none', label: '一点都不记得？' }, { id: 'ok', label: '没关系' }]
    case 'why':
      return [{ id: 'mine', label: '是我想做' }, { id: 'yours', label: '是你让的' }, { id: 'unsure', label: '说不清' }]
    case 'notOnList':
      return [{ id: 'now', label: '你才发现？' }, { id: 'hm', label: '嗯' }]
    case 'strike':
      return [...STRIKABLE.filter(line => !state.story.struck.includes(line)).map(line => ({ id: line, label: line.replace(/\s+/g, ' ') })), { id: KEEP_ALL, label: '都留着' }]
    case 'weekend':
      return [{ id: 'put', label: '放进去' }, { id: 'skip', label: '这周不了' }]
  }
}

let counter = 0
const nextId = () => `e${Date.now().toString(36)}${(counter++).toString(36)}`
const pet = (lines: string[]): ChatMessage[] => lines.map(text => ({ id: nextId(), from: 'pet', text }))
const me = (text: string): ChatMessage => ({ id: nextId(), from: 'me', text })

// 事件来的时候：TA 说几句，下面跟一张按钮卡片；记成来过了，今天不再来别的
export function deliverEvent(state: PrototypeState, id: EventId, today = TODAY): Partial<PrototypeState> {
  const key = keyOf(id)
  return {
    chat: [...state.chat, ...pet(eventLines(id, state)), { id: nextId(), from: 'pet', card: 'event', ref: key, label: id }],
    story: { ...state.story, events: [...state.story.events, key], eventDay: today, askedWhy: state.story.askedWhy || id === 'why' },
  }
}

const REPLIES: Partial<Record<EventId, Record<string, string[]>>> = {
  words: {
    yes: ['好，划个勾。'],
    no: ['那就明天再说，不急。'],
    dont: ['……可是清单上写着。', '……好吧，我先记着。'],
  },
  offList: {
    want: ['好吧。', '✨'],
    next: ['……也不用这么说。去了就去了。'],
  },
  forget: {
    none: ['记得一点。好像有一天去看了海。', '……不对，那天我应该在背单词。'],
    ok: ['嗯。……谢谢。'],
  },
  why: {
    mine: ['好。那我记住了。'],
    yours: ['……那以后，你自己定。'],
    unsure: ['没关系，慢慢想。'],
  },
  notOnList: {
    now: ['……嗯，我才发现。'],
    hm: ['嗯。'],
  },
  weekend: {
    put: ['放好了。到时候我提醒你。'],
    skip: ['好，那就留着。'],
  },
}

// 点了按钮：你的选择显示在右边，TA 回一句；有的会改进度（划掉一行、排进周末）
export function answerEvent(state: PrototypeState, key: string, id: EventId, optionId: string): { messages: ChatMessage[]; patch: Partial<PrototypeState> } {
  if (state.story.answers[key] !== undefined) return { messages: [], patch: {} }
  const option = eventOptions(id, state).find(item => item.id === optionId)
  if (!option) return { messages: [], patch: {} }
  const answers = { ...state.story.answers, [key]: optionId }
  const story = { ...state.story, answers }

  if (id === 'strike') {
    if (optionId === KEEP_ALL) return { messages: [me(option.label), ...pet(['好。'])], patch: { story } }
    return {
      messages: [me(`划掉“${option.label}”`), ...pet(STRIKE_REPLIES[optionId] ?? ['好。'])],
      patch: { story: { ...story, struck: [...story.struck, optionId] } },
    }
  }

  if (id === 'weekend' && optionId === 'put') {
    const found = weekendSlot(state)
    if (found) {
      const block = { id: nextId(), wantId: found.want.id, week: WEEK_DAYS[0], ...found.slot, title: found.want.title }
      return {
        messages: [me(option.label), ...pet(REPLIES.weekend!.put)],
        patch: {
          story,
          wantBlocks: [...state.wantBlocks, block],
          wants: state.wants.map(item => (item.id === found.want.id ? { ...item, scheduledCount: item.scheduledCount + 1 } : item)),
        },
      }
    }
  }

  return { messages: [me(option.label), ...pet(REPLIES[id]?.[optionId] ?? ['嗯。'])], patch: { story } }
}

// 还没回答的事件：角落的宠物用气泡提醒（同晚上一问）
export function pendingEvent(state: PrototypeState): { key: string; id: EventId } | null {
  for (let i = state.chat.length - 1; i >= 0; i--) {
    const message = state.chat[i]
    if (message.card === 'event' && message.ref && message.label && state.story.answers[message.ref] === undefined) {
      return { key: message.ref, id: message.label as EventId }
    }
  }
  return null
}
