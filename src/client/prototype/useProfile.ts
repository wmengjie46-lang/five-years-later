import { useEffect, useState } from 'react'
import { apiUrl } from '../utils/api'
import { getOrCreateUserId } from '../utils/auth'
import { AvatarSummary } from '../utils/avatar'

export interface ProfileData {
  user: {
    goal5y: string
    grade: string
    major: string
    experiment?: string | null
    lifePortrait?: { keywords: string[]; text: string } | null
    // 建档时间，用来算第几天、在哪一章（SPEC 补充 v1.25）
    createdAt?: string | null
    // 选的路和另外两条推荐路（世界 → 角色集）
    pathIds?: string[]
  }
  skills: { id: string; name: string }[]
  avatar: AvatarSummary | null
}

// 原型页面读取真实档案（形象、目标、能力），其余内容用示例数据。
// refreshKey 变化时重新读取：比如角落的宠物在建档完成、换到别的页面后要读到新档案。
// userId 给了就用它（桌面版：没配对时是 null，不自动创建用户）；不给时用本机记住的，没有就新建一个。
export function useProfile(refreshKey?: unknown, userIdOverride?: string | null) {
  const [ownId] = useState(() => (userIdOverride === undefined ? getOrCreateUserId() : null))
  const userId = userIdOverride === undefined ? (ownId as string) : userIdOverride
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading')

  useEffect(() => {
    if (!userId) {
      setProfile(null)
      setStatus('missing')
      return
    }
    let active = true
    fetch(apiUrl(`/profile/${userId}`))
      .then(async response => {
        if (!active) return
        if (response.status === 404) {
          setStatus('missing')
          return
        }
        if (!response.ok) throw new Error('profile_failed')
        setProfile((await response.json()).data)
        setStatus('ready')
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => {
      active = false
    }
  }, [userId, refreshKey])

  return { userId, profile, status }
}
