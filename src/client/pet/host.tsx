import { createContext, ReactNode, useContext } from 'react'

// 宠物所在的“宿主”：网页和桌宠打开页面的方式不同。
// 网页里跳转路由；桌宠里启动包在宠物旁边的小窗打开，其他页面交给浏览器。
export interface PetHost {
  // path 是网页路由，如 /week、/pack/b1
  open: (path: string) => void
  // 打开聊天框（网页里从别的页面回到聊天时用）
  openChat: () => void
}

const PetHostContext = createContext<PetHost | null>(null)

export function PetHostProvider({ value, children }: { value: PetHost; children: ReactNode }) {
  return <PetHostContext.Provider value={value}>{children}</PetHostContext.Provider>
}

export function usePetHost(): PetHost {
  const host = useContext(PetHostContext)
  if (!host) throw new Error('usePetHost must be used inside PetHostProvider')
  return host
}
