import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { SAMPLE_TASKS, WEEK_DAYS } from './sample'
import { INITIAL_STATE, INITIAL_STORY, INITIAL_WALLET, PrototypeState } from './types'

export type { BlockResult, PrototypeState } from './types'

// 原型的进度只存在本机，不发给后端。网页和桌宠都存在 localStorage，关掉再开还在：
// 每天的循环要跨天记得住（SPEC 补充 v1.26）。“从头开始”和“重置原型”会清掉。
export const STORAGE_KEY = 'fyl-prototype'

type Persist = 'session' | 'local'
const storageOf = (persist: Persist) => (persist === 'local' ? localStorage : sessionStorage)

const THIS_WEEK = WEEK_DAYS[0]
const fresh = (): PrototypeState => ({ ...INITIAL_STATE, week: THIS_WEEK })

// 示例时间块每周重复（同样的 ID），换了一周就把完成情况清零。
function forThisWeek(state: PrototypeState): PrototypeState {
  if (state.week === THIS_WEEK) return state
  return { ...state, week: THIS_WEEK, logs: {}, lastPushed: null, fastForwarded: false, nextWeekConfirmed: false }
}

function load(persist: Persist): PrototypeState {
  try {
    const raw = storageOf(persist).getItem(STORAGE_KEY)
    if (!raw) return fresh()
    const stored = JSON.parse(raw)
    return forThisWeek({ ...INITIAL_STATE, ...stored, story: { ...INITIAL_STORY, ...stored.story }, wallet: { ...INITIAL_WALLET, ...stored.wallet } })
  } catch {
    return fresh()
  }
}

interface PrototypeContextValue {
  state: PrototypeState
  update: (patch: Partial<PrototypeState> | ((prev: PrototypeState) => Partial<PrototypeState>)) => void
  reset: () => void
}

const PrototypeContext = createContext<PrototypeContextValue | null>(null)

export function PrototypeProvider({ children, persist = 'local' }: { children: ReactNode; persist?: Persist }) {
  const [state, setState] = useState<PrototypeState>(() => load(persist))

  useEffect(() => {
    try {
      storageOf(persist).setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // 隐私模式等情况下存不了，原型照样能用，只是刷新后从头开始。
    }
  }, [state, persist])

  // update 和 reset 保持同一个引用，页面可以放心把它们写进 useEffect 的依赖。
  const update = useCallback<PrototypeContextValue['update']>(patch => {
    setState(prev => {
      const next = typeof patch === 'function' ? patch(prev) : patch
      return Object.keys(next).length === 0 ? prev : { ...prev, ...next }
    })
  }, [])
  // 课表是用户自己填的，清空进度时留着
  const reset = useCallback(() => setState(prev => ({ ...fresh(), myCourses: prev.myCourses, termStart: prev.termStart, coursesConfirmed: prev.myCourses !== null })), [])
  const value = useMemo(() => ({ state, update, reset }), [state, update, reset])
  return <PrototypeContext.Provider value={value}>{children}</PrototypeContext.Provider>
}

export function usePrototype() {
  const value = useContext(PrototypeContext)
  if (!value) throw new Error('usePrototype must be used inside PrototypeProvider')
  return value
}

export const defaultTasks = () => SAMPLE_TASKS.map(task => ({ ...task }))
