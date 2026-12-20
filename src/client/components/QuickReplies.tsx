import { FormEvent, useState } from 'react'
import { MAX_CUSTOM_OPTION_LENGTH, OTHER } from '../../../functions/options.mjs'
import { SendIcon } from './Icons'

export const replyChip = (selected: boolean) =>
  `px-4 py-2 rounded-full border text-sm transition duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-95 disabled:!transform-none ${
    selected ? 'bg-gradient-to-r from-indigo-500 to-blush-700 border-white/50 text-white shadow-[0_6px_16px_rgba(209,79,134,0.18)]' : 'bg-white/45 backdrop-blur-md border-white/70 text-indigo-700 hover:bg-white/70'
  }`

interface QuickRepliesProps {
  label: string
  options: string[]
  value: string
  onAnswer: (value: string) => void
  otherPlaceholder?: string
}

// 聊天里的快捷回复：点一个就算回答了；“其他”点开后自己写一句再发。
function QuickReplies({ label, options, value, onAnswer, otherPlaceholder = '自己写' }: QuickRepliesProps) {
  const listed = options.filter(option => option !== OTHER)
  const hasOther = options.includes(OTHER)
  const [otherOpen, setOtherOpen] = useState(() => Boolean(value) && !listed.includes(value))
  const [custom, setCustom] = useState(otherOpen ? value : '')

  const sendCustom = (event: FormEvent) => {
    event.preventDefault()
    const text = custom.trim()
    if (text) onAnswer(text)
  }

  return (
    <div className="space-y-2">
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {listed.map(option => (
          <button key={option} type="button" aria-pressed={!otherOpen && value === option} onClick={() => onAnswer(option)} className={replyChip(!otherOpen && value === option)}>
            {option}
          </button>
        ))}
        {hasOther && (
          <button type="button" aria-pressed={otherOpen} onClick={() => setOtherOpen(true)} className={replyChip(otherOpen)}>
            {OTHER}，我自己说
          </button>
        )}
      </div>
      {otherOpen && (
        <form onSubmit={sendCustom} className="flex items-center gap-1.5 bg-white/55 backdrop-blur-xl rounded-2xl border border-white/70 shadow-glass pl-3 pr-1.5 py-1.5 pet-pop">
          <input
            autoFocus
            value={custom}
            onChange={event => setCustom(event.target.value.replace(/[\r\n]/g, ''))}
            maxLength={MAX_CUSTOM_OPTION_LENGTH}
            placeholder={otherPlaceholder}
            aria-label={`${label}（自己写）`}
            className="flex-1 min-w-0 py-1.5 bg-transparent focus:outline-none"
          />
          <button type="submit" disabled={!custom.trim()} aria-label="发送" className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center fill-pink text-white disabled:opacity-40">
            <SendIcon className="w-4 h-4" />
          </button>
        </form>
      )}
    </div>
  )
}

export default QuickReplies
