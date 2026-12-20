import { useEffect, useRef, useState } from 'react'

// 光点光标（SPEC 补充 v1.24）：系统箭头换成一个小光点 + 慢一点跟上来的光晕，呼应“未来的你是一团光”。
// 只在网页挂载（App.tsx），桌面版不挂。触屏设备、开启“减少动态效果”时不显示，保留系统光标。
// 位置直接改 DOM 的 transform，不触发 React 重新渲染。
const FINE_POINTER = '(pointer: fine)'
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'
// 光晕跟上的快慢：每帧追上剩余距离的比例
const FOLLOW = 0.2
const RING_MS = 450

const INTERACTIVE = 'a[href], button, [role="button"], [role="tab"], [role="switch"], [role="radio"], label, select, summary, input[type="checkbox"], input[type="radio"], .lift'
const TEXTUAL = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="file"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]'
const GRAB = '.cursor-grab, .cursor-grabbing'

type Mode = 'normal' | 'hover' | 'disabled' | 'text' | 'grab'

function modeOf(target: EventTarget | null): Mode {
  if (!(target instanceof Element)) return 'normal'
  if (target.closest(TEXTUAL)) return 'text'
  if (target.closest(GRAB)) return 'grab'
  const interactive = target.closest(INTERACTIVE)
  if (!interactive) return 'normal'
  return interactive.matches(':disabled, [aria-disabled="true"]') ? 'disabled' : 'hover'
}

function useEnabled() {
  const check = () => window.matchMedia(FINE_POINTER).matches && !window.matchMedia(REDUCED_MOTION).matches
  const [enabled, setEnabled] = useState(check)
  useEffect(() => {
    const queries = [FINE_POINTER, REDUCED_MOTION].map(query => window.matchMedia(query))
    const onChange = () => setEnabled(check())
    queries.forEach(query => query.addEventListener('change', onChange))
    return () => queries.forEach(query => query.removeEventListener('change', onChange))
  }, [])
  return enabled
}

function LightCursor() {
  const enabled = useEnabled()
  const rootRef = useRef<HTMLDivElement>(null)
  const dotRef = useRef<HTMLDivElement>(null)
  const haloRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = rootRef.current
    const dot = dotRef.current
    const halo = haloRef.current
    if (!enabled || !root || !dot || !halo) return
    const html = document.documentElement
    html.classList.add('light-cursor')

    let x = -100
    let y = -100
    let hx = x
    let hy = y
    let frame = 0
    let mode: Mode = 'normal'

    const setMode = (next: Mode) => {
      if (next === mode) return
      mode = next
      root.dataset.mode = next
    }

    const tick = () => {
      hx += (x - hx) * FOLLOW
      hy += (y - hy) * FOLLOW
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`
      halo.style.transform = `translate3d(${hx}px, ${hy}px, 0)`
      // 光晕追上了就停下，不空转
      frame = Math.abs(x - hx) + Math.abs(y - hy) > 0.2 ? requestAnimationFrame(tick) : 0
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      if (root.dataset.hidden) {
        // 刚进窗口：光晕直接出现在鼠标处，不从角落飞过来
        hx = event.clientX
        hy = event.clientY
        delete root.dataset.hidden
      }
      x = event.clientX
      y = event.clientY
      setMode(modeOf(event.target))
      wake()
    }
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      root.dataset.pressed = 'true'
      if (mode === 'text' || mode === 'grab') return
      const ring = document.createElement('div')
      ring.className = 'light-cursor-ring'
      ring.style.left = `${event.clientX}px`
      ring.style.top = `${event.clientY}px`
      root.appendChild(ring)
      window.setTimeout(() => ring.remove(), RING_MS)
    }
    const onUp = () => delete root.dataset.pressed
    const onLeave = (event: MouseEvent) => {
      if (!event.relatedTarget) root.dataset.hidden = 'true'
    }

    root.dataset.hidden = 'true'
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerdown', onDown, { passive: true })
    window.addEventListener('pointerup', onUp, { passive: true })
    document.addEventListener('mouseout', onLeave)
    return () => {
      html.classList.remove('light-cursor')
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointerup', onUp)
      document.removeEventListener('mouseout', onLeave)
    }
  }, [enabled])

  if (!enabled) return null
  return (
    <div ref={rootRef} className="light-cursor-root" aria-hidden="true">
      <div ref={haloRef} className="light-cursor-follow">
        <div className="light-cursor-halo" />
      </div>
      <div ref={dotRef} className="light-cursor-follow">
        <div className="light-cursor-dot" />
      </div>
    </div>
  )
}

export default LightCursor
