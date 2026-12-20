import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  FEELING_ICONS,
  FEELING_LABELS,
  MAX_NOTE_LENGTH,
  MAX_WANT_LENGTH,
  STATUS_LABELS,
  addDays,
  cleanNote,
  cleanWant,
  dayMark,
  dayOfTimestamp,
  isChosen,
} from '../../../functions/days.mjs'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import CrisisNotice from '../components/CrisisNotice'
import TodoList from '../components/TodoList'
import { TODAY, TODAY_WEEKDAY, WEEK_DAYS, WEEKDAYS } from '../prototype/sample'
import { coursesForWeek } from '../prototype/courses'
import { suggestSlots } from '../prototype/slots'
import { usePrototype } from '../prototype/store'
import type { DayEntry, DayStatus, Feeling, WantItem } from '../prototype/types'
import { useProfile } from '../prototype/useProfile'
import { OPENING_LIST } from '../story/intros'
import AdventureMap from '../story/AdventureMap'

const STATUSES: DayStatus[] = ['chosen_plan', 'chosen_other', 'pushed', 'undecided']
const FEELINGS: Feeling[] = ['great', 'ok', 'tired', 'unsure']
// 时间线最多往回显示多少天（更早的只显示有记录的）
const TIMELINE_DAYS = 30
const WEEK = WEEK_DAYS[0]

const weekdayOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number)
  return WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7]
}
const shortDate = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
const nowTime = () => {
  const now = new Date()
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}
const newId = () => `w${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

// 想做清单的一张卡片：可以删除，可以【排进本周】（选一个空档）
function WantCard({ want, onRemove }: { want: WantItem; onRemove: () => void }) {
  const { state, update } = usePrototype()
  const [picking, setPicking] = useState(false)
  const thisWeek = state.wantBlocks.filter(block => block.week === WEEK)
  const scheduled = thisWeek.find(block => block.wantId === want.id)
  const slots = useMemo(() => (picking ? suggestSlots({ fromWeekday: TODAY_WEEKDAY, now: nowTime(), taken: thisWeek, courses: coursesForWeek(state, WEEK) }) : []), [picking, thisWeek, state.myCourses])

  const schedule = (slot: (typeof slots)[number]) => {
    update(prev => ({
      wantBlocks: [...prev.wantBlocks, { id: newId(), wantId: want.id, week: WEEK, ...slot, title: want.title }],
      wants: prev.wants.map(item => (item.id === want.id ? { ...item, scheduledCount: item.scheduledCount + 1 } : item)),
    }))
    setPicking(false)
  }

  return (
    <li className="card p-4 w-full space-y-2">
      <div className="flex items-start justify-between gap-2">
        <p className="font-medium text-gray-800">{want.title}</p>
        <button type="button" onClick={onRemove} aria-label={`删除“${want.title}”`} className="text-gray-400 hover:text-gray-700 leading-none text-lg">×</button>
      </div>
      {scheduled ? (
        <p className="text-sm text-gray-600">
          已排进{WEEKDAYS[scheduled.weekday]} {scheduled.start}–{scheduled.end}
          <Link to="/chat?tab=week" className="ml-2 text-indigo-700 underline">去本周看</Link>
        </p>
      ) : picking ? (
        slots.length > 0 ? (
          <div className="space-y-1.5">
            <p className="text-xs text-gray-500">这周还空着的时间，选一个：</p>
            <div className="flex flex-wrap gap-1.5">
              {slots.map(slot => (
                <button key={`${slot.weekday}-${slot.start}`} type="button" onClick={() => schedule(slot)} className="px-2.5 py-1 rounded-full text-xs bg-white/60 border border-white/80 text-gray-700 hover:border-indigo-300">
                  {WEEKDAYS[slot.weekday]} {slot.start}–{slot.end}
                </button>
              ))}
              <button type="button" onClick={() => setPicking(false)} className="px-2 py-1 text-xs text-gray-500 underline">算了</button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-gray-500">这周剩下的时间排满了，下周再说。<button type="button" onClick={() => setPicking(false)} className="underline">好</button></p>
        )
      ) : (
        <button type="button" onClick={() => setPicking(true)} className="btn-ghost !py-1.5 !px-3 text-sm">排进本周</button>
      )}
      {want.scheduledCount > 0 && <p className="text-[11px] text-gray-400">排过 {want.scheduledCount} 次</p>}
    </li>
  )
}

// 时间线的一行：点开可以改那一句话和心情，可以删除这一天的记录；没记过的可以补记。
function DayRow({ day, entry, open, onToggle }: { day: string; entry?: DayEntry; open: boolean; onToggle: () => void }) {
  const { update } = usePrototype()
  const [status, setStatus] = useState<DayStatus>(entry?.status ?? 'chosen_plan')
  const [note, setNote] = useState(entry?.note ?? '')
  const [feeling, setFeeling] = useState<Feeling | null>(entry?.feeling ?? null)
  const [feelingNote, setFeelingNote] = useState(entry?.feelingNote ?? '')
  const [crisis, setCrisis] = useState(false)
  const rowRef = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (open) rowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [open])

  const save = (event: FormEvent) => {
    event.preventDefault()
    if (hasCrisisSignal(note) || hasCrisisSignal(feelingNote)) {
      setNote('')
      setFeelingNote('')
      setCrisis(true)
      return
    }
    const chosen = isChosen(status)
    const next: DayEntry = {
      ...(entry ?? { source: 'manual', createdAt: new Date().toISOString() }),
      day,
      status,
      note: status === 'chosen_other' || status === 'chosen_plan' ? cleanNote(note) : null,
      feeling: chosen ? feeling : null,
      feelingNote: chosen ? cleanNote(feelingNote) : null,
    }
    update(prev => ({ dayLog: { ...prev.dayLog, [day]: next } }))
    onToggle()
  }

  const remove = () => {
    if (!window.confirm(`删除 ${shortDate(day)} 这一天的记录？`)) return
    update(prev => {
      const dayLog = { ...prev.dayLog }
      delete dayLog[day]
      return { dayLog }
    })
    onToggle()
  }

  const mark = dayMark(entry)
  return (
    <li ref={rowRef} className={`card p-0 overflow-hidden ${open ? 'ring-2 ring-indigo-300' : ''}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-white/40">
        <span className="w-14 shrink-0 text-sm font-medium text-gray-700">
          {shortDate(day)}
          <span className="block text-[11px] font-normal text-gray-500">{day === TODAY ? '今天' : weekdayOf(day)}</span>
        </span>
        <span className={`w-4 shrink-0 text-center text-lg leading-6 ${mark === '●' ? 'text-indigo-600' : 'text-gray-400'}`} aria-label={entry ? STATUS_LABELS[entry.status] : '没回答'}>{mark}</span>
        <span className="flex-1 min-w-0">
          <span className={`block text-sm ${entry ? 'text-gray-800' : 'text-gray-500'}`}>
            {entry ? entry.note || STATUS_LABELS[entry.status] : '没回答'}
            {entry?.feeling && <span className="ml-1.5" title={FEELING_LABELS[entry.feeling]}>{FEELING_ICONS[entry.feeling]}</span>}
          </span>
          {entry?.feelingNote && <span className="block text-xs text-gray-500 mt-0.5">{entry.feelingNote}</span>}
          {entry?.memoryText && (
            <span className="block mt-2 text-xs text-gray-600 bg-white/55 rounded-xl px-3 py-2 border border-white/70">
              <span className="text-indigo-700 mr-1">我记得那天</span>
              {entry.memoryText}
            </span>
          )}
        </span>
        {entry?.isSimulated && <span className="chip bg-amber-100/80 text-amber-800 shrink-0">模拟</span>}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-white/60 space-y-3">
          {crisis ? (
            <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel="回到这一天" />
          ) : (
            <form onSubmit={save} className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {STATUSES.map(item => (
                  <button key={item} type="button" onClick={() => setStatus(item)} aria-pressed={status === item} className={`px-3 py-1 rounded-full text-xs border ${status === item ? 'fill-pink text-white' : 'bg-white/55 border-white/80 text-gray-700'}`}>
                    {STATUS_LABELS[item]}
                  </button>
                ))}
              </div>
              {isChosen(status) && (
                <>
                  <input value={note} maxLength={MAX_NOTE_LENGTH} onChange={event => setNote(event.target.value)} placeholder="那一句话（例：去滑雪了）" className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/70 text-sm" />
                  <div className="flex flex-wrap gap-1.5">
                    {FEELINGS.map(item => (
                      <button key={item} type="button" onClick={() => setFeeling(feeling === item ? null : item)} aria-pressed={feeling === item} className={`px-3 py-1 rounded-full text-xs border ${feeling === item ? 'fill-pink text-white' : 'bg-white/55 border-white/80 text-gray-700'}`}>
                        {FEELING_ICONS[item]} {FEELING_LABELS[item]}
                      </button>
                    ))}
                  </div>
                  <input value={feelingNote} maxLength={MAX_NOTE_LENGTH} onChange={event => setFeelingNote(event.target.value)} placeholder="心情再写一句（可以不写）" className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/70 text-sm" />
                </>
              )}
              <div className="flex items-center gap-2">
                <button type="submit" className="btn-primary !py-2 text-sm">保存</button>
                <button type="button" onClick={onToggle} className="btn-ghost !py-2 text-sm">取消</button>
                {entry && <button type="button" onClick={remove} className="ml-auto text-sm text-gray-500 underline">删除这一天</button>}
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  )
}

// 日子页拆成三块（SPEC 补充 v1.33）：日记标签（时间线）、想做标签（待办 + 想做清单）、成长线弹窗里的“TA 带回来的清单”。
export type DaysPart = 'diary' | 'wants' | 'list'

