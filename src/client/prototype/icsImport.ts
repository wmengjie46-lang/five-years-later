// 从 .ics 文件导入课表（SPEC 补充 v1.32）：飞书、手机日历、教务系统导出的日历文件都行。
// 只在浏览器里读，不上传。每个日程展开成一次次的课（支持每周重复、隔周、次数 / 截止日期、排除的日期、改过的单次），
// 再按“星期几 + 时间 + 课名 + 地点”合成一节课，记下上哪几周。全天和跨天的日程不算课。
import { addDays } from '../../../functions/days.mjs'
import type { MyCourse } from './courses.ts'
import { mondayOf, newCourseId, sortCourses } from './courses.ts'

interface Stamp {
  date: string // YYYY-MM-DD
  time: string // HH:MM
}

interface RawEvent {
  uid: string
  title: string
  location: string
  start: Stamp | null
  end: Stamp | null
  allDay: boolean
  rrule: Record<string, string> | null
  exdates: string[]
  recurrenceId: string | null
  cancelled: boolean
}

export interface IcsImport {
  courses: MyCourse[]
  // 一共读到多少次课、跳过了多少个全天 / 跨天 / 读不懂的日程
  sessions: number
  skipped: number
  // 建议的“第 1 周”：最早一节课所在的那一周
  firstWeek: string | null
}

const MAX_OCCURRENCES = 400
const HORIZON_DAYS = 366
const BYDAY = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU']
const pad = (n: number) => String(n).padStart(2, '0')

const unescape = (text: string) => text.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim()

// 一行 → 名字、参数、值（参数里带引号的冒号不算分隔）
function splitLine(line: string) {
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    if (char === '"') quoted = !quoted
    else if (char === ':' && !quoted) {
      const [name, ...params] = line.slice(0, i).split(';')
      const map: Record<string, string> = {}
      for (const param of params) {
        const [key, value = ''] = param.split('=')
        map[key.toUpperCase()] = value.replace(/^"|"$/g, '')
      }
      return { name: name.toUpperCase(), params: map, value: line.slice(i + 1) }
    }
  }
  return null
}

// 20261110T080000 / 20261110T000000Z / 20261110 → 本地日期和时刻。带 Z 的是 UTC，按 utcOffsetMinutes 换成本地。
function parseStamp(value: string, params: Record<string, string>, utcOffsetMinutes: number): { stamp: Stamp; allDay: boolean } | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim())
  if (!match) return null
  const [, y, mo, d, h, mi, , z] = match
  if (h === undefined || params.VALUE === 'DATE') return { stamp: { date: `${y}-${mo}-${d}`, time: '00:00' }, allDay: true }
  if (!z) return { stamp: { date: `${y}-${mo}-${d}`, time: `${h}:${mi}` }, allDay: false }
  const local = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi) + utcOffsetMinutes * 60_000)
  return {
    stamp: { date: `${local.getUTCFullYear()}-${pad(local.getUTCMonth() + 1)}-${pad(local.getUTCDate())}`, time: `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}` },
    allDay: false,
  }
}

// PT1H40M → 分钟
function parseDuration(value: string) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(value.trim())
  if (!match) return null
  const [, d = '0', h = '0', m = '0'] = match
  return Number(d) * 1440 + Number(h) * 60 + Number(m)
}

const minutesOf = (stamp: Stamp) => Number(stamp.time.slice(0, 2)) * 60 + Number(stamp.time.slice(3))
const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

function addMinutes(stamp: Stamp, minutes: number): Stamp {
  const total = minutesOf(stamp) + minutes
  const days = Math.floor(total / 1440)
  const rest = total - days * 1440
  return { date: addDays(stamp.date, days), time: `${pad(Math.floor(rest / 60))}:${pad(rest % 60)}` }
}

