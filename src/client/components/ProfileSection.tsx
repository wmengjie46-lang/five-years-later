import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useProfile } from '../prototype/useProfile'
import { isAiLetter } from '../../../functions/letter.mjs'
import { apiUrl } from '../utils/api'

interface Detail {
  grade: string
  major: string
  isWorking: boolean
  statusNote: string | null
  goal5y: string
  goal5yDetail?: string
  direction: { title: string; fit: string; day: string; cost?: string; experiment: string } | null
  lifePortrait: { keywords: string[]; text: string } | null
  experiment: string | null
}

// 档案：阶段和状态、想过的生活、现在走的路、要培养的能力、第一封信（原来在“我”页，SPEC 补充 v1.33 挪到设置页）
function ProfileSection() {
  const navigate = useNavigate()
  const { userId, status } = useProfile()
  const [detail, setDetail] = useState<Detail | null>(null)
  const [skills, setSkills] = useState<{ id: string; name: string; description: string }[]>([])
  const [letter, setLetter] = useState('')

  useEffect(() => {
    if (!userId || status !== 'ready') return
    let active = true
    fetch(apiUrl(`/profile/${userId}`))
      .then(response => (response.ok ? response.json() : null))
      .then(result => {
        if (!active || !result?.data) return
        setDetail(result.data.user)
        setSkills(result.data.skills ?? [])
        setLetter(result.data.letter ?? '')
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [userId, status])

  if (!detail) return null

  return (
    <section className="card p-5 space-y-4">
      <h2 className="font-bold text-gray-800">档案</h2>
      <p className="text-sm text-gray-700">
        {detail.grade} · {detail.major} · {detail.statusNote || (detail.isWorking ? '边工作边读书' : '全职上学')}
      </p>
      {detail.lifePortrait ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {detail.lifePortrait.keywords.map(word => <span key={word} className="chip bg-indigo-50 text-indigo-700">{word}</span>)}
          </div>
          <p className="font-story text-gray-800 leading-relaxed">{detail.lifePortrait.text}</p>
          <button onClick={() => navigate('/direction?life=1')} className="text-sm text-indigo-700 underline">想法变了，重新画</button>
        </div>
      ) : (
        <button onClick={() => navigate('/direction?life=1')} className="w-full text-left bg-white/45 rounded-2xl p-4 lift">
          <p className="font-medium text-gray-800">补一下想过的生活</p>
          <p className="text-sm text-gray-600">8 个小问题，看看你想过什么样的日子。答完路不会变，除非你想换。</p>
        </button>
      )}
      <div className="space-y-1">
        <p className="text-sm font-medium text-gray-800">现在走的路</p>
        {detail.direction ? (
          <>
            <p className="font-story text-lg text-gray-800">{detail.direction.fit}</p>
            <p className="text-sm text-gray-600">{detail.direction.day}</p>
            {detail.direction.cost && <p className="text-sm text-gray-600">要付出：{detail.direction.cost}</p>}
          </>
        ) : (
          <p className="text-lg font-bold text-indigo-600">{detail.goal5y}</p>
        )}
        {detail.goal5yDetail && <p className="text-sm text-gray-600">{detail.goal5yDetail}</p>}
        <button onClick={() => navigate('/direction')} className="text-sm text-indigo-700 underline">换条路</button>
      </div>
      {skills.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-gray-800">需要培养的能力</p>
          {skills.map(skill => (
            <div key={skill.id} className="border-l-4 border-indigo-400 pl-3">
              <p className="text-sm font-medium text-gray-800">{skill.name}</p>
              <p className="text-xs text-gray-600">{skill.description}</p>
            </div>
          ))}
        </div>
      )}
      {letter && (
        <details className="bg-white/45 rounded-2xl p-4">
          <summary className="text-sm font-medium text-gray-800 cursor-pointer">第一封信</summary>
          <div className="mt-3 space-y-2 text-sm text-gray-700 leading-relaxed font-story">
            {letter.split('\n').filter(Boolean).map((paragraph, index) => <p key={index}>{paragraph}</p>)}
          </div>
          {isAiLetter(letter) && <p className="mt-2 text-xs text-gray-400">由 AI 根据你的回答写成</p>}
        </details>
      )}
    </section>
  )
}

export default ProfileSection
