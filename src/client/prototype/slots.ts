// 想做清单【排进本周】的空档（SPEC 补充 v1.25 §4.1）：由代码算，不由 AI 排。
// 周末和长空档排在前面，只建议，用户自己选一个。
import { blocksAvoiding } from './courses.ts'
import { SAMPLE_COURSES, TRY_SLOT } from './sample.ts'

export interface Slot {
  weekday: number
  start: string
  end: string
}

const DAY_START = 8 * 60
const DAY_END = 22 * 60
const MIN_GAP = 60
const WEEKEND_LENGTH = 120
const WEEKDAY_LENGTH = 90

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
const toTime = (n: number) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

// 一天里被占掉的时间：这周的课（默认示例课表）、不和课撞的示例时间块、“试一试”，以及已经排进来的想做的事
function busyOf(weekday: number, taken: Slot[], courses: Slot[]) {
  return [...courses, ...blocksAvoiding(courses), TRY_SLOT, ...taken]
    .filter(item => item.weekday === weekday)
    .map(item => [toMin(item.start), toMin(item.end)] as const)
    .sort((a, b) => a[0] - b[0])
}

// 一天里的空档：08:00–22:00 之间不被占的连续时间。today 时只算 now 之后的。
export function freeGaps(weekday: number, taken: Slot[] = [], after = DAY_START, courses: Slot[] = SAMPLE_COURSES) {
  const gaps: [number, number][] = []
  let cursor = Math.max(DAY_START, after)
  for (const [start, end] of busyOf(weekday, taken, courses)) {
    if (start > cursor) gaps.push([cursor, start])
    cursor = Math.max(cursor, end)
  }
  if (cursor < DAY_END) gaps.push([cursor, DAY_END])
  return gaps
}

// 建议的空档：从今天往后，每天最多一个（从最长的空档里取），周末优先，再按长短。
// 开始时间对齐到整点或半点，前后各留 10 分钟。
export function suggestSlots({ fromWeekday, now, taken = [], count = 4, courses = SAMPLE_COURSES }: { fromWeekday: number; now?: string; taken?: Slot[]; count?: number; courses?: Slot[] }): Slot[] {
  const candidates: (Slot & { length: number })[] = []
  for (let weekday = fromWeekday; weekday < 7; weekday++) {
    const after = weekday === fromWeekday && now ? toMin(now) : DAY_START
    const best = freeGaps(weekday, taken, after, courses)
      .map(([start, end]) => {
        const aligned = Math.ceil((start + 10) / 30) * 30
        const length = Math.min(end - 10 - aligned, weekday >= 5 ? WEEKEND_LENGTH : WEEKDAY_LENGTH)
        return { weekday, start: toTime(aligned), end: toTime(aligned + length), length }
      })
      .filter(slot => slot.length >= MIN_GAP)
      .sort((a, b) => b.length - a.length)[0]
    if (best) candidates.push(best)
  }
  return candidates
    .sort((a, b) => Number(b.weekday >= 5) - Number(a.weekday >= 5) || b.length - a.length || a.weekday - b.weekday)
    .slice(0, count)
    .map(({ weekday, start, end }) => ({ weekday, start, end }))
}
