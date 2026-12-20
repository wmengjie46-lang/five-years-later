import { useEffect, useState } from 'react'
import { dateKey, dayOfTimestamp, eveningPrompt, gapPrompt, hhmm } from '../../../functions/days.mjs'
import { syncLedger } from '../../../functions/rewards.mjs'
import { useSettings } from '../pet/settings'
import { dayPromptMessages, gapPromptMessages, todayBlocks } from './chat'
import { isOwner } from './owner'
import { usePrototype } from './store'
import { useProfile } from './useProfile'

const TICK_MS = 60_000

// 每天的循环（SPEC 补充 v1.25 §1.7）：到点在聊天里问“今天是你选的吗？”，
// 错过了第二天补问“昨天呢？”；时间块结束还没开始，问一次去干嘛了。
// 问过的记在原型进度的 prompted 里，同一天不重复问。网页和桌宠各挂一个（各自的原型进度）。
function DayLoop({ active = true, userId: userIdOverride }: { active?: boolean; userId?: string | null }) {
  const { userId, profile, status } = useProfile(active ? 'on' : 'off', userIdOverride)
  const { settings, status: settingsStatus } = useSettings(status === 'ready' ? userId : null)
  const { state, update } = usePrototype()
  const [tick, setTick] = useState(0)
  const [owner] = useState(isOwner)
  const since = dayOfTimestamp(profile?.user.createdAt ?? null)
  // 设置读到（或读失败用默认值）之后再判断，免得用默认时间抢先问
  const ready = active && status === 'ready' && settingsStatus !== 'loading'

  useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => setTick(n => n + 1), TICK_MS)
    return () => window.clearInterval(timer)
  }, [ready])

  useEffect(() => {
    if (!ready) return
    const voice = owner ? 'dj' : 'generic'
    update(prev => {
      // 还没开始聊天时先等 TA 打完招呼
      if (prev.chat.length === 0) return {}
      const now = new Date()
      const today = dateKey(now)
      const time = hhmm(now)
      const ask = eveningPrompt({ dayLog: prev.dayLog, prompted: prev.prompted, today, now: time, eveningAt: settings.eveningAt, since })
      if (ask) {
        const key = ask.kind === 'catchup' ? `catchup:${ask.day}` : `evening:${today}`
        return { chat: [...prev.chat, ...dayPromptMessages(ask.kind, ask.day, voice)], prompted: [...prev.prompted, key] }
      }
      // 排好之前时间块只是预览，不追问
      if (prev.gapChoice === null) return {}
      const block = gapPrompt({ blocks: todayBlocks(prev), logs: prev.logs, dayLog: prev.dayLog, prompted: prev.prompted, today, now: time })
      if (!block) return {}
      return { chat: [...prev.chat, ...gapPromptMessages(block)], prompted: [...prev.prompted, `gap:${today}`] }
    })
  }, [ready, tick, settings.eveningAt, since, owner, update])

  // 光点（SPEC 补充 v1.25 §5、v1.28）：日子记录、完成的启动包和待办按事件记一次账；模拟数据不给
  useEffect(() => {
    update(prev => {
      const ledger = syncLedger(prev.wallet.ledger, { dayLog: prev.dayLog, logs: prev.logs, week: prev.week, todos: prev.todos })
      return ledger === prev.wallet.ledger ? {} : { wallet: { ...prev.wallet, ledger } }
    })
  }, [state.dayLog, state.logs, state.todos, update])

  return null
}

export default DayLoop
