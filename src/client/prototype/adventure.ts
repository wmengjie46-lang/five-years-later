// 出去走走（SPEC 补充 v1.39）：小冒险卡在对话里怎么来、点了按钮之后进度怎么变。纯函数，Node 能直接测。
// 卡片库和规矩在 functions/adventures.mjs。
import { ADVENTURES, ADVENTURE_POINTS, WANT_PREFIX, adventureOf, cleanAdventureNote, drawAdventure, isWantKey } from '../../../functions/adventures.mjs'
import { addDays } from '../../../functions/days.mjs'
import { pickKeepsake } from '../../../functions/keepsakes.mjs'
import { coursesForWeek } from './courses.ts'
import { TODAY, TODAY_WEEKDAY, WEEK_DAYS, WEEKDAYS } from './sample.ts'
import { suggestSlots } from './slots.ts'
import type { Slot } from './slots.ts'
import type { AdventureLog, ChatMessage, DayEntry, PrototypeState, WantBlock, WantItem } from './types.ts'

export interface AdventureCard {
  key: string
  title: string
  line: string
  minutes: number
  icon: string
  outfit: string | null
  fromWant: boolean
}

let counter = 0
const nextId = () => `a${Date.now().toString(36)}${(counter++).toString(36)}`
const pet = (lines: string[]): ChatMessage[] => lines.map(text => ({ id: nextId(), from: 'pet', text }))
const me = (text: string): ChatMessage => ({ id: nextId(), from: 'me', text })

// 一张卡的内容：库里的，或想做清单里的一件
export function cardOf(state: Pick<PrototypeState, 'wants'>, key: string): AdventureCard | null {
  if (isWantKey(key)) {
    const want = state.wants.find(item => WANT_PREFIX + item.id === key)
    if (!want) return null
    return { key, title: want.title, line: '你说过想做这件事。这周末有空，去吗？', minutes: 120, icon: pickKeepsake(want.title), outfit: null, fromWant: true }
  }
  const item = adventureOf(key)
  if (!item) return null
  return { key, title: item.title, line: item.line, minutes: item.minutes, icon: item.icon, outfit: item.outfit ?? null, fromWant: false }
}

// 周末的空档：学习的事和课都排开以后，周六或周日里最长的一段，截成这张卡要的时长
export function weekendSlot(state: Pick<PrototypeState, 'wantBlocks' | 'myCourses'>, minutes: number, fromWeekday = TODAY_WEEKDAY, now?: string): Slot | null {
  const taken = state.wantBlocks.filter(block => block.week === WEEK_DAYS[0])
  const start = Math.max(fromWeekday, 5)
  const slot = suggestSlots({ fromWeekday: start, now: start === fromWeekday ? now : undefined, taken, count: 2, courses: coursesForWeek(state, WEEK_DAYS[0]) }).find(item => item.weekday >= 5)
  if (!slot) return null
  const [h, m] = slot.start.split(':').map(Number)
  const end = Math.min(h * 60 + m + minutes, Number(slot.end.slice(0, 2)) * 60 + Number(slot.end.slice(3)))
  return { weekday: slot.weekday, start: slot.start, end: `${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}` }
}

export const encodeSlot = (slot: Slot) => `${slot.weekday}|${slot.start}|${slot.end}`
export function decodeSlot(label: string | undefined): Slot | null {
  const [weekday, start, end] = (label ?? '').split('|')
  return weekday && start && end ? { weekday: Number(weekday), start, end } : null
}
export const slotText = (slot: Slot) => `${WEEKDAYS[slot.weekday]} ${slot.start}–${slot.end}`

// 周五到周日，这周还没约过、今天没有小事件：TA 主动约一次
// 这周的事收好、排好以后才约（v1.53）：不然刚建完档就弹出来，还说“这周的事排得差不多了”，插在评委路线中间
export function adventureDue(state: PrototypeState, { today = TODAY, weekday = TODAY_WEEKDAY, week = WEEK_DAYS[0] } = {}) {
  return weekday >= 4 && state.chat.length > 0 && state.gapChoice !== null && state.adventureWeek !== week && state.story.eventDay !== today
}

// 抽一张放进对话。skip 是这次不要的卡
export function offerAdventure(state: PrototypeState, { random = Math.random(), skip = [] as string[], lead = null as string | null, now }: { random?: number; skip?: string[]; lead?: string | null; now?: string } = {}): Partial<PrototypeState> {
  const key = drawAdventure({ wants: state.wants, done: state.adventures.map(item => item.key), skip }, random)
  const card = cardOf(state, key)
  if (!card) return {}
  const slot = weekendSlot(state, card.minutes, TODAY_WEEKDAY, now)
  const text = lead ?? (slot ? `这周的事排得差不多了。${WEEKDAYS[slot.weekday]} ${slot.start} 有空，要不要出去走走？` : '要不要出去走走？')
  return {
    chat: [...state.chat, ...pet([text]), { id: nextId(), from: 'pet', card: 'adventure', ref: key, label: slot ? encodeSlot(slot) : undefined }],
    adventureWeek: WEEK_DAYS[0],
  }
}

