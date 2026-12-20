import { Fragment, ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { DEFAULT_PRESET_ID, GRADES, MAJORS, MAX_PAIN_POINTS, OTHER, PAIN_POINTS, WORK_STATUS } from '../../../functions/options.mjs'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import { MAX_WANT_LENGTH, cleanWant } from '../../../functions/days.mjs'
import { usePrototype } from '../prototype/store'
import CrisisNotice, { CrisisResource } from '../components/CrisisNotice'
import FutureOrb from '../components/FutureOrb'
import GuideSays, { GuideTyping, MyReply } from '../components/GuideSays'
import LifeAnswer, { EnvyAnswer } from '../components/LifeAnswer'
import LifeResult from '../components/LifeResult'
import { isAiLetter } from '../../../functions/letter.mjs'
import QuickReplies, { replyChip } from '../components/QuickReplies'
import StartOver from '../components/StartOver'
import { lightOf } from '../../../functions/chapters.mjs'
import ChapterIntro from '../story/ChapterIntro'
import { apiUrl } from '../utils/api'
import { getOrCreateUserId } from '../utils/auth'
import { AvatarSummary } from '../utils/avatar'
import { LIFE_QUESTIONS, LifeAnswer as LifeValue, LifePath, LifeReading, emptyLife, lifeAnswerText, readLife } from '../utils/life'
import { useStateGeneration } from '../utils/useStateGeneration'

// 建档（SPEC 补充 v1.14、v1.17、v1.22、v1.30）：序章（开场动画）→ 未来的你登场 → 先问想过什么样的生活 → 再问现在的你
// → 生活画像和 3 条路，选一条先试 → 最头疼的事 → 第一封信。
// 问题部分像聊天：TA 一个一个问，你的回答是右边的气泡，点“改”可以回去。
type LifeStep = `life-${number}`
type Talk = LifeStep | 'envy' | 'grade' | 'major' | 'status' | 'paths' | 'pain' | 'want'
type Step = 'intro' | 'reveal' | Talk | 'letter'

const LIFE_STEPS = LIFE_QUESTIONS.map((_, index) => `life-${index}` as LifeStep)
const TALK: Talk[] = [...LIFE_STEPS, 'envy', 'grade', 'major', 'status', 'paths', 'pain', 'want']
const isTalk = (step: Step): step is Talk => (TALK as string[]).includes(step)
const lifeIndex = (step: Step) => (step.startsWith('life-') ? Number(step.slice(5)) : -1)

const CHAPTERS: { label: string; steps: Step[] }[] = [
  { label: '见面', steps: ['reveal'] },
  { label: '想过的生活', steps: [...LIFE_STEPS, 'envy'] },
  { label: '你的路', steps: ['grade', 'major', 'status', 'paths', 'pain', 'want'] },
  { label: '第一封信', steps: ['letter'] },
]

const TYPING_MS = 550

// 赶时间（v1.46，3 分钟评委路线）：“想过的生活”和“现在的你”用一组示例回答一键填好，直接看画像和 3 条路。
// 答案按题目 ID 挑（设计专业大三、想过“有意思、自己说了算”的日子）；题目改了 ID 认不出时，单选取第一项、多选取第一项。
const SAMPLE_LIFE_PICKS: Record<string, number | number[]> = { place: 0, afternoon: 1, evening: 0, 'money-time': 1, 'steady-fun': 1, 'known-needed': 1, flow: [0, 1], avoid: 2 }
const sampleLife = (): LifeValue[] => LIFE_QUESTIONS.map(question => SAMPLE_LIFE_PICKS[question.id] ?? (question.kind === 'multi' ? [0] : 0))
const SAMPLE_PERSON = { grade: '大三', major: '设计', status: '全职上学' }

// “最近有什么想做、但一直没去做的事？”（SPEC 补充 v1.25 §4.1）：可点选、可自己写、可跳过，答案进想做清单
const WANT_OPTIONS = ['滑雪', '看一场展', '学吉他', '一个人去旅行', '学做饭', '好好睡一觉']
const MAX_WANTS = 3

interface Person {
  grade: string
  major: string
  status: string
}

// 选了哪条路：测出来的 3 条之一，或者心里已有的那条。
type Pick = { kind: 'path'; path: LifePath } | { kind: 'own'; goal: string; detail: string }

// TA 先接一句你刚才的回答，再问下一个。只回应选项，自己写的内容不复述，免得说错话。
function reactToGrade(grade: string) {
  if (['大一', '大二'].includes(grade)) return `${grade}，还早，正好来得及慢慢试。`
  if (['大三', '大四'].includes(grade)) return `${grade}，事情最多的两年，我记得很清楚。`
  if (GRADES.includes(grade) && grade.startsWith('研')) return `${grade}啊，那几年我也是这么熬过来的。`
  return '嗯，记下了。'
}

function reactToStatus(status: string) {
  if (status === '边工作边读书') return '又上班又上课，时间一定很碎，我会算进去。'
  if (status === '全职上学') return '好，课表就是你一周的骨架。'
  return '明白，我照着你的情况来。'
}

const goalOf = (pick: Pick) => (pick.kind === 'path' ? pick.path.title : pick.goal)

function guideLines(talk: Talk, person: Person, pick: Pick | null): string[] {
  const index = lifeIndex(talk)
  if (index === 0) return ['在问现在的你之前，我想先问问——', '你想过什么样的日子？凭第一反应选，没有对错。', LIFE_QUESTIONS[0].text]
  if (index > 0) {
    const question = LIFE_QUESTIONS[index]
    return question.kind === 'multi' ? [question.text, `最多选 ${question.max} 个。`] : [question.text]
  }
  switch (talk) {
    case 'envy':
      return ['最后一个关于以后的问题，可以跳过——', '你羡慕过谁的生活？羡慕的是哪一点？']
    case 'grade':
      return ['好，我大概看见那种日子了。', '再说说现在的你：你在哪个阶段？']
    case 'major':
      return [reactToGrade(person.grade), '学的是哪一类？']
    case 'status':
      return [MAJORS.includes(person.major) && person.major !== OTHER ? `学${person.major}的啊，好。` : '好。', '平时是全职上学，还是边工作边读书？']
    case 'paths':
      return [reactToStatus(person.status), '我把你说的拼起来了——']
    case 'pain':
      return [
        pick?.kind === 'path' ? `好，那就先过过「${pick.path.fit}」这样的日子，不合适随时换。` : `好，就朝「${pick ? goalOf(pick) : ''}」走。`,
        '最后：现在最让你头疼的是什么？',
        `最多选 ${MAX_PAIN_POINTS} 个，我先从这里帮你。`,
      ]
    case 'want':
      return ['还有一个，可以跳过——', '最近有什么想做、但一直没去做的事？']
    default:
      return []
  }
}

function replyText(talk: Talk, person: Person, life: LifeValue[], envy: string, pick: Pick | null, painPoints: string[], wants: string[] = []) {
  const index = lifeIndex(talk)
  if (index >= 0) return lifeAnswerText(index, life[index])
  switch (talk) {
    case 'envy':
      return envy.trim() || '先不说'
    case 'grade':
    case 'major':
    case 'status':
      return person[talk]
    case 'paths':
      if (!pick) return ''
      return pick.kind === 'path' ? `更喜欢「${pick.path.fit}」` : `我心里已经有一条路：${pick.goal}`
    case 'pain':
      return painPoints.join('、')
    case 'want':
      return wants.join('、') || '先不说'
    default:
      return ''
  }
}

// TA 正在输入…一小会儿后再说出来，并把这一段滚进视野。
function Delayed({ typing, children }: { typing: ReactNode; children: ReactNode }) {
  const [ready, setReady] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ready) return
    const timer = window.setTimeout(() => setReady(true), TYPING_MS)
    return () => window.clearTimeout(timer)
  }, [ready])
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [ready])
  return <div ref={ref} className="space-y-3">{ready ? children : typing}</div>
}

