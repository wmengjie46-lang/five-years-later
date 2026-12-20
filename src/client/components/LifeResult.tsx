import { useState } from 'react'
import { LifePath, LifeReading } from '../utils/life'
import GoalPicker from './GoalPicker'

interface LifeResultProps {
  reading: LifeReading
  onPick: (path: LifePath) => void
  onOwnPath: (goal: string, detail: string) => void
  onRedo?: () => void
  // 换条路页：重新答了题，但路先不换，只更新画像
  onKeepPath?: () => void
  busy?: boolean
  pickLabel?: string
  // 建档时（SPEC 补充 v1.28）：一开始不定职业方向。只给两种日子让人选喜欢哪个，
  // 不写职业名，也不写“这条路上的一天 / 要付出什么 / 先试一件小事”
  simple?: boolean
}

// 生活画像 + 3 条路（SPEC 补充 v1.22）：先讲想过的日子，再讲路；职业名只是副标题。
function LifeResult({ reading, onPick, onOwnPath, onRedo, onKeepPath, busy = false, pickLabel = '先试这条', simple = false }: LifeResultProps) {
  const [ownOpen, setOwnOpen] = useState(false)
  return (
    <div className="space-y-4">
      <div className="card-solid p-6 space-y-3 story-in">
        <p className="eyebrow">你想过的日子</p>
        <div className="flex flex-wrap gap-2">
          {reading.portrait.keywords.map(word => (
            <span key={word} className="chip bg-indigo-50 text-indigo-700 !text-sm">{word}</span>
          ))}
        </div>
        <p className="font-story text-lg text-gray-800 leading-relaxed">{reading.portrait.text}</p>
        <p className="text-xs text-gray-500">这不是测评结果，是你今天的回答。以后想法变了，随时可以重新画。</p>
      </div>

      {simple ? (
        <>
          <p className="text-sm text-gray-700 glass rounded-2xl px-4 py-3">这两种日子，你更喜欢哪一种？凭感觉选，以后随时能换。</p>
          {reading.top.slice(0, 2).map((path, index) => (
            <div key={path.id} className="story-in" style={{ animationDelay: `${0.15 * (index + 1)}s` }}>
              <button type="button" disabled={busy} onClick={() => onPick(path)} className="card w-full p-5 text-left lift disabled:opacity-60">
                <span className="block font-story text-lg font-bold text-gray-800 leading-snug">{path.fit}</span>
              </button>
            </div>
          ))}
          {onRedo && (
            <button type="button" onClick={onRedo} className="text-sm text-gray-600 underline">都不太像，改改前面的回答</button>
          )}
        </>
      ) : (
      <>
      <p className="text-sm text-gray-700 glass rounded-2xl px-4 py-3">
        照着这样的日子，有三条路可以先试一阵。{!reading.clear && '你选得有点分散，这很常见，说明还可以多试几种。'}不是诊断，只是起点，随时能换。
      </p>

      {reading.top.map((path, index) => (
        // 淡入动画放在外层：动画结束后会一直占着 transform，悬停上浮要放在里面一层
        <div key={path.id} className="story-in" style={{ animationDelay: `${0.15 * (index + 1)}s` }}>
        <div className="card p-5 space-y-3 lift">
          <div>
            <h3 className="font-story text-lg font-bold text-gray-800 leading-snug">{path.fit}</h3>
            <p className="text-sm text-indigo-700 mt-0.5">{path.title}</p>
          </div>
          <p className="text-gray-700 text-sm">{path.why}</p>
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="font-medium text-gray-800">这条路上的一天</dt>
              <dd className="text-gray-600">{path.day}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-800">要付出什么</dt>
              <dd className="text-gray-600">{path.cost}</dd>
            </div>
            <div>
              <dt className="font-medium text-gray-800">这周先试一件小事</dt>
              <dd className="text-gray-600">{path.experiment}</dd>
            </div>
          </dl>
          <button type="button" disabled={busy} onClick={() => onPick(path)} className="btn-primary w-full !py-2.5">
            {pickLabel}
          </button>
        </div>
        </div>
      ))}

      <div className="glass rounded-3xl p-4 space-y-3">
        <button type="button" onClick={() => setOwnOpen(open => !open)} aria-expanded={ownOpen} className="text-sm text-indigo-700 underline">
          我心里已经有一条路
        </button>
        {ownOpen && <GoalPicker onConfirm={onOwnPath} busy={busy} />}
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {onRedo && (
            <button type="button" onClick={onRedo} className="text-sm text-gray-600 underline">都不太像，改改前面的回答</button>
          )}
          {onKeepPath && (
            <button type="button" disabled={busy} onClick={onKeepPath} className="text-sm text-gray-600 underline">路先不换，只更新画像</button>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  )
}

export default LifeResult
