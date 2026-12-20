// 原型阶段用网址参数切换“大J本人的账号”：?as=dj 打开，?as=me 关闭。
// 正式版要改成服务端识别本人账号，不能靠前端参数。
const KEY = 'fyl-owner'

export function syncOwnerFromUrl() {
  try {
    const as = new URLSearchParams(window.location.search).get('as')
    if (as === 'dj') sessionStorage.setItem(KEY, 'dj')
    if (as === 'me') sessionStorage.removeItem(KEY)
  } catch {
    // 存储不可用时按普通用户处理
  }
}

export function isOwner() {
  try {
    return sessionStorage.getItem(KEY) === 'dj'
  } catch {
    return false
  }
}

// 大J数字分身的形象图（来自 digital-twin 项目），只在本人账号里使用。
export const DJ_SPRITES = {
  idle: '/dj/lie-robot.webp',
  greet: '/dj/wave.webp',
  happy: '/dj/face-laugh.webp',
  focus: '/dj/face-think.webp',
  tired: '/dj/face-sleep.webp',
  stand: '/dj/stand.webp',
}
