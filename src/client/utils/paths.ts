// 页面地址统一以斜杠结尾（SPEC 补充 v1.50）：Qoder Sites 的 spa 回退只认 /chat/ 这种带斜杠的地址，
// /chat 直接 404。所以整页跳转用带斜杠的地址，路由里也把地址栏换成带斜杠的，刷新、复制链接都能打开。
// 文件（/desk.html、/dj/avatar.webp）和首页 / 不动。

const isFile = (pathname: string) => /\.[a-z0-9]+$/i.test(pathname)

// '/chat?tab=week' → '/chat/?tab=week'
export function withSlash(path: string): string {
  const cut = path.search(/[?#]/)
  const pathname = cut === -1 ? path : path.slice(0, cut)
  const rest = cut === -1 ? '' : path.slice(cut)
  if (pathname === '' || pathname.endsWith('/') || isFile(pathname)) return path
  return `${pathname}/${rest}`
}

// 比较页面时去掉结尾的斜杠：'/chat/' → '/chat'
export const bare = (pathname: string) => (pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname)
