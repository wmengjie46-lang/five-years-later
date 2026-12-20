import { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CHAPTERS } from '../../../functions/chapters.mjs'
import { balanceOf } from '../../../functions/rewards.mjs'
import ChapterCard from '../components/ChapterCard'
import DeskToggle from '../components/DeskToggle'
import { MusicToggle } from '../music/useMusic'
import { exitDemo, isDemo } from '../story/demoAccount'
import { BookIcon, CalendarIcon, CloseIcon, HeartIcon, SettingsIcon, ShirtIcon, UserIcon } from '../components/Icons'
import ChatPanel from '../pet/ChatPanel'
import { PetHostProvider, usePetHost } from '../pet/host'
import { moodOf, usePetSprite } from '../pet/sprite'
import { isOwner } from '../prototype/owner'
import { PackView } from '../prototype/PackView'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import AdventureMap from '../story/AdventureMap'
import GrowthLine from '../story/GrowthLine'
import StoryAvatar from '../story/StoryAvatar'
import { storyInfo } from '../story/story'
import Days from './Days'
import Me from './Me'
import Week from './Week'

// 对话主界面（SPEC 补充 v1.33 §4、v1.35）：顶部一条闯关进度（点开是成长线），对话在画面正中、不套卡片框，
// 标签栏固定在右边（上方一排标签，下面是那一项的内容）。
// “做”的事都在对话里发生，标签和弹窗只用来看和改。手机上没有左栏，标签放在顶部，点开从下往上拉起一层。

type Tab = 'dj' | 'diary' | 'week' | 'wish' | 'ward'
const TABS: { id: Tab; label: string; Icon: (props: { className?: string }) => ReactNode }[] = [
  { id: 'dj', label: '大J', Icon: UserIcon },
  { id: 'diary', label: '日记', Icon: BookIcon },
  { id: 'week', label: '本周', Icon: CalendarIcon },
  { id: 'wish', label: '想做', Icon: HeartIcon },
  { id: 'ward', label: '衣柜', Icon: ShirtIcon },
]
const isTab = (value: string | null): value is Tab => TABS.some(tab => tab.id === value)
const ACTS = CHAPTERS.filter(chapter => chapter.n >= 1)

// 记住上次选的标签（只存本机，读不到就用“大J”）
const TAB_KEY = 'fyl-main-tab'
function rememberedTab(): Tab {
  try {
    const value = window.localStorage.getItem(TAB_KEY)
    return isTab(value) ? value : 'dj'
  } catch {
    return 'dj'
  }
}
function rememberTab(tab: Tab) {
  try {
    window.localStorage.setItem(TAB_KEY, tab)
  } catch {
    // 存不了就算了
  }
}

// 右栏宽度（v1.37）：拖中间那条竖线左右调，占整块宽度的 1/4 到 1/2，只存本机
const SIDE_KEY = 'fyl-side-width'
const SIDE_MIN = 0.25
const SIDE_MAX = 0.5
const SIDE_DEFAULT = 0.3
const clampSide = (value: number) => Math.min(SIDE_MAX, Math.max(SIDE_MIN, value))
function rememberedSide(): number {
  try {
    const value = Number(window.localStorage.getItem(SIDE_KEY))
    return value ? clampSide(value) : SIDE_DEFAULT
  } catch {
    return SIDE_DEFAULT
  }
}
function rememberSide(value: number) {
  try {
    window.localStorage.setItem(SIDE_KEY, value.toFixed(3))
  } catch {
    // 存不了就算了
  }
}

// 旧页面地址 → 标签（对话卡片、各处链接还在用 /week、/days、/me）
const TAB_OF_PATH: Record<string, Tab> = { '/week': 'week', '/days': 'diary', '/me': 'ward' }

type Modal = { kind: 'growth' } | { kind: 'week' } | { kind: 'pack'; blockId: string } | null

