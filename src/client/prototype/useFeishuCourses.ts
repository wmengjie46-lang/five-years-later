import { useCallback, useEffect, useState } from 'react'
import { addDays } from '../../../functions/days.mjs'
import { apiUrl } from '../utils/api'

// 飞书「课表」日历里的课（SPEC 补充 v1.31）。后端没配飞书、或你不是这份课表的主人时是 off，本周页用示例课表。
export interface FeishuCourse {
  id: string
  title: string
  location: string
  date: string
  start: string
  end: string
}

export type FeishuStatus = 'off' | 'loading' | 'ok' | 'error'

// 每一周读一次就记住；点“刷新”再重新读
const memory = new Map<string, FeishuCourse[]>()
let known: 'unknown' | 'off' | 'on' = 'unknown'

export function useFeishuCourses(weekStart: string) {
  const [status, setStatus] = useState<FeishuStatus>(() => (known === 'off' ? 'off' : memory.has(weekStart) ? 'ok' : 'loading'))
  const [courses, setCourses] = useState<FeishuCourse[]>(() => memory.get(weekStart) ?? [])
  const [calendar, setCalendar] = useState('课表')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (known === 'off') return setStatus('off')
    const cachedWeek = memory.get(weekStart)
    if (cachedWeek) {
      setCourses(cachedWeek)
      setStatus('ok')
      return
    }
    const userId = localStorage.getItem('userId')
    if (!userId) return setStatus('off')
    let active = true
    setStatus('loading')
    fetch(apiUrl(`/calendar/feishu?userId=${encodeURIComponent(userId)}&from=${weekStart}&to=${addDays(weekStart, 7)}`))
      .then(response => response.json().catch(() => null))
      .then(result => {
        if (!active) return
        if (!result || result.configured === false) {
          known = 'off'
          return setStatus('off')
        }
        known = 'on'
        if (result.calendar) setCalendar(result.calendar)
        if (!result.success) return setStatus('error')
        memory.set(weekStart, result.courses)
        setCourses(result.courses)
        setStatus('ok')
      })
      .catch(() => active && setStatus(known === 'on' ? 'error' : 'off'))
    return () => {
      active = false
    }
  }, [weekStart, nonce])

  const refresh = useCallback(() => {
    memory.clear()
    setNonce(n => n + 1)
  }, [])

  return { status, courses, calendar, refresh }
}
