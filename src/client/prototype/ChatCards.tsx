import { useState } from 'react'
import { SAFETY_NOTE } from '../../../functions/adventures.mjs'
import { GAP_REASONS, dayMark } from '../../../functions/days.mjs'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import { WARDROBE, wear } from '../../../functions/rewards.mjs'
import { KeepsakeSvg } from '../story/KeepsakeIcon'
import { openLetter } from '../story/StoryLoop'
import { cardOf, decodeSlot, declineAdventure, isScheduled, recordAdventure, scheduleAdventure, slotText, swapAdventure } from './adventure'
import { outfitThumb } from '../assets/manifest'
import DayCheckIn from '../components/DayCheckIn'
import { usePetHost } from '../pet/host'
import { daySummary } from './chat'
import { eventOptions } from '../story/events'
import type { EventId } from '../story/events'
import type { Action } from './chat'
import {
  REALITY,
  SAMPLE_BLOCKS,
  SAMPLE_COURSES,
  evidenceFor,
  SAMPLE_TASKS,
  SIM_LETTER,
  SIM_STATS,
  TODAY,
  TYPE_LABELS,
  WEEKDAYS,
} from './sample'
import type { ChatMessage, PrototypeState } from './types'
import { addWish, hasWish } from './outfits'
import { usePrototype } from './store'

interface CardProps {
  message: ChatMessage
  state: PrototypeState
  dispatch: (action: Action) => void
  busy: boolean
}

// 对话里的卡片（v1.36）：比普通卡片透一点，又比气泡实一点，樱花背景上字还看得清
const shell = 'rounded-2xl p-4 space-y-3 w-full bg-white/65 backdrop-blur-xl backdrop-saturate-150 border border-white/60 shadow-glass'
const primary = 'w-full py-2.5 fill-pink text-white rounded-xl text-sm font-medium disabled:opacity-50'
const secondary = 'w-full py-2.5 fill-glass text-indigo-700 rounded-xl text-sm font-medium'

function CoursesCard() {
  const { open } = usePetHost()
  return (
    <div className={shell}>
      <p className="text-sm font-medium text-gray-800">识别到的课表（示例）</p>
      <ul className="text-sm text-gray-600 space-y-0.5">
        {WEEKDAYS.slice(0, 5).map((day, weekday) => (
          <li key={day}>
            {day}：{SAMPLE_COURSES.filter(c => c.weekday === weekday).map(c => `${c.start} ${c.title}`).join(' · ') || '没课'}
          </li>
        ))}
      </ul>
      <button onClick={() => open('/week?edit=1')} className={secondary}>换成我自己的课表</button>
    </div>
  )
}

function TasksCard({ state, dispatch, busy }: CardProps) {
  const { open } = usePetHost()
  const confirmed = state.tasks !== null
  return (
    <div className={shell}>
      <ul className="space-y-2">
        {SAMPLE_TASKS.map(task => (
          <li key={task.id} className="text-sm">
            <p className="text-gray-800">{task.title}</p>
            <p className="text-xs text-gray-500">
              {TYPE_LABELS[task.type]} ·{' '}
              {task.isHabit ? '习惯，每周自动生成' : task.deadlineConfirmed ? `截止 ${task.deadline}` : (
                <span className="text-amber-700">截止时间待确认{task.deadline ? `（${task.deadline}）` : ''}</span>
              )}
            </p>
          </li>
        ))}
      </ul>
      {confirmed ? (
        <button onClick={() => open('/inbox')} className={secondary}>已确认 · 去修改</button>
      ) : (
        <>
          <button onClick={() => dispatch({ type: 'confirmTasks' })} disabled={busy} className={primary}>确认，排进本周</button>
          <p className="text-xs text-gray-400 text-center">确认后也能在收件箱里改</p>
        </>
      )}
    </div>
  )
}

