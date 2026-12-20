import { PointerEvent as ReactPointerEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { clampPosition, PetPosition } from './position'
import type { Sprite } from './sprite'

export interface BubbleAction {
  label: string
  onClick: () => void
  primary?: boolean
}

interface PetDockProps {
  sprite: Sprite | null
  // 按章节画好的形象（SPEC 补充 v1.26：StoryAvatar）；不给时直接显示 sprite
  figure?: ReactNode
  name: string
  height: number
  position: PetPosition
  onMove: (position: PetPosition) => void
  onDrop: (position: PetPosition) => void
  onActivate: () => void
  bubble: string[] | null
  actions?: BubbleAction[]
  busy?: boolean
}

const DRAG_THRESHOLD = 4

// 趴在角落的宠物：会呼吸，可以拖到任何地方，点一下打开聊天框，头顶可以冒气泡。
// data-pet-hit 标出能点的区域，桌宠用它决定哪些地方不穿透点击。
function PetDock({ sprite, figure, name, height, position, onMove, onDrop, onActivate, bubble, actions = [], busy = false }: PetDockProps) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; start: PetPosition; last: PetPosition; moved: boolean } | null>(null)
  const [dragging, setDragging] = useState(false)

  // 窗口变小时把宠物拉回可见范围。
  useEffect(() => {
    const fit = () => {
      const box = ref.current?.getBoundingClientRect()
      if (!box) return
      const next = clampPosition(position, box, { width: window.innerWidth, height: window.innerHeight })
      if (next.right !== position.right || next.bottom !== position.bottom) onMove(next)
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [position, onMove])

  const onPointerDown = (event: ReactPointerEvent) => {
    if (event.button !== 0) return
    drag.current = { x: event.clientX, y: event.clientY, start: position, last: position, moved: false }
    ;(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: ReactPointerEvent) => {
    const state = drag.current
    if (!state) return
    const dx = event.clientX - state.x
    const dy = event.clientY - state.y
    if (!state.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
    if (!state.moved) setDragging(true)
    state.moved = true
    const box = ref.current?.getBoundingClientRect() ?? { width: height, height }
    state.last = clampPosition({ right: state.start.right - dx, bottom: state.start.bottom - dy }, box, { width: window.innerWidth, height: window.innerHeight })
    onMove(state.last)
  }
  const onPointerUp = () => {
    const state = drag.current
    drag.current = null
    setDragging(false)
    if (!state) return
    if (state.moved) onDrop(state.last)
    else onActivate()
  }

  return (
    <div
      ref={ref}
      // 在聊天框（z-50）上面：聊天框会避开宠物摆放，但提醒气泡要始终看得见。
      className="fixed z-[60] select-none"
      style={{ right: position.right, bottom: position.bottom }}
    >
      {bubble && bubble.length > 0 && (
        <div
          data-pet-hit
          role="status"
          className="absolute bottom-full right-0 mb-2 w-max max-w-[240px] bg-white/60 backdrop-blur-xl backdrop-saturate-150 rounded-2xl rounded-br-md shadow-glass border border-white/70 px-3.5 py-2 text-sm text-gray-800 pet-pop"
        >
          {bubble.map(line => <p key={line}>{line}</p>)}
          {actions.length > 0 && (
            <div className="flex gap-2 mt-2">
              {actions.map(action => (
                <button
                  key={action.label}
                  onClick={action.onClick}
                  className={`px-3 py-1 rounded-full text-xs font-medium ${action.primary ? 'fill-pink text-white' : 'fill-glass text-gray-700'}`}
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button
        type="button"
        data-pet-hit
        aria-label={`和${name}聊天`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null
          setDragging(false)
        }}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onActivate()
          }
        }}
        className={`block touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-2xl ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <div className={dragging ? 'pet-dangle' : busy ? 'pet-bounce' : 'pet-breathe'}>
          {figure ? (
            <div className="pointer-events-none drop-shadow-[0_6px_10px_rgba(72,66,140,0.25)]">{figure}</div>
          ) : sprite ? (
            <img
              src={sprite.src}
              alt={name}
              draggable={false}
              style={{ height }}
              className={`w-auto pointer-events-none drop-shadow-[0_6px_10px_rgba(72,66,140,0.25)] ${sprite.cut ? '' : 'rounded-2xl bg-white p-1 shadow-md'}`}
            />
          ) : (
            <div style={{ height, width: height * 0.6 }} />
          )}
        </div>
      </button>
    </div>
  )
}

export default PetDock
