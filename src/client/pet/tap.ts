// 点一下电子宠物（SPEC 补充 v1.29）：每点一次换一种反应，头顶冒一句话和“聊天”按钮，点按钮才打开聊天。
import type { ReactionKind, Stage } from '../story/StageAvatar'

// 穿默认那套衣服时可以换动作；穿着别的服装时只有眨眼、跳、扭（动作图都是默认那套衣服）
const DEFAULT_LOOK: ReactionKind[] = ['blink', 'wave', 'hop', 'walk', 'blink', 'side', 'lie']
const OUTFIT: ReactionKind[] = ['blink', 'hop', 'wiggle']
const SHAPE: ReactionKind[] = ['hop', 'wiggle']

export function reactionsFor(stage: Stage, wearing: string | null | undefined): ReactionKind[] {
  if (stage === 'prologue' || stage === 'act1' || stage === 'act2') return SHAPE
  if (stage === 'after' && wearing) return OUTFIT
  return DEFAULT_LOOK
}

export const REACTION_LINES: Record<ReactionKind, string[]> = {
  blink: ['嗯？', '（眨眨眼）'],
  wave: ['嗨！', '我在呢！'],
  walk: ['我去溜达一圈。', '走走走～'],
  lie: ['让我趴一会儿。', '有点困……'],
  side: ['你看那边！', '嗯……在想事情。'],
  hop: ['嘿！', '在这儿！'],
  wiggle: ['嘻嘻。', '痒！'],
}

export const TAP_BUBBLE_MS = 5000
