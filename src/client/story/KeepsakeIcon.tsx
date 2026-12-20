import { keepsakeOf } from '../../../functions/keepsakes.mjs'
import { keepsakeImage } from '../assets/manifest'
import { useImageExists } from './useImage'

// 随身物的线条小图（SPEC 补充 v1.25 §9 第 9 条：Claude Code 先画线条 SVG，以后可以换成同画风的 PNG）。
// public/keepsakes/{id}.png 在的话用 PNG，不在用这里的线条图。24×24，颜色跟着文字。
const PATHS: Record<string, JSX.Element> = {
  goggles: (
    <>
      <rect x="3" y="8" width="18" height="8" rx="4" />
      <path d="M12 9.5v5M2 11h1M21 11h1" />
      <path d="M6.5 10.5c1 0 1.8.6 2 1.5" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.5c2.6-.8 5.3-.6 8 1v13c-2.7-1.6-5.4-1.8-8-1z" />
      <path d="M20 5.5c-2.6-.8-5.3-.6-8 1v13c2.7-1.6 5.4-1.8 8-1z" />
    </>
  ),
  camera: (
    <>
      <rect x="3" y="7" width="18" height="12" rx="3" />
      <path d="M8.5 7l1.2-2.2h4.6L15.5 7" />
      <circle cx="12" cy="13" r="3.3" />
    </>
  ),
  guitar: (
    <>
      <path d="M14.5 9.5l5-5M18 3l3 3" />
      <path d="M13 11c-1.6-1.6-4.8-1.4-6.4.8-1 .2-2.6.8-3 2.6-.6 2.4 1.2 5.6 3.6 5.6 1.6 0 2.6-1.4 2.8-2.4 2.2-1.6 2.6-4.9 1-6.6z" />
      <circle cx="9" cy="15" r="1.2" />
    </>
  ),
  coffee: (
    <>
      <path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" />
      <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5c-.6.8.6 1.6 0 2.5M12 3.5c-.6.8.6 1.6 0 2.5" />
    </>
  ),
  shoes: (
    <>
      <path d="M3 16.5V10c2 0 3-1 3.5-3l3 .5c0 2 1.5 3.2 4 3.8l5 1.2c1.4.4 2.5 1.6 2.5 3v1z" />
      <path d="M3 16.5h18M8.5 9.5l1 1M10.5 8.8l1 1" />
    </>
  ),
  brush: (
    <>
      <path d="M14 4l6 6-7.5 7.5-6-6z" />
      <path d="M6.5 11.5C4.5 13 3.5 15.5 4 20c4.5.5 7-.5 8.5-2.5" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <rect x="3" y="14" width="4.5" height="6" rx="1.8" />
      <rect x="16.5" y="14" width="4.5" height="6" rx="1.8" />
    </>
  ),
  ticket: (
    <>
      <path d="M3 8a2 2 0 0 0 0 4v4h18v-4a2 2 0 0 1 0-4V5H3z" transform="translate(0 1.5)" />
      <path d="M14 7v2M14 11v2M14 15v2" />
    </>
  ),
  racket: (
    <>
      <ellipse cx="9.5" cy="9.5" rx="5.5" ry="6" transform="rotate(-45 9.5 9.5)" />
      <path d="M13.5 13.5L20 20M7 9l5 0M9.5 6.5v6" />
    </>
  ),
  bowl: (
    <>
      <path d="M3.5 12h17a8.5 8.5 0 0 1-17 0z" />
      <path d="M8 12c0-3 1-6 2-8M12 12c0-3 .8-6 2.5-8M8 20.5h8" />
    </>
  ),
  leaf: (
    <>
      <path d="M5 19C5 10 10 5 20 4c0 9-5 15-15 15z" />
      <path d="M5 19l9-9" />
    </>
  ),
  shell: (
    <>
      <path d="M12 4c-5 0-8 4.5-8 9 0 3 2 6 8 6s8-3 8-6c0-4.5-3-9-8-9z" />
      <path d="M12 4v15M8 6.2l1.6 12.5M16 6.2l-1.6 12.5" />
    </>
  ),
  umbrella: (
    <>
      <path d="M3 12a9 9 0 0 1 18 0z" />
      <path d="M12 12v6a2 2 0 0 1-4 0M12 3v-.5" />
    </>
  ),
  bike: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 13l6-6 2 2-6 6M15 9l2 2" />
    </>
  ),
  pen: (
    <>
      <path d="M16.5 3.5l4 4L9 19l-5 1 1-5z" />
      <path d="M14 6l4 4" />
    </>
  ),
  letter: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3.5 7.5l8.5 6 8.5-6" />
    </>
  ),
  moon: <path d="M19 15.5A8 8 0 0 1 9.5 4a7.5 7.5 0 1 0 9.5 11.5z" />,
  plant: (
    <>
      <path d="M7 14h10l-1.3 6H8.3z" />
      <path d="M12 14V9M12 10c0-3-2-4.5-5-4.5 0 3 2 4.5 5 4.5zM12 9c0-2.5 1.8-4 4.5-4 0 2.5-1.8 4-4.5 4z" />
    </>
  ),
  paw: (
    <>
      <path d="M12 12.5c-3 0-5 2.5-5 4.5 0 1.6 1.3 2.5 2.8 2.5 1 0 1.5-.5 2.2-.5s1.2.5 2.2.5c1.5 0 2.8-.9 2.8-2.5 0-2-2-4.5-5-4.5z" />
      <circle cx="7" cy="9.5" r="1.6" />
      <circle cx="10" cy="6.5" r="1.6" />
      <circle cx="14" cy="6.5" r="1.6" />
      <circle cx="17" cy="9.5" r="1.6" />
    </>
  ),
  planner: (
    <>
      <rect x="5" y="3.5" width="14" height="17" rx="2" />
      <path d="M8 3.5v17M11 8h5M11 11.5h5M11 15h3" />
    </>
  ),
  list: (
    <>
      <path d="M6 3h12v16.5l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z" />
      <path d="M9 7.5h6M9 11h6M9 14.5h4" />
    </>
  ),
  campus: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2.5" />
      <circle cx="8.5" cy="11" r="2" />
      <path d="M6 15.5c.6-1.3 4.4-1.3 5 0M13.5 10h4.5M13.5 13h3" />
    </>
  ),
  star: <path d="M12 3.5l2.5 5.3 5.7.7-4.2 3.9 1.1 5.7L12 16.3l-5.1 2.8 1.1-5.7-4.2-3.9 5.7-.7z" />,
  cake: (
    <>
      <path d="M4 20h16M5.5 20v-7h13v7M5.5 15.5c2 1.2 3.5 1.2 5 0 1.5 1.2 3.5 1.2 5 0 1 .8 2 1 3 .6" />
      <path d="M12 13V9.5M12 6.5c-.8.8-.8 1.8 0 2.2.8-.4.8-1.4 0-2.2z" />
    </>
  ),
  map: (
    <>
      <path d="M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" />
      <path d="M9 4.5v13M15 6.5v13" />
    </>
  ),
  scarf: (
    <>
      <path d="M5 7c4-2.5 10-2.5 14 0v3c-4-2.5-10-2.5-14 0z" />
      <path d="M13 10v9h3.5V9.2M14 19v1.5M15.5 19v1.5" />
    </>
  ),
  gamepad: (
    <>
      <path d="M7 8h10a4 4 0 0 1 4 4.4l-.4 3.2a2.4 2.4 0 0 1-4.2 1.2L15 15H9l-1.4 1.8a2.4 2.4 0 0 1-4.2-1.2L3 12.4A4 4 0 0 1 7 8z" />
      <path d="M7.5 11v3M6 12.5h3M15.5 12h.01M17.5 13.5h.01" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="3.5" fill="currentColor" fillOpacity="0.25" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M5.6 18.4l2-2M16.4 7.6l2-2" />
    </>
  ),
}

// 只要线条（画在别的 SVG 里，比如出去走走的地图）
export const keepsakePaths = (id: string) => PATHS[id] ?? PATHS.light

export function KeepsakeSvg({ id, className = 'w-6 h-6' }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {PATHS[id] ?? PATHS.light}
    </svg>
  )
}

// 随身物：有 PNG 用 PNG，没有用线条图
function KeepsakeIcon({ id, className = 'w-6 h-6' }: { id: string; className?: string }) {
  const src = keepsakeImage(id)
  const exists = useImageExists(src)
  const name = keepsakeOf(id).name
  return exists && src ? <img src={src} alt={name} className={`${className} object-contain`} draggable={false} /> : <span role="img" aria-label={name} className="inline-flex"><KeepsakeSvg id={id} className={className} /></span>
}

export default KeepsakeIcon