function Chapters({ step }: { step: Step }) {
  const current = CHAPTERS.findIndex(chapter => chapter.steps.includes(step))
  return (
    <ol className="flex items-center gap-1 mb-6" aria-label="建档进度">
      {CHAPTERS.map((chapter, index) => (
        <li key={chapter.label} className="flex-1" aria-current={index === current ? 'step' : undefined}>
          <div className={`h-1.5 rounded-full ${index <= current ? 'bg-indigo-600' : 'bg-indigo-100'}`} />
          <p className={`mt-1 text-[11px] text-center ${index === current ? 'text-indigo-700 font-medium' : 'text-gray-500'}`}>{chapter.label}</p>
        </li>
      ))}
    </ol>
  )
}

// 回答区和气泡对齐（左边让出形象的位置）
function Answer({ children }: { children: ReactNode }) {
  return <div className="sm:pl-[76px] pet-pop">{children}</div>
}

function Onboarding() {
  const navigate = useNavigate()
  // 从首页“先看故事”进来的：信下面接着进故事模式（SPEC 补充 v1.30）
  const [searchParams] = useSearchParams()
  const storyMode = searchParams.get('story') === '1'
  const [userId] = useState(getOrCreateUserId)
  const [step, setStep] = useState<Step | null>(null)
  // 上次生成过形象、这次接着答问题：底部给一个“从头开始”。
  const [resumed, setResumed] = useState(false)
  const [avatar, setAvatar] = useState<AvatarSummary | null>(null)
  const [life, setLife] = useState<LifeValue[]>(emptyLife)
  const [envy, setEnvy] = useState('')
  const [person, setPerson] = useState<Person>({ grade: '', major: '', status: '' })
  const [reading, setReading] = useState<LifeReading | null>(null)
  const [readingFailed, setReadingFailed] = useState(false)
  const [pick, setPick] = useState<Pick | null>(null)
  const [painPoints, setPainPoints] = useState<string[]>([])
  const [wants, setWants] = useState<string[]>([])
  const [wantDraft, setWantDraft] = useState('')
  const { update: updatePrototype } = usePrototype()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [letter, setLetter] = useState('')
  const [crisisResources, setCrisisResources] = useState<CrisisResource[] | null>(null)

  // 已经建完档直接进“对话”；生成过形象但没答完问题，从第一个问题接着来。
  useEffect(() => {
    let active = true
    const resume = async () => {
      const profile = await fetch(apiUrl(`/profile/${userId}`))
      if (!active) return
      if (profile.ok) return navigate('/chat', { replace: true })
      const existing = await fetch(apiUrl(`/avatar/${userId}`)).then(r => (r.ok ? r.json() : null))
      if (!active) return
      if (existing?.avatar) {
        setAvatar(existing.avatar)
        setResumed(true)
        setStep(LIFE_STEPS[0])
      } else {
        setStep('intro')
      }
    }
    resume().catch(() => active && setStep('intro'))
    return () => {
      active = false
    }
  }, [navigate, userId])

  // 序章讲完直接用默认角色登场，不让用户选形象或传照片（SPEC 补充 v1.21、v1.34）。
  // 没建上（网络或额度问题）就再试一次；还不行也照样往下走，TA 这时本来就是一团光，不需要形象图。
  const meet = async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(apiUrl('/avatar'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId, mode: 'preset', presetId: DEFAULT_PRESET_ID }),
        })
        const result = response.ok ? await response.json() : null
        if (result?.avatar) {
          setAvatar(result.avatar)
          break
        }
      } catch {
        // 再试一次
      }
    }
    setStep('reveal')
  }

  // 形象一出现就在后台画表情图；成长阶段图等选了目标再画。
  useStateGeneration(userId, avatar, setAvatar, step === 'letter')

  // 建档时 TA 一直是一团光（SPEC 补充 v1.26 §2）：进入第一幕才有样子。画像出来以后，光换成最看重的价值观的颜色。
  const sprite = null
  const light = reading ? lightOf(reading.portrait.keywords) : undefined
  const isWorking = person.status === '边工作边读书'
  const statusNote = WORK_STATUS.includes(person.status) ? null : person.status.trim() || null
  const nextAfter = (talk: Talk): Step => TALK[TALK.indexOf(talk) + 1] ?? 'want'

  // 前面的回答一改，画像和 3 条路都要重新算，选过的路也作废。
  const invalidate = () => {
    setReading(null)
    setReadingFailed(false)
    setPick(null)
  }

  // 走到“你的路”这一步时取画像和 3 条路。
  useEffect(() => {
    if (step !== 'paths' || reading || readingFailed) return
    let active = true
    readLife({ userId, grade: person.grade.trim(), major: person.major.trim(), isWorking, statusNote, answers: life, envy })
      .then(result => {
        if (!active) return
        if ('crisis' in result) setCrisisResources(result.crisis)
        else setReading(result.reading)
      })
      .catch(() => active && setReadingFailed(true))
    return () => {
      active = false
    }
  }, [step, reading, readingFailed, userId, person, isWorking, statusNote, life, envy])

  // 用示例回答跳过前面 11 问，停在“你的路”：后面选路、最头疼的事、第一封信照常
  const fillSample = () => {
    setLife(sampleLife())
    setEnvy('')
    setPerson(SAMPLE_PERSON)
    invalidate()
    setStep('paths')
  }

  const answerLife = (index: number, value: number | number[]) => {
    setLife(prev => prev.map((item, i) => (i === index ? value : item)))
    invalidate()
    setStep(nextAfter(LIFE_STEPS[index]))
  }

  const answerEnvy = (text: string) => {
    if (hasCrisisSignal(text)) {
      setCrisisResources(CRISIS_RESOURCES)
      return
    }
    setEnvy(text)
    invalidate()
    setStep('grade')
  }

  // 自己填的内容先在本地做一次危机检测；服务端提交时还会再查。
  const answerPerson = (talk: 'grade' | 'major' | 'status', value: string) => {
    if (hasCrisisSignal(value)) {
      setCrisisResources(CRISIS_RESOURCES)
      return
    }
    setPerson(prev => ({ ...prev, [talk]: value }))
    invalidate()
    setStep(nextAfter(talk))
  }

  const choose = (next: Pick) => {
    if (next.kind === 'own' && hasCrisisSignal(next.detail)) {
      setCrisisResources(CRISIS_RESOURCES)
      return
    }
    setPick(next)
    setStep('pain')
  }

  const toggleWant = (want: string) => {
    setWants(prev => (prev.includes(want) ? prev.filter(item => item !== want) : prev.length >= MAX_WANTS ? prev : [...prev, want]))
  }

  const addOwnWant = () => {
    if (hasCrisisSignal(wantDraft)) {
      setWantDraft('')
      setCrisisResources(CRISIS_RESOURCES)
      return
    }
    const want = cleanWant(wantDraft)
    if (want && !wants.includes(want) && wants.length < MAX_WANTS) setWants(prev => [...prev, want])
    setWantDraft('')
  }

  const togglePain = (point: string) => {
    setPainPoints(prev => {
      if (prev.includes(point)) return prev.filter(p => p !== point)
      if (prev.length >= MAX_PAIN_POINTS) return prev
      return [...prev, point]
    })
  }

  const submit = async () => {
    if (!pick || !reading) return
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/onboarding'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          grade: person.grade.trim(),
          major: person.major.trim(),
          isWorking,
          statusNote,
          goal5y: goalOf(pick),
          goal5yDetail: pick.kind === 'own' ? pick.detail : '',
          painPoints,
          assessment: { answers: life, directionId: pick.kind === 'path' ? pick.path.id : null },
          portrait: reading.portrait.text,
        }),
      })
      if (response.status === 429) throw new Error('今天的使用次数已经用完了，明天再来吧。')
      if (!response.ok) throw new Error('信没写出来，再试一次。')
      const result = await response.json()
      if (result.crisis) {
        setCrisisResources(result.data.resources)
        return
      }
      setLetter(result.data.letter ?? '')
      // 想做的事进本机的想做清单（原型阶段不建表，SPEC 补充 v1.26）
      if (wants.length > 0) {
        const stamp = new Date().toISOString()
        updatePrototype(prev => ({
          wants: [
            ...prev.wants,
            ...wants.filter(title => !prev.wants.some(item => item.title === title)).map((title, index) => ({ id: `w${Date.now().toString(36)}${index}`, title, createdAt: stamp, scheduledCount: 0 })),
          ],
        }))
      }
      setStep('letter')
    } catch (err) {
      setError(err instanceof Error ? err.message : '信没写出来，再试一次。')
    } finally {
      setSubmitting(false)
    }
  }

  if (crisisResources) {
    return (
      <CrisisNotice
        resources={crisisResources}
        backLabel="返回"
        onBack={() => {
          setCrisisResources(null)
          if (hasCrisisSignal(envy)) setEnvy('')
          setPerson(prev => ({
            grade: hasCrisisSignal(prev.grade) ? '' : prev.grade,
            major: hasCrisisSignal(prev.major) ? '' : prev.major,
            status: hasCrisisSignal(prev.status) ? '' : prev.status,
          }))
          invalidate()
        }}
      />
    )
  }

  if (!step) return <div className="min-h-screen" />

  // 序章（SPEC 补充 v1.30）：开场动画，最后一镜【去见 TA】进入建档；跳过也进入建档
  if (step === 'intro') return <ChapterIntro id="prologue" onDone={meet} />

  const typing = <GuideTyping sprite={sprite} light={light} />

  const controls = (talk: Talk) => {
    const index = lifeIndex(talk)
    if (index >= 0) return <LifeAnswer key={talk} question={LIFE_QUESTIONS[index]} value={life[index]} onAnswer={value => answerLife(index, value)} />
    switch (talk) {
      case 'envy':
        return <EnvyAnswer value={envy} onAnswer={answerEnvy} />
      case 'grade':
        return <QuickReplies label="你现在的阶段" options={GRADES} value={person.grade} onAnswer={value => answerPerson('grade', value)} otherPlaceholder="比如：大五、交换生、刚毕业" />
      case 'major':
        return <QuickReplies label="你学的类别" options={MAJORS} value={person.major} onAnswer={value => answerPerson('major', value)} otherPlaceholder="比如：心理学、建筑" />
      case 'status':
        return <QuickReplies label="你现在的状态" options={WORK_STATUS} value={person.status} onAnswer={value => answerPerson('status', value)} otherPlaceholder="比如：间隔年、在备考" />
      case 'paths':
        if (readingFailed) {
          return (
            <div className="card p-5 space-y-3 text-center">
              <p className="text-gray-700">没拼出来，你的回答都还在。</p>
              <button type="button" onClick={() => setReadingFailed(false)} className="btn-primary !py-2">再试一次</button>
            </div>
          )
        }
        if (!reading) return <GuideTyping sprite={sprite} light={light} note="我在拼你想过的日子…" />
        return (
          <LifeResult
            reading={reading}
            onPick={path => choose({ kind: 'path', path })}
            onOwnPath={(goal, detail) => choose({ kind: 'own', goal, detail })}
            onRedo={() => setStep(LIFE_STEPS[0])}
            simple
          />
        )
      case 'pain':
        return (
          <div className="space-y-3">
            <div role="group" aria-label="现在最头疼的事" className="flex flex-wrap gap-2">
              {PAIN_POINTS.map(point => {
                const picked = painPoints.includes(point)
                const full = !picked && painPoints.length >= MAX_PAIN_POINTS
                return (
                  <button key={point} type="button" aria-pressed={picked} disabled={submitting || full} onClick={() => togglePain(point)} className={`${replyChip(picked)} disabled:opacity-40`}>
                    {point}
                  </button>
                )
              })}
            </div>
            <button type="button" onClick={() => setStep('want')} disabled={painPoints.length === 0} className="btn-primary w-full">
              就这些
            </button>
          </div>
        )
      case 'want':
        return (
          <div className="space-y-3">
            <div role="group" aria-label="想做、但一直没去做的事" className="flex flex-wrap gap-2">
              {[...WANT_OPTIONS, ...wants.filter(want => !WANT_OPTIONS.includes(want))].map(want => {
                const picked = wants.includes(want)
                const full = !picked && wants.length >= MAX_WANTS
                return (
                  <button key={want} type="button" aria-pressed={picked} disabled={submitting || full} onClick={() => toggleWant(want)} className={`${replyChip(picked)} disabled:opacity-40`}>
                    {want}
                  </button>
                )
              })}
            </div>
            <form
              className="flex gap-2"
              onSubmit={event => {
                event.preventDefault()
                addOwnWant()
              }}
            >
              <input value={wantDraft} maxLength={MAX_WANT_LENGTH} disabled={submitting || wants.length >= MAX_WANTS} onChange={event => setWantDraft(event.target.value)} placeholder="其他，我自己说" className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-white/80 bg-white/70 text-sm" />
              <button type="submit" disabled={submitting || !wantDraft.trim()} className="btn-ghost !py-2 text-sm disabled:opacity-50">加上</button>
            </form>
            {error && <p role="alert" className="text-sm text-amber-800 bg-amber-50 rounded-xl p-3">{error}</p>}
            {submitting ? (
              <GuideTyping sprite={sprite} light={light} note="我在给你写信…" />
            ) : (
              <button type="button" onClick={submit} className="btn-primary w-full">
                {wants.length > 0 ? '就这些，给我写封信吧' : '先跳过，给我写封信吧'}
              </button>
            )}
          </div>
        )
      default:
        return null
    }
  }

  const history = isTalk(step) ? TALK.slice(0, TALK.indexOf(step)) : []

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-xl mx-auto">
        <Chapters step={step} />

        {step === 'reveal' && (
          <div className="space-y-6">
            <div className="relative flex flex-col items-center pt-4">
              <FutureOrb size="lg" className="story-in" />
            </div>
            <Delayed typing={typing}>
              <GuideSays sprite={sprite} light={light}>
                <p>嗨，是我，未来的你。</p>
                <p>我还没有样子，得先看看现在的你。</p>
                <p>我不急着问你想做什么工作。先聊聊你想过什么样的日子，再看看有哪几条路能走过去。</p>
              </GuideSays>
              <Answer>
                <button type="button" onClick={() => setStep(LIFE_STEPS[0])} className="btn-primary w-full">好，你问吧</button>
                <button type="button" onClick={fillSample} className="btn-ghost w-full !py-2 text-sm mt-2">赶时间？先用一组示例回答</button>
              </Answer>
            </Delayed>
          </div>
        )}

        {isTalk(step) && (
          <div className="space-y-4">
            {history.map(talk => (
              <Fragment key={talk}>
                <GuideSays sprite={sprite} light={light} hideFace>
                  {guideLines(talk, person, pick).map(line => <p key={line}>{line}</p>)}
                </GuideSays>
                <MyReply onEdit={submitting ? undefined : () => setStep(talk)}>{replyText(talk, person, life, envy, pick, painPoints, wants)}</MyReply>
              </Fragment>
            ))}
            <Delayed key={step} typing={typing}>
              <GuideSays sprite={sprite} light={light}>
                {guideLines(step, person, pick).map(line => <p key={line}>{line}</p>)}
              </GuideSays>
              <Answer>{controls(step)}</Answer>
            </Delayed>
            {resumed && !submitting && (
              <div className="glass rounded-2xl mt-6 px-4 py-3 text-center space-y-1">
                <p className="text-xs text-gray-600">上次没聊完，接着来。</p>
                <StartOver label="想从序章重新开始" />
              </div>
            )}
          </div>
        )}

        {step === 'letter' && (
          <div className="space-y-4">
            <GuideSays sprite={sprite} light={light}>
              <p>想说的话，我写在信里了。</p>
            </GuideSays>
            <div className="card-solid p-6 sm:p-8 space-y-4 story-in">
              <p className="text-sm text-gray-500">写给现在的你：</p>
              <div className="text-gray-700 leading-loose space-y-3">
                {letter.split('\n').filter(Boolean).map((paragraph, index) => (
                  <p key={index} className="story-in" style={{ animationDelay: `${0.3 + index * 0.4}s` }}>
                    {paragraph}
                  </p>
                ))}
              </div>
              <p className="text-right text-sm text-indigo-700">—— 未来的你</p>
              {isAiLetter(letter) && <p className="text-xs text-gray-400">这封信由 AI 根据你的回答写成</p>}
            </div>
            {storyMode ? (
              <>
                <button type="button" onClick={() => navigate('/story')} className="btn-primary w-full">接着看故事</button>
                <button type="button" onClick={() => navigate('/chat')} className="w-full text-sm text-indigo-700 underline">不看了，开始这一周</button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => navigate('/chat')} className="btn-primary w-full">开始这一周</button>
                <button type="button" onClick={() => navigate('/story')} className="w-full text-sm text-indigo-700 underline">先快进看完整个故事（约 5 分钟）</button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default Onboarding
