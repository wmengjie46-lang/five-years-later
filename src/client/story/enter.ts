// 进入一章（或一段路）时 TA 说的话和得到的东西（SPEC 补充 v1.25 §1、v1.30）。
// 纯函数，StoryLoop 和故事模式共用，也可以用 Node 直接测。
import { chapterOf, SEGMENT_DAYS } from '../../../functions/chapters.mjs'
import { addDays } from '../../../functions/days.mjs'
import { LIGHT_ID, brightestDay, firstOtherDay, keepsakeOf, pickKeepsake } from '../../../functions/keepsakes.mjs'
import { VOICES } from '../prototype/chat.ts'
import { TODAY } from '../prototype/sample.ts'
import type { ChatMessage, DayEntry, Keepsake, PrototypeState } from '../prototype/types.ts'

let counter = 0
const say = (lines: string[]): ChatMessage[] => lines.map(text => ({ id: `s${Date.now().toString(36)}${(counter++).toString(36)}`, from: 'pet', text }))

function newKeepsake(itemId: string, entry: DayEntry | null, from: string): Keepsake {
  return { id: `k${Date.now().toString(36)}${(counter++).toString(36)}`, itemId, day: entry?.day ?? null, note: entry?.note ?? null, gotAt: new Date().toISOString(), from, isSimulated: entry?.isSimulated }
}

// 进入一章（或一段路）时 TA 说的话和得到的东西
export function enterChapter(prev: PrototypeState, key: string, segment: number, voice: 'dj' | 'generic'): Partial<PrototypeState> {
  const story = { ...prev.story, seen: [...prev.story.seen, key] }
  const entries = Object.values(prev.dayLog)
  const owned = prev.keepsakes.map(item => item.itemId)

  if (key === 'act1') {
    // 第一幕：光凝成了样子。还没聊过天的话，接着打招呼。
    const lines = [...chapterOf(1).enter, ...(prev.chat.length === 0 ? VOICES[voice].greet : [])]
    return { story, chat: [...prev.chat, ...say(lines)] }
  }

  if (key === 'act2') {
    // 第二幕：想起来之前那些天（记忆碎片由下面的补全一起生成），手里多了一件随身物。
    // 优先用你真的写过的那句话；只有模拟的日子时才用模拟的
    const first = firstOtherDay(entries.filter(entry => !entry.isSimulated)) ?? firstOtherDay(entries)
    const itemId = first ? pickKeepsake(first.note, owned) : LIGHT_ID
    const keepsake = newKeepsake(itemId, first, '第二幕')
    const remembered = entries.some(entry => entry.status === 'chosen_plan' || entry.status === 'chosen_other')
    const lines = [...(first?.note ? [`……${first.note}。这一天，我记得。`] : []), `这个……我一直留着。（${keepsakeOf(itemId).name}）`]
    // 小事件 2-1（v1.30）：想起来的那些天（记忆碎片）在日子页；“你是真的想做吗”那一问改由小事件来问（events.ts 的 why）
    const look: ChatMessage[] = remembered
      ? [...say(['之前那些天，我想起来了一些。']), { id: `s${Date.now().toString(36)}${(counter++).toString(36)}`, from: 'pet', card: 'link', ref: '/days', label: '看看' }]
      : []
    return {
      story: { ...story, shownKeepsake: itemId },
      keepsakes: [...prev.keepsakes, keepsake],
      chat: [...prev.chat, ...say(lines), ...look],
    }
  }

  // 第三幕：信在开场动画后自动打开；对话里也放一个入口（v1.48），手机上关掉了还能从这里再打开
  if (key === 'act3') {
    const letter: ChatMessage = { id: `s${Date.now().toString(36)}${(counter++).toString(36)}`, from: 'pet', card: 'letter' }
    return { story, chat: [...prev.chat, ...say(['我想给你看一样东西。']), letter] }
  }

  if (key === 'after') return { story, chat: [...prev.chat, ...say(chapterOf(4).enter)] }

  // 之后的第 N 段路：从上一段最亮的日子里得到一件新的随身物
  const afterDay = prev.story.enteredAt['4'] ?? TODAY
  const from = addDays(afterDay, (segment - 2) * SEGMENT_DAYS)
  const to = addDays(from, SEGMENT_DAYS)
  const inSegment = entries.filter(entry => entry.day >= from && entry.day < to)
  const best = brightestDay(inSegment.filter(entry => !entry.isSimulated)) ?? brightestDay(inSegment)
  const itemId = best ? pickKeepsake(best.note, owned) : LIGHT_ID
  const lines = [`第 ${segment} 段路。`, ...(best?.note ? [`上一段路里，我记得最清楚的是那天你说“${best.note}”。`] : []), `这个给你留着。（${keepsakeOf(itemId).name}）`]
  return { story, keepsakes: [...prev.keepsakes, newKeepsake(itemId, best, `第 ${segment - 1} 段路`)], chat: [...prev.chat, ...say(lines)] }
}

