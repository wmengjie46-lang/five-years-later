// 只把桌宠页面需要的几个能力开放给它（见 src/desk/bridge.ts）。
const { contextBridge, ipcRenderer } = require('electron')

const CHANNELS = ['toggle-chat', 'pet-reset', 'pause-reminders', 'demo-remind']

contextBridge.exposeInMainWorld('fyl', {
  setIgnore: (ignore) => ipcRenderer.send('set-ignore', Boolean(ignore)),
  openWeb: (pathname) => ipcRenderer.send('open-web', String(pathname)),
  on: (channel, listener) => {
    if (!CHANNELS.includes(channel)) return () => {}
    const handler = () => listener()
    ipcRenderer.on(channel, handler)
    return () => ipcRenderer.removeListener(channel, handler)
  },
})
