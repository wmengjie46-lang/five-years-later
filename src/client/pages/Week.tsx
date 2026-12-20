import { CSSProperties, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { STATUS_LABELS, addDays, dayMark, daysBetween } from '../../../functions/days.mjs'
import CourseEditor from '../components/CourseEditor'
import CourseNotes from '../components/CourseNotes'
import { blocksAvoiding, coursesForWeek, weekNumber } from '../prototype/courses'
import { CalendarEvent, buildIcs } from '../prototype/ics'
import { ChevronIcon, ClockIcon, PinIcon } from '../components/Icons'
import { usePetHost } from '../pet/host'
import { PackType, REALITY, SAMPLE_COURSES, SLEEP_WINDOW, TODAY, TODAY_WEEKDAY, TRY_FEELINGS, TRY_SLOT, WEEK_DAYS, WEEKDAYS } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import { useFeishuCourses } from '../prototype/useFeishuCourses'

// 本周页（2026-11-11 改版，版式参考日程类产品）：左边月历和分类，中间一周时间表，右边选中项的详情。
// 课程是占用时间（斜纹），时间块按类型上色；还没排好时把示例安排画成虚线“预览”，让人一眼看到排出来是什么样。

const DAY_START = 8
const DAY_END = 22
const HOUR_PX = 56

type Category = 'course' | PackType | 'try' | 'want'

const CATEGORIES: { key: Category; label: string; dot: string; block: string }[] = [
  { key: 'course', label: '课程', dot: 'bg-gray-400', block: '' },
  { key: 'english', label: '英语', dot: 'bg-mint-500', block: 'bg-mint-100 border-mint-300 text-mint-700' },
  { key: 'paper', label: '论文和报告', dot: 'bg-indigo-500', block: 'bg-indigo-100 border-indigo-300 text-indigo-800' },
  { key: 'review', label: '复习', dot: 'bg-amber-400', block: 'bg-amber-100 border-amber-300 text-amber-800' },
  { key: 'message', label: '沟通', dot: 'bg-blush-500', block: 'bg-blush-100 border-blush-300 text-blush-700' },
  { key: 'try', label: '试一试', dot: 'bg-violet-500', block: 'bg-violet-100 border-violet-300 text-violet-800' },
  // 想做清单里排进来的事（SPEC 补充 v1.25 §4.1）
  { key: 'want', label: '想做的事', dot: 'bg-orange-400', block: 'bg-orange-100 border-orange-300 text-orange-800' },
]
const categoryOf = (key: Category) => CATEGORIES.find(c => c.key === key)!

interface Item {
  key: string
  kind: 'course' | 'block' | 'try' | 'want'
  category: Category
  weekday: number
  start: string
  end: string
  title: string
  location?: string
  blockId?: string
  // 课的备注按这个存（每周一样）；飞书的课按课名，示例课表沿用 key
  noteKey?: string
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const duration = (item: Item) => {
  const total = minutes(item.end) - minutes(item.start)
  return total >= 60 ? `${Math.floor(total / 60)} 小时${total % 60 ? ` ${total % 60} 分` : ''}` : `${total} 分钟`
}

function useWide() {
  const query = '(min-width: 1024px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const media = window.matchMedia(query)
    const onChange = () => setWide(media.matches)
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])
  return wide
}

const monthDay = (day: string) => `${Number(day.slice(5, 7))} 月 ${Number(day.slice(8))} 日`
const keyOf = (year: number, month: number, day: number) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

