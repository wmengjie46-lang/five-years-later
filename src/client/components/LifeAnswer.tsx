import { useState } from 'react'
import { MAX_ENVY_LENGTH } from '../../../functions/assessment.mjs'
import { LifeAnswer as Answer, LifeQuestion } from '../utils/life'
import { replyChip } from './QuickReplies'

interface LifeAnswerProps {
  question: LifeQuestion
  value: Answer
  onAnswer: (value: number | number[]) => void
}

// 回答一道“想过的生活”的题：单选点一下就算；二选一是左右两个大按钮；多选点好后按“选好了”。
function LifeAnswer({ question, value, onAnswer }: LifeAnswerProps) {
  const [chosen, setChosen] = useState<number[]>(() => (Array.isArray(value) ? value : []))

  if (question.kind === 'pair') {
    return (
      <div role="group" aria-label={question.text} className="grid grid-cols-2 gap-2">
        {question.options.map((option, index) => (
          <button key={option.text} type="button" aria-pressed={value === index} onClick={() => onAnswer(index)} className={`${replyChip(value === index)} !rounded-2xl !py-3`}>
            {option.text}
          </button>
        ))}
      </div>
    )
  }

  if (question.kind === 'multi') {
    const max = question.max ?? 1
    const toggle = (index: number) =>
      setChosen(prev => (prev.includes(index) ? prev.filter(i => i !== index) : prev.length >= max ? prev : [...prev, index]))
    return (
      <div className="space-y-2">
        <div role="group" aria-label={question.text} className="flex flex-wrap gap-2">
          {question.options.map((option, index) => {
            const on = chosen.includes(index)
            return (
              <button key={option.text} type="button" aria-pressed={on} disabled={!on && chosen.length >= max} onClick={() => toggle(index)} className={`${replyChip(on)} disabled:opacity-40`}>
                {option.text}
              </button>
            )
          })}
        </div>
        <button type="button" disabled={chosen.length === 0} onClick={() => onAnswer([...chosen].sort((a, b) => a - b))} className="btn-primary !py-2 text-sm">
          选好了{chosen.length > 0 && `（${chosen.length}）`}
        </button>
      </div>
    )
  }

  return (
    <div role="group" aria-label={question.text} className="flex flex-wrap gap-2">
      {question.options.map((option, index) => (
        <button key={option.text} type="button" aria-pressed={value === index} onClick={() => onAnswer(index)} className={replyChip(value === index)}>
          {option.text}
        </button>
      ))}
    </div>
  )
}

export default LifeAnswer

// 第 7 题：你羡慕过谁的生活？自己写一句，可以跳过。只交给 AI 写画像，不保存。
export function EnvyAnswer({ value, onAnswer }: { value: string; onAnswer: (text: string) => void }) {
  const [draft, setDraft] = useState(value)
  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        if (draft.trim()) onAnswer(draft.trim())
      }}
      className="space-y-2"
    >
      <textarea
        value={draft}
        onChange={event => setDraft(event.target.value)}
        maxLength={MAX_ENVY_LENGTH}
        rows={2}
        placeholder="比如：表姐，在小城开了家书店，下午总有时间看书"
        aria-label="你羡慕过谁的生活"
        className="w-full px-3 py-2 border border-white/70 rounded-2xl focus:border-indigo-600 focus:outline-none resize-none bg-white/55 backdrop-blur-md"
      />
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => onAnswer('')} className="btn-ghost !py-2">先不说</button>
        <button type="submit" disabled={!draft.trim()} className="btn-primary !py-2">就是这样</button>
      </div>
    </form>
  )
}
