import { useEffect, useState } from 'react'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import { usePrototype } from '../prototype/store'
import CrisisNotice from './CrisisNotice'

const MAX_NOTE = 500

// 课的备注和这一节的笔记（SPEC 补充 v1.29）：备注每周都一样（带电脑、要点名），笔记按日期记。
// 原型存本机；离开输入框时保存。和其他自由输入一样先做危机检测。
function CourseNotes({ courseKey, date, title }: { courseKey: string; date: string; title: string }) {
  const { state, update } = usePrototype()
  const savedRemark = state.courseNotes[courseKey] ?? ''
  const savedNote = state.classNotes[`${courseKey}:${date}`] ?? ''
  const [remark, setRemark] = useState(savedRemark)
  const [note, setNote] = useState(savedNote)
  const [crisis, setCrisis] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    setRemark(savedRemark)
    setNote(savedNote)
  }, [courseKey, date, savedRemark, savedNote])

  const save = () => {
    if (hasCrisisSignal(remark) || hasCrisisSignal(note)) {
      setRemark(savedRemark)
      setNote(savedNote)
      setCrisis(true)
      return
    }
    if (remark === savedRemark && note === savedNote) return
    update(prev => ({
      courseNotes: { ...prev.courseNotes, [courseKey]: remark.trim().slice(0, MAX_NOTE) },
      classNotes: { ...prev.classNotes, [`${courseKey}:${date}`]: note.trim().slice(0, MAX_NOTE) },
    }))
    setSaved(true)
    window.setTimeout(() => setSaved(false), 1500)
  }

  if (crisis) return <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel={`回到「${title}」`} />

  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="text-sm font-medium text-gray-800">备注（每周都一样）</span>
        <textarea value={remark} maxLength={MAX_NOTE} onChange={event => setRemark(event.target.value)} onBlur={save} rows={2} placeholder="例：要带电脑、会点名、作业交到学习通" className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/80 text-sm resize-none" />
      </label>
      <label className="block space-y-1">
        <span className="text-sm font-medium text-gray-800">这一节的笔记 · {Number(date.slice(5, 7))}/{Number(date.slice(8))}</span>
        <textarea value={note} maxLength={MAX_NOTE} onChange={event => setNote(event.target.value)} onBlur={save} rows={4} placeholder="课上讲了什么、老师说要考的、想问的问题" className="w-full px-3 py-2 rounded-xl border border-white/80 bg-white/80 text-sm" />
      </label>
      <p className="text-[11px] text-gray-500" role="status">{saved ? '已保存' : '离开输入框会自动保存，只存在这台设备上。'}</p>
    </div>
  )
}

export default CourseNotes
