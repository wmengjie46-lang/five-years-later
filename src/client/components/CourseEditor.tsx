import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import {
  MAX_WEEK,
  MyCourse,
  Parity,
  checkCourse,
  conflicts,
  describeWeeks,
  mergeCourses,
  mondayOf,
  newCourseId,
  parseWeeks,
  sampleAsMine,
  sortCourses,
  weekNumber,
  weeksToInput,
} from '../prototype/courses'
import { coursesFromIcs } from '../prototype/icsImport'
import { TODAY, WEEKDAYS } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import CrisisNotice from './CrisisNotice'

// 编辑自己的课表（SPEC 补充 v1.32）：一节一节增删改，或导入 .ics；保存前都只是草稿，点【保存课表】才生效。
// 只存在这台设备上（原型进度），不上传。

const MAX_FILE = 2 * 1024 * 1024
const inputClass = 'w-full px-3 py-2 rounded-xl border border-white/80 bg-white/85 text-sm'
const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`

interface FormValue {
  id: string | null
  weekday: number
  start: string
  end: string
  title: string
  location: string
  weeksText: string
  parity: Parity
  // 周次没法写成“第几周”时（没填学期开始，或在第 1 周之前）原样保留，不让改
  fixedWeeks?: string[]
}

const blankForm = (weekday = 0): FormValue => ({ id: null, weekday, start: '08:00', end: '09:40', title: '', location: '', weeksText: '', parity: 'all' })

function CourseForm({ value, termStart, onSave, onCancel }: { value: FormValue; termStart: string | null; onSave: (course: MyCourse) => void; onCancel: () => void }) {
  const [form, setForm] = useState(value)
  const [error, setError] = useState('')
  const set = (patch: Partial<FormValue>) => {
    setForm(prev => ({ ...prev, ...patch }))
    setError('')
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const problem = checkCourse(form)
    if (problem) return setError(problem)
    const weeks = form.fixedWeeks ? { weeks: form.fixedWeeks } : parseWeeks(form.weeksText, form.parity, termStart)
    if ('error' in weeks && weeks.error) return setError(weeks.error)
    onSave({ id: form.id ?? newCourseId(), weekday: form.weekday, start: form.start, end: form.end, title: form.title.trim().slice(0, 40), ...(form.location.trim() && { location: form.location.trim().slice(0, 40) }), weeks: weeks.weeks })
  }
  return (
    <form onSubmit={submit} className="rounded-2xl bg-indigo-50/80 border border-indigo-100 p-4 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label className="space-y-1 col-span-2">
          <span className="text-xs text-gray-600">课名</span>
          <input value={form.title} onChange={e => set({ title: e.target.value })} maxLength={40} placeholder="例：交互设计" className={inputClass} autoFocus />
        </label>
        <label className="space-y-1 col-span-2">
          <span className="text-xs text-gray-600">地点（可不填）</span>
          <input value={form.location} onChange={e => set({ location: e.target.value })} maxLength={40} placeholder="例：设计楼 B204" className={inputClass} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-600">星期</span>
          <select value={form.weekday} onChange={e => set({ weekday: Number(e.target.value) })} className={inputClass}>
            {WEEKDAYS.map((label, index) => <option key={label} value={index}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-600">开始</span>
          <input type="time" step={300} value={form.start} onChange={e => set({ start: e.target.value })} className={inputClass} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-600">结束</span>
          <input type="time" step={300} value={form.end} onChange={e => set({ end: e.target.value })} className={inputClass} />
        </label>
        <label className="space-y-1">
          <span className="text-xs text-gray-600">单双周</span>
          <select value={form.parity} onChange={e => set({ parity: e.target.value as Parity })} disabled={!termStart || Boolean(form.fixedWeeks)} className={inputClass}>
            <option value="all">每周</option>
            <option value="odd">单周</option>
            <option value="even">双周</option>
          </select>
        </label>
        <label className="space-y-1 col-span-2 sm:col-span-4">
          <span className="text-xs text-gray-600">上第几周（空着＝每周都上）</span>
          {form.fixedWeeks ? (
            <span className="block text-sm text-gray-700 px-1 py-2">
              {describeWeeks(form.fixedWeeks, termStart)}（导入时带的周次，保持不变）
              <button type="button" onClick={() => set({ fixedWeeks: undefined, weeksText: '', parity: 'all' })} className="ml-2 text-xs text-indigo-700 underline">改成每周</button>
            </span>
          ) : (
            <input value={form.weeksText} onChange={e => set({ weeksText: e.target.value })} disabled={!termStart} placeholder={termStart ? '例：1-16，或 1-8,10-16' : '先在上面填“第 1 周从哪天开始”'} className={inputClass} />
          )}
        </label>
      </div>
      {error && <p className="text-sm text-blush-700" role="alert">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary !py-2 text-sm">{form.id ? '改好了' : '加上这节课'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost !py-2 text-sm">取消</button>
      </div>
    </form>
  )
}

function CourseEditor({ onClose }: { onClose: () => void }) {
  const { state, update } = usePrototype()
  const [draft, setDraft] = useState<MyCourse[]>(() => sortCourses(state.myCourses ?? []))
  const [termStart, setTermStart] = useState(state.termStart ?? '')
  const [form, setForm] = useState<FormValue | null>(null)
  const [notice, setNotice] = useState<{ text: string; firstWeek?: string } | null>(null)
  const [crisis, setCrisis] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const term = termStart || null
  const clashes = conflicts(draft)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const saveCourse = (course: MyCourse) => {
    if (hasCrisisSignal(course.title) || hasCrisisSignal(course.location ?? '')) return setCrisis(true)
    setDraft(prev => sortCourses(prev.some(c => c.id === course.id) ? prev.map(c => (c.id === course.id ? course : c)) : [...prev, course]))
    setForm(null)
  }

  const edit = (course: MyCourse) => {
    const weeks = weeksToInput(course.weeks, term)
    // 没填学期开始、或有几周在第 1 周之前：保留原来的周次
    const numbers = term && course.weeks ? course.weeks.map(week => weekNumber(term, week)) : []
    const fixed = course.weeks && (!term || numbers.some(n => n < 1 || n > MAX_WEEK)) ? course.weeks : undefined
    setForm({ id: course.id, weekday: course.weekday, start: course.start, end: course.end, title: course.title, location: course.location ?? '', weeksText: weeks.text, parity: weeks.parity, fixedWeeks: fixed })
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_FILE) return setNotice({ text: '文件太大了（超过 2 MB），导出时只选课表那一个日历试试。' })
    try {
      const result = coursesFromIcs(await file.text(), -new Date().getTimezoneOffset())
      if (result.courses.length === 0) return setNotice({ text: `这个文件里没有找到课${result.skipped ? `（${result.skipped} 个全天或跨天的日程不算课）` : ''}。` })
      setDraft(prev => mergeCourses(prev, result.courses))
      setForm(null)
      setNotice({
        text: `从「${file.name}」读到 ${result.courses.length} 节课（一共 ${result.sessions} 次）${result.skipped ? `，跳过了 ${result.skipped} 个全天或跨天的日程` : ''}。不是课的可以删掉。`,
        firstWeek: !term && result.firstWeek ? result.firstWeek : undefined,
      })
    } catch {
      setNotice({ text: '这个文件读不出来。确认一下是 .ics 日历文件。' })
    }
  }

  const save = () => {
    update({ myCourses: draft, termStart: term, coursesConfirmed: true })
    onClose()
  }
  const useSample = () => {
    update({ myCourses: null, coursesConfirmed: true })
    onClose()
  }

  const thisWeekNumber = term ? weekNumber(term, mondayOf(TODAY)) : null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/25 overflow-clip" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="编辑我的课表" onClick={e => e.stopPropagation()} className="card-solid w-full sm:max-w-2xl max-h-[92vh] flex flex-col rounded-b-none sm:rounded-b-3xl">
        <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3">
          <div>
            <p className="eyebrow">只存在这台设备上</p>
            <h2 className="text-xl font-bold text-gray-800">我的课表</h2>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-gray-500 underline">关闭</button>
        </div>

        {crisis ? (
          <div className="px-5 pb-5 overflow-y-auto">
            <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel="回到课表" />
          </div>
        ) : (
          <>
            <div className="px-5 pb-4 space-y-4 overflow-y-auto min-h-0">
              {/* 学期 */}
              <label className="block space-y-1">
                <span className="text-sm font-medium text-gray-800">第 1 周从哪天开始（可不填）</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="date" value={termStart} onChange={e => setTermStart(e.target.value)} className={`${inputClass} !w-auto`} />
                  {termStart && <button type="button" onClick={() => setTermStart('')} className="text-xs text-gray-500 underline">不填了</button>}
                  {thisWeekNumber !== null && <span className="text-xs text-gray-600">这周是第 {thisWeekNumber} 周</span>}
                </div>
                <span className="block text-xs text-gray-500">填了才能按“第几周”“单双周”填课。改这里只改第几周的叫法，不会挪动已经填好的课。</span>
              </label>

              {/* 导入 */}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => fileRef.current?.click()} className="btn-ghost !py-2 text-sm">导入 .ics 文件</button>
                <input ref={fileRef} type="file" accept=".ics,text/calendar" onChange={importFile} className="hidden" />
                {!form && <button type="button" onClick={() => setForm(blankForm(draft[draft.length - 1]?.weekday ?? 0))} className="btn-ghost !py-2 text-sm">＋ 加一节课</button>}
                {draft.length === 0 && <button type="button" onClick={() => setDraft(sampleAsMine())} className="btn-ghost !py-2 text-sm">从示例课表改起</button>}
              </div>
              <p className="text-xs text-gray-500">.ics 可以从飞书日历、手机日历、教务系统导出。文件只在浏览器里读，不上传。</p>

              {notice && (
                <div className="rounded-2xl bg-white/70 border border-white p-3 text-sm text-gray-700 space-y-2" role="status">
                  <p>{notice.text}</p>
                  {notice.firstWeek && (
                    <p className="text-gray-600">
                      最早一节课在 {md(notice.firstWeek)} 那一周。
                      <button type="button" onClick={() => { setTermStart(notice.firstWeek!); setNotice({ text: notice.text }) }} className="ml-1 text-indigo-700 underline">把那一周当第 1 周</button>
                    </p>
                  )}
                </div>
              )}

              {form && !form.id && <CourseForm value={form} termStart={term} onSave={saveCourse} onCancel={() => setForm(null)} />}

              {/* 课的列表，按星期分组 */}
              {draft.length === 0 ? (
                !form && <p className="text-sm text-gray-500 bg-white/50 rounded-2xl p-4 text-center">还没有课。加一节、导入 .ics，或者从示例课表改起。</p>
              ) : (
                <div className="space-y-3">
                  {WEEKDAYS.map((label, weekday) => {
                    const list = draft.filter(course => course.weekday === weekday)
                    if (list.length === 0) return null
                    return (
                      <div key={label}>
                        <p className="text-xs font-medium text-gray-500 mb-1">{label}</p>
                        <ul className="space-y-1.5">
                          {list.map(course =>
                            form?.id === course.id ? (
                              <li key={course.id}><CourseForm value={form} termStart={term} onSave={saveCourse} onCancel={() => setForm(null)} /></li>
                            ) : (
                              <li key={course.id} className="flex items-center gap-3 rounded-2xl bg-white/60 border border-white px-3 py-2">
                                <span className="text-sm text-gray-500 tabular-nums w-24 shrink-0">{course.start}–{course.end}</span>
                                <span className="flex-1 min-w-0">
                                  <span className="block text-sm font-medium text-gray-800 truncate">{course.title}</span>
                                  <span className="block text-xs text-gray-500 truncate">{[course.location, describeWeeks(course.weeks, term)].filter(Boolean).join(' · ')}</span>
                                </span>
                                <button type="button" onClick={() => edit(course)} disabled={form !== null} className="text-xs text-indigo-700 underline disabled:opacity-40">改</button>
                                <button type="button" onClick={() => setDraft(prev => prev.filter(c => c.id !== course.id))} disabled={form !== null} className="text-xs text-gray-500 underline disabled:opacity-40">删</button>
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              )}

              {clashes.length > 0 && (
                <p className="text-xs text-amber-800 bg-amber-50 rounded-2xl p-3">
                  有 {clashes.length} 处时间撞上了：{clashes.slice(0, 3).map(([a, b]) => `${WEEKDAYS[a.weekday]}「${a.title}」和「${b.title}」`).join('；')}。是单双周轮换的话不用管。
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 px-5 py-4 border-t border-white/80">
              <button type="button" onClick={save} disabled={form !== null} className="btn-primary !py-2 text-sm">保存课表{draft.length ? `（${draft.length} 节）` : ''}</button>
              <button type="button" onClick={onClose} className="btn-ghost !py-2 text-sm">不保存</button>
              {state.myCourses && (
                <button type="button" onClick={useSample} className="ml-auto text-xs text-gray-500 underline">不用自己的了，换回示例课表</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}

export default CourseEditor
