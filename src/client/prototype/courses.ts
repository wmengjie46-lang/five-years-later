// 自己的课表（SPEC 补充 v1.32）：用户手填或从 .ics 导入，每周重复，可以限定上哪几周（含单双周）。
// 原型阶段存在本机的原型进度里；接后端时换成 course_block 表。
import { addDays, daysBetween } from '../../../functions/days.mjs'
import type { CourseBlock, TimeBlock } from './sample.ts'
import { SAMPLE_BLOCKS, SAMPLE_COURSES } from './sample.ts'

export interface MyCourse {
  id: string
  weekday: number // 0 = 周一
  start: string // HH:MM
  end: string
  title: string
  location?: string
  // 上课的那些周（每周周一的日期，排好序）；null = 每周都上
  weeks: string[] | null
}

export interface CourseSource {
  myCourses: MyCourse[] | null
}

export const MAX_WEEK = 30
export type Parity = 'all' | 'odd' | 'even'

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// 某个日期所在那一周的周一
export function mondayOf(day: string) {
  const weekday = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
  return addDays(day, -weekday)
}

// 第几周（第 1 周从 termStart 那一周算）；termStart 不是周一也按它所在的那一周算
export const weekNumber = (termStart: string, monday: string) => Math.floor(daysBetween(mondayOf(termStart), monday) / 7) + 1
export const mondayOfWeek = (termStart: string, n: number) => addDays(mondayOf(termStart), (n - 1) * 7)

// 这一周（周一的日期）要上的课：有自己的课表就用自己的，没有就用示例课表
export function coursesForWeek(source: CourseSource, monday: string): (CourseBlock & { id?: string })[] {
  if (!source.myCourses) return SAMPLE_COURSES
  return source.myCourses.filter(course => !course.weeks || course.weeks.includes(monday))
}

const overlap = (a: { start: string; end: string }, b: { start: string; end: string }) => toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)

// 示例时间块按示例课表排的；换成自己的课表后，和课撞上的那几块不显示
export function blocksAvoiding(courses: { weekday: number; start: string; end: string }[], blocks: TimeBlock[] = SAMPLE_BLOCKS) {
  return blocks.filter(block => !courses.some(course => course.weekday === block.weekday && overlap(course, block)))
}

// 同一周里时间撞上的课（只提示，不拦着：有的课本来就是单双周轮换）
export function conflicts(courses: MyCourse[]): [MyCourse, MyCourse][] {
  const pairs: [MyCourse, MyCourse][] = []
  for (let i = 0; i < courses.length; i++) {
    for (let j = i + 1; j < courses.length; j++) {
      const a = courses[i]
      const b = courses[j]
      if (a.weekday !== b.weekday || !overlap(a, b)) continue
      const sharedWeek = !a.weeks || !b.weeks || a.weeks.some(week => b.weeks!.includes(week))
      if (sharedWeek) pairs.push([a, b])
    }
  }
  return pairs
}

// 一节课填得对不对；返回要提示的话，没问题返回 null
export function checkCourse(course: Pick<MyCourse, 'title' | 'start' | 'end'>): string | null {
  if (!course.title.trim()) return '写一下课名'
  if (!/^\d{2}:\d{2}$/.test(course.start) || !/^\d{2}:\d{2}$/.test(course.end)) return '填一下开始和结束时间'
  if (toMin(course.end) <= toMin(course.start)) return '结束时间要晚于开始时间'
  return null
}

