import { useEffect } from 'react'
import { apiUrl } from './api'
import { AvatarSummary } from './avatar'

// 状态图一张一张生成，不阻塞页面；离开页面就暂停，下次打开接着做。
// 还没选路时服务端只画表情图，成长阶段图等建档后再画（SPEC 补充 v1.14）。
// restartKey 变化时重新开始，比如建档刚选了目标，可以接着画成长阶段图了。
export function useStateGeneration(userId: string, avatar: AvatarSummary | null, onProgress: (avatar: AvatarSummary) => void, restartKey?: unknown) {
  const hasRemaining = Boolean(avatar && avatar.remaining > 0)
  useEffect(() => {
    if (!hasRemaining) return
    let active = true
    const generateStates = async () => {
      let remaining = Infinity
      while (active) {
        const response = await fetch(apiUrl(`/avatar/${userId}/next-state`), { method: 'POST' })
        if (!response.ok) return
        const { avatar: next } = await response.json()
        if (!active) return
        onProgress(next)
        // 没有进展（接口暂时不可用，或者剩下的阶段图要等选了目标）就停下，不反复请求。
        if (next.remaining === 0 || next.remaining >= remaining) return
        remaining = next.remaining
      }
    }
    generateStates().catch(error => console.error('Avatar state error:', error))
    return () => {
      active = false
    }
    // onProgress 由调用方传入 setState，引用稳定
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasRemaining, userId, restartKey])
}
