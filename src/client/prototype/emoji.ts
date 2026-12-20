// emoji 回应（SPEC 补充 v1.30，照念响 design.md v0.2 §7.10 的做法）：固定 8 个，一条消息最多 1 个，只表达“我收到了、我在”。
// 两个方向：TA 按关键词在你的消息上贴一个角标（本机判断，连续 3 条里最多贴 1 次）；你点 TA 气泡旁的笑脸给它贴一个。
// 只存在本机的原型进度里，不发给 AI，也不替你判断情绪。开关在设置页。
import { hasCrisisSignal } from '../../../functions/safety.mjs'
import type { PrototypeState } from './types.ts'

export const EMOJI: [string, string][] = [
  ['🫂', '抱抱'],
  ['✨', '真好'],
  ['🌙', '歇会'],
  ['👀', '在看'],
  ['💪', '加油'],
  ['☕', '歇一下'],
  ['🌱', '慢慢来'],
  ['👍', '收到'],
]
export const EMOJI_NAME: Record<string, string> = Object.fromEntries(EMOJI)

// 说到这些事时不贴“真好”“加油”
const SERIOUS = /亏|生病|病了|去世|离世|失去|住院|医院|葬礼|挂科|分手/
const RULES: [string, RegExp][] = [
  ['🫂', /累|难过|委屈|难受|伤心|崩溃|好烦|心烦|想哭|压力好大|焦虑/],
  ['🌙', /晚了|要睡|去睡|睡觉|困了|好困|晚安|熬夜/],
  ['🌱', /卡住|卡在|没进展|没头绪|搞不定|写不出|不会做/],
  ['☕', /饿|想吃|想喝|吃饭|咖啡|奶茶|火锅/],
  ['✨', /做完|完成了|交了|搞定|成了|过了|成功|滑雪|看展|去玩|出去玩/],
  ['💪', /准备开始|要开始|开始了|准备好了|冲/],
  ['👍', /^(好|好的|好啊|谢谢|谢啦|嗯+|收到|行|可以|ok)[。！!~～]*$/i],
]
// 连续几条你的消息里最多贴一次
const EVERY = 3

export function pickEmoji(text: string): string | null {
  const value = String(text || '').trim()
  if (!value || hasCrisisSignal(value)) return null
  const serious = SERIOUS.test(value)
  for (const [emoji, pattern] of RULES) {
    if (!pattern.test(value)) continue
    if (serious && (emoji === '✨' || emoji === '💪')) continue
    return emoji
  }
  return !serious && value.length >= 20 ? '👀' : null
}

// 你发了一条消息：TA 要不要贴一个。返回要改的进度（贴了或只是计数）。
export function autoReact(state: PrototypeState, messageId: string, text: string): { emoji: string | null; patch: Partial<PrototypeState> } {
  const since = state.emojiSince + 1
  if (!state.emojiOn || since < EVERY) return { emoji: null, patch: { emojiSince: since } }
  const emoji = pickEmoji(text)
  if (!emoji) return { emoji: null, patch: { emojiSince: since } }
  return { emoji, patch: { emojiSince: 0, reactions: { ...state.reactions, [messageId]: emoji } } }
}

// 你给 TA 的一条消息贴 / 换 / 取消一个（再点同一个是取消）
export function toggleReaction(state: PrototypeState, messageId: string, emoji: string): Partial<PrototypeState> {
  const reactions = { ...state.reactions }
  if (reactions[messageId] === emoji) delete reactions[messageId]
  else reactions[messageId] = emoji
  return { reactions }
}

// 只有一个 emoji 的消息：不放气泡，大字显示（TA 用表情代替一句描写，v1.30）
export const isLoneEmoji = (text: string | undefined) => Boolean(text && /^\p{Extended_Pictographic}️?$/u.test(text.trim()))