const closed = (state: PrototypeState, messageId: string) => [...state.adventureClosed, messageId]
// 对话里出现过、已经换掉的卡（换一张时不再抽到）
const shownKeys = (state: PrototypeState) => state.chat.filter(message => message.card === 'adventure' && message.ref).map(message => message.ref as string)

export function swapAdventure(state: PrototypeState, messageId: string, random = Math.random()): Partial<PrototypeState> {
  const base = { ...state, chat: [...state.chat, me('换一张')], adventureClosed: closed(state, messageId) }
  const next = offerAdventure(base, { random, skip: shownKeys(state), lead: '那这张呢？' })
  return { ...next, chat: next.chat ?? base.chat, adventureClosed: base.adventureClosed }
}

export function declineAdventure(state: PrototypeState, messageId: string): Partial<PrototypeState> {
  return { chat: [...state.chat, me('这周不了'), ...pet(['好，下次再说。'])], adventureClosed: closed(state, messageId) }
}

// 这张卡这周排进去了没有
export const isScheduled = (state: Pick<PrototypeState, 'wantBlocks'>, card: AdventureCard) =>
  state.wantBlocks.some(block => block.week === WEEK_DAYS[0] && block.title === card.title)

// 【排进周末】：放进想做清单（已经在就不重复），再排进那段空档
export function scheduleAdventure(state: PrototypeState, message: ChatMessage, now = new Date()): Partial<PrototypeState> {
  const card = message.ref ? cardOf(state, message.ref) : null
  const slot = decodeSlot(message.label)
  if (!card || !slot || isScheduled(state, card)) return {}
  const existing = card.fromWant ? state.wants.find(item => WANT_PREFIX + item.id === card.key) : state.wants.find(item => item.title === card.title)
  const want: WantItem = existing ?? { id: nextId(), title: card.title, createdAt: now.toISOString(), scheduledCount: 0 }
  const wants = existing
    ? state.wants.map(item => (item.id === want.id ? { ...item, scheduledCount: item.scheduledCount + 1 } : item))
    : [...state.wants, { ...want, scheduledCount: 1 }]
  const block: WantBlock = { id: nextId(), wantId: want.id, week: WEEK_DAYS[0], ...slot, title: card.title }
  return {
    chat: [...state.chat, me('排进周末'), ...pet([`放在${slotText(slot)}了。去了回来跟我说一句。`])],
    wants,
    wantBlocks: [...state.wantBlocks, block],
  }
}

// 【去过了】：地图上多一个点；今天还没记过就算你自己选的日子；每天的小冒险给一次光点
export function recordAdventure(state: PrototypeState, message: ChatMessage, noteText: string, now = new Date(), today = TODAY): Partial<PrototypeState> {
  const card = message.ref ? cardOf(state, message.ref) : null
  if (!card || state.adventures.some(item => item.messageId === message.id)) return {}
  const note = cleanAdventureNote(noteText) || null
  const log: AdventureLog = { id: nextId(), key: card.key, messageId: message.id, title: card.title, icon: card.icon, day: today, note, at: now.toISOString() }
  const pointKey = `adv:${today}`
  const ledger = state.wallet.ledger[pointKey] ? state.wallet.ledger : { ...state.wallet.ledger, [pointKey]: ADVENTURE_POINTS }
  const newDay = !state.dayLog[today]
  const entry: DayEntry = { day: today, status: 'chosen_other', note: note ?? card.title, source: 'chat', createdAt: now.toISOString() }
  return {
    adventures: [...state.adventures, log],
    adventureClosed: closed(state, message.id),
    wallet: { ...state.wallet, ledger },
    ...(newDay ? { dayLog: { ...state.dayLog, [today]: entry } } : {}),
    chat: [
      ...state.chat,
      me(note ? `去了：${note}` : '去过了'),
      ...pet([`记下了。地图上多了一个地方：${card.title}。`, ...(newDay ? ['今天算你自己选的日子。'] : [])]),
    ],
  }
}

// 演示：补三个去过的地方（标“模拟”，不给光点，不算日子）
export function demoAdventures(state: PrototypeState, now = new Date(), today = TODAY): Partial<PrototypeState> {
  const done = state.adventures.map(item => item.key)
  const picks = ADVENTURES.filter(item => !done.includes(item.id)).slice(0, 3)
  const logs: AdventureLog[] = picks.map((item, index) => ({
    id: nextId(),
    key: item.id,
    messageId: null,
    title: item.title,
    icon: item.icon,
    day: addDays(today, -7 * (index + 1)),
    note: null,
    at: now.toISOString(),
    isSimulated: true,
  }))
  return { adventures: [...logs.reverse(), ...state.adventures] }
}
