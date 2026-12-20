import { useState } from 'react'
import { GOALS, MAX_GOAL_DETAIL_LENGTH } from '../../../functions/options.mjs'
import { replyChip } from './QuickReplies'

interface GoalPickerProps {
  onConfirm: (goal: string, detail: string) => void
  busy?: boolean
  confirmLabel?: string
}

// “我心里已经有一条路”：直接选目标，可以补一句具体想做什么（SPEC 补充 v1.22）。建档和换条路共用。
function GoalPicker({ onConfirm, busy = false, confirmLabel = '就走这条' }: GoalPickerProps) {
  const [goal, setGoal] = useState('')
  const [detail, setDetail] = useState('')
  return (
    <div className="space-y-3">
      <div role="group" aria-label="心里的那条路" className="flex flex-wrap gap-2">
        {GOALS.map(item => (
          <button key={item} type="button" aria-pressed={goal === item} onClick={() => setGoal(item)} className={replyChip(goal === item)}>
            {item}
          </button>
        ))}
      </div>
      <textarea
        value={detail}
        onChange={event => setDetail(event.target.value)}
        maxLength={MAX_GOAL_DETAIL_LENGTH}
        rows={2}
        placeholder="具体想做什么？可以不写。比如：想做教育产品的产品经理"
        aria-label="具体想做什么"
        className="w-full px-3 py-2 border border-white/70 rounded-2xl focus:border-indigo-600 focus:outline-none resize-none bg-white/55 backdrop-blur-md"
      />
      <button type="button" disabled={!goal || busy} onClick={() => onConfirm(goal, detail.trim())} className="btn-primary w-full !py-2.5">
        {busy ? '稍等…' : confirmLabel}
      </button>
    </div>
  )
}

export default GoalPicker
