// 桌宠的到点提醒：算出今天什么时候该叫你。纯函数，不碰界面和存储，方便测试。
// 排程本身由代码算（SPEC 原则：AI 只负责理解和写）。
import { inQuietHours } from '../../../functions/settings.mjs'
import type { CourseBlock, TimeBlock } from '../prototype/sample.ts'
import type { BlockResult } from '../prototype/types.ts'

export interface ReminderSettings {
  remindLead: number
  quietStart: string
  quietEnd: string
  skipDuringClass: boolean
  maxReminders: number
}

export interface Reminder {
  blockId: string
  // 什么时候冒出来（毫秒时间戳）
  at: number
  // 离开始还有几分钟，0 表示已经到点
  minutes: number
}

const MINUTE = 60_000

// 把“14:00”放到 day 那一天。
export function atTime(day: Date, hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  const date = new Date(day)
  date.setHours(h, m, 0, 0)
  return date.getTime()
}

const hhmmOf = (ms: number) => {
  const date = new Date(ms)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

interface PlanInput {
  blocks: TimeBlock[]
  logs: Record<string, BlockResult>
  courses: CourseBlock[]
  settings: ReminderSettings
  now: number
  // 推迟过的提醒：blockId → 推迟到什么时候
  snoozed?: Record<string, number>
  // 今天已经提醒过的
  sent?: string[]
}

// 今天还要提醒的事，按时间排好。已经结束、已经有结果、已经提醒过的不算。
export function planReminders({ blocks, logs, courses, settings, now, snoozed = {}, sent = [] }: PlanInput): Reminder[] {
  const today = new Date(now)
  const inClass = (ms: number) =>
    settings.skipDuringClass && courses.some(c => ms >= atTime(today, c.start) && ms < atTime(today, c.end))

  const plan: Reminder[] = []
  for (const block of blocks) {
    if (logs[block.id]) continue
    const start = atTime(today, block.start)
    const end = atTime(today, block.end)
    if (end <= now) continue
    const snoozedTo = snoozed[block.id]
    // 推迟过的，到推迟的时间再提醒一次，不受“已经提醒过”的限制。
    if (sent.includes(block.id) && !(snoozedTo && snoozedTo > now - MINUTE)) continue
    const at = snoozedTo ?? start - settings.remindLead * MINUTE
    if (inQuietHours(hhmmOf(at), settings) || inClass(at)) continue
    plan.push({ blockId: block.id, at, minutes: Math.max(0, Math.round((start - Math.max(at, now)) / MINUTE)) })
  }
  plan.sort((a, b) => a.at - b.at)
  // 每天最多提醒几次：推迟后的再次提醒不另算。
  const fresh = plan.filter(r => !sent.includes(r.blockId))
  const allowed = new Set(fresh.slice(0, Math.max(0, settings.maxReminders - sent.length)).map(r => r.blockId))
  return plan.filter(r => sent.includes(r.blockId) || allowed.has(r.blockId))
}

// 现在该冒出来的那一条（时间到了的里面最早的一条），没有就是 null。
export function dueReminder(input: PlanInput): Reminder | null {
  const due = planReminders(input).filter(r => r.at <= input.now)
  if (due.length === 0) return null
  const first = due[0]
  const start = atTime(new Date(input.now), input.blocks.find(b => b.id === first.blockId)!.start)
  return { ...first, minutes: Math.max(0, Math.round((start - input.now) / MINUTE)) }
}
