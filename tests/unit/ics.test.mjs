import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildIcs } from '../../src/client/prototype/ics.ts'

test('导出 .ics：每件事一个 VEVENT，本地时间，特殊字符转义，长行折行', () => {
  const ics = buildIcs([
    { uid: 'c0-2026-11-16', title: '用户研究', date: '2026-11-16', start: '08:00', end: '09:40', location: '设计楼 A301', description: '要带电脑; 会点名, 第一行\n第二行' },
    { uid: 'w1', title: '滑雪', date: '2026-11-21', start: '11:00', end: '13:00' },
  ], new Date('2026-11-18T04:00:00Z'))
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n'))
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'))
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2)
  assert.ok(ics.includes('DTSTART:20261116T080000'))
  assert.ok(ics.includes('DTEND:20261121T130000'))
  assert.ok(ics.replace(/\r\n /g, '').includes('DESCRIPTION:要带电脑\\; 会点名\\, 第一行\\n第二行'))
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line)
})
