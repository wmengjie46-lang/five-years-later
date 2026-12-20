import { useState } from 'react'
import PrototypeLayout from '../prototype/Layout'
import { usePetSprite } from '../pet/sprite'
import { isOwner } from '../prototype/owner'
import StoryAvatar from '../story/StoryAvatar'
import { NEXT_THREE, SIM_LETTER, SIM_STATS } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100))

function WeeklyReview() {
  const { state, update } = usePrototype()
  const { userId, profile } = useProfile()
  const sprite = usePetSprite({ userId, avatar: profile?.avatar ?? null, owner: isOwner() }, 'happy')
  const [picked, setPicked] = useState<boolean[]>(NEXT_THREE.map(() => true))

  if (!state.fastForwarded) {
    return (
      <PrototypeLayout>
        <div className="card p-6 space-y-4 text-center">
          <h2 className="text-xl font-bold text-gray-800">周会在周日 20:00</h2>
          <p className="text-gray-600 text-sm">到时候我会给你写一封信，再一起定下周最重要的三件事。不想等的话，可以快进一周，用模拟数据先看看。</p>
          <button
            onClick={() => update({ fastForwarded: true })}
            className="w-full py-3 fill-pink text-white rounded-lg font-medium"
          >
            ⏩ 快进一周
          </button>
        </div>
      </PrototypeLayout>
    )
  }

  const startRate = percent(SIM_STATS.started, SIM_STATS.pushed)
  const stats = [
    { label: '推给你', value: SIM_STATS.pushed },
    { label: '开始了', value: SIM_STATS.started },
    { label: '做完了', value: SIM_STATS.completed },
    { label: '新证据', value: SIM_STATS.newEvidence },
  ]

  return (
    <PrototypeLayout simulated>
      <div className="card p-5 space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-gray-800">本周数据</h2>
          <p className="text-sm text-gray-600">启动率 <span className="text-2xl font-bold text-indigo-700">{startRate}%</span></p>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center">
          {stats.map(item => (
            <div key={item.label} className="bg-gray-50 rounded-lg p-2">
              <p className="text-xl font-bold text-gray-800">{item.value}</p>
              <p className="text-xs text-gray-500">{item.label}</p>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <p className="text-sm text-gray-600">什么时候最容易开始</p>
          {SIM_STATS.bySlot.map(slot => {
            const rate = percent(slot.started, slot.pushed)
            return (
              <div key={slot.slot} className="flex items-center gap-2 text-sm">
                <span className="w-10 text-gray-600">{slot.slot}</span>
                <div className="flex-1 bg-gray-100 rounded h-4">
                  <div className="bg-indigo-500 h-4 rounded" style={{ width: `${rate}%` }} />
                </div>
                <span className="w-20 text-right text-gray-600">{slot.started}/{slot.pushed} · {rate}%</span>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card p-5 space-y-3">
        <div className="flex items-center gap-3">
          <StoryAvatar profile={profile} sprite={sprite} owner={isOwner()} height={56} alt="未来的你" className="shrink-0" />
          <h2 className="text-lg font-bold text-gray-800">未来的你写来的周信</h2>
        </div>
        <div className="bg-indigo-50 rounded-lg p-4 text-gray-700 leading-relaxed space-y-2">
          {SIM_LETTER.split('\n\n').map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        </div>
        <button disabled className="text-xs text-gray-400">下载成图片（未接入）</button>
      </div>

      <div className="card p-5 space-y-3">
        <h2 className="text-lg font-bold text-gray-800">下周三件事</h2>
        {NEXT_THREE.map((item, index) => (
          <label key={item} className="flex items-center gap-3 text-gray-700">
            <input
              type="checkbox"
              checked={picked[index]}
              disabled={state.nextWeekConfirmed}
              onChange={event => setPicked(prev => prev.map((value, i) => (i === index ? event.target.checked : value)))}
            />
            {item}
          </label>
        ))}
        {state.nextWeekConfirmed ? (
          <p className="text-sm text-emerald-700 bg-emerald-50 rounded-lg p-3">已排进下周。（原型不会真的排，接上排程后才会生效。）</p>
        ) : (
          <button
            onClick={() => update({ nextWeekConfirmed: true })}
            disabled={!picked.some(Boolean)}
            className="w-full py-3 fill-pink text-white rounded-lg font-medium disabled:opacity-50"
          >
            确认，排进下周
          </button>
        )}
      </div>
    </PrototypeLayout>
  )
}

export default WeeklyReview