function RealityCard({ state, dispatch, busy }: CardProps) {
  const chosen = REALITY.options.find(o => o.id === state.gapChoice)
  return (
    <div className={shell}>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-gray-50 rounded-xl p-2"><p className="text-xl font-bold text-gray-800">{REALITY.availableHours}</p><p className="text-xs text-gray-500">可用小时</p></div>
        <div className="bg-gray-50 rounded-xl p-2"><p className="text-xl font-bold text-gray-800">{REALITY.neededHours}</p><p className="text-xs text-gray-500">需要小时</p></div>
        <div className="bg-amber-50 rounded-xl p-2"><p className="text-xl font-bold text-amber-800">{REALITY.neededHours - REALITY.availableHours}</p><p className="text-xs text-amber-800">缺口</p></div>
      </div>
      <div className="space-y-2">
        {REALITY.options.map(option => (
          <button
            key={option.id}
            onClick={() => dispatch({ type: 'choose', option: option.id })}
            disabled={busy || Boolean(chosen)}
            className={`w-full text-left rounded-xl p-2.5 text-sm border ${
              chosen?.id === option.id ? 'border-indigo-600 bg-indigo-50' : 'border-gray-200'
            } disabled:cursor-default`}
          >
            <span className="font-bold text-gray-800 mr-2">{option.label}</span>
            <span className="text-gray-600">{option.detail}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function PackCard({ message, state }: CardProps) {
  const { open } = usePetHost()
  const block = SAMPLE_BLOCKS.find(b => b.id === message.ref)
  if (!block) return null
  const log = state.logs[block.id]
  return (
    <div className={shell}>
      <div>
        <p className="text-xs text-gray-500">{block.start}–{block.end} · 启动包已准备好</p>
        <p className="font-medium text-gray-800">{block.title}</p>
      </div>
      {log ? (
        <p className={`text-sm ${log.result === 'done' ? 'text-emerald-700' : 'text-gray-500'}`}>
          {log.result === 'done' ? '已完成' : `没做：${log.reason}`}
        </p>
      ) : (
        <button onClick={() => open(`/pack/${block.id}`)} className={primary}>开始</button>
      )}
    </div>
  )
}

function EvidenceCard({ message }: CardProps) {
  const evidence = evidenceFor(message.ref)
  return (
    <div className="bg-emerald-50 rounded-2xl p-4 text-sm space-y-1 w-full">
      <p className="text-emerald-800 font-medium">新增 1 条能力证据</p>
      <p className="text-gray-700">{evidence.summary}</p>
      <p className="text-gray-500">简历句：{evidence.resumeLine}</p>
    </div>
  )
}

function ReviewCard() {
  const { open } = usePetHost()
  const rate = Math.round((SIM_STATS.started / SIM_STATS.pushed) * 100)
  return (
    <div className={shell}>
      <p className="text-xs text-amber-700">模拟数据</p>
      <div className="flex items-baseline justify-between">
        <p className="text-sm text-gray-600">推 {SIM_STATS.pushed} 次 · 开始 {SIM_STATS.started} · 做完 {SIM_STATS.completed}</p>
        <p className="text-sm text-gray-600">启动率 <span className="text-xl font-bold text-indigo-700">{rate}%</span></p>
      </div>
      <p className="text-sm text-gray-700 bg-indigo-50 rounded-xl p-3">{SIM_LETTER.split('\n\n')[0]}</p>
      <button onClick={() => open('/review')} className={primary}>看完整周信和下周三件事</button>
    </div>
  )
}

// 跳出“未来的你”的角色：不用分身的口吻，也不显示分身。
function CrisisCard() {
  return (
    <div className="bg-white/55 backdrop-blur-xl rounded-2xl border border-white/70 shadow-glass p-4 space-y-3 w-full">
      <p className="font-bold text-gray-800">先停一下，你的安全更重要</p>
      <p className="text-sm text-gray-700">
        你刚才说的话让我们有些担心。这个应用不是心理咨询，这件事值得由真正能帮到你的人来陪你。
      </p>
      <ul className="space-y-2">
        {CRISIS_RESOURCES.map(resource => (
          <li key={resource.name} className="text-sm">
            <span className="text-gray-800">{resource.name}</span>
            {resource.contact && (
              <a href={`tel:${resource.contact}`} className="ml-2 font-bold text-indigo-700">{resource.contact}</a>
            )}
            <span className="block text-xs text-gray-500">{resource.note}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-500">你刚才那条消息没有被保存。</p>
    </div>
  )
}

function LinkCard({ message }: CardProps) {
  const { open } = usePetHost()
  return (
    <button onClick={() => message.ref && open(message.ref)} className="px-4 py-2.5 fill-glass text-indigo-700 rounded-xl text-sm font-medium hover:bg-white/75">
      {message.label} →
    </button>
  )
}

// 第三幕的信（v1.48）：还没读就是一个打开的按钮，读过了只留一句
function LetterCard({ state }: CardProps) {
  if (state.story.letterRead || state.story.chapter !== 3) {
    return <div className="px-4 py-2.5 bg-white/55 backdrop-blur-md border border-white/70 rounded-2xl text-sm text-gray-600">✉️ 那封信读过了</div>
  }
  return (
    <button type="button" onClick={openLetter} className="px-4 py-2.5 fill-glass text-indigo-700 rounded-xl text-sm font-medium hover:bg-white/75">
      ✉️ 打开 TA 写的信 →
    </button>
  )
}

// 晚上一问 / 补问昨天 / 落空后“去做别的想做的事了”（SPEC 补充 v1.25 §1.7）。这一天已经记过了就只显示结果。
function DayCard({ message, state, dispatch, busy }: CardProps) {
  const day = message.ref ?? TODAY
  const entry = state.dayLog[day]
  const other = message.label === 'other'
  const title = message.label === 'catchup' ? '昨天' : '今天'
  if (entry) {
    return (
      <div className="px-4 py-2.5 bg-white/55 backdrop-blur-md border border-white/70 rounded-2xl text-sm text-gray-700">
        <span className="mr-1.5 text-indigo-600">{dayMark(entry)}</span>
        {title}：{daySummary(entry)}
      </div>
    )
  }
  return (
    <div className={shell}>
      <p className="text-sm font-medium text-gray-800">{title} · {day.slice(5).replace('-', '/')}</p>
      <DayCheckIn
        initialStatus={other ? 'chosen_other' : undefined}
        disabled={busy}
        onCrisis={() => dispatch({ type: 'crisisNote' })}
        onSubmit={answer => dispatch({ type: 'recordDay', entry: { day, ...answer, source: other ? 'gap' : 'evening' } })}
      />
    </div>
  )
}

// 落空追问：四个原因，最后一个接到“换成了别的想做的事”
function GapCard({ message, state, dispatch, busy }: CardProps) {
  const log = message.ref ? state.logs[message.ref] : undefined
  if (log) return null
  return (
    <div className="flex flex-wrap gap-2">
      {GAP_REASONS.map(reason => (
        <button
          key={reason}
          type="button"
          disabled={busy}
          onClick={() => message.ref && dispatch({ type: 'gapReason', blockId: message.ref, reason })}
          className="px-3 py-1.5 rounded-full text-sm fill-glass text-gray-700 disabled:opacity-50"
        >
          {reason}
        </button>
      ))}
    </div>
  )
}

// 聊天里顺手采集：确认后才写进今天的日子
function RecordCard({ message, state, dispatch, busy }: CardProps) {
  if (state.dayLog[TODAY] || state.prompted.includes(`record-no:${message.id}`)) return null
  const note = message.ref ?? ''
  return (
    <div className={shell}>
      <p className="text-sm text-gray-700">今天 · 换成了别的想做的事：{note}</p>
      <div className="flex gap-2">
        <button disabled={busy} onClick={() => dispatch({ type: 'recordDay', entry: { day: TODAY, status: 'chosen_other', note, feeling: null, feelingNote: null, source: 'chat' } })} className={primary}>记上</button>
        <button disabled={busy} onClick={() => dispatch({ type: 'dismissRecord', id: message.id })} className={secondary}>不用</button>
      </div>
    </div>
  )
}

// 小事件（SPEC 补充 v1.30）：TA 说的话在上面的气泡里，这里只有按钮；回答过了就收起来（你的选择显示在右边）
function EventCard({ message, state, dispatch, busy }: CardProps) {
  const key = message.ref
  const id = message.label as EventId | undefined
  if (!key || !id || state.story.answers[key] !== undefined) return null
  const options = eventOptions(id, state)
  return (
    <div className={`${shell} !space-y-0`}>
      <div role="group" aria-label="回答 TA" className="flex flex-wrap gap-2">
        {options.map(option => (
          <button
            key={option.id}
            type="button"
            disabled={busy}
            onClick={() => dispatch({ type: 'eventAnswer', key, id, option: option.id })}
            className={`px-3.5 py-2 rounded-xl text-sm font-medium disabled:opacity-50 ${id === 'strike' && option.id !== 'keep' ? 'border border-gray-300 text-gray-700 bg-white/70 font-mono' : 'fill-glass text-indigo-700'}`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}

// 换上了一套衣服（v1.36）：衣服的小图 + TA 提议的一件事，【放进想做】
function OutfitCard({ message }: CardProps) {
  const { state, update } = usePrototype()
  const { open } = usePetHost()
  const id = message.ref ?? ''
  const item = WARDROBE.find(outfit => outfit.id === id)
  if (!item) return null
  const added = hasWish(state, id)
  return (
    <div className={`${shell} flex gap-3 items-center !space-y-0`}>
      <img src={outfitThumb(id)} alt={item.name} className="w-16 h-24 object-contain shrink-0" />
      <div className="flex-1 space-y-2">
        <p className="text-sm text-gray-800">
          <span className="text-xs text-gray-500 block">想和你一起</span>
          {item.wish}
        </p>
        {added ? (
          <p className="text-xs text-gray-500">
            放进“想做”了。
            <button type="button" onClick={() => open('/chat?tab=wish')} className="ml-1 text-indigo-700 underline">去排进本周</button>
          </p>
        ) : (
          <button type="button" onClick={() => update(prev => addWish(prev, id) ?? {})} className="px-3 py-1.5 rounded-xl fill-glass text-indigo-700 text-sm font-medium">放进想做</button>
        )}
      </div>
    </div>
  )
}

// 小冒险卡（v1.39）：去哪、什么时候有空、配哪件衣服；【排进周末】【去过了】【换一张】【这周不了】
function AdventureCard({ message, dispatch }: CardProps) {
  const { state, update } = usePrototype()
  const { open } = usePetHost()
  const [writing, setWriting] = useState(false)
  const [note, setNote] = useState('')
  const card = message.ref ? cardOf(state, message.ref) : null
  if (!card) return null
  const done = state.adventures.find(item => item.messageId === message.id)
  if (!done && state.adventureClosed.includes(message.id)) return null
  const slot = decodeSlot(message.label)
  const scheduled = isScheduled(state, card)
  const outfit = card.outfit ? WARDROBE.find(item => item.id === card.outfit) : null
  const owned = outfit ? state.wallet.owned.includes(outfit.id) : false
  const worn = outfit ? state.wallet.wearing.outfit === outfit.id : false
  const small = 'px-3 py-1.5 rounded-xl text-sm font-medium'

  const save = () => {
    if (hasCrisisSignal(note)) {
      setNote('')
      setWriting(false)
      dispatch({ type: 'crisisNote' })
      return
    }
    update(prev => recordAdventure(prev, message, note))
  }

  return (
    <div className={shell}>
      <div className="flex gap-3 items-start">
        <span className="w-12 h-12 rounded-2xl bg-gradient-to-br from-white to-blush-50 border border-white flex items-center justify-center text-indigo-700 shrink-0">
          <KeepsakeSvg id={card.icon} className="w-7 h-7" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <p className="eyebrow">小冒险{card.fromWant ? ' · 来自想做' : ''}</p>
          <p className="font-story text-base font-bold text-gray-800 leading-snug">{card.title}</p>
          <p className="text-sm text-gray-600">“{card.line}”</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 text-xs">
        {slot && <span className="chip bg-white/75 text-gray-700">{slotText(slot)} 有空</span>}
        <span className="chip bg-white/75 text-gray-700">约 {card.minutes} 分钟</span>
        {outfit && (worn ? (
          <span className="chip bg-indigo-50 text-indigo-700">穿着{outfit.name}</span>
        ) : owned ? (
          <button type="button" onClick={() => update(prev => ({ wallet: wear(prev.wallet, outfit.id) }))} className="chip bg-white/75 text-indigo-700 underline">穿上{outfit.name}去</button>
        ) : (
          <button type="button" onClick={() => open('/me')} className="chip bg-white/75 text-gray-600">配{outfit.name}（衣柜里）</button>
        ))}
      </div>

      {done ? (
        <p className="text-sm text-gray-700">
          去过了{done.note ? `：“${done.note}”` : '。'}
          <button type="button" onClick={() => open('/chat?tab=wish')} className="ml-1 text-indigo-700 underline">看地图</button>
        </p>
      ) : writing ? (
        <form
          className="space-y-2"
          onSubmit={event => {
            event.preventDefault()
            save()
          }}
        >
          <input value={note} maxLength={60} onChange={event => setNote(event.target.value)} placeholder="那里怎么样？一句话就好（可以不写）" className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/80 text-sm" autoFocus />
          <div className="flex gap-2">
            <button type="submit" className={`${small} fill-pink text-white`}>记下</button>
            <button type="button" onClick={() => setWriting(false)} className={`${small} text-gray-600`}>先不</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label="小冒险">
          {slot && (scheduled ? (
            <span className={`${small} text-gray-500`}>已排进周末 ✓</span>
          ) : (
            <button type="button" onClick={() => update(prev => scheduleAdventure(prev, message))} className={`${small} fill-pink text-white`}>排进周末</button>
          ))}
          <button type="button" onClick={() => setWriting(true)} className={`${small} fill-glass text-indigo-700`}>去过了</button>
          <button type="button" onClick={() => update(prev => swapAdventure(prev, message.id))} className={`${small} border border-white/80 text-gray-700 bg-white/60`}>换一张</button>
          <button type="button" onClick={() => update(prev => declineAdventure(prev, message.id))} className={`${small} text-gray-500`}>这周不了</button>
        </div>
      )}
      {!done && <p className="text-[11px] text-gray-500">{SAFETY_NOTE}</p>}
    </div>
  )
}

export function ChatCard(props: CardProps) {
  switch (props.message.card) {
    case 'courses': return <CoursesCard />
    case 'tasks': return <TasksCard {...props} />
    case 'reality': return <RealityCard {...props} />
    case 'pack': return <PackCard {...props} />
    case 'evidence': return <EvidenceCard {...props} />
    case 'review': return <ReviewCard />
    case 'crisis': return <CrisisCard />
    case 'link': return <LinkCard {...props} />
    case 'day': return <DayCard {...props} />
    case 'gap': return <GapCard {...props} />
    case 'record': return <RecordCard {...props} />
    case 'event': return <EventCard {...props} />
    case 'outfit': return <OutfitCard {...props} />
    case 'adventure': return <AdventureCard {...props} />
    case 'letter': return <LetterCard {...props} />
    default: return null
  }
}