// “1-16”“1-8,10,12-16” → 周次；parity 只留单周或双周。空着又是每周 → null
export function parseWeeks(text: string, parity: Parity, termStart: string | null): { weeks: string[] | null; error?: string } {
  const cleaned = text.replace(/[，、\s]+/g, ',').replace(/[－—–~～至到]/g, '-').replace(/周/g, '').replace(/^,|,$/g, '')
  if (!cleaned && parity === 'all') return { weeks: null }
  if (!termStart) return { weeks: null, error: '先填第 1 周从哪天开始' }
  const numbers = new Set<number>()
  if (!cleaned) for (let n = 1; n <= 20; n++) numbers.add(n)
  for (const part of cleaned ? cleaned.split(',') : []) {
    const match = /^(\d{1,2})(?:-(\d{1,2}))?$/.exec(part)
    if (!match) return { weeks: null, error: '上课周这样写：1-16，或 1-8,10-16' }
    const from = Number(match[1])
    const to = Number(match[2] ?? match[1])
    if (from < 1 || to > MAX_WEEK || to < from) return { weeks: null, error: `上课周在 1 到 ${MAX_WEEK} 之间` }
    for (let n = from; n <= to; n++) numbers.add(n)
  }
  const kept = [...numbers].filter(n => parity === 'all' || (parity === 'odd' ? n % 2 === 1 : n % 2 === 0)).sort((a, b) => a - b)
  if (kept.length === 0) return { weeks: null, error: '这几周里没有单周或双周' }
  return { weeks: kept.map(n => mondayOfWeek(termStart, n)) }
}

// 周次 → 编辑框里的样子（文字 + 单双周）
export function weeksToInput(weeks: string[] | null, termStart: string | null): { text: string; parity: Parity } {
  if (!weeks || !termStart) return { text: '', parity: 'all' }
  const numbers = weeks.map(week => weekNumber(termStart, week)).sort((a, b) => a - b)
  const stepTwo = numbers.length > 1 && numbers.every((n, i) => i === 0 || n - numbers[i - 1] === 2)
  if (stepTwo) return { text: `${numbers[0]}-${numbers[numbers.length - 1]}`, parity: numbers[0] % 2 === 1 ? 'odd' : 'even' }
  const runs: string[] = []
  let from = numbers[0]
  for (let i = 1; i <= numbers.length; i++) {
    if (i < numbers.length && numbers[i] === numbers[i - 1] + 1) continue
    const to = numbers[i - 1]
    runs.push(from === to ? `${from}` : `${from}-${to}`)
    from = numbers[i]
  }
  return { text: runs.join(','), parity: 'all' }
}

// 列表里显示：“每周”“第 1-16 周”“第 1-15 周 · 单周”；没填学期开始时显示日期范围
export function describeWeeks(weeks: string[] | null, termStart: string | null) {
  if (!weeks) return '每周'
  const outside = termStart !== null && weeks.some(week => weekNumber(termStart, week) < 1 || weekNumber(termStart, week) > MAX_WEEK)
  if (!termStart || outside) {
    const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
    return weeks.length === 1 ? `只有 ${md(weeks[0])} 那一周` : `${md(weeks[0])} – ${md(addDays(weeks[weeks.length - 1], 6))} 中的 ${weeks.length} 周`
  }
  const { text, parity } = weeksToInput(weeks, termStart)
  return `第 ${text} 周${parity === 'odd' ? ' · 单周' : parity === 'even' ? ' · 双周' : ''}`
}

export const newCourseId = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// 把示例课表复制成自己的，在上面改
export const sampleAsMine = (): MyCourse[] => SAMPLE_COURSES.map(course => ({ ...course, id: newCourseId(), weeks: null }))

export const sortCourses = (courses: MyCourse[]) => [...courses].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start))

// 合并导入的课：同一节课（星期、时间、课名、地点都一样）合成一节，周次取并集
export function mergeCourses(current: MyCourse[], incoming: MyCourse[]): MyCourse[] {
  const same = (a: MyCourse, b: MyCourse) => a.weekday === b.weekday && a.start === b.start && a.end === b.end && a.title === b.title && (a.location ?? '') === (b.location ?? '')
  const result = current.map(course => ({ ...course }))
  for (const course of incoming) {
    const hit = result.find(existing => same(existing, course))
    if (!hit) result.push(course)
    else hit.weeks = hit.weeks === null || course.weeks === null ? null : [...new Set([...hit.weeks, ...course.weeks])].sort()
  }
  return sortCourses(result)
}
