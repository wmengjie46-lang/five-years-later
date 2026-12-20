import { useState } from 'react'
import { CHAPTERS, chapterOf } from '../../../functions/chapters.mjs'
import { START_KEEPSAKES, keepsakeOf } from '../../../functions/keepsakes.mjs'
import type { Sprite } from '../pet/sprite'
import { usePrototype } from '../prototype/store'
import type { ProfileData } from '../prototype/useProfile'
import { demoNext, demoRestart } from '../story/demo'
import KeepsakeIcon from '../story/KeepsakeIcon'
import StoryAvatar from '../story/StoryAvatar'
import { openLetter } from '../story/StoryLoop'
import type { StoryInfo } from '../story/story'

interface ChapterCardProps {
  info: StoryInfo
  profile: ProfileData | null
  sprite: Sprite | null
  owner: boolean
  name: string
  // 主界面里点大J本人：切到衣柜（SPEC 补充 v1.33 §4）
  onAvatarClick?: () => void
  // 卡片最下面的一行小字（主界面放光点）
  footer?: string
}

const ACTS = CHAPTERS.filter(chapter => chapter.n >= 1)

// 卡片上 TA 说的一句话（v1.37）：按这一幕的语气，每天换一句
const CHEERS: Record<number, string[]> = {
  1: ['今天不用很完美，先迈出一小步就好。', '难的事先开个头，剩下的我陪你排。', '把杂事丢给我，你只管今天想做的那件。'],
  2: ['累了也没关系，今天过得像你自己就好。', '不用照着清单，你想做的也算数。', '慢一点，也是在往前走。'],
  3: ['你选过的那些日子，都在发光。', '谢谢你，让我想起了那几年。', '今天也选一件你自己想做的事吧。'],
  4: ['接下来的路，你说往哪走，我们就往哪走。', '今天想做点什么？我陪你。', '不赶时间，我们慢慢来。'],
}
export const cheerOf = (chapter: number, day: number) => {
  const lines = CHEERS[Math.min(Math.max(chapter, 1), 4)]
  return lines[Math.abs(day) % lines.length]
}
// “TA 现在会的”只露几个，其余收在“…”里
const SHOWN_ABILITIES = 3

// 章节卡片（SPEC 补充 v1.25 §1、v1.26）：TA 现在的样子、在哪一章、这一幕里的 TA、会的本事。
// 推进条件不显示：只满足时间时 TA 不催，也不提示还差几天（v1.25 §1.6）。
function ChapterCard({ info, profile, sprite, owner, name, onAvatarClick, footer }: ChapterCardProps) {
  const { state, update } = usePrototype()
  const [allAbilities, setAllAbilities] = useState(false)
  const chapter = chapterOf(info.chapter)
  const shown = state.story.shownKeepsake
  const demo = state.story.demoDays > 0 || state.keepsakes.length > 0

  const forward = () => {
    const patch = demoNext(state, info.startDay)
    if (patch === 'letter') openLetter()
    else update(patch)
  }

  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-end gap-4">
        {onAvatarClick ? (
          <button type="button" onClick={onAvatarClick} title="换衣服" className="shrink-0 rounded-2xl hover:bg-white/40 transition-colors">
            <StoryAvatar profile={profile} sprite={sprite} owner={owner} height={150} alt={`${name}，点一下换衣服`} className="pet-breathe" />
          </button>
        ) : (
          <StoryAvatar profile={profile} sprite={sprite} owner={owner} height={150} alt={name} className="shrink-0 pet-breathe" />
        )}
        <div className="min-w-0 space-y-1 pb-2">
          <p className="eyebrow">第 {info.day} 天</p>
          <p className="font-story text-2xl font-bold text-gray-800">{info.title}</p>
          <div className="flex gap-1" aria-label={`第 ${info.chapter} 章，共 ${ACTS.length} 章`}>
            {ACTS.map(item => (
              <span key={item.n} className={`h-1.5 w-7 rounded-full transition-colors duration-700 ${item.n <= info.chapter ? 'bg-indigo-500' : 'bg-indigo-100'}`} />
            ))}
          </div>
          <p className="text-xs text-gray-500">{chapter.about}</p>
        </div>
      </div>

      {info.chapter === 3 && !state.story.letterRead && (
        <button type="button" onClick={openLetter} className="w-full text-left bg-white/55 rounded-2xl p-3 border border-white/80 hover:bg-white/75">
          <p className="text-sm font-medium text-gray-800">TA 给你写了一封信</p>
          <p className="text-xs text-gray-500">读完一起往前走</p>
        </button>
      )}

      <p className="font-story text-[15px] leading-relaxed text-gray-700 bg-white/45 rounded-2xl px-4 py-2.5">“{cheerOf(info.chapter, info.day)}”</p>

      {/* TA 带着的东西（v1.37）：序章就带着的几件 + 一路上得到的 */}
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-gray-800">TA 带着的东西</p>
        <div className="flex flex-wrap gap-1.5">
          {[...START_KEEPSAKES.map(item => ({ key: item.id, itemId: item.id, title: item.note })), ...state.keepsakes.map(item => ({ key: item.id, itemId: item.itemId, title: item.note ? `${item.day} · ${item.note}` : item.from }))].map(item => (
            <button
              key={item.key}
              type="button"
              onClick={() => update(prev => ({ story: { ...prev.story, shownKeepsake: item.itemId } }))}
              aria-pressed={shown === item.itemId}
              title={item.title}
              className={`chip gap-1 ${shown === item.itemId ? 'fill-pink text-white' : 'bg-white/55 text-gray-700'}`}
            >
              <KeepsakeIcon id={item.itemId} className="w-4 h-4" />
              {keepsakeOf(item.itemId).name}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-sm font-medium text-gray-800">TA 现在会的</p>
        <div className="flex flex-wrap gap-1.5">
          {(allAbilities ? info.abilities : info.abilities.slice(0, SHOWN_ABILITIES)).map(ability => (
            <span key={ability} className="chip bg-white/55 text-gray-700">{ability}</span>
          ))}
          {info.abilities.length > SHOWN_ABILITIES && (
            <button type="button" onClick={() => setAllAbilities(value => !value)} aria-expanded={allAbilities} title={allAbilities ? '收起' : `还有 ${info.abilities.length - SHOWN_ABILITIES} 项`} className="chip bg-white/55 text-gray-500 hover:text-indigo-700">
              {allAbilities ? '收起' : '…'}
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <button type="button" onClick={forward} className="text-indigo-700 underline">
          {info.chapter >= 4 ? '演示：快进到下一段路' : info.chapter === 3 ? '演示：打开第三幕的信' : '演示：快进到下一章'}
        </button>
        {demo && (
          <button type="button" onClick={() => update(demoRestart(state))} className="text-gray-500 underline">
            演示：回到第一幕
          </button>
        )}
      </div>
      {footer && <p className="text-xs text-gray-500">{footer}</p>}
    </div>
  )
}

export default ChapterCard
