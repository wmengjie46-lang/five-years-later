import { STORAGE_KEY as PROTOTYPE_KEY } from '../prototype/store'
import { withSlash } from './paths'

export function getOrCreateUserId(): string {
  let userId = localStorage.getItem('userId')
  if (!userId) {
    userId = crypto.randomUUID()
    localStorage.setItem('userId', userId)
  }
  return userId
}

export function clearUserId(): void {
  localStorage.removeItem('userId')
}

// 换一个新身份从头建档：忘掉本机记住的用户和网页上的原型进度，再整页跳到建档，
// 让内存里的状态也一起清空。旧档案留在服务器上，不删除（要删用设置页的“删除我的全部数据”，见 EraseData）。
export function startOver(): void {
  try {
    clearUserId()
    localStorage.removeItem(PROTOTYPE_KEY)
    sessionStorage.removeItem(PROTOTYPE_KEY)
  } catch {
    // 存储不可用时本来也记不住用户，照样跳过去
  }
  window.location.assign(withSlash('/onboarding'))
}

// 这台设备上本应用存的全部东西：身份、原型进度、课表、宠物设置、演示备份……（都以 fyl- 开头，外加 userId）
const isOurKey = (key: string) => key === 'userId' || key.startsWith('fyl-')

export function clearThisDevice(): void {
  for (const storage of [localStorage, sessionStorage]) {
    try {
      Object.keys(storage).filter(isOurKey).forEach(key => storage.removeItem(key))
    } catch {
      // 存储不可用时本来也没存下东西
    }
  }
}
