// 演示：快进到下一章（SPEC 补充 v1.25 §1.6、v1.26 §4）。把建档日往前挪、补上标“模拟”的日子，
// 让形象依次切换到每个阶段，方便放图后检查。模拟的日子不进统计和奖励（决策 6）。
import { demoForward } from '../../../functions/chapters.mjs'
import { addDays } from '../../../functions/days.mjs'
import { TODAY } from '../prototype/sample.ts'
import { INITIAL_STORY } from '../prototype/types.ts'
import type { PrototypeState } from '../prototype/types.ts'

// 第一、二幕和之后：返回状态变化；第三幕没有时间条件，要读信，返回 'letter'
export function demoNext(state: PrototypeState, startDay: string): Partial<PrototypeState> | 'letter' {
  const { story, dayLog } = state
  if (story.chapter === 3) return 'letter'
  const afterDay = story.enteredAt['4'] ?? TODAY
  const result = demoForward({ chapter: story.chapter, startDay, today: TODAY, dayLog, demoDays: story.demoDays, afterDay })
  const filled = { ...dayLog }
  for (const entry of result.simulated) filled[entry.day] = entry
  const enteredAt = story.chapter >= 4 ? { ...story.enteredAt, '4': addDays(afterDay, -result.extra) } : story.enteredAt
  return { story: { ...story, demoDays: result.demoDays, enteredAt }, dayLog: filled }
}

// 回到第一幕：去掉模拟的日子和故事给的东西，章节从真实数据重新算（真实进度够了会再自己往前走）
export function demoRestart(state: PrototypeState): Partial<PrototypeState> {
  const dayLog = Object.fromEntries(
    Object.entries(state.dayLog)
      .filter(([, entry]) => !entry.isSimulated)
      .map(([day, entry]) => [day, { ...entry, memoryText: null }]),
  )
  return {
    dayLog,
    keepsakes: [],
    story: { ...INITIAL_STORY, seen: state.story.seen.includes('act1') ? ['act1'] : [] },
  }
}
