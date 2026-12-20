import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_SETTINGS } from '../../../functions/settings.mjs'
import { apiUrl } from '../utils/api'

export interface PetSettings {
  remindLead: number
  quietStart: string
  quietEnd: string
  skipDuringClass: boolean
  maxReminders: number
  petSize: 'small' | 'medium' | 'large'
  chatter: boolean
  eveningAt: string
  deskOnLeave: boolean
}

export const DEFAULTS = DEFAULT_SETTINGS as PetSettings

// 设置存在后端，网页改了桌宠也能读到。读不到时用默认值，宠物照常工作。
export function useSettings(userId: string | null, refreshMs?: number) {
  const [settings, setSettings] = useState<PetSettings>(DEFAULTS)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  const load = useCallback(async () => {
    if (!userId) return
    try {
      const response = await fetch(apiUrl(`/settings/${userId}`))
      if (!response.ok) throw new Error('settings_failed')
      setSettings((await response.json()).data)
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [userId])

  useEffect(() => {
    load()
    // 桌宠定时重新读一次，网页上改的设置不用重启就生效。
    if (!refreshMs) return
    const timer = window.setInterval(load, refreshMs)
    return () => window.clearInterval(timer)
  }, [load, refreshMs])

  const save = useCallback(
    async (patch: Partial<PetSettings>) => {
      if (!userId) return false
      const response = await fetch(apiUrl('/settings'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, settings: patch }),
      })
      if (!response.ok) return false
      setSettings((await response.json()).data)
      return true
    },
    [userId],
  )

  return { settings, status, save, reload: load }
}
