// 导出 .ics（SPEC F9、补充 v1.29）：把一周的课和安排写成日历文件，飞书日历、手机日历都能导入。
// 用不带时区的本地时间（floating time），导入后按手机 / 电脑当前的时区显示。
export interface CalendarEvent {
  uid: string
  title: string
  // YYYY-MM-DD 和 HH:MM
  date: string
  start: string
  end: string
  location?: string
  description?: string
}

const escape = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const stamp = (date: string, time: string) => `${date.replace(/-/g, '')}T${time.replace(':', '')}00`

// 每行不超过 75 个字节，超过的折行（RFC 5545）
function fold(line: string) {
  const bytes = new TextEncoder().encode(line)
  if (bytes.length <= 75) return line
  const parts: string[] = []
  let current = ''
  for (const char of line) {
    if (new TextEncoder().encode(current + char).length > (parts.length ? 74 : 75)) {
      parts.push(current)
      current = char
    } else current += char
  }
  parts.push(current)
  return parts.join('\r\n ')
}

export function buildIcs(events: CalendarEvent[], now = new Date()): string {
  const created = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//five-years-later//week//ZH', 'CALSCALE:GREGORIAN']
  for (const event of events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}@five-years-later`,
      `DTSTAMP:${created}`,
      `DTSTART:${stamp(event.date, event.start)}`,
      `DTEND:${stamp(event.date, event.end)}`,
      `SUMMARY:${escape(event.title)}`,
      ...(event.location ? [`LOCATION:${escape(event.location)}`] : []),
      ...(event.description ? [`DESCRIPTION:${escape(event.description)}`] : []),
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}
