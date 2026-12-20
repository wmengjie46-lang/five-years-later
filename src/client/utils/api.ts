// 本地走 Vite 代理；线上默认走 Qoder Sites 的函数路径，可用 VITE_API_BASE 覆盖。
const API_BASE: string =
  import.meta.env.VITE_API_BASE || (import.meta.env.DEV ? '/api' : '/functions/v1/app')

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`
}
