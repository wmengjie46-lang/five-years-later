import { withSlash } from '../client/utils/paths'
// 桌宠页面和 Electron 主进程之间的接口（见 desktop/preload.cjs）。
// 在普通浏览器里打开 desk.html 时没有这个接口，页面照样能用，只是不能穿透点击、不能打开外部浏览器。
export type DeskEvent = 'toggle-chat' | 'pet-reset' | 'pause-reminders' | 'demo-remind'

interface DeskBridge {
  setIgnore: (ignore: boolean) => void
  openWeb: (path: string) => void
  on: (channel: DeskEvent, listener: () => void) => () => void
}

declare global {
  interface Window {
    fyl?: DeskBridge
  }
}

export const bridge = {
  inElectron: () => Boolean(window.fyl),
  setIgnore: (ignore: boolean) => window.fyl?.setIgnore(ignore),
  // 网页里的其他页面（本周、周会、设置）交给浏览器打开。
  openWeb: (path: string) => {
    // 线上只认带斜杠的页面地址（v1.50）
    const url = withSlash(path)
    if (window.fyl) window.fyl.openWeb(url)
    else window.open(url, '_blank', 'noopener')
  },
  on: (channel: DeskEvent, listener: () => void) => window.fyl?.on(channel, listener) ?? (() => {}),
}
