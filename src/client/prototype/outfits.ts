// 换装的好处（SPEC 补充 v1.36）：每套衣服带一件想做的事。穿上后 TA 在对话里说一句，发一张“换上了”的卡片，
// 提议一起去做那件事，可以一键放进“想做”。不进真实统计，也不给光点（免得为了光点换衣服）。
import { wardrobeItem } from '../../../functions/rewards.mjs'
import type { ChatMessage, PrototypeState } from './types.ts'

let counter = 0
const nextId = () => `o${Date.now().toString(36)}${(counter++).toString(36)}`

export function wearMessages(outfitId: string): ChatMessage[] {
  const item = wardrobeItem(outfitId)
  if (!item) return []
  return [
    { id: nextId(), from: 'pet', text: `换上${item.name}了。${item.line}` },
    { id: nextId(), from: 'pet', card: 'outfit', ref: outfitId },
  ]
}

export const wishOf = (outfitId: string): string | null => wardrobeItem(outfitId)?.wish ?? null

export const hasWish = (state: Pick<PrototypeState, 'wants'>, outfitId: string) => {
  const wish = wishOf(outfitId)
  return wish !== null && state.wants.some(want => want.title === wish)
}

// 把这套衣服的那件事放进“想做”（已经有同名的就不重复放）
export function addWish(state: Pick<PrototypeState, 'wants'>, outfitId: string, now = new Date()): Pick<PrototypeState, 'wants'> | null {
  const wish = wishOf(outfitId)
  if (!wish || hasWish(state, outfitId)) return null
  return { wants: [...state.wants, { id: `w${now.getTime().toString(36)}${(counter++).toString(36)}`, title: wish, createdAt: now.toISOString(), scheduledCount: 0 }] }
}