function Days({ part }: { part: DaysPart }) {
  const { state, update } = usePrototype()
  const { profile } = useProfile()
  const [params, setParams] = useSearchParams()
  const [draft, setDraft] = useState('')
  const [crisis, setCrisis] = useState(false)
  const openDay = params.get('day')

  const since = dayOfTimestamp(profile?.user.createdAt ?? null)
  const days = useMemo(() => {
    const recent = Array.from({ length: TIMELINE_DAYS }, (_, i) => addDays(TODAY, -i)).filter(day => !since || day >= since)
    const older = Object.keys(state.dayLog).filter(day => !recent.includes(day) && day <= TODAY)
    return [...recent, ...older].sort().reverse()
  }, [since, state.dayLog])

  const chosen = Object.values(state.dayLog).filter(entry => isChosen(entry.status) && !entry.isSimulated).length

  const addWant = (event: FormEvent) => {
    event.preventDefault()
    if (hasCrisisSignal(draft)) {
      setDraft('')
      setCrisis(true)
      return
    }
    const title = cleanWant(draft)
    if (!title) return
    update(prev => ({ wants: [...prev.wants, { id: newId(), title, createdAt: new Date().toISOString(), scheduledCount: 0 }] }))
    setDraft('')
  }

  const removeWant = (id: string) =>
    update(prev => ({
      wants: prev.wants.filter(item => item.id !== id),
      wantBlocks: prev.wantBlocks.filter(block => block.wantId !== id),
    }))

  // 只改 day，网址里的其他参数（如主界面的 tab）留着
  const toggleDay = (day: string) =>
    setParams(prev => {
      const next = new URLSearchParams(prev)
      if (openDay === day) next.delete('day')
      else next.set('day', day)
      return next
    }, { replace: true })

  return (
    <div className="space-y-4">
      {part === 'wants' && (
        <>
      <section className="card p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold text-gray-800">待办</h2>
          <span className="text-xs text-gray-500">开始 → 完成，做完一件 +10 光点</span>
        </div>
        <TodoList />
      </section>

      <section className="space-y-3">
        <div className="card px-4 py-3 flex items-baseline justify-between">
          <h2 className="font-bold text-gray-800">想做清单</h2>
          <span className="text-xs text-gray-600">想去滑雪就去</span>
        </div>
        {crisis ? (
          <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel="回到想做清单" />
        ) : (
          <form onSubmit={addWant} className="flex gap-2">
            <input value={draft} maxLength={MAX_WANT_LENGTH} onChange={event => setDraft(event.target.value)} placeholder="添加一件想做的事（例：滑雪、看展、学吉他）" className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-white/80 bg-white/70 text-sm" />
            <button type="submit" disabled={!draft.trim()} className="btn-primary !py-2 text-sm disabled:opacity-50">添加</button>
          </form>
        )}
        {state.wants.length > 0 ? (
          <ul className="flex flex-wrap gap-3">
            {state.wants.map(want => <WantCard key={want.id} want={want} onRemove={() => removeWant(want.id)} />)}
          </ul>
        ) : (
          <p className="text-sm text-gray-500">还没有。最近有什么想做、但一直没去做的事？</p>
        )}
      </section>
        </>
      )}

      {part === 'wants' && <AdventureMap />}

      {/* TA 带回来的清单（SPEC 补充 v1.30）：第二幕每周可以划掉一行，被划掉的到第三幕换成你选过的日子 */}
      {part === 'list' && (
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold text-gray-800">TA 带回来的清单</h2>
          <span className="text-xs text-gray-500">
            {state.story.chapter <= 1 ? 'TA 现在照着它帮你排' : state.story.chapter === 2 ? '这一幕里，每周可以划掉一行' : '已经换成了你选过的日子'}
          </span>
        </div>
        <div className="intro-receipt !w-full sm:!w-72 !max-w-full">
          <p className="text-center tracking-[0.5em] font-bold">清单</p>
          <p className="text-center text-gray-400 select-none" aria-hidden="true">- - - - - - - - - - - -</p>
          <ul className="space-y-0.5">
            {OPENING_LIST.map(line => (
              <li key={line} className={state.story.struck.includes(line) ? 'line-through text-gray-400' : ''}>
                {line}
              </li>
            ))}
          </ul>
          <p className="text-right pt-1">—— 未来的你</p>
        </div>
      </section>
      )}

      {part === 'diary' && (
      <section className="space-y-3">
        {/* 标题和图例垫一层玻璃，叠在场景图上也看得清（v1.37） */}
        <div className="card px-4 py-3 space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-bold text-gray-800">日记</h2>
            <span className="text-sm text-gray-700">你选过 <b className="text-indigo-700">{chosen}</b> 天</span>
          </div>
          <p className="text-xs text-gray-600"><span className="text-indigo-600">●</span> 你选的　○ 被推着过完　· 还没回答</p>
        </div>
        <ul className="space-y-2">
          {days.map(day => <DayRow key={`${day}-${state.dayLog[day]?.createdAt ?? ''}`} day={day} entry={state.dayLog[day]} open={openDay === day} onToggle={() => toggleDay(day)} />)}
        </ul>
      </section>
      )}
    </div>
  )
}

export default Days