// 月历（v1.29 可以点）：左右翻月；点哪天就跳到那一周的那一天。选中的那一周整行高亮，今天画圈。
function MiniCalendar({ weekStart, onPick }: { weekStart: string; onPick: (day: string) => void }) {
  const [cursor, setCursor] = useState(() => weekStart.slice(0, 7))
  useEffect(() => setCursor(weekStart.slice(0, 7)), [weekStart])
  const [year, month] = cursor.split('-').map(Number)
  const first = (new Date(year, month - 1, 1).getDay() + 6) % 7 // 周一开头的格子里，1 号前面空几格
  const length = new Date(year, month, 0).getDate()
  const cells = [...Array(first).fill(null), ...Array.from({ length }, (_, i) => i + 1)]
  const weekEnd = addDays(weekStart, 6)
  const inWeek = (day: number) => keyOf(year, month, day) >= weekStart && keyOf(year, month, day) <= weekEnd
  const shift = (n: number) => {
    const date = new Date(year, month - 1 + n, 1)
    setCursor(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`)
  }
  return (
    <div className="card p-5">
      <div className="flex items-center justify-between mb-3">
        <p className="font-bold text-gray-800">{year} 年 {month} 月</p>
        <div className="flex gap-1 text-gray-500">
          <button type="button" onClick={() => shift(-1)} aria-label="上个月" className="w-7 h-7 rounded-lg bg-white/60 flex items-center justify-center hover:bg-white"><ChevronIcon dir="left" className="w-4 h-4" /></button>
          <button type="button" onClick={() => shift(1)} aria-label="下个月" className="w-7 h-7 rounded-lg bg-white/60 flex items-center justify-center hover:bg-white"><ChevronIcon className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-[11px] text-gray-400 mb-1">
        {['一', '二', '三', '四', '五', '六', '日'].map(d => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center text-sm">
        {cells.map((day, index) =>
          day === null ? (
            <span key={`blank-${index}`} />
          ) : (
            <span key={day} className={`py-1 ${inWeek(day) ? 'bg-indigo-50 text-gray-800' : 'text-gray-500'} ${index % 7 === 0 && inWeek(day) ? 'rounded-l-xl' : ''} ${index % 7 === 6 && inWeek(day) ? 'rounded-r-xl' : ''}`}>
              <button type="button" onClick={() => onPick(keyOf(year, month, day))} className={`inline-flex w-7 h-7 items-center justify-center rounded-full hover:ring-2 hover:ring-indigo-200 ${keyOf(year, month, day) === TODAY ? 'fill-pink text-white font-medium' : ''}`}>{day}</button>
            </span>
          ),
        )}
      </div>
    </div>
  )
}

const download = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

interface WeekProps {
  // 主界面左栏里的窄版（SPEC 补充 v1.33 §4）：默认看一天，不放月历和分类，详情排在时间表下面
  compact?: boolean
  // 窄版里点【看整周】
  onExpand?: () => void
}

function Week({ compact = false, onExpand }: WeekProps) {
  const { state, update } = usePrototype()
  const { profile } = useProfile()
  // 选了路之后，这条路的“这周先试一件小事”排进本周（SPEC 补充 v1.22）。
  const experiment = profile?.user.experiment ?? null
  const { open: openPage, openChat } = usePetHost()
  const navigate = useNavigate()
  const wide = useWide() && !compact
  const [day, setDay] = useState(TODAY_WEEKDAY)
  // 翻周（v1.29）：0 是本周，-1 上周，1 下周。课表每周一样，示例安排只在本周。
  const [weekOffset, setWeekOffset] = useState(0)
  // 周视图 / 天视图：默认宽屏看一周、窄屏看一天，也可以自己切
  const [viewChoice, setViewChoice] = useState<'week' | 'day' | null>(null)
  const weekView = (viewChoice ?? (wide ? 'week' : 'day')) === 'week'
  const weekDays = useMemo(() => WEEK_DAYS.map(d => addDays(d, 7 * weekOffset)), [weekOffset])
  const weekDates = weekDays.map(d => d.slice(5))
  const thisWeek = weekOffset === 0
  const todayIndex = thisWeek ? TODAY_WEEKDAY : -1
  const weekLabel = weekOffset === 0 ? '本周' : weekOffset === 1 ? '下周' : weekOffset === -1 ? '上周' : weekOffset > 0 ? `${weekOffset} 周后` : `${-weekOffset} 周前`
  const jumpTo = (date: string) => {
    const offset = Math.floor(daysBetween(WEEK_DAYS[0], date) / 7)
    setWeekOffset(offset)
    setDay(daysBetween(addDays(WEEK_DAYS[0], 7 * offset), date))
    setSelectedKey(null)
  }
  // 飞书「课表」日历（SPEC 补充 v1.31）：接上了就用它，没接用示例课表
  const feishu = useFeishuCourses(weekDays[0])
  const fromFeishu = feishu.status !== 'off'
  useEffect(() => {
    if (feishu.status === 'ok' && !state.coursesConfirmed) update({ coursesConfirmed: true })
  }, [feishu.status, state.coursesConfirmed, update])
  // 编辑自己的课表（v1.32）；设置页的链接带 ?edit=1 直接打开
  const [searchParams, setSearchParams] = useSearchParams()
  const [editing, setEditing] = useState(() => searchParams.get('edit') === '1')
  const closeEditor = () => {
    setEditing(false)
    if (searchParams.has('edit'))
      setSearchParams(prev => {
        const next = new URLSearchParams(prev)
        next.delete('edit')
        return next
      }, { replace: true })
  }
  const own = !fromFeishu && state.myCourses !== null
  const termWeek = state.termStart ? weekNumber(state.termStart, weekDays[0]) : null
  const [hidden, setHidden] = useState<Set<Category>>(new Set())
  const [selectedKey, setSelectedKey] = useState<string | null>(null)

  const choice = REALITY.options.find(option => option.id === state.gapChoice)
  // 排好之前，时间块只是示例预览。
  const planned = state.gapChoice !== null
  const items = useMemo<Item[]>(() => {
    const courses: Item[] = fromFeishu
      ? feishu.courses
          .filter(c => weekDays.includes(c.date))
          .map(c => ({ key: `f:${c.id}`, noteKey: `f:${c.title}`, kind: 'course', category: 'course', weekday: weekDays.indexOf(c.date), start: c.start, end: c.end, title: c.title, location: c.location || undefined }))
      : coursesForWeek(state, weekDays[0]).map((c, i) => ({ key: c.id ? `m:${c.id}` : `c${i}`, kind: 'course', category: 'course', weekday: c.weekday, start: c.start, end: c.end, title: c.title, location: c.location }))
    // 示例时间块是按示例课表排的，和这周的课撞上的不显示
    const blocks: Item[] = (thisWeek ? blocksAvoiding(courses) : []).filter(b => b.id !== choice?.removes).map(b => ({ key: b.id, kind: 'block', category: b.pack, weekday: b.weekday, start: b.start, end: b.end, title: b.title, blockId: b.id }))
    const tryIt: Item[] = experiment && thisWeek ? [{ key: 'try', kind: 'try', category: 'try', ...TRY_SLOT, title: '试一试：这条路上的一件小事' }] : []
    const wants: Item[] = state.wantBlocks
      .filter(block => block.week === weekDays[0])
      .map(block => ({ key: block.id, kind: 'want', category: 'want', weekday: block.weekday, start: block.start, end: block.end, title: block.title }))
    return [...courses, ...blocks, ...tryIt, ...wants]
  }, [choice?.removes, experiment, state.wantBlocks, state.myCourses, thisWeek, weekDays, fromFeishu, feishu.courses])

  const visible = items.filter(item => !hidden.has(item.category))
  const nextBlock = items.find(item => item.kind === 'block' && item.weekday >= TODAY_WEEKDAY && !state.logs[item.key])
  const selected = items.find(item => item.key === selectedKey) ?? nextBlock ?? items[0]
  const days = weekView ? [0, 1, 2, 3, 4, 5, 6] : [day]

  const toggle = (key: Category) =>
    setHidden(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const statusOf = (item: Item) => {
    const log = state.logs[item.key]
    if (!log) return null
    return log.result === 'done' ? '已完成' : `没做：${log.reason}`
  }

  // 右栏里的周视图一列很窄（v1.37）：块至少高到放得下“几点 / 到几点”两行
  const narrow = compact && weekView
  const blockStyle = (item: Item): CSSProperties => ({
    top: ((minutes(item.start) - DAY_START * 60) / 60) * HOUR_PX,
    height: Math.max(((minutes(item.end) - minutes(item.start)) / 60) * HOUR_PX - 4, narrow ? 36 : 24),
  })

  const courseStripes: CSSProperties = {
    backgroundImage: 'repeating-linear-gradient(135deg, rgba(165,170,198,0.16) 0 6px, rgba(255,255,255,0.0) 6px 12px)',
  }

  const setupCard = !state.coursesConfirmed || state.tasks === null ? (
    <div className="card p-5 space-y-3">
      <p className="eyebrow">{state.coursesConfirmed ? '课表好了' : '这是一份示例课表'}</p>
      <p className="text-sm text-gray-700">
        {state.coursesConfirmed
          ? '接下来把群消息、要做的事交给未来的你，TA 会把它们排进空档。虚线框就是排好以后的样子。'
          : fromFeishu ? '课表从你的飞书「课表」日历里读。' : `一个设计专业学生的一周：${SAMPLE_COURSES.length} 节课，睡觉 ${SLEEP_WINDOW.start}–${SLEEP_WINDOW.end}。虚线框是把事情交给未来的你之后，排出来的样子。`}
      </p>
      <div className="flex flex-wrap gap-2">
        {!state.coursesConfirmed && (
          <>
            <button onClick={() => update({ coursesConfirmed: true })} className="btn-primary !py-2 text-sm">先用这份</button>
            {!fromFeishu && <button onClick={() => setEditing(true)} className="btn-ghost !py-2 text-sm">填我自己的课表</button>}
          </>
        )}
        {state.coursesConfirmed && <button onClick={openChat} className="btn-ghost !py-2 text-sm">去聊天，发群消息</button>}
      </div>
      {!state.coursesConfirmed && !fromFeishu && <p className="text-xs text-gray-500">自己的课表可以一节节填，也可以导入飞书、手机日历、教务系统导出的 .ics 文件。</p>}
    </div>
  ) : null

  const realityCard = state.tasks !== null ? (
    <div className="card p-5 space-y-3">
      <p className="font-bold text-gray-800">现实检查</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="bg-white/50 backdrop-blur-md rounded-2xl p-2"><p className="text-xl font-bold text-gray-800">{REALITY.availableHours}</p><p className="text-[11px] text-gray-500">可用小时</p></div>
        <div className="bg-white/50 backdrop-blur-md rounded-2xl p-2"><p className="text-xl font-bold text-gray-800">{REALITY.neededHours}</p><p className="text-[11px] text-gray-500">需要小时</p></div>
        <div className="bg-blush-50 rounded-2xl p-2"><p className="text-xl font-bold text-blush-700">{REALITY.neededHours - REALITY.availableHours}</p><p className="text-[11px] text-blush-700">缺口</p></div>
      </div>
      {choice ? (
        <p className="text-sm text-gray-700 bg-indigo-50 rounded-2xl p-3">
          已选“{choice.label}”：{choice.detail}。
          <button onClick={() => update({ gapChoice: null })} className="ml-1 text-indigo-700 underline">改</button>
        </p>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">时间不够，我不会硬塞。选一个办法：</p>
          {REALITY.options.map(option => (
            <button key={option.id} onClick={() => update({ gapChoice: option.id })} className="w-full text-left bg-white/50 backdrop-blur-md border border-white rounded-2xl p-3 hover:border-indigo-300">
              <span className="font-bold text-gray-800 mr-2">{option.label}</span>
              <span className="text-sm text-gray-600">{option.detail}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  ) : null

  const detail = selected && (
    <div className="card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <span className={`chip ${selected.kind === 'course' ? 'bg-gray-100 text-gray-600' : categoryOf(selected.category).block}`}>
          <span className={`w-1.5 h-1.5 rounded-full ${categoryOf(selected.category).dot}`} />
          {categoryOf(selected.category).label}
        </span>
        {selected.kind === 'block' && !planned && <span className="chip bg-white/50 backdrop-blur-md text-gray-500">预览</span>}
        {statusOf(selected) && <span className={`chip ${state.logs[selected.key]?.result === 'done' ? 'bg-mint-100 text-mint-700' : 'bg-gray-100 text-gray-500'}`}>{statusOf(selected)}</span>}
      </div>
      <p className="text-lg font-bold text-gray-800 leading-snug">{selected.title}</p>
      <div className="space-y-2 text-sm text-gray-600">
        <p className="flex items-center gap-2"><ClockIcon className="w-4 h-4 text-gray-400" />{WEEKDAYS[selected.weekday]} {weekDates[selected.weekday]} · {selected.start}–{selected.end}（{duration(selected)}）</p>
        {selected.location && <p className="flex items-center gap-2"><PinIcon className="w-4 h-4 text-gray-400" />{selected.location}</p>}
      </div>
      {selected.kind === 'try' ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-700 bg-violet-50 rounded-2xl p-3">{experiment}</p>
          {state.tryFeeling ? (
            <div className="space-y-2 text-sm">
              <p className="text-gray-700">
                试过了，感觉：<span className="font-medium">{state.tryFeeling}</span>
                <button onClick={() => update({ tryFeeling: null })} className="ml-2 text-indigo-700 underline">改</button>
              </p>
              {state.tryFeeling === '不太对' && (
                <p className="text-gray-600">
                  不对也是收获，说明可以换个方向再试。
                  <button onClick={() => navigate('/direction')} className="ml-1 text-indigo-700 underline">换条路</button>
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-sm text-gray-600">试过之后，感觉怎么样？</p>
              <div className="flex flex-wrap gap-2">
                {TRY_FEELINGS.map(feeling => (
                  <button key={feeling} onClick={() => update(prev => ({ tryFeeling: feeling, logs: { ...prev.logs, try: { result: 'done' } } }))} className="btn-ghost !py-1.5 !px-3 text-sm">
                    {feeling}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : selected.kind === 'want' ? (
        <div className="space-y-2">
          <p className="text-sm text-gray-700 bg-orange-50 rounded-2xl p-3">你想做的事。去做就好，晚上告诉我怎么样。</p>
          <button onClick={() => update(prev => ({ wantBlocks: prev.wantBlocks.filter(block => block.id !== selected.key) }))} className="text-sm text-gray-500 underline">
            从本周拿掉
          </button>
        </div>
      ) : selected.kind === 'course' ? (
        <div className="space-y-3">
          <CourseNotes courseKey={selected.noteKey ?? selected.key} date={weekDays[selected.weekday]} title={selected.title} />
          <p className="text-xs text-gray-500">
            上课时间不会排任何事，桌面版也不会在这时候提醒你。
            {!fromFeishu && <button type="button" onClick={() => setEditing(true)} className="ml-1 text-indigo-700 underline">{own ? '改课表' : '换成我自己的课表'}</button>}
          </p>
        </div>
      ) : planned && !state.logs[selected.key] ? (
        <button onClick={() => openPage(`/pack/${selected.blockId}`)} className="btn-primary w-full">开始 · 启动包已准备好</button>
      ) : !planned ? (
        <p className="text-sm text-gray-500 bg-white/45 rounded-2xl p-3">把事情交给未来的你、做完现实检查后，这一块才会真的排进来。</p>
      ) : null}
    </div>
  )

  // 导出这一周显示的课和安排（课的备注、这一节的笔记写进说明）
  const exportIcs = () => {
    const events: CalendarEvent[] = items
      .filter(item => item.kind !== 'block' || planned)
      .map(item => {
        const date = weekDays[item.weekday]
        const noteKey = item.noteKey ?? item.key
        const description = item.kind === 'course' ? [state.courseNotes[noteKey], state.classNotes[`${noteKey}:${date}`]].filter(Boolean).join('\n') : ''
        return { uid: `${item.key}-${date}`, title: item.title, date, start: item.start, end: item.end, location: item.location, description: description || undefined }
      })
    download(`week-${weekDays[0]}.ics`, buildIcs(events))
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{weekLabel} · {monthDay(weekDays[0])} – {monthDay(weekDays[6])}</p>
          <h1 className={`${compact ? 'text-xl' : 'text-3xl'} font-bold text-gray-800 mt-1`}>这周的安排</h1>
          {!fromFeishu && (
            <p className="text-sm text-gray-600 mt-1 flex flex-wrap items-center gap-x-2">
              <span className={`chip ${own ? 'bg-white/70 text-indigo-700' : 'bg-white/50 text-gray-500'}`}>{own ? '我的课表' : '示例课表'}</span>
              {termWeek !== null && termWeek >= 1 && <span>第 {termWeek} 周</span>}
              <span>{items.some(item => item.kind === 'course') ? `这周 ${items.filter(item => item.kind === 'course').length} 节课` : '这周没有课'}</span>
              <button type="button" onClick={() => setEditing(true)} className="text-indigo-700 underline">{own ? '编辑课表' : '填我自己的课表'}</button>
            </p>
          )}
          {fromFeishu && (
            <p className="text-sm text-gray-600 mt-1 flex flex-wrap items-center gap-x-2" aria-live="polite">
              <span className="chip bg-white/70 text-indigo-700">课表来自飞书「{feishu.calendar}」</span>
              <span>
                {feishu.status === 'loading' ? '正在读取…'
                  : feishu.status === 'error' ? '这次没读到，课先不显示'
                  : items.some(item => item.kind === 'course') ? `这周 ${items.filter(item => item.kind === 'course').length} 节课` : '这周没有课'}
              </span>
              <button type="button" onClick={feishu.refresh} disabled={feishu.status === 'loading'} className="text-indigo-700 underline disabled:opacity-50">刷新</button>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {compact && onExpand && <button type="button" onClick={onExpand} className="btn-primary !py-1.5 !px-3 text-sm">看整周</button>}
          <button type="button" onClick={exportIcs} className={`btn-ghost text-sm ${compact ? '!py-1.5 !px-3' : '!py-2'}`} title="飞书日历、手机日历都能导入这个文件">{compact ? '导出 .ics' : '导出 .ics（可导入飞书 / 手机日历）'}</button>
        </div>
      </div>

      {/* 手机上先看到“这是示例课表”的说明，再看时间表 */}
      {setupCard && <div className={compact ? '' : 'lg:hidden'}>{setupCard}</div>}

      <div className={compact ? 'space-y-4' : 'grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_300px] items-start'}>
        {/* 左：月历和分类（窄版不放） */}
        <div className={`space-y-4 hidden ${compact ? '' : 'lg:block'}`}>
          <MiniCalendar weekStart={weekDays[0]} onPick={jumpTo} />
          <div className="card p-5">
            <p className="font-bold text-gray-800 mb-3">分类</p>
            <ul className="space-y-2">
              {CATEGORIES.map(category => (
                <li key={category.key}>
                  <label className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer">
                    <input type="checkbox" checked={!hidden.has(category.key)} onChange={() => toggle(category.key)} className="accent-indigo-600 w-4 h-4" />
                    <span className={`w-2.5 h-2.5 rounded-full ${category.dot}`} />
                    <span className="flex-1">{category.label}</span>
                    <span className="text-xs text-gray-400">{items.filter(item => item.category === category.key).length}</span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* 中：时间表 */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-gradient-to-r from-indigo-500 to-indigo-400 text-white">
            <div className="flex rounded-full bg-white/20 p-0.5 text-xs" role="group" aria-label="视图">
              {(['week', 'day'] as const).map(mode => (
                <button key={mode} type="button" aria-pressed={weekView === (mode === 'week')} onClick={() => setViewChoice(mode)} className={`px-2.5 py-0.5 rounded-full ${weekView === (mode === 'week') ? 'bg-white text-indigo-700' : 'text-white'}`}>
                  {mode === 'week' ? '周' : '天'}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 text-sm">
              <button type="button" onClick={() => { setWeekOffset(n => n - 1); setSelectedKey(null) }} aria-label="上一周" className="w-7 h-7 rounded-full hover:bg-white/20 flex items-center justify-center"><ChevronIcon dir="left" className="w-4 h-4" /></button>
              <span className="font-medium whitespace-nowrap">{monthDay(weekDays[0])} – {monthDay(weekDays[6])}</span>
              <button type="button" onClick={() => { setWeekOffset(n => n + 1); setSelectedKey(null) }} aria-label="下一周" className="w-7 h-7 rounded-full hover:bg-white/20 flex items-center justify-center"><ChevronIcon className="w-4 h-4" /></button>
            </div>
            {thisWeek ? (
              <span className="text-xs text-white/80">今天 {WEEKDAYS[TODAY_WEEKDAY]}</span>
            ) : (
              <button type="button" onClick={() => { setWeekOffset(0); setDay(TODAY_WEEKDAY); setSelectedKey(null) }} className="text-xs underline text-white">回到本周</button>
            )}
          </div>

          {!weekView && (
            <div className="grid grid-cols-7 gap-1 px-3 py-3" role="tablist" aria-label="选择哪一天">
              {WEEKDAYS.map((label, index) => (
                <button
                  key={label}
                  role="tab"
                  aria-selected={day === index}
                  onClick={() => setDay(index)}
                  className={`py-1.5 rounded-2xl text-center text-xs ${day === index ? 'fill-pink text-white shadow-soft' : 'bg-white/45 text-gray-600'}`}
                >
                  <span className="block">{label.slice(1)}</span>
                  <span className="block text-sm font-medium">{weekDates[index].slice(3)}</span>
                </button>
              ))}
            </div>
          )}

          {weekView && (
            <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-white/80 bg-white/40">
              <span />
              {days.map(d => (
                <div key={d} className="py-2 text-center">
                  <p className="text-[11px] text-gray-400">{WEEKDAYS[d]}</p>
                  <p className={`inline-flex w-8 h-8 items-center justify-center rounded-full text-sm font-medium ${d === todayIndex ? 'fill-pink text-white' : 'text-gray-700'}`}>{weekDates[d].slice(3)}</p>
                </div>
              ))}
            </div>
          )}

          <div className={`grid ${weekView ? 'grid-cols-[52px_repeat(7,minmax(0,1fr))] max-h-[620px] overflow-y-auto' : 'grid-cols-[52px_minmax(0,1fr)]'}`}>
            <div className="relative" style={{ height: (DAY_END - DAY_START) * HOUR_PX }}>
              {Array.from({ length: DAY_END - DAY_START }, (_, i) => (
                <span key={i} className="absolute right-2 text-[11px] text-gray-400 -translate-y-1/2" style={{ top: i * HOUR_PX }}>
                  {i === 0 ? '' : `${String(DAY_START + i).padStart(2, '0')}:00`}
                </span>
              ))}
            </div>
            {days.map(d => (
              <div key={d} className={`relative border-l border-white/80 ${d === todayIndex && weekView ? 'bg-indigo-50/40' : ''}`} style={{ height: (DAY_END - DAY_START) * HOUR_PX }}>
                {Array.from({ length: DAY_END - DAY_START }, (_, i) => (
                  <div key={i} className="absolute inset-x-0 border-t border-dashed border-gray-200/70" style={{ top: i * HOUR_PX }} />
                ))}
                {visible.filter(item => item.weekday === d).map(item => {
                  const log = state.logs[item.key]
                  const isSelected = selected?.key === item.key
                  const course = item.kind === 'course'
                  return (
                    <button
                      key={item.key}
                      onClick={() => setSelectedKey(item.key)}
                      aria-pressed={isSelected}
                      className={`absolute border ${narrow ? 'left-0.5 right-0.5 rounded-lg px-1' : 'left-1 right-1 rounded-xl px-1.5'} py-1 text-left overflow-hidden transition-shadow ${
                        course ? 'bg-white/45 border-gray-200 text-gray-600' : categoryOf(item.category).block
                      } ${item.kind === 'block' && !planned ? 'border-dashed opacity-70' : ''} ${log?.result === 'skipped' ? 'opacity-50 line-through' : ''} ${isSelected ? 'ring-2 ring-indigo-500 shadow-float z-10' : 'hover:shadow-soft'}`}
                      style={{ ...blockStyle(item), ...(course ? courseStripes : {}) }}
                    >
                      {course && (state.courseNotes[item.noteKey ?? item.key] || state.classNotes[`${item.noteKey ?? item.key}:${weekDays[d]}`]) && (
                        <span className="absolute top-0.5 right-1 text-[10px] text-indigo-600" title="有备注或笔记">✎</span>
                      )}
                      {narrow ? (
                        // 窄列：开始、结束各占一行，下面能放下就放标题
                        <div className="-my-0.5 text-[10px] leading-[1.15] min-w-0">
                          <p className="font-medium">{item.start}</p>
                          <p className="opacity-75">–{item.end}{log?.result === 'done' && ' ✓'}</p>
                          <p className="truncate">{item.title}</p>
                        </div>
                      ) : minutes(item.end) - minutes(item.start) < 45 ? (
                        // 半小时以内的块矮：时间区间和标题各一行小字，挤一挤也要看得出几点到几点（v1.37）
                        <div className="-my-0.5 text-[10px] leading-[1.2] min-w-0">
                          <p className="opacity-80 truncate">{item.start}–{item.end}{log?.result === 'done' && ' ✓'}</p>
                          <p className="font-medium truncate">{item.title}</p>
                        </div>
                      ) : (
                        <>
                          <p className="text-[11px] opacity-80 leading-tight truncate">{item.start}–{item.end}{log?.result === 'done' && ' ✓'}</p>
                          <p className="text-xs font-medium leading-snug line-clamp-2">{item.title}</p>
                          {course && item.location && weekView && <p className="text-[10px] opacity-70 truncate">{item.location}</p>}
                        </>
                      )}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
          {/* 每天一列底部的“这一天”：● 和那一句话，点了跳到日子页（SPEC 补充 v1.25 §4.1） */}
          <div className={`grid ${weekView ? 'grid-cols-[52px_repeat(7,minmax(0,1fr))]' : 'grid-cols-[52px_minmax(0,1fr)]'} border-t border-white/80 bg-white/40`}>
            <span className="text-[11px] text-gray-400 text-right pr-2 pt-2.5">这一天</span>
            {days.map(d => {
              const entry = state.dayLog[weekDays[d]]
              const future = weekDays[d] > TODAY
              const mark = dayMark(entry)
              return future ? (
                <span key={d} className="border-l border-white/80" />
              ) : (
                <Link
                  key={d}
                  to={`/chat?tab=diary&day=${weekDays[d]}`}
                  title={entry ? STATUS_LABELS[entry.status] : '还没回答'}
                  className="border-l border-white/80 px-2 py-2 text-xs text-gray-600 hover:bg-white/50 flex items-start gap-1 min-w-0"
                >
                  <span className={`shrink-0 ${mark === '●' ? 'text-indigo-600' : 'text-gray-400'}`}>{mark}</span>
                  <span className="truncate">{entry?.note || (entry ? STATUS_LABELS[entry.status] : '')}</span>
                </Link>
              )
            })}
          </div>
        </div>

        {/* 右：详情和现实检查 */}
        <div className="space-y-4">
          {setupCard && !compact && <div className="hidden lg:block">{setupCard}</div>}
          {detail}
          {realityCard}
        </div>
      </div>
      {editing && <CourseEditor onClose={closeEditor} />}
    </div>
  )
}

export default Week