export function parseIcsEvents(text: string, utcOffsetMinutes = 480): RawEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const events: RawEvent[] = []
  let current: (RawEvent & { duration: number | null }) | null = null
  let depth = 0 // VEVENT 里面的 VALARM 之类不读
  for (const line of lines) {
    const upper = line.trim().toUpperCase()
    if (upper === 'BEGIN:VEVENT') {
      current = { uid: '', title: '', location: '', start: null, end: null, allDay: false, rrule: null, exdates: [], recurrenceId: null, cancelled: false, duration: null }
      depth = 0
      continue
    }
    if (!current) continue
    if (upper === 'END:VEVENT') {
      const { duration, ...event } = current
      if (!event.end && event.start && duration !== null) event.end = addMinutes(event.start, duration)
      events.push(event)
      current = null
      continue
    }
    if (upper.startsWith('BEGIN:')) depth++
    else if (upper.startsWith('END:')) depth--
    if (depth > 0) continue
    const parsed = splitLine(line)
    if (!parsed) continue
    const { name, params, value } = parsed
    switch (name) {
      case 'UID':
        current.uid = value.trim()
        break
      case 'SUMMARY':
        current.title = unescape(value)
        break
      case 'LOCATION':
        current.location = unescape(value)
        break
      case 'STATUS':
        current.cancelled = value.trim().toUpperCase() === 'CANCELLED'
        break
      case 'DTSTART': {
        const stamp = parseStamp(value, params, utcOffsetMinutes)
        if (stamp) {
          current.start = stamp.stamp
          current.allDay = stamp.allDay
        }
        break
      }
      case 'DTEND': {
        const stamp = parseStamp(value, params, utcOffsetMinutes)
        if (stamp) current.end = stamp.stamp
        break
      }
      case 'DURATION':
        current.duration = parseDuration(value)
        break
      case 'RRULE':
        current.rrule = Object.fromEntries(value.split(';').map(part => part.split('=')).map(([key, v = '']) => [key.toUpperCase(), v.toUpperCase()]))
        break
      case 'EXDATE':
        for (const one of value.split(',')) {
          const stamp = parseStamp(one, params, utcOffsetMinutes)
          if (stamp) current.exdates.push(stamp.stamp.date)
        }
        break
      case 'RECURRENCE-ID': {
        const stamp = parseStamp(value, params, utcOffsetMinutes)
        if (stamp) current.recurrenceId = stamp.stamp.date
        break
      }
    }
  }
  return events
}

// 一个日程 → 它发生的那些天（本地日期）。没写结束的重复，最多展开一年。
function expand(event: RawEvent, utcOffsetMinutes: number): { dates: string[]; endless: boolean } {
  const start = event.start!
  const rule = event.rrule
  if (!rule || rule.FREQ !== 'WEEKLY') return { dates: [start.date], endless: false }
  const interval = Math.max(1, Number(rule.INTERVAL) || 1)
  const count = rule.COUNT ? Number(rule.COUNT) : Infinity
  const until = rule.UNTIL ? parseStamp(rule.UNTIL, {}, utcOffsetMinutes)?.stamp.date ?? null : null
  const endless = count === Infinity && !until
  const weekdays = rule.BYDAY
    ? rule.BYDAY.split(',').map(day => BYDAY.indexOf(day.replace(/^[+-]?\d+/, ''))).filter(day => day >= 0).sort((a, b) => a - b)
    : [weekdayOf(start.date)]
  const firstMonday = mondayOf(start.date)
  const last = addDays(start.date, HORIZON_DAYS)
  const dates: string[] = []
  let produced = 0
  for (let week = 0; produced < count && dates.length < MAX_OCCURRENCES; week += interval) {
    const monday = addDays(firstMonday, week * 7)
    if (monday > last || (until && monday > until)) break
    for (const weekday of weekdays) {
      const day = addDays(monday, weekday)
      if (day < start.date) continue
      if ((until && day > until) || day > last || produced >= count) break
      produced++ // COUNT 把排除掉的那几次也算进去（RFC 5545）
      if (!event.exdates.includes(day)) dates.push(day)
    }
  }
  return { dates, endless }
}

export function coursesFromIcs(text: string, utcOffsetMinutes = 480): IcsImport {
  const events = parseIcsEvents(text, utcOffsetMinutes)
  // 改过的单次：从原来的重复里拿掉那一天，自己单独算一次
  for (const event of events) {
    if (!event.recurrenceId) continue
    const master = events.find(other => other.uid === event.uid && !other.recurrenceId)
    if (master) master.exdates.push(event.recurrenceId)
  }

  interface Group {
    course: Omit<MyCourse, 'id' | 'weeks'>
    weeks: Set<string>
    endless: boolean
  }
  const groups = new Map<string, Group>()
  let sessions = 0
  let skipped = 0
  for (const event of events) {
    if (event.cancelled) continue
    const { start, end } = event
    if (!start || !end || event.allDay || end.date !== start.date || minutesOf(end) <= minutesOf(start)) {
      skipped++
      continue
    }
    const { dates, endless } = expand(event, utcOffsetMinutes)
    for (const date of dates) {
      const course = { weekday: weekdayOf(date), start: start.time, end: end.time, title: event.title || '（没有标题）', ...(event.location && { location: event.location }) }
      const key = [course.weekday, course.start, course.end, course.title, event.location].join('|')
      const group = groups.get(key) ?? { course, weeks: new Set<string>(), endless: false }
      group.weeks.add(mondayOf(date))
      group.endless ||= endless
      groups.set(key, group)
      sessions++
    }
  }

  const courses = sortCourses(
    [...groups.values()].map(group => ({ ...group.course, id: newCourseId(), weeks: group.endless ? null : [...group.weeks].sort() })),
  )
  const allWeeks = [...groups.values()].flatMap(group => [...group.weeks]).sort()
  return { courses, sessions, skipped, firstWeek: allWeeks[0] ?? null }
}
