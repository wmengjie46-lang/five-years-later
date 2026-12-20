// 五年后的我 · 桌面版（主进程）
// 一层透明、压在所有窗口上面的大窗口，打开网站的 /desk.html。宠物、聊天和启动包都在那个页面里，
// 和网页共用同一套代码；这里只负责窗口、菜单栏图标、快捷键和打开外部浏览器。
import { app, BrowserWindow, globalShortcut, ipcMain, Menu, nativeImage, screen, shell, Tray } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))

// 默认连本地演示服务（npm run demo）；线上用 FYL_URL=https://你的站点 npm start。
function siteUrl() {
  try {
    const url = new URL(process.env.FYL_URL || 'http://localhost:4173')
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('protocol')
    return url
  } catch {
    console.error('FYL_URL 不是合法的 http(s) 地址，改用 http://localhost:4173')
    return new URL('http://localhost:4173')
  }
}
const SITE = siteUrl()
const HOTKEY = process.env.HOTKEY || 'Alt+Shift+F'

if (!app.requestSingleInstanceLock()) app.quit()

let win = null
let tray = null

const send = (channel) => win && !win.isDestroyed() && win.webContents.send(channel)

function createWindow() {
  const { workArea } = screen.getPrimaryDisplay()
  win = new BrowserWindow({
    ...workArea,
    transparent: true,
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    // 第一次点击就能点到宠物，不用先点一下窗口
    acceptFirstMouse: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(DIR, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.setAlwaysOnTop(true, 'floating')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  // 默认点击穿透；鼠标移到宠物或小窗上时，页面会通知这里接管鼠标。
  win.setIgnoreMouseEvents(true, { forward: true })

  // 只允许停留在这个网站上：不跳到别的地址，不自己弹新窗口。
  win.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== SITE.origin) event.preventDefault()
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  const deskUrl = new URL('/desk.html', SITE)
  // 大J本人的形象和语气（原型阶段的开关，正式版由服务端识别本人账号）
  if (process.env.FYL_AS === 'dj') deskUrl.searchParams.set('as', 'dj')
  win.loadURL(deskUrl.toString()).catch(() => {
    console.error(`打不开 ${deskUrl}。先在项目根目录运行 npm run demo，或者用 FYL_URL 指定线上地址。`)
  })
  screen.on('display-metrics-changed', () => win && win.setBounds(screen.getPrimaryDisplay().workArea))
}

function focusChat() {
  if (!win) return
  win.show()
  app.focus({ steal: true })
  win.focus()
  send('toggle-chat')
}

// 只打开同一个网站里的页面（本周、周会、设置），路径必须以 / 开头。
function openWeb(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/') || pathname.startsWith('//')) return
  const url = new URL(pathname, SITE)
  if (url.origin === SITE.origin) shell.openExternal(url.toString())
}

function createTray() {
  const icon = nativeImage.createFromPath(path.join(DIR, 'assets', 'trayTemplate.png'))
  icon.setTemplateImage(true)
  tray = new Tray(icon)
  tray.setToolTip('未来的你')
  const label = HOTKEY.replace('Alt', '⌥').replace('Shift', '⇧').replace(/\+/g, '')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: `和未来的你聊天（${label}）`, click: focusChat },
      { label: '打开网页版', click: () => openWeb('/week') },
      { label: '提醒和宠物设置…', click: () => openWeb('/settings') },
      { type: 'separator' },
      { label: '暂停提醒 1 小时', click: () => send('pause-reminders') },
      { label: '演示：10 秒后提醒一次', click: () => send('demo-remind') },
      { type: 'separator' },
      { label: '显示 / 隐藏宠物', click: () => (win.isVisible() ? win.hide() : win.show()) },
      { label: '把宠物放回右下角', click: () => send('pet-reset') },
      { type: 'separator' },
      { label: '退出', click: () => app.quit() },
    ]),
  )
}

ipcMain.on('set-ignore', (_event, ignore) => win && win.setIgnoreMouseEvents(Boolean(ignore), { forward: true }))
ipcMain.on('open-web', (_event, pathname) => openWeb(pathname))

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.hide()
  createWindow()
  createTray()
  if (!globalShortcut.register(HOTKEY, focusChat)) console.warn(`快捷键 ${HOTKEY} 被占用了，可以用 HOTKEY=... npm start 换一个`)
})
app.on('second-instance', focusChat)
app.on('will-quit', () => globalShortcut.unregisterAll())
