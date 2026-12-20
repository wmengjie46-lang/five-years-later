import type { DayEntry } from '../prototype/types'
import { thirdActLetter } from './story'

// 第三幕的信（SPEC 补充 v1.25 §3.4）：用现有的信纸样式，读完点【一起往前走】进入“之后”。
function LetterModal({ dayLog, onWalkOn, onClose }: { dayLog: Record<string, DayEntry>; onWalkOn: () => void; onClose: () => void }) {
  const paragraphs = thirdActLetter(dayLog)
  return (
    <div role="dialog" aria-modal="true" aria-label="写给今年的你" className="fixed inset-0 z-[55] flex items-center justify-center bg-white/50 backdrop-blur-md p-4 overflow-y-auto">
      <div className="max-w-lg w-full space-y-4">
        <div className="card-solid p-6 sm:p-8 space-y-4 story-in">
          <p className="text-sm text-gray-500">写给今年的你：</p>
          <div className="text-gray-700 leading-loose space-y-3 font-story">
            {paragraphs.map((paragraph, index) => (
              <p key={index} className="story-in" style={{ animationDelay: `${0.3 + index * 0.4}s` }}>
                {paragraph}
              </p>
            ))}
          </div>
          <p className="text-right text-sm text-indigo-700">—— 未来的你</p>
        </div>
        <button type="button" onClick={onWalkOn} className="btn-primary w-full">一起往前走</button>
        <button type="button" onClick={onClose} className="w-full text-sm text-gray-600 underline">等会儿再读</button>
      </div>
    </div>
  )
}

export default LetterModal
