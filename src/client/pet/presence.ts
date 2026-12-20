// 网页在不在（SPEC 补充 v1.45）：网页在前台、窗口有焦点时报“在”（每 30 秒一次），切走、最小化、关掉时马上报“不在”。
// 桌宠读这个：网页在就藏起来；离开网页、而且设置里选了“离开网站时，大J到桌面上”，桌宠再出来。
import { useEffect, useState } from 'react'
import { PRESENCE_BEAT_MS } from '../../../functions/presence.mjs'
import { apiUrl } from '../utils/api'

export function useWebPresence(userId: string | null) {
  useEffect(() => {
    if (!userId) return
    let last: boolean | null = null
    const send = (here: boolean, leaving = false) => {
      const body = JSON.stringify({ userId, here })
      if (leaving && navigator.sendBeacon) {
        navigator.sendBeacon(apiUrl('/presence'), new Blob([body], { type: 'application/json' }))
        return
      }
      fetch(apiUrl('/presence'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
    }
    const isHere = () => document.visibilityState === 'visible' && document.hasFocus()
    // 状态变了马上报；一直在的话每 30 秒续一次
    const report = (force = false) => {
      const here = isHere()
      if (here !== last || (here && force)) send(here)
      last = here
    }
    const onChange = () => report()
    const onLeave = () => {
      last = false
      send(false, true)
    }
    report(true)
    const timer = window.setInterval(() => report(true), PRESENCE_BEAT_MS)
    window.addEventListener('focus', onChange)
    window.addEventListener('blur', onChange)
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('pagehide', onLeave)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', onChange)
      window.removeEventListener('blur', onChange)
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('pagehide', onLeave)
    }
  }, [userId])
}

// 桌宠这一端：每 3 秒看一次网页在不在。没配对（userId 为 null）或读不到时照常出来
const DESK_POLL_MS = 3000
export function useDeskVisible(userId: string | null) {
  const [show, setShow] = useState(true)
  useEffect(() => {
    if (!userId) {
      setShow(true)
      return
    }
    let active = true
    const load = async () => {
      try {
        const response = await fetch(apiUrl(`/presence/${userId}`))
        if (!response.ok) throw new Error('presence_failed')
        const { data } = await response.json()
        if (active) setShow(Boolean(data.show))
      } catch {
        if (active) setShow(true)
      }
    }
    load()
    const timer = window.setInterval(load, DESK_POLL_MS)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [userId])
  return show
}
