import { useEffect, useMemo, useRef, useState } from 'react'
import { usePrototype } from '../prototype/store'
import { apiUrl } from '../utils/api'
import { GROWTH_ACTS, ActN, actMaterial, actStatus, fallbackStory, growthPayload, materialSignature } from './growth'

const md = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`

// 成长线（SPEC 补充 v1.36）：序章 → 三幕 → 之后，一条竖线串起来。走完的一幕有 TA 写的一段小故事。
function GrowthLine({ startDay, keywords = [] }: { startDay: string; keywords?: string[] }) {
  const { state, update } = usePrototype()
  const [writing, setWriting] = useState<Record<number, boolean>>({})
  const asked = useRef<Set<string>>(new Set())
  const materials = useMemo(() => GROWTH_ACTS.map(act => actMaterial(state, act.n, startDay)), [state, startDay])

  const write = (act: ActN, force = false) => {
    const material = materials[act - 1]
    const signature = materialSignature(material)
    const key = `${signature}${force ? `:${Date.now()}` : ''}`
    if (asked.current.has(key)) return
    asked.current.add(key)
    let userId: string | null = null
    try {
      userId = localStorage.getItem('userId')
    } catch {
      // 没有就用备用文字
    }
    const keep = (text: string, ai: boolean) => update(prev => ({ growth: { ...prev.growth, [act]: { text, ai, signature } } }))
    // 这一幕没有记录：没什么可写的，不叫 AI（免得编），用备用文字
    if (!userId || material.days === 0) return keep(fallbackStory(material), false)
    setWriting(prev => ({ ...prev, [act]: true }))
    fetch(apiUrl('/growth'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userId, ...growthPayload(material, keywords) }) })
      .then(response => (response.ok ? response.json() : null))
      .then(result => keep(result?.data?.story ?? fallbackStory(material), Boolean(result?.data?.story)))
      .catch(() => keep(fallbackStory(material), false))
      .finally(() => setWriting(prev => ({ ...prev, [act]: false })))
  }

  // 走完的一幕还没写（或材料变了）就写一段
  useEffect(() => {
    for (const act of GROWTH_ACTS) {
      if (actStatus(state, act.n) !== 'done') continue
      const saved = state.growth[act.n]
      if (!saved || saved.signature !== materialSignature(materials[act.n - 1])) write(act.n)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materials, state.story.chapter])

  const dot = (on: boolean) => <span aria-hidden="true" className={`absolute -left-[23px] top-1.5 w-3 h-3 rounded-full border-2 ${on ? 'bg-indigo-500 border-indigo-200' : 'bg-white border-indigo-100'}`} />

  return (
    <section className="card p-5 space-y-4">
      <div>
        <h2 className="font-bold text-gray-800">我们走过的路</h2>
        <p className="text-xs text-gray-500">每走完一幕，TA 会用你写过的话和你选过的日子，写下这一段。</p>
      </div>
      <ol className="relative ml-3 pl-5 border-l-2 border-indigo-100 space-y-5">
        <li className="relative">
          {dot(true)}
          <p className="text-sm font-bold text-gray-800">序章 · 回来 <span className="ml-1 text-xs font-normal text-gray-400">{md(startDay)}</span></p>
          <p className="text-sm text-gray-600 leading-relaxed">TA 带着一张“应该做的事”的清单回来了，想陪你把日子过好。</p>
        </li>
        {GROWTH_ACTS.map(act => {
          const status = actStatus(state, act.n)
          const material = materials[act.n - 1]
          const saved = state.growth[act.n]
          const text = saved && saved.signature === materialSignature(material) ? saved.text : fallbackStory(material)
          return (
            <li key={act.n} className="relative">
              {dot(status !== 'locked')}
              <p className={`text-sm font-bold ${status === 'locked' ? 'text-gray-400' : 'text-gray-800'}`}>
                第{['一', '二', '三'][act.n - 1]}幕 · {status === 'locked' ? '还没走到' : act.name}
                {status !== 'locked' && <span className="ml-1 text-xs font-normal text-gray-400">{md(material.from)} – {md(material.to)}</span>}
                {material.simulated && status !== 'locked' && <span className="ml-1 chip bg-amber-100/80 text-amber-800 !px-2 !py-0">模拟</span>}
              </p>
              {status === 'done' && (
                <div className="mt-1 space-y-2">
                  <p className="font-story text-[15px] text-gray-800 leading-relaxed bg-white/60 rounded-2xl px-4 py-3">{writing[act.n] && !saved ? 'TA 正在写这一段…' : text}</p>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
                    <span className="chip bg-indigo-50 text-indigo-700 !py-0.5">自己选的 {material.chosen} 天</span>
                    {material.pushed > 0 && <span className="chip bg-gray-100 text-gray-600 !py-0.5">被推着 {material.pushed} 天</span>}
                    {material.notes.length > 0 && <span className="chip bg-blush-50 text-blush-700 !py-0.5">写下 {material.notes.length} 句话</span>}
                    {saved?.ai && saved.signature === materialSignature(material) && <span className="chip bg-gray-100 text-gray-500 !py-0.5">AI 生成</span>}
                    <button type="button" onClick={() => write(act.n, true)} disabled={writing[act.n]} className="ml-auto underline disabled:opacity-50">{writing[act.n] ? '正在写…' : '让 TA 重写'}</button>
                  </p>
                </div>
              )}
              {status === 'current' && (
                <p className="text-sm text-gray-600 leading-relaxed">这一幕还在走：回答了 {material.days} 天，{material.chosen} 天是你自己选的。走完这一幕，TA 会把它写下来。</p>
              )}
            </li>
          )
        })}
        <li className="relative">
          {dot(state.story.chapter >= 4)}
          <p className={`text-sm font-bold ${state.story.chapter >= 4 ? 'text-gray-800' : 'text-gray-400'}`}>之后 · {state.story.chapter >= 4 ? '旅伴' : '还没走到'}</p>
          {state.story.chapter >= 4 && <p className="text-sm text-gray-600 leading-relaxed">TA 不再提清单了，陪你往前走。每 4 周一段路。</p>}
        </li>
      </ol>
    </section>
  )
}

export default GrowthLine
