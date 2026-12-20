import { useEffect, useState } from 'react'
import { applyResult } from './chat'
import { isOwner } from './owner'
import {
  ENGLISH_PACK,
  MESSAGE_PACK,
  PAPER_PACK,
  REVIEW_PACK,
  SAMPLE_BLOCKS,
  evidenceFor,
  SKIP_REASONS,
} from './sample'
import { usePrototype } from './store'

// 启动包的内容：网页里是一个页面，桌宠里是宠物旁边的小窗。点开就能直接开始，不用想第一步做什么。
const MINUTES = { english: ENGLISH_PACK.minutes, paper: PAPER_PACK.minutes, review: REVIEW_PACK.minutes, message: MESSAGE_PACK.minutes }

function useCountdown(minutes: number) {
  const [left, setLeft] = useState(minutes * 60)
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(value => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`
}

function EnglishContent() {
  const [picked, setPicked] = useState<Record<number, number>>({})
  return (
    <>
      <section className="card p-5 space-y-3">
        <h3 className="font-bold text-gray-800">短文</h3>
        <p className="text-gray-800 leading-relaxed">{ENGLISH_PACK.passage}</p>
        <ul className="text-sm text-gray-700 grid grid-cols-2 gap-1">
          {ENGLISH_PACK.words.map(word => (
            <li key={word.w}><span className="font-medium">{word.w}</span> {word.meaning}</li>
          ))}
        </ul>
      </section>
      <section className="card p-5 space-y-4">
        <h3 className="font-bold text-gray-800">3 道题</h3>
        {ENGLISH_PACK.questions.map((question, index) => (
          <div key={question.q} className="space-y-1">
            <p className="text-gray-800 text-sm">{index + 1}. {question.q}</p>
            <div className="flex flex-wrap gap-2">
              {question.options.map((option, optionIndex) => {
                const chosen = picked[index] === optionIndex
                const correct = optionIndex === question.answer
                return (
                  <button
                    key={option}
                    onClick={() => setPicked(prev => ({ ...prev, [index]: optionIndex }))}
                    className={`px-3 py-1 rounded-full border text-sm ${
                      chosen ? (correct ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-red-400 bg-red-50 text-red-700') : 'border-gray-300'
                    }`}
                  >
                    {option}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
      <section className="card p-5">
        <h3 className="font-bold text-gray-800 mb-1">口语</h3>
        <p className="text-gray-700 text-sm">{ENGLISH_PACK.speaking}</p>
      </section>
    </>
  )
}

function PaperContent() {
  return (
    <>
      <section className="bg-indigo-50 rounded-lg p-5">
        <p className="font-bold text-indigo-900">{PAPER_PACK.todayOnly}</p>
      </section>
      <section className="card p-5 space-y-2">
        <h3 className="font-bold text-gray-800">这一段的提纲</h3>
        <ol className="list-decimal pl-5 text-gray-700 space-y-1">
          {PAPER_PACK.outline.map(item => <li key={item}>{item}</li>)}
        </ol>
      </section>
      <section className="card p-5 space-y-2">
        <h3 className="font-bold text-gray-800">你手上能用的</h3>
        <ul className="text-sm text-gray-700 space-y-1">
          {[...PAPER_PACK.notes, ...PAPER_PACK.sources].map(item => <li key={item}>· {item}</li>)}
        </ul>
      </section>
      <p className="text-xs text-gray-500">这里只给提纲和资料，不替你写正文。</p>
    </>
  )
}

function ReviewContent() {
  const [shown, setShown] = useState<Record<number, boolean>>({})
  return (
    <section className="card p-5 space-y-3">
      <h3 className="font-bold text-gray-800">先自己想，再看答案</h3>
      {REVIEW_PACK.questions.map((item, index) => (
        <div key={item.q} className="border-b border-gray-100 pb-2">
          <p className="text-sm text-gray-800">{index + 1}. {item.q}</p>
          {shown[index] ? (
            <p className="text-sm text-gray-600 mt-1">{item.a}<span className="text-xs text-gray-400"> · 课件第 {item.page} 页（示例）</span></p>
          ) : (
            <button onClick={() => setShown(prev => ({ ...prev, [index]: true }))} className="text-xs text-indigo-700 underline mt-1">
              看答案
            </button>
          )}
        </div>
      ))}
    </section>
  )
}

function MessageContent() {
  const [text, setText] = useState(MESSAGE_PACK.draft)
  const [copied, setCopied] = useState(false)
  return (
    <section className="card p-5 space-y-3">
      <p className="text-sm text-gray-600">发给：{MESSAGE_PACK.to}</p>
      <textarea
        value={text}
        onChange={event => setText(event.target.value)}
        rows={7}
        className="w-full px-3 py-2 border border-white/70 rounded-lg text-sm resize-none"
      />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
          } catch {
            setCopied(false)
          }
        }}
        className="px-4 py-2 border-2 border-indigo-600 text-indigo-700 rounded-lg text-sm font-medium"
      >
        {copied ? '已复制' : '一键复制'}
      </button>
    </section>
  )
}

interface PackViewProps {
  blockId: string | undefined
  onBack: () => void
  backLabel?: string
}

export function PackView({ blockId, onBack, backLabel = '回到聊天' }: PackViewProps) {
  const { state, update } = usePrototype()
  const block = SAMPLE_BLOCKS.find(item => item.id === blockId)
  const [skipping, setSkipping] = useState(false)
  const countdown = useCountdown(block ? MINUTES[block.pack] : 0)

  if (!block) {
    return (
      <div className="space-y-2">
        <p className="text-gray-700">没有找到这个安排。</p>
        <button onClick={onBack} className="text-indigo-700 underline">{backLabel}</button>
      </div>
    )
  }

  const log = state.logs[block.id]
  // 和聊天里回复“做完了”走同一套记录逻辑，聊天记录里也会出现这次的结果。
  const record = (result: 'done' | 'skipped', reason?: string) => {
    const entry = result === 'done' ? ({ result } as const) : ({ result, reason: reason ?? '' } as const)
    update(prev => {
      const reply = applyResult(prev, block.id, entry, isOwner() ? 'dj' : 'generic')
      return { ...reply.patch, chat: [...prev.chat, ...reply.messages] }
    })
  }

  if (log) {
    return (
      <div className="card p-6 space-y-4 text-center">
        {log.result === 'done' ? (
          <>
            <p className="text-2xl">🎉</p>
            <p className="text-gray-800 font-medium">做完了 ✨ 一点点来，就是这样。</p>
            <div className="text-left bg-emerald-50 rounded-lg p-4 text-sm space-y-1">
              <p className="text-emerald-800 font-medium">新增 1 条能力证据</p>
              <p className="text-gray-700">{evidenceFor(block.id).summary}</p>
              <p className="text-gray-500">简历句：{evidenceFor(block.id).resumeLine}</p>
            </div>
          </>
        ) : (
          <>
            <p className="text-gray-800 font-medium">记下了：{log.reason}。</p>
            <p className="text-sm text-gray-600">下次我会把它切得更小，排在你更容易开始的时间。</p>
          </>
        )}
        <button onClick={onBack} className="block w-full py-3 fill-pink text-white rounded-lg font-medium">{backLabel}</button>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="card p-5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">{block.date} {block.start}–{block.end}</p>
          <h2 className="text-lg font-bold text-gray-800">{block.title}</h2>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xs text-gray-500">剩余</p>
          <p className="text-2xl font-mono text-indigo-700">{countdown}</p>
        </div>
      </div>

      {block.pack === 'english' && <EnglishContent />}
      {block.pack === 'paper' && <PaperContent />}
      {block.pack === 'review' && <ReviewContent />}
      {block.pack === 'message' && <MessageContent />}

      {skipping ? (
        <div className="card p-5 space-y-2">
          <p className="text-sm text-gray-700">没做也没关系，选一个最接近的原因：</p>
          <div className="flex flex-wrap gap-2">
            {SKIP_REASONS.map(reason => (
              <button key={reason} onClick={() => record('skipped', reason)} className="px-3 py-1.5 border border-white/70 bg-white/45 rounded-full text-sm">
                {reason}
              </button>
            ))}
          </div>
          <button onClick={() => setSkipping(false)} className="text-xs text-gray-500 underline">算了，我再试试</button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => setSkipping(true)} className="py-3 border border-white/70 bg-white/45 backdrop-blur-md text-gray-700 rounded-lg font-medium">
            没做
          </button>
          <button onClick={() => record('done')} className="py-3 fill-pink text-white rounded-lg font-medium">
            完成了
          </button>
        </div>
      )}
    </div>
  )
}