function Dialog({ title, onClose, wide = false, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/25 sm:p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={event => event.stopPropagation()}
        className={`page-in w-full ${wide ? 'max-w-[1400px]' : 'max-w-2xl'} max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-indigo-50 to-blush-50 p-4 sm:p-6 space-y-4 shadow-float`}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-story text-xl font-bold text-gray-800">{title}</h2>
          <button type="button" onClick={onClose} aria-label="关闭" className="w-9 h-9 rounded-full glass flex items-center justify-center text-gray-600 hover:text-indigo-700">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Chat() {
  const { userId, profile } = useProfile()
  const [demo] = useState(isDemo)
  const { state } = usePrototype()
  const parentHost = usePetHost()
  const [owner] = useState(isOwner)
  const [params, setParams] = useSearchParams()
  const [modal, setModal] = useState<Modal>(null)
  // 手机：标签内容拉起的那一层是否打开。从链接带着 tab 进来时直接打开
  const [sheet, setSheet] = useState(() => params.has('tab'))
  const name = owner ? '未来的大J' : '未来的你'
  const sprite = usePetSprite({ userId, avatar: profile?.avatar ?? null, owner }, moodOf(state, state.chat.length <= 3))
  const info = useMemo(() => storyInfo(state, profile?.user.createdAt, profile?.user.lifePortrait?.keywords), [state, profile])
  const [side, setSide] = useState(rememberedSide)
  const [dragging, setDragging] = useState(false)
  const columnsRef = useRef<HTMLDivElement>(null)
  const urlTab = params.get('tab')
  const tab: Tab = isTab(urlTab) ? urlTab : rememberedTab()

  // 对话里排好了时间：电脑上右栏切到“本周”，手机上不自动拉起（会盖住对话）
  const focusSide = (target: 'week') => {
    if (window.matchMedia('(min-width: 768px)').matches) selectTab(target)
  }
  const selectTab = (next: Tab, extra: Record<string, string> = {}) => {
    rememberTab(next)
    setParams(prev => {
      const query = new URLSearchParams(prev)
      query.set('tab', next)
      if (next !== tab) query.delete('day')
      for (const [key, value] of Object.entries(extra)) query.set(key, value)
      return query
    }, { replace: true })
    setSheet(true)
  }

  // 对话卡片打开页面时：启动包弹出来，本周 / 日子 / 我切到对应标签，其余照常跳转
  const host = useMemo(
    () => ({
      open: (path: string) => {
        if (path.startsWith('/pack/')) {
          setModal({ kind: 'pack', blockId: path.slice('/pack/'.length) })
          return
        }
        const [pathname, query = ''] = path.split('?')
        const target = TAB_OF_PATH[pathname]
        if (target) selectTab(target, Object.fromEntries(new URLSearchParams(query)))
        else parentHost.open(path)
      },
      openChat: () => {
        setModal(null)
        setSheet(false)
      },
    }),
    // selectTab 每次渲染都新建，但只用到 setParams 和当前 tab
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parentHost, tab],
  )

  // 拖竖线：鼠标在哪，右栏就从那里开始
  const sideAt = (clientX: number) => {
    const box = columnsRef.current?.getBoundingClientRect()
    return box && box.width > 0 ? clampSide((box.right - clientX) / box.width) : side
  }
  const startDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (dragging) setSide(sideAt(event.clientX))
  }
  const endDrag = () => {
    if (!dragging) return
    setDragging(false)
    rememberSide(side)
  }
  const keyDrag = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowLeft' ? 0.02 : event.key === 'ArrowRight' ? -0.02 : 0
    if (!step) return
    event.preventDefault()
    setSide(prev => {
      const next = clampSide(prev + step)
      rememberSide(next)
      return next
    })
  }

  const content = (which: Tab) => {
    switch (which) {
      case 'dj':
        return (
          <ChapterCard info={info} profile={profile} sprite={sprite} owner={owner} name={name} onAvatarClick={() => selectTab('ward')} footer={`光点 ${balanceOf(state.wallet)} · 点 TA 换衣服`} />
        )
      case 'diary':
        return <Days part="diary" />
      case 'week':
        return <Week compact onExpand={() => setModal({ kind: 'week' })} />
      case 'wish':
        return <Days part="wants" />
      case 'ward':
        return <Me part="wardrobe" />
    }
  }

  const tabButton = (item: (typeof TABS)[number], mobile: boolean) => {
    const active = tab === item.id
    return (
      <button
        key={item.id}
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => (mobile && active && sheet ? setSheet(false) : selectTab(item.id))}
        className={`flex-1 flex flex-col items-center gap-0.5 py-1.5 text-xs transition-colors duration-300 ${
          mobile
            ? `rounded-2xl ${active && sheet ? 'fill-pink text-white' : 'text-gray-600'}`
            : `rounded-2xl ${active ? 'bg-white/80 text-indigo-700 font-medium shadow-sm' : 'text-gray-600 hover:text-indigo-700 hover:bg-white/40'}`
        }`}
      >
        <item.Icon className="w-5 h-5" />
        {item.label}
      </button>
    )
  }

  return (
    <PetHostProvider value={host}>
      {/* 手机上底部多留一截（v1.55）：线上平台在右下角加了“Made with Qoder”标签，不留会盖住输入框的发送按钮 */}
      <div className="h-[100dvh] flex flex-col gap-3 p-3 pb-16 md:p-4 max-w-[1400px] mx-auto page-in">
        {/* 顶部：闯关进度，点开是成长线；右上角设置 */}
        <div className="relative z-30 glass rounded-2xl flex items-center gap-3 px-4 py-2 shrink-0">
          <button type="button" onClick={() => setModal({ kind: 'growth' })} className="flex-1 min-w-0 flex items-center gap-3 text-left" aria-label="打开成长线">
            <span className="font-story font-bold text-gray-800 whitespace-nowrap truncate">{info.title}</span>
            <span className="text-xs text-gray-500 whitespace-nowrap">第 {info.day} 天</span>
            <span className="hidden sm:flex gap-1" aria-hidden="true">
              {ACTS.map(item => (
                <span key={item.n} className={`h-1.5 w-8 rounded-full transition-colors duration-700 ${item.n <= info.chapter ? 'bg-indigo-500' : 'bg-indigo-100'}`} />
              ))}
            </span>
            <span className="text-xs text-indigo-700 whitespace-nowrap ml-auto">成长线 ›</span>
          </button>
          {demo ? (
            <button type="button" onClick={exitDemo} className="chip bg-amber-100/90 text-amber-800 hover:bg-amber-200/90" title="放回你自己的进度，回到首页">演示账号 · 退出</button>
          ) : (
            <span className="hidden lg:inline chip bg-amber-100/80 text-amber-800">原型 · 示例数据</span>
          )}
          {/* 放到桌面是给 Mac 桌宠的，手机上用不到，窄屏让出位置（v1.54） */}
          <div className="hidden sm:block"><DeskToggle userId={userId} /></div>
          <MusicToggle className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-gray-600 hover:text-indigo-700 hover:bg-white/50" />
          <Link to="/settings" aria-label="设置" className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center text-gray-600 hover:text-indigo-700 hover:bg-white/50">
            <SettingsIcon className="w-5 h-5" />
          </Link>
        </div>

        {/* 手机：标签一排 */}
        <div className="md:hidden glass rounded-2xl flex gap-1 p-1 shrink-0" role="tablist" aria-label="看和改">
          {TABS.map(item => tabButton(item, true))}
        </div>

        {/* 两栏（v1.36）：对话占左边剩下的地方、在这块地方里居中（最宽 720px），右边是标签栏。
            v1.37：中间一条竖线可以拖，右栏占 1/4 到 1/2 */}
        <div
          ref={columnsRef}
          className={`flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-2 md:[grid-template-columns:minmax(0,1fr)_16px_var(--side)] ${dragging ? 'select-none cursor-col-resize' : ''}`}
          style={{ ['--side' as string]: `${(side * 100).toFixed(1)}%` }}
        >
          <div className="min-h-0 h-full w-full max-w-[720px] mx-auto">
            <ChatPanel voice={owner ? 'dj' : 'generic'} name={name} sprite={sprite} variant="page" chapter={info.chapter} onFocus={focusSide} face={<StoryAvatar profile={profile} sprite={sprite} owner={owner} height={40} alt="" />} />
          </div>

          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="拖动调整右栏宽度"
            aria-valuemin={SIDE_MIN * 100}
            aria-valuemax={SIDE_MAX * 100}
            aria-valuenow={Math.round(side * 100)}
            tabIndex={0}
            title="左右拖动，调整右栏宽度"
            onPointerDown={startDrag}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onKeyDown={keyDrag}
            onDoubleClick={() => { setSide(SIDE_DEFAULT); rememberSide(SIDE_DEFAULT) }}
            className="hidden md:flex group relative items-center justify-center cursor-col-resize touch-none outline-none"
          >
            {/* 把手（v1.40）：一根看得见的竖条，中间两列小点，一看就知道能拖 */}
            <span aria-hidden="true" className={`absolute inset-y-0 left-1/2 -translate-x-1/2 w-px transition-colors ${dragging ? 'bg-indigo-300' : 'bg-white/0 group-hover:bg-white/70'}`} />
            <span
              aria-hidden="true"
              className={`relative flex flex-col items-center justify-center gap-1 w-3.5 h-16 rounded-full border shadow-soft transition-colors ${dragging ? 'bg-indigo-500 border-indigo-500' : 'bg-white/90 border-white group-hover:bg-indigo-50 group-hover:border-indigo-200 group-focus-visible:border-indigo-400'}`}
            >
              {[0, 1, 2].map(row => (
                <span key={row} className="flex gap-0.5">
                  <span className={`w-0.5 h-0.5 rounded-full ${dragging ? 'bg-white' : 'bg-indigo-400'}`} />
                  <span className={`w-0.5 h-0.5 rounded-full ${dragging ? 'bg-white' : 'bg-indigo-400'}`} />
                </span>
              ))}
            </span>
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 mt-10 whitespace-nowrap rounded-full bg-white/90 px-2 py-0.5 text-[10px] text-gray-600 shadow-soft opacity-0 group-hover:opacity-100 transition-opacity">
              ⇆ 拖动
            </span>
          </div>

          {/* 电脑：右边标签栏 = 一排标签 + 那一项的内容，不套外框 */}
          <div className="hidden md:flex flex-col min-h-0 gap-2 w-full">
            <div className="glass rounded-2xl flex gap-0.5 p-1" role="tablist" aria-label="看和改">
              {TABS.map(item => tabButton(item, false))}
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 -mr-1">
              {content(tab)}
            </div>
          </div>
        </div>
      </div>

      {/* 手机：从下往上拉起的一层 */}
      {sheet && (
        <div className="md:hidden fixed inset-0 z-30 flex flex-col justify-end bg-black/20" onClick={() => setSheet(false)}>
          <div onClick={event => event.stopPropagation()} className="page-in h-[85dvh] rounded-t-3xl bg-gradient-to-b from-indigo-50 to-blush-50 shadow-float flex flex-col">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <span className="font-bold text-gray-800">{TABS.find(item => item.id === tab)?.label}</span>
              <button type="button" onClick={() => setSheet(false)} aria-label="收起" className="w-9 h-9 rounded-full glass flex items-center justify-center text-gray-600">
                <CloseIcon className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-6">{content(tab)}</div>
          </div>
        </div>
      )}

      {modal?.kind === 'growth' && (
        <Dialog title="成长线" onClose={() => setModal(null)}>
          <GrowthLine startDay={info.startDay} keywords={profile?.user.lifePortrait?.keywords ?? []} />
          <AdventureMap draw={false} />
          <Me part="growth" />
          <Days part="list" />
        </Dialog>
      )}
      {modal?.kind === 'week' && (
        <Dialog title="整周" wide onClose={() => setModal(null)}>
          <Week />
        </Dialog>
      )}
      {modal?.kind === 'pack' && (
        <Dialog title="启动包" onClose={() => setModal(null)}>
          <PackView blockId={modal.blockId} onBack={() => setModal(null)} />
        </Dialog>
      )}
    </PetHostProvider>
  )
}

export default Chat
