// 背景音乐开不开（SPEC 补充 v1.54）：默认开，记在这台设备上（fyl-music），不进原型进度，演示账号和重置原型都不影响。
// 浏览器不让网页自己出声，所以开着的话，等你第一次点页面（或按键）才开始放。
import { CSSProperties, useEffect, useSyncExternalStore } from 'react'
import { music } from './player'

const KEY = 'fyl-music'
const listeners = new Set<() => void>()

export function musicWanted(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setMusicWanted(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // 存不下就只管这一次
  }
  if (on) music.start()
  else music.stop()
  listeners.forEach(listener => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useMusicWanted = () => useSyncExternalStore(subscribe, musicWanted, () => true)

// 挂在 App 里：开着的话，第一次点页面就开始放。点的是音乐开关本身时不管，交给开关
export function MusicAutostart() {
  useEffect(() => {
    const begin = (event: Event) => {
      if ((event.target as Element | null)?.closest?.('[data-music-toggle]')) return
      if (!musicWanted()) return
      music.start()
      done()
    }
    const done = () => {
      document.removeEventListener('click', begin, true)
      document.removeEventListener('keydown', begin, true)
    }
    document.addEventListener('click', begin, true)
    document.addEventListener('keydown', begin, true)
    return done
  }, [])
  return null
}

function NoteIcon({ off, className = 'w-5 h-5' }: { off: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 18V6l10-2v12" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

// 音乐开关：on 的时候点了是关，off 的时候点了马上开始放
export function MusicToggle({ className = '', style }: { className?: string; style?: CSSProperties }) {
  const on = useMusicWanted()
  const label = on ? '关掉背景音乐' : '打开背景音乐'
  return (
    <button type="button" data-music-toggle onClick={() => setMusicWanted(!on)} aria-label={label} aria-pressed={on} title={label} className={className} style={style}>
      <NoteIcon off={!on} />
    </button>
  )
}
