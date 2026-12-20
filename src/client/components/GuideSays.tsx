import { ReactNode } from 'react'
import CutoutImg from '../pet/CutoutImg'
import FutureOrb from './FutureOrb'

interface GuideSaysProps {
  // 形象图地址；还没有形象时是一团光
  sprite?: string | null
  name?: string
  // 连续几条气泡时，只在最后一条旁边露出形象
  hideFace?: boolean
  // 光的颜色（建档时 TA 还是一团光，SPEC 补充 v1.26 §2）
  light?: string
  children: ReactNode
}

const FACE = 'w-16 h-20 shrink-0 flex items-end justify-center'

// 建档时的引导：未来的你站在左边，用对话气泡带着你往下走。
function GuideSays({ sprite, name = '未来的你', hideFace = false, light, children }: GuideSaysProps) {
  return (
    <div className="flex items-end gap-3">
      <div className={FACE}>
        {hideFace ? null : sprite ? <CutoutImg src={sprite} alt={name} className="w-16 h-20" /> : <FutureOrb size="sm" color={light} className="mb-2" />}
      </div>
      <div className="relative bg-white/55 backdrop-blur-xl backdrop-saturate-150 rounded-2xl rounded-bl-md shadow-glass border border-white/70 px-4 py-3 text-gray-800 leading-relaxed space-y-1 pet-pop">
        <p className="text-xs text-indigo-600">{name}</p>
        {children}
      </div>
    </div>
  )
}

// 对方正在输入：三个跳动的点
export function GuideTyping({ sprite, note, light }: { sprite?: string | null; note?: string; light?: string }) {
  return (
    <div className="flex items-end gap-3" role="status" aria-label={note ?? '正在输入'}>
      <div className={FACE}>{sprite ? <CutoutImg src={sprite} alt="" className="w-16 h-20" /> : <FutureOrb size="sm" color={light} className="mb-2" />}</div>
      <div className="bg-white/55 backdrop-blur-xl rounded-2xl rounded-bl-md shadow-glass border border-white/70 px-4 py-3 flex items-center gap-2 text-gray-600 text-sm">
        <span className="flex gap-1" aria-hidden="true">
          {[0, 1, 2].map(index => (
            <span key={index} className="w-1.5 h-1.5 rounded-full bg-indigo-400 typing-dot" style={{ animationDelay: `${index * 0.18}s` }} />
          ))}
        </span>
        {note}
      </div>
    </div>
  )
}

// 你的回答：右边的气泡，旁边可以点“改”回到那个问题
export function MyReply({ children, onEdit }: { children: ReactNode; onEdit?: () => void }) {
  return (
    <div className="flex justify-end items-center gap-2 pl-14">
      {onEdit && (
        <button type="button" onClick={onEdit} className="text-xs text-gray-600 hover:text-indigo-600 shrink-0">
          改
        </button>
      )}
      <p className="px-4 py-2 rounded-2xl rounded-br-md bg-gradient-to-br from-indigo-500/95 to-blush-700/90 text-white border border-white/40 shadow-[0_6px_16px_rgba(209,79,134,0.18)]">{children}</p>
    </div>
  )
}

export default GuideSays
