import { CSSProperties, FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from 'react'
import ChatPanel from '../client/pet/ChatPanel'
import { PetHostProvider } from '../client/pet/host'
import PetDock, { BubbleAction } from '../client/pet/PetDock'
import { desktopPanel, usePetPosition } from '../client/pet/position'
import { dueReminder } from '../client/pet/reminders'
import { useSettings } from '../client/pet/settings'
import { moodOf, usePetSprite } from '../client/pet/sprite'
import { pendingAsk, remindReply, todayBlocks, VOICES } from '../client/prototype/chat'
import { PackView } from '../client/prototype/PackView'
import { isOwner } from '../client/prototype/owner'
import { coursesForWeek } from '../client/prototype/courses'
import { SAMPLE_BLOCKS, TODAY_WEEKDAY, WEEK_DAYS } from '../client/prototype/sample'
import { usePrototype } from '../client/prototype/store'
import { apiUrl } from '../client/utils/api'
import { useDeskVisible } from '../client/pet/presence'
import { AvatarSummary } from '../client/utils/avatar'
import DayLoop from '../client/prototype/DayLoop'
import type { ProfileData } from '../client/prototype/useProfile'
import StoryAvatar from '../client/story/StoryAvatar'
import StoryLoop from '../client/story/StoryLoop'
import type { Reaction } from '../client/story/StageAvatar'
import { REACTION_LINES, TAP_BUBBLE_MS, reactionsFor } from '../client/pet/tap'
import { bridge } from './bridge'

type View = { kind: 'none' } | { kind: 'chat' } | { kind: 'pair' } | { kind: 'pack'; blockId: string }

const NONE: View = { kind: 'none' }
// 默认趴在屏幕右下角。
const DEFAULT_POSITION = { right: 24, bottom: 24 }
const PET_HEIGHT = { small: 110, medium: 150, large: 190 }
const TICK_MS = 20_000
const SNOOZE_MS = 10 * 60_000
const PAUSE_MS = 60 * 60_000
const DEMO_DELAY_MS = 10_000
const SETTINGS_REFRESH_MS = 5 * 60_000
const IDLE_EVERY_MS = 90_000
const IDLE_SHOW_MS = 6_000
const REMINDER_KEY = 'fyl-desk-reminders'
const SKIP_PAIR_KEY = 'fyl-desk-skip-pair'

const todayKey = () => new Date().toLocaleDateString('sv')

interface ReminderStore {
  date: string
  sent: string[]
  snoozed: Record<string, number>
}

function loadReminders(): ReminderStore {
  try {
    const stored = JSON.parse(localStorage.getItem(REMINDER_KEY) || 'null')
    if (stored?.date === todayKey()) return stored
  } catch {
    // 读不到就从今天重新开始
  }
  return { date: todayKey(), sent: [], snoozed: {} }
}

function saveReminders(store: ReminderStore) {
  try {
    localStorage.setItem(REMINDER_KEY, JSON.stringify(store))
  } catch {
    // 存不了只是重启后可能重复提醒一次
  }
}

function readLocal(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function notify(text: string) {
  try {
    if ('Notification' in window && Notification.permission !== 'denied') new Notification('未来的你', { body: text, silent: false })
  } catch {
    // 系统通知不可用时只冒气泡
  }
}

// 只读档案，不像网页那样自动创建用户 ID：没配对时桌宠不属于任何人。
function useDeskProfile(userId: string | null) {
  const [avatar, setAvatar] = useState<AvatarSummary | null>(null)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [status, setStatus] = useState<'none' | 'ready' | 'missing' | 'error'>('none')
  useEffect(() => {
    if (!userId) {
      setStatus('none')
      setAvatar(null)
      return
    }
    let active = true
    fetch(apiUrl(`/profile/${userId}`))
      .then(async response => {
        if (!active) return
        if (response.status === 404) return setStatus('missing')
        if (!response.ok) throw new Error('profile_failed')
        const data = (await response.json()).data
        setProfile(data)
        setAvatar(data.avatar)
        setStatus('ready')
      })
      .catch(() => active && setStatus('error'))
    return () => {
      active = false
    }
  }, [userId])
  return { avatar, profile, status }
}

// 只有鼠标在宠物或小窗上时才接管点击，其他地方点击穿透到下面的窗口。
function useClickThrough() {
  useEffect(() => {
    if (!bridge.inElectron()) return
    let ignoring = true
    let holding = false
    const update = (x: number, y: number) => {
      const element = document.elementFromPoint(x, y)
      const want = !holding && !element?.closest('[data-pet-hit]')
      if (want !== ignoring) {
        ignoring = want
        bridge.setIgnore(want)
      }
    }
    const onMove = (event: MouseEvent) => update(event.clientX, event.clientY)
    // 宠物藏起来时（网页在前台）整个窗口穿透
    const onReset = () => {
      ignoring = true
      bridge.setIgnore(true)
    }
    window.addEventListener('fyl-hide', onReset)
    const onDown = () => {
      holding = true
    }
    const onUp = (event: PointerEvent) => {
      holding = false
      update(event.clientX, event.clientY)
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    return () => {
      window.removeEventListener('fyl-hide', onReset)
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointerup', onUp, true)
    }
  }, [])
}

function Window({ style, title, onClose, children }: { style: CSSProperties; title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed z-50" style={style}>
      <div data-pet-hit role="dialog" aria-label={title} className="flex flex-col h-full bg-indigo-50/95 backdrop-blur rounded-3xl shadow-2xl border border-white overflow-hidden pet-pop">
        <div className="flex items-center justify-between px-4 py-2.5 bg-white/80 border-b border-indigo-100">
          <p className="font-bold text-gray-800 text-sm">{title}</p>
          <button onClick={onClose} aria-label="关闭" className="w-8 h-8 rounded-full text-gray-500 hover:bg-gray-100 text-lg leading-none">×</button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">{children}</div>
      </div>
    </div>
  )
}

function PairForm({ onPaired, onSkip }: { onPaired: (userId: string) => void; onSkip: () => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!/^\d{6}$/.test(code)) return setError('配对码是 6 位数字。')
    setLoading(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/pair/redeem'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      })
      if (response.status === 404) throw new Error('这个码不对或者过期了，在网页上重新生成一个。')
      if (response.status === 429) throw new Error('试的次数太多了，过一会儿再试。')
      if (!response.ok) throw new Error('没连上，稍后再试一次。')
      onPaired((await response.json()).data.userId)
    } catch (err) {
      setError(err instanceof Error ? err.message : '没连上，稍后再试一次。')
    } finally {
      setLoading(false)
    }
  }
  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-gray-700">
      <p>在网页的「设置 → 桌面版」里生成配对码，填在这里，我就能用你的形象，读到你的提醒设置。</p>
      <input
        value={code}
        onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoFocus
        aria-label="6 位配对码"
        placeholder="6 位数字"
        className="w-full text-center text-2xl font-mono tracking-[0.3em] px-3 py-2 bg-white border border-gray-200 rounded-xl focus:border-indigo-500 focus:outline-none"
      />
      {error && <p className="text-red-600">{error}</p>}
      <button type="submit" disabled={loading || code.length !== 6} className="w-full py-2.5 fill-pink text-white rounded-xl font-medium disabled:opacity-50">
        {loading ? '配对中…' : '配对'}
      </button>
      <button type="button" onClick={onSkip} className="w-full text-xs text-gray-500 underline">先不配对，用默认形象试试</button>
    </form>
  )
}

// 桌面上总是大J（v1.44，用户决定）：不跟着章节从一团光长起来，直接是“之后”的样子，穿着衣柜里的衣服、做衣柜里选的动作
const DESK_STAGE = 'after'

function DeskApp() {
  const { state, update } = usePrototype()
  const [userId, setUserId] = useState(() => readLocal('userId'))
  const [skipPair, setSkipPair] = useState(() => readLocal(SKIP_PAIR_KEY) === '1')
  const { avatar, profile, status } = useDeskProfile(userId)
  const paired = status === 'ready'
  const { settings } = useSettings(paired ? userId : null, SETTINGS_REFRESH_MS)
  const [owner] = useState(isOwner)
  const voice = owner ? 'dj' : 'generic'
  const lines = VOICES[voice]
  const name = owner ? '未来的大J' : '未来的你'
  const [view, setView] = useState<View>(NONE)
  const [typing, setTyping] = useState(false)
  const [now, setNow] = useState(Date.now)
  const [reminders, setReminders] = useState(loadReminders)
  const [current, setCurrent] = useState<{ blockId: string; minutes: number } | null>(null)
  const [pausedUntil, setPausedUntil] = useState(0)
  const [idleLine, setIdleLine] = useState<string | null>(null)
  // 点一下：换一种反应，冒一句话和“聊天”按钮（SPEC 补充 v1.29）
  const [reaction, setReaction] = useState<Reaction | null>(null)
  const [tapLine, setTapLine] = useState<string | null>(null)
  const [tapCount, setTapCount] = useState(0)
  useEffect(() => {
    if (!tapLine) return
    const timer = window.setTimeout(() => setTapLine(null), TAP_BUBBLE_MS)
    return () => window.clearTimeout(timer)
  }, [tapLine, reaction])
  const { position, setPosition, save, reset } = usePetPosition('fyl-pet-desk', DEFAULT_POSITION)
  useClickThrough()

  const greeting = view.kind === 'chat' && state.chat.length <= 3 && Object.keys(state.logs).length === 0
  const sprite = usePetSprite({ userId: paired ? userId : null, avatar, owner }, current ? 'focus' : moodOf(state, greeting))
  const height = PET_HEIGHT[settings.petSize]
  const needsPair = !paired && !skipPair
  // 网页在前台时桌宠藏起来；离开网页、设置里选了“离开网站时，大J到桌面上”才出来（v1.45）
  const visible = useDeskVisible(paired ? userId : null)
  useEffect(() => {
    if (visible) return
    setView(NONE)
    window.dispatchEvent(new Event('fyl-hide'))
  }, [visible])

  const close = useCallback(() => setView(NONE), [])
  const host = useMemo(
    () => ({
      open: (path: string) => {
        const pack = path.match(/^\/pack\/(\w+)$/)
        if (pack) setView({ kind: 'pack', blockId: pack[1] })
        else bridge.openWeb(path)
      },
      openChat: () => setView({ kind: 'chat' }),
    }),
    [],
  )

  // 菜单栏和快捷键发来的指令。
  useEffect(() => {
    const offs = [
      bridge.on('toggle-chat', () => setView(v => (v.kind === 'chat' ? NONE : { kind: 'chat' }))),
      bridge.on('pet-reset', reset),
      bridge.on('pause-reminders', () => setPausedUntil(Date.now() + PAUSE_MS)),
    ]
    return () => offs.forEach(off => off())
  }, [reset])

  // 演示用：10 秒后提醒下一件事，不管时间和免打扰，方便录视频和给同学试。
  useEffect(
    () =>
      bridge.on('demo-remind', () => {
        const block = todayBlocks(state).find(b => !state.logs[b.id]) ?? SAMPLE_BLOCKS[0]
        window.setTimeout(() => {
          setView(NONE)
          setCurrent({ blockId: block.id, minutes: 5 })
          notify(VOICES[voice].remind(block, 5).join(' '))
        }, DEMO_DELAY_MS)
      }),
    [state, voice],
  )

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS)
    return () => window.clearInterval(timer)
  }, [])

  // 到点提醒：只有排好了这周的安排才提醒；菜单里暂停时不提醒；
  // 正在做启动包时不打断，关掉小窗后再提醒。
  useEffect(() => {
    if (current || state.gapChoice === null || now < pausedUntil || view.kind === 'pack') return
    const store = reminders.date === todayKey() ? reminders : { date: todayKey(), sent: [], snoozed: {} }
    const due = dueReminder({
      blocks: todayBlocks(state),
      logs: state.logs,
      courses: state.coursesConfirmed ? coursesForWeek(state, WEEK_DAYS[0]).filter(c => c.weekday === TODAY_WEEKDAY) : [],
      settings,
      now,
      snoozed: store.snoozed,
      sent: store.sent,
    })
    if (!due) return
    const block = SAMPLE_BLOCKS.find(b => b.id === due.blockId)!
    const { [due.blockId]: _fired, ...snoozed } = store.snoozed
    const next = { date: store.date, sent: [...new Set([...store.sent, due.blockId])], snoozed }
    setReminders(next)
    saveReminders(next)
    setCurrent({ blockId: due.blockId, minutes: due.minutes })
    // 聊天框会盖住气泡，先收起来（聊天记录还在）。
    setView(NONE)
    notify(lines.remind(block, due.minutes).join(' '))
  }, [now, current, state, settings, pausedUntil, reminders, lines, view.kind])

  // 偶尔自言自语一句。
  useEffect(() => {
    if (view.kind !== 'none' || current || !settings.chatter || state.chat.length === 0) return
    let hide: number | undefined
    const timer = window.setInterval(() => {
      setIdleLine(lines.idle[Math.floor(Math.random() * lines.idle.length)])
      hide = window.setTimeout(() => setIdleLine(null), IDLE_SHOW_MS)
    }, IDLE_EVERY_MS)
    return () => {
      window.clearInterval(timer)
      window.clearTimeout(hide)
      setIdleLine(null)
    }
  }, [view.kind, current, settings.chatter, state.chat.length, lines])

  const startReminded = (blockId: string) => {
    update(prev => {
      const reply = remindReply(prev, blockId, voice)
      return { ...reply.patch, chat: [...prev.chat, ...reply.messages] }
    })
    setCurrent(null)
    setView({ kind: 'pack', blockId })
  }
  const snooze = (blockId: string) => {
    const next = { ...reminders, snoozed: { ...reminders.snoozed, [blockId]: Date.now() + SNOOZE_MS } }
    setReminders(next)
    saveReminders(next)
    setCurrent(null)
  }

  let bubble: string[] | null = null
  let actions: BubbleAction[] = []
  const reminded = current && SAMPLE_BLOCKS.find(b => b.id === current.blockId)
  if (reminded) {
    bubble = lines.remind(reminded, current.minutes)
    actions = [
      { label: '开始', primary: true, onClick: () => startReminded(reminded.id) },
      { label: '晚 10 分钟', onClick: () => snooze(reminded.id) },
    ]
  } else if (view.kind === 'none' && tapLine) {
    bubble = [tapLine]
    actions = [{ label: '聊天', primary: true, onClick: () => { setTapLine(null); setView({ kind: 'chat' }) } }]
  } else if (view.kind === 'none') {
    if (needsPair) bubble = owner ? ['先配对一下', '点我输入网页上的配对码'] : ['先和网页配对一下吧。', '点我输入配对码。']
    else if (state.chat.length === 0) bubble = lines.hello
    else if (pendingAsk(state, voice)) {
      // 晚上一问 / 落空追问还没回答（SPEC 补充 v1.25 §1.7）
      bubble = pendingAsk(state, voice)
      actions = [{ label: '回答', primary: true, onClick: () => setView({ kind: 'chat' }) }]
    } else if (idleLine) bubble = [idleLine]
  }

  const onActivate = () => {
    if (view.kind !== 'none') return setView(NONE)
    if (needsPair) return setView({ kind: 'pair' })
    const list = reactionsFor(DESK_STAGE, state.wallet.wearing.outfit)
    const kind = list[tapCount % list.length]
    setTapCount(n => n + 1)
    setReaction({ kind, key: Date.now() })
    const said = REACTION_LINES[kind]
    setTapLine(said[Math.floor(Math.random() * said.length)])
  }

  const panel = desktopPanel(position, height)
  const tall = { ...panel, height: Math.min(640, window.innerHeight - 16) }

  return (
    <PetHostProvider value={host}>
      {view.kind === 'chat' && (
        <div className="fixed z-50" style={panel}>
          <ChatPanel voice={voice} name={name} sprite={sprite} onClose={close} onTypingChange={setTyping} chapter={state.story.chapter} waitForStory={paired} face={<StoryAvatar profile={profile} sprite={sprite} owner={owner} height={40} alt="" stage={DESK_STAGE} />} />
        </div>
      )}
      {view.kind === 'pack' && (
        <Window style={tall} title="启动包" onClose={close}>
          <PackView blockId={view.blockId} onBack={() => setView({ kind: 'chat' })} />
        </Window>
      )}
      {view.kind === 'pair' && (
        <Window style={{ ...panel, height: 'auto' }} title="和网页配对" onClose={close}>
          <PairForm
            onPaired={id => {
              localStorage.setItem('userId', id)
              setUserId(id)
              setView({ kind: 'chat' })
            }}
            onSkip={() => {
              localStorage.setItem(SKIP_PAIR_KEY, '1')
              setSkipPair(true)
              setView({ kind: 'chat' })
            }}
          />
        </Window>
      )}
      {/* 每天的循环和章节：桌面版有自己的原型进度；不放标题卡和信（SPEC 补充 v1.26） */}
      <DayLoop userId={paired ? userId : null} />
      <StoryLoop userId={paired ? userId : null} overlays={false} />
      {visible && <PetDock
        sprite={sprite}
        figure={<StoryAvatar profile={profile} sprite={sprite} owner={owner} height={height} alt={name} reaction={reaction} stage={DESK_STAGE} />}
        name={name}
        height={height}
        position={position}
        onMove={setPosition}
        onDrop={save}
        onActivate={onActivate}
        bubble={bubble}
        actions={actions}
        busy={typing || Boolean(current)}
      />}
    </PetHostProvider>
  )
}

export default DeskApp
