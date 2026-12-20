import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { hasCrisisSignal, CRISIS_RESOURCES } from '../../../functions/safety.mjs'
import CrisisNotice, { CrisisResource } from '../components/CrisisNotice'
import GoalPicker from '../components/GoalPicker'
import LifeAnswer, { EnvyAnswer } from '../components/LifeAnswer'
import LifeResult from '../components/LifeResult'
import { apiUrl } from '../utils/api'
import { getOrCreateUserId } from '../utils/auth'
import { LIFE_QUESTIONS, LifeAnswer as LifeValue, LifePath, LifeReading, emptyLife, readLife } from '../utils/life'

interface CurrentUser {
  grade: string
  major: string
  isWorking: boolean
  statusNote: string | null
  goal5y: string
  lifePortrait: { keywords: string[]; text: string } | null
}

type Mode = 'menu' | 'life' | 'result' | 'own'

// 换条路（SPEC 补充 v1.7、v1.22）：可以重新答“想过的生活”再选路，也可以直接换成心里的那条。
// 从“我的”页点“补一下想过的生活”进来时带 ?life=1，直接开始答题。
function ChangeDirection() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [userId] = useState(getOrCreateUserId)
  const [user, setUser] = useState<CurrentUser | null>(null)
  const [mode, setMode] = useState<Mode>(params.get('life') ? 'life' : 'menu')
  const [life, setLife] = useState<LifeValue[]>(emptyLife)
  const [asked, setAsked] = useState(0)
  const [reading, setReading] = useState<LifeReading | null>(null)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [crisisResources, setCrisisResources] = useState<CrisisResource[] | null>(null)

  useEffect(() => {
    let active = true
    fetch(apiUrl(`/profile/${userId}`))
      .then(async response => {
        if (!active) return
        if (response.status === 404) {
          navigate('/onboarding', { replace: true })
          return
        }
        if (!response.ok) throw new Error('profile_failed')
        setUser((await response.json()).data.user)
      })
      .catch(() => {
        if (active) setMessage('档案没有读取成功，请刷新重试')
      })
    return () => {
      active = false
    }
  }, [navigate, userId])

  const restartLife = () => {
    setLife(emptyLife())
    setAsked(0)
    setReading(null)
    setMode('life')
  }

  const answer = (value: number | number[]) => {
    setLife(prev => prev.map((item, i) => (i === asked ? value : item)))
    setAsked(asked + 1)
  }

  const finishLife = async (envy: string) => {
    if (!user) return
    if (hasCrisisSignal(envy)) {
      setCrisisResources(CRISIS_RESOURCES)
      return
    }
    setLoading(true)
    setMessage('')
    try {
      const result = await readLife({ userId, grade: user.grade, major: user.major, isWorking: user.isWorking, statusNote: user.statusNote, answers: life, envy })
      if ('crisis' in result) {
        setCrisisResources(result.crisis)
        return
      }
      setReading(result.reading)
      setMode('result')
    } catch {
      setMessage('画像没有拼出来，你的回答还在，可以再试一次')
    } finally {
      setLoading(false)
    }
  }

  const send = async (body: Record<string, unknown>) => {
    setLoading(true)
    setMessage('')
    try {
      const response = await fetch(apiUrl('/direction'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, ...body }),
      })
      if (response.status === 429) {
        setMessage('今天的使用次数已达上限，原来的路没有变，明天可以再换')
        return
      }
      if (!response.ok) {
        setMessage('这次没有换成功，原来的路和内容都没有变，可以稍后再试')
        return
      }
      const result = await response.json()
      if (result.crisis) {
        setCrisisResources(result.data.resources)
        return
      }
      navigate('/me')
    } catch (error) {
      console.error('Change direction error:', error)
      setMessage('这次没有换成功，原来的路和内容都没有变，可以稍后再试')
    } finally {
      setLoading(false)
    }
  }

  const answered = reading ? { answers: life, portrait: reading.portrait.text } : null
  const pickPath = (path: LifePath) => send({ goal5y: path.title, assessment: { answers: life, directionId: path.id }, portrait: answered?.portrait })
  const pickOwn = (goal: string, detail: string) =>
    send({ goal5y: goal, goal5yDetail: detail, ...(answered && { assessment: { answers: life, directionId: null }, portrait: answered.portrait }) })
  const keepPath = () => answered && send({ keepPath: true, assessment: { answers: life }, portrait: answered.portrait })

  if (crisisResources) {
    return <CrisisNotice resources={crisisResources} backLabel="返回" onBack={() => setCrisisResources(null)} />
  }

  const alert = message && (
    <p role="alert" className="text-sm text-amber-800 bg-amber-50 rounded-2xl p-3">
      {message}
    </p>
  )

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-xl mx-auto space-y-4">{children}</div>
    </div>
  )

  if (mode === 'life') {
    const done = asked >= LIFE_QUESTIONS.length
    const question = LIFE_QUESTIONS[asked]
    return shell(
      <>
        <div className="flex items-center justify-between text-sm text-gray-600">
          <span>想过的生活 · {done ? '最后一题' : `第 ${asked + 1} / ${LIFE_QUESTIONS.length + 1} 题`}</span>
          <button type="button" onClick={() => setMode('menu')} className="underline">先不答了</button>
        </div>
        <div className="card p-6 space-y-4">
          {done ? (
            <>
              <h2 className="text-xl font-bold text-gray-800">你羡慕过谁的生活？羡慕的是哪一点？</h2>
              <p className="text-sm text-gray-500">可以跳过。这句话只用来写画像，不会保存。</p>
              {loading ? <p className="text-sm text-gray-600" role="status">正在拼你想过的日子…</p> : <EnvyAnswer value="" onAnswer={finishLife} />}
            </>
          ) : (
            <>
              <h2 className="text-xl font-bold text-gray-800">{question.text}</h2>
              <p className="text-sm text-gray-500">{question.kind === 'multi' ? `最多选 ${question.max} 个。` : '凭第一反应，没有对错。'}</p>
              <LifeAnswer key={asked} question={question} value={life[asked]} onAnswer={answer} />
            </>
          )}
          {asked > 0 && !loading && (
            <button type="button" onClick={() => setAsked(asked - 1)} className="text-sm text-gray-600 underline">上一题</button>
          )}
        </div>
        {alert}
      </>,
    )
  }

  if (mode === 'result' && reading) {
    return shell(
      <>
        <LifeResult
          reading={reading}
          busy={loading}
          pickLabel="换成这条"
          onPick={pickPath}
          onOwnPath={pickOwn}
          onRedo={restartLife}
          onKeepPath={keepPath}
        />
        <p className="text-sm text-gray-600 glass rounded-2xl p-3">换路后，能力清单和那封信会按新的路重写。已经攒下证据的能力会保留，形象不变。</p>
        {loading && <p className="text-sm text-gray-600" role="status">正在重写…</p>}
        {alert}
      </>,
    )
  }

  return shell(
    <div className="card p-6 space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">换条路</h2>
        {user && <p className="text-gray-600 mt-1">现在走的路：{user.goal5y}</p>}
        <p className="text-sm text-gray-500 mt-1">试过之后觉得不对，换一条很正常。</p>
      </div>

      {user?.lifePortrait && (
        <div className="bg-white/45 rounded-2xl p-4 space-y-1">
          <p className="text-xs text-gray-500">你想过的日子</p>
          <p className="text-sm text-gray-700">{user.lifePortrait.text}</p>
        </div>
      )}

      <button type="button" onClick={restartLife} className="w-full text-left rounded-2xl p-4 bg-gradient-to-br from-indigo-500 to-indigo-600 text-white shadow-soft">
        <span className="block font-medium">重新想想想过的生活</span>
        <span className="block text-sm text-indigo-100 mt-0.5">8 个问题，大约 1 分钟，再给你 3 条可以先试的路</span>
      </button>

      {mode === 'own' ? (
        <GoalPicker onConfirm={pickOwn} busy={loading} confirmLabel="换成这条" />
      ) : (
        <button type="button" onClick={() => setMode('own')} className="text-sm text-indigo-700 underline">我心里已经有一条路</button>
      )}

      <p className="text-sm text-gray-600 bg-white/45 rounded-2xl p-3">换路后，能力清单和那封信会按新的路重写。已经攒下证据的能力会保留，形象不变。</p>
      {alert}

      <button type="button" onClick={() => navigate('/me')} className="btn-ghost w-full">先不换</button>
    </div>,
  )
}

export default ChangeDirection
