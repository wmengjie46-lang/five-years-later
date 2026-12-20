import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { SAMPLE_BLOCKS } from '../prototype/sample'
import { VOICES, pendingAsk } from '../prototype/chat'
import { isOwner } from '../prototype/owner'
import { bare } from '../utils/paths'
import { chapterOf } from '../../../functions/chapters.mjs'
import StoryAvatar from '../story/StoryAvatar'
import type { Reaction } from '../story/StageAvatar'
import { stageOf } from '../../../functions/chapters.mjs'
import { REACTION_LINES, TAP_BUBBLE_MS, reactionsFor } from './tap'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import ChatPanel from './ChatPanel'
import { PetHostProvider, usePetHost } from './host'
import PetDock, { BubbleAction } from './PetDock'
import { desktopPanel, usePetPosition } from './position'
import { useSettings } from './settings'
import { moodOf, usePetSprite } from './sprite'

// 这些页面还没有档案或正在建档，不显示宠物。
// 对话主界面上也趴着（v1.36，可以拖到哪就停在哪）；点它的“聊天”不另开聊天框，直接跳到主界面的输入框。手机上主界面不显示。
const HIDDEN = ['/', '/onboarding', '/avatar', '/story']
const MAIN = '/chat'

function focusMainChat() {
  const input = document.querySelector<HTMLInputElement>('[role="region"] form input:not([type="file"])')
  input?.focus()
  input?.scrollIntoView({ block: 'nearest' })
}
const NARROW = 640
// 默认在右下角，底部导航栏上面。
const DEFAULT_POSITION = { right: 16, bottom: 72 }
const PET_HEIGHT = { small: 96, medium: 128, large: 160 }
const IDLE_EVERY_MS = 40_000
const IDLE_SHOW_MS = 6_000

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.innerWidth < NARROW)
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < NARROW)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return narrow
}

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)]


function WebPet({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const location = useLocation()
  const onMain = bare(location.pathname) === MAIN
  const narrowNow = typeof window !== 'undefined' && window.innerWidth < NARROW
  const hidden = HIDDEN.includes(bare(location.pathname)) || (onMain && narrowNow)
  const { userId, profile, status } = useProfile(hidden ? 'hidden' : 'shown')
  const { settings } = useSettings(status === 'ready' ? userId : null)
  const { state } = usePrototype()
  const host = usePetHost()
  const [owner] = useState(isOwner)
  const voice = owner ? 'dj' : 'generic'
  const chapter = chapterOf(state.story.chapter)
  // 闲聊的话跟着章节变（SPEC 补充 v1.25）；大J本人的语气不变。
  const lines = useMemo(() => (owner ? VOICES.dj : { ...VOICES.generic, idle: [...chapter.idle, ...VOICES.generic.idle.slice(0, 2)] }), [owner, chapter])
  const name = owner ? '未来的大J' : '未来的你'
  const narrow = useNarrow()
  const [typing, setTyping] = useState(false)
  const [idleLine, setIdleLine] = useState<string | null>(null)
  // 点一下：换一种反应，冒一句话和“聊天”按钮（SPEC 补充 v1.29）
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const [tapLine, setTapLine] = useState<string | null>(null)
  const [tapCount, setTapCount] = useState(0)
  const { position, setPosition, save } = usePetPosition('fyl-pet-web', DEFAULT_POSITION)

  const greeting = open && state.chat.length <= 3 && Object.keys(state.logs).length === 0
  const sprite = usePetSprite({ userId, avatar: profile?.avatar ?? null, owner }, moodOf(state, greeting))
  const height = Math.round(PET_HEIGHT[settings.petSize] * (narrow ? 0.8 : 1))

  // 推送了还没开始的那件事：气泡里直接给“开始”按钮。
  const pending = state.lastPushed && !state.logs[state.lastPushed] ? SAMPLE_BLOCKS.find(b => b.id === state.lastPushed) : undefined

  // 偶尔自言自语一句（设置里可以关掉）。
  useEffect(() => {
    if (open || !settings.chatter || state.chat.length === 0 || pending) return
    let hide: number | undefined
    const timer = window.setInterval(() => {
      setIdleLine(pick(lines.idle))
      hide = window.setTimeout(() => setIdleLine(null), IDLE_SHOW_MS)
    }, IDLE_EVERY_MS)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(hide)
      setIdleLine(null)
    }
  }, [open, settings.chatter, state.chat.length, pending, lines])

  const close = useCallback(() => setOpen(false), [setOpen])

  useEffect(() => {
    if (!tapLine) return
    const timer = window.setTimeout(() => setTapLine(null), TAP_BUBBLE_MS)
    return () => window.clearTimeout(timer)
  }, [tapLine, reaction])

  // 主界面上已经有整页对话，宠物不另开聊天框
  const chat = () => (onMain ? focusMainChat() : setOpen(true))

  const tap = () => {
    if (open) return setOpen(false)
    const list = reactionsFor(stageOf(state.story.chapter) as Parameters<typeof reactionsFor>[0], state.wallet.wearing.outfit)
    const kind = list[tapCount % list.length]
    setTapCount(n => n + 1)
    setReaction({ kind, key: Date.now() })
    setTapLine(pick(REACTION_LINES[kind]))
  }

  if (hidden || status !== 'ready') return null
  const ask = pendingAsk(state, voice)

  let bubble: string[] | null = null
  let actions: BubbleAction[] = []
  if (!open && tapLine) {
    bubble = [tapLine]
    actions = [{ label: '聊天', primary: true, onClick: () => { setTapLine(null); chat() } }]
  } else if (!open) {
    if (state.chat.length === 0) bubble = lines.hello
    else if (pending) {
      bubble = lines.remind(pending, 0)
      actions = [{ label: '开始', primary: true, onClick: () => host.open(`/pack/${pending.id}`) }]
    } else if (ask) {
      // 晚上一问 / 落空追问还没回答（SPEC 补充 v1.25 §1.7）
      bubble = ask
      actions = [{ label: '回答', primary: true, onClick: chat }]
    } else if (idleLine) bubble = [idleLine]
  }

  const panelStyle = narrow ? { left: 8, right: 8, top: 8, bottom: 64 } : desktopPanel(position, height)

  return (
    <>
      {open && !onMain && (
        <div className="fixed z-50" style={panelStyle}>
          <ChatPanel voice={voice} name={name} sprite={sprite} onClose={close} onTypingChange={setTyping} chapter={chapter.n} face={<StoryAvatar profile={profile} sprite={sprite} owner={owner} height={40} alt="" />} />
        </div>
      )}
      {!(open && narrow) && (
        <PetDock
          sprite={sprite}
          figure={<StoryAvatar profile={profile} sprite={sprite} owner={owner} height={height} alt={name} reaction={reaction} />}
          name={name}
          height={height}
          position={position}
          onMove={setPosition}
          onDrop={save}
          onActivate={tap}
          bubble={bubble}
          actions={actions}
          busy={typing || Boolean(pending && !open)}
        />
      )}
    </>
  )
}

// 网页的宿主：打开页面就是跳转路由，同时收起聊天框，免得挡住新页面；“回到聊天”去“对话”整页。
export function WebPetShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const host = useMemo(
    () => ({
      open: (path: string) => {
        setOpen(false)
        navigate(path)
      },
      openChat: () => {
        setOpen(false)
        navigate('/chat')
      },
    }),
    [navigate],
  )
  return (
    <PetHostProvider value={host}>
      {children}
      <WebPet open={open} setOpen={setOpen} />
    </PetHostProvider>
  )
}
