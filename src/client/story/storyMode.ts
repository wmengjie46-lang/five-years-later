// 故事模式（SPEC 补充 v1.30，剧本 doc/STORY.md §7）：一条压缩路线，大约 5 分钟把三幕走完。
// 用你真实的输入推动（第 1 天晚上那一问、几个小事件的选择、划掉的那一行），中间的日子用“模拟”补齐（决策 6：不进统计和奖励）。
// 走完留在“之后”。这里只放进度怎么变（纯函数，可以用 Node 测），页面在 pages/StoryMode.tsx。
import { TODAY } from '../prototype/sample.ts'
import type { PrototypeState } from '../prototype/types.ts'
import { demoNext } from './demo.ts'
import { answerEvent, eventLines, keyOf } from './events.ts'
import type { EventId } from './events.ts'
import { enterChapter } from './enter.ts'

export type StoryStep = 'day1' | 'day3' | 'day10' | 'act2' | 'strike' | 'day22' | 'act3' | 'letter' | 'after' | 'done'

// 每一步：翻页卡上写第几天、在第几幕、是哪个小事件
export const STORY_STEPS: { step: StoryStep; day?: number; chapter: number; event?: EventId }[] = [
  { step: 'day1', day: 1, chapter: 1 },
  { step: 'day3', day: 3, chapter: 1, event: 'words' },
  { step: 'day10', day: 10, chapter: 1, event: 'forget' },
  { step: 'act2', day: 15, chapter: 2 },
  { step: 'strike', day: 18, chapter: 2, event: 'strike' },
  { step: 'day22', day: 22, chapter: 2, event: 'notOnList' },
  { step: 'act3', day: 29, chapter: 3 },
  { step: 'letter', chapter: 3 },
  { step: 'after', chapter: 4 },
  { step: 'done', chapter: 4 },
]

const apply = (state: PrototypeState, patch: Partial<PrototypeState>): PrototypeState => ({ ...state, ...patch })

// 小事件：TA 说的话（不进聊天记录，故事模式里在对话框显示）
export const storyEventLines = (state: PrototypeState, id: EventId) => eventLines(id, state)

// 点了按钮：TA 回的话，以及进度（记成这个事件来过、答过，以后不再来）
export function answerInStory(state: PrototypeState, id: EventId, optionId: string): { lines: string[]; patch: Partial<PrototypeState> } {
  const key = keyOf(id)
  const reply = answerEvent(state, key, id, optionId)
  const next = apply(state, reply.patch)
  return {
    lines: reply.messages.filter(message => message.from === 'pet' && message.text).map(message => message.text!),
    patch: { ...reply.patch, story: { ...next.story, events: next.story.events.includes(key) ? next.story.events : [...next.story.events, key], askedWhy: next.story.askedWhy || id === 'why' } },
  }
}

// 快进到下一幕：补上模拟的日子，进到这一幕（记成开场放过，进幕时 TA 说的话和随身物照常给）
export function advanceTo(state: PrototypeState, chapter: 2 | 3, startDay: string, voice: 'dj' | 'generic'): PrototypeState {
  let next = state
  while (next.story.chapter < chapter) {
    const filled = demoNext(next, startDay)
    if (filled === 'letter') break
    next = apply(next, filled)
    const n = next.story.chapter + 1
    const key = `act${n}`
    next = apply(next, { story: { ...next.story, chapter: n, enteredAt: { ...next.story.enteredAt, [String(n)]: TODAY } } })
    if (!next.story.seen.includes(key)) next = apply(next, enterChapter(next, key, 0, voice))
  }
  return next
}

// 读完信、点了【一起往前走】：进入“之后”
export function walkOn(state: PrototypeState, voice: 'dj' | 'generic'): PrototypeState {
  const next = apply(state, { story: { ...state.story, letterRead: true, chapter: 4, enteredAt: { ...state.story.enteredAt, '4': TODAY } } })
  return next.story.seen.includes('after') ? next : apply(next, enterChapter(next, 'after', 1, voice))
}
