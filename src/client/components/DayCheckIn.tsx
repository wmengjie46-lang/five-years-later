import { FormEvent, useState } from 'react'
import { FEELING_ICONS, FEELING_LABELS, MAX_NOTE_LENGTH, STATUS_LABELS, cleanNote, isChosen } from '../../../functions/days.mjs'
import { hasCrisisSignal } from '../../../functions/safety.mjs'
import type { DayStatus, Feeling } from '../prototype/types'

export interface CheckInAnswer {
  status: DayStatus
  note: string | null
  feeling: Feeling | null
  feelingNote: string | null
}

interface DayCheckInProps {
  // 从“换成了别的想做的事”开始（落空追问选了“去做别的想做的事了”）
  initialStatus?: DayStatus
  onSubmit: (answer: CheckInAnswer) => void
  // 自己写的话命中危机信号：不保存，交给外面跳出角色
  onCrisis: () => void
  disabled?: boolean
}

const STATUSES: DayStatus[] = ['chosen_plan', 'chosen_other', 'pushed', 'undecided']
const FEELINGS: Feeling[] = ['great', 'ok', 'tired', 'unsure']
const chip = 'px-3 py-1.5 rounded-full text-sm fill-glass text-gray-700 hover:border-indigo-300 disabled:opacity-50'

// 晚上一问（SPEC 补充 v1.25 §1.7）：今天是你选的吗？→（换成了别的）一句话 →（选过的日子）怎么样？
// 聊天卡片、落空追问都用它。所有自由输入都先做危机检测。
function DayCheckIn({ initialStatus, onSubmit, onCrisis, disabled = false }: DayCheckInProps) {
  const [status, setStatus] = useState<DayStatus | null>(initialStatus ?? null)
  const [note, setNote] = useState<string | null>(null)
  const [noteDone, setNoteDone] = useState(false)
  const [feeling, setFeeling] = useState<Feeling | null>(null)
  const [draft, setDraft] = useState('')

  const safe = (text: string) => {
    if (!hasCrisisSignal(text)) return true
    setDraft('')
    onCrisis()
    return false
  }

  const pickStatus = (next: DayStatus) => {
    if (!isChosen(next)) return onSubmit({ status: next, note: null, feeling: null, feelingNote: null })
    setStatus(next)
    setNoteDone(next === 'chosen_plan')
  }

  const submitNote = (event: FormEvent) => {
    event.preventDefault()
    if (!safe(draft)) return
    setNote(cleanNote(draft))
    setDraft('')
    setNoteDone(true)
  }

  const finish = (feelingNote: string | null) => {
    if (!status || !feeling) return
    onSubmit({ status, note, feeling, feelingNote })
  }

  const submitFeeling = (event: FormEvent) => {
    event.preventDefault()
    if (draft.trim() && !safe(draft)) return
    finish(cleanNote(draft))
  }

  if (!status) {
    return (
      <div className="flex flex-wrap gap-2">
        {STATUSES.map(item => (
          <button key={item} type="button" disabled={disabled} onClick={() => pickStatus(item)} className={chip}>
            {STATUS_LABELS[item]}
          </button>
        ))}
      </div>
    )
  }

  if (!noteDone) {
    return (
      <form onSubmit={submitNote} className="space-y-2">
        <p className="text-sm text-gray-600">换成了什么？一句话就好。</p>
        <div className="flex gap-2">
          <input
            autoFocus
            value={draft}
            maxLength={MAX_NOTE_LENGTH}
            onChange={event => setDraft(event.target.value)}
            placeholder="例：去滑雪了"
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-white/70 bg-white/70 text-sm"
          />
          <button type="submit" disabled={disabled || !draft.trim()} className="px-3 py-2 rounded-xl fill-pink text-white text-sm disabled:opacity-50">好了</button>
        </div>
      </form>
    )
  }

  if (!feeling) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-gray-600">怎么样？</p>
        <div className="flex flex-wrap gap-2">
          {FEELINGS.map(item => (
            <button key={item} type="button" disabled={disabled} onClick={() => setFeeling(item)} className={chip}>
              {FEELING_ICONS[item]} {FEELING_LABELS[item]}
            </button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submitFeeling} className="space-y-2">
      <p className="text-sm text-gray-600">{FEELING_ICONS[feeling]} {FEELING_LABELS[feeling]}。还想说一句吗？（可以不写）</p>
      <div className="flex gap-2">
        <input
          autoFocus
          value={draft}
          maxLength={MAX_NOTE_LENGTH}
          onChange={event => setDraft(event.target.value)}
          placeholder="可以不写"
          className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-white/70 bg-white/70 text-sm"
        />
        <button type="submit" disabled={disabled} className="px-3 py-2 rounded-xl fill-pink text-white text-sm disabled:opacity-50">好了</button>
      </div>
    </form>
  )
}

export default DayCheckIn
