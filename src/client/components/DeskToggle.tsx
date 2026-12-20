import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSettings } from '../pet/settings'

// 顶部的“放到桌面”（SPEC 补充 v1.45）：在网页上时桌面上的大J自己藏起来；
// 选了“离开网站时，大J到桌面上”，切走或关掉网页，TA 就出现在屏幕右下角。
function MonitorIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M9 20h6M12 16v4" />
      <circle cx="16.5" cy="12" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

function DeskToggle({ userId }: { userId: string | null }) {
  const [open, setOpen] = useState(false)
  const { settings, status, save } = useSettings(open ? userId : null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const on = settings.deskOnLeave

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    const esc = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const toggle = async () => {
    setSaving(true)
    setFailed(false)
    const ok = await save({ deskOnLeave: !on }).catch(() => false)
    setSaving(false)
    if (!ok) setFailed(true)
  }

  return (
    <div ref={box} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen(value => !value)}
        aria-expanded={open}
        className="fill-glass h-9 px-3 rounded-full inline-flex items-center gap-1.5 text-sm text-indigo-700"
      >
        <MonitorIcon className="w-4 h-4" />
        <span className="hidden sm:inline">放到桌面</span>
      </button>
      {open && (
        <div role="dialog" aria-label="大J去桌面" className="absolute right-0 top-11 z-40 w-72 card-solid !bg-white/95 p-4 space-y-3 story-in">
          <p className="font-medium text-gray-800">大J去桌面</p>
          <p className="text-xs text-gray-600">在网页上时，桌面上的 TA 会自己藏起来。离开网页（切到别的窗口或关掉），TA 就出现在屏幕右下角，到点叫你。</p>
          <button
            type="button"
            role="switch"
            aria-checked={on}
            disabled={saving || status !== 'ready'}
            onClick={toggle}
            className="w-full flex items-center justify-between gap-3 rounded-2xl fill-glass px-3 py-2.5 text-left disabled:opacity-60"
          >
            <span className="text-sm text-gray-800">离开网站时，大J到桌面上</span>
            <span className={`relative w-11 h-6 shrink-0 rounded-full transition-colors ${on ? 'fill-pink' : 'bg-gray-300'}`}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
            </span>
          </button>
          {status === 'error' && <p className="text-xs text-gray-500">读不到设置：先建档，再到桌面版页面配对。</p>}
          {failed && <p className="text-xs text-indigo-700">没存上，稍后再试一次。</p>}
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-500">要先装 Mac 桌面版、配对一次</span>
            <Link to="/desktop" className="text-indigo-700 underline">安装和配对 →</Link>
          </div>
        </div>
      )}
    </div>
  )
}

export default DeskToggle
