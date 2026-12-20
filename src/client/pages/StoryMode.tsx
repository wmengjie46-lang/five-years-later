import { ReactNode, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { STATUS_LABELS, dayReply } from '../../../functions/days.mjs'
import { CRISIS_RESOURCES } from '../../../functions/safety.mjs'
import CrisisNotice from '../components/CrisisNotice'
import DayCheckIn from '../components/DayCheckIn'
import { isLoneEmoji } from '../prototype/emoji'
import { isOwner } from '../prototype/owner'
import { TODAY } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import type { DayEntry } from '../prototype/types'
import { useProfile } from '../prototype/useProfile'
import ChapterIntro from '../story/ChapterIntro'
import { demoRestart } from '../story/demo'
import { eventOptions } from '../story/events'
import type { IntroId } from '../story/intros'
import LetterModal from '../story/LetterModal'
import StageAvatar from '../story/StageAvatar'
import { introData, storyInfo } from '../story/story'
import { STORY_STEPS, advanceTo, answerInStory, storyEventLines, walkOn } from '../story/storyMode'

const FLIP_MS = 1500

// 背景：第一幕白天的河边，第二幕夜里，第三幕起小桥
function sceneOf(chapter: number) {
  if (chapter >= 3) return { background: "url('/scenes/bridge.jpg') center / cover no-repeat, linear-gradient(180deg, #d9e6f6, #f3d3e0)" }
  return { background: "url('/scenes/sakura.jpg') center / cover no-repeat, linear-gradient(180deg, #cfe3f5, #f6d7e4)", night: chapter === 2 }
}

// TA 说的话：一句一句出来；只有一个 emoji 的大字显示（代替一句描写）
function Lines({ lines, from = 0 }: { lines: string[]; from?: number }) {
  return (
    <div className="space-y-1.5" aria-live="polite">
      {lines.map((line, index) =>
        isLoneEmoji(line) ? (
          <p key={`${index}-${line}`} className="story-in text-4xl emoji-font" style={{ animationDelay: `${(from + index) * 0.45}s` }}>{line}</p>
        ) : (
          <p key={`${index}-${line}`} className="story-in font-story text-lg text-gray-800 leading-relaxed" style={{ animationDelay: `${(from + index) * 0.45}s` }}>{line}</p>
        ),
      )}
    </div>
  )
}

// 故事模式（SPEC 补充 v1.30，剧本 doc/STORY.md §7）：大约 5 分钟把三幕走完，用你真实的输入推动，走完留在“之后”。
// 建档之后从信下面的按钮、首页“先看故事”或“我”页进来。
function StoryMode() {
  const navigate = useNavigate()
  const { profile, status } = useProfile()
  const { state, update } = usePrototype()
  const [owner] = useState(isOwner)
  const voice = owner ? 'dj' : 'generic'
  const [index, setIndex] = useState(0)
  const [flipping, setFlipping] = useState(true)
  const [reply, setReply] = useState<string[] | null>(null)
  const [intro, setIntro] = useState<IntroId | null>(null)
  const [crisis, setCrisis] = useState(false)
  // 进来时已经不在第一幕：先问要不要从头走
  const [started] = useState(() => state.story.chapter <= 1)
  const [confirmRestart, setConfirmRestart] = useState(!started)
  const createdAt = profile?.user.createdAt
  const info = useMemo(() => storyInfo(state, createdAt, profile?.user.lifePortrait?.keywords), [state, createdAt, profile])
  const current = STORY_STEPS[index]
  const scene = sceneOf(Math.min(info.chapter, 3))

  useEffect(() => {
    if (status === 'missing') navigate('/onboarding?story=1', { replace: true })
  }, [status, navigate])

  // 每一步先翻一页“第 N 天”
  useEffect(() => {
    if (!current.day) return setFlipping(false)
    setFlipping(true)
    const timer = window.setTimeout(() => setFlipping(false), FLIP_MS)
    return () => window.clearTimeout(timer)
  }, [index, current.day])

  // 进新的一幕：补齐日子、进幕，然后放开场动画
  useEffect(() => {
    if (flipping || confirmRestart) return
    if (current.step === 'act2' || current.step === 'act3') {
      const target = current.step === 'act2' ? 2 : 3
      update(prev => (prev.story.chapter >= target ? {} : advanceTo(prev, target, storyInfo(prev, createdAt).startDay, voice)))
      setIntro(current.step)
    }
    if (current.step === 'after') setIntro('after')
  }, [current.step, flipping, confirmRestart, createdAt, voice, update])

  const next = () => {
    setReply(null)
    setIndex(i => Math.min(i + 1, STORY_STEPS.length - 1))
  }

  if (status !== 'ready') return <div className="fixed inset-0 bg-[#0b0a10]" />

  const exit = (
    <button type="button" onClick={() => navigate('/me')} className="absolute right-4 z-20 text-sm rounded-full px-3 py-1 bg-white/60 hover:bg-white/80 text-gray-700 backdrop-blur" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}>
      先回去
    </button>
  )

  const stage = info.chapter >= 4 ? 'after' : info.chapter === 3 ? 'act3' : info.chapter === 2 ? 'act2' : 'act1'
  const figureHeight = Math.min(300, Math.round(window.innerHeight * 0.34))

  let box: ReactNode = null
  if (confirmRestart) {
    box = (
      <div className="space-y-3">
        <Lines lines={[`你已经走到“${info.title}”了。`, '故事模式要从第一幕重新走一遍：模拟的日子和故事给的东西会清掉，你自己记的日子都还在。']} />
        <div className="flex gap-2 story-in" style={{ animationDelay: '0.9s' }}>
          <button type="button" onClick={() => { update(demoRestart(state)); setConfirmRestart(false) }} className="btn-primary flex-1">从第一幕走</button>
          <button type="button" onClick={() => navigate('/me')} className="btn-ghost flex-1">不了</button>
        </div>
      </div>
    )
  } else if (crisis) {
    box = <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel="回到故事" />
  } else if (current.step === 'day1') {
    const entry: DayEntry | undefined = state.dayLog[TODAY]
    if (reply) box = <div className="space-y-3"><Lines lines={reply} /><Continue onClick={next} delay={reply.length} /></div>
    else if (entry) {
      box = (
        <div className="space-y-3">
          <Lines lines={['第一天晚上。', `今天你已经告诉过我了：${entry.note || STATUS_LABELS[entry.status]}。`, dayReply(entry)]} />
          <Continue onClick={next} delay={3} />
        </div>
      )
    } else {
      box = (
        <div className="space-y-3">
          <Lines lines={['第一天晚上。', '今天是你选的吗？']} />
          <div className="story-in" style={{ animationDelay: '0.9s' }}>
            <DayCheckIn
              onCrisis={() => setCrisis(true)}
              onSubmit={answer => {
                const recorded: DayEntry = { day: TODAY, ...answer, source: 'evening', createdAt: new Date().toISOString() }
                update(prev => ({ dayLog: { ...prev.dayLog, [TODAY]: recorded } }))
                setReply([dayReply(recorded)])
              }}
            />
          </div>
        </div>
      )
    }
  } else if (current.event) {
    const id = current.event
    if (reply) box = <div className="space-y-3"><Lines lines={reply} /><Continue onClick={next} delay={reply.length} /></div>
    else {
      const lines = storyEventLines(state, id)
      box = (
        <div className="space-y-3">
          <Lines lines={lines} />
          <div role="group" aria-label="回答 TA" className="flex flex-wrap gap-2 story-in" style={{ animationDelay: `${lines.length * 0.45 + 0.2}s` }}>
            {eventOptions(id, state).map(option => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  const answer = answerInStory(state, id, option.id)
                  update(answer.patch)
                  setReply(answer.lines)
                }}
                className={`px-4 py-2 rounded-xl text-sm font-medium border bg-white/75 hover:bg-white ${id === 'strike' && option.id !== 'keep' ? 'border-gray-300 text-gray-700 font-mono' : 'border-indigo-300 text-indigo-700'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      )
    }
  } else if (current.step === 'done') {
    box = (
      <div className="space-y-3">
        <Lines lines={['这就是我们的故事。', '接下来的每一天，你自己选。✨']} />
        <div className="flex gap-2 story-in" style={{ animationDelay: '1s' }}>
          <button type="button" onClick={() => navigate('/chat')} className="btn-primary flex-1">回到每天</button>
          <button type="button" onClick={() => navigate('/me')} className="btn-ghost flex-1">看看 TA</button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 overflow-clip bg-[#0b0a10]">
      <div key={scene.night ? 'night' : scene.background} className="absolute inset-0 intro-scene-in">
        <div className="absolute inset-[-4%] intro-pan" style={{ background: scene.background, filter: scene.night ? 'brightness(0.5) saturate(0.75)' : undefined, animationDuration: '40s' }} />
        {scene.night && <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(20,24,70,0.55), rgba(40,30,80,0.35))' }} />}
        <div className="absolute inset-x-0 bottom-0 h-2/3" style={{ background: 'linear-gradient(to bottom, rgba(255,250,253,0), rgba(255,247,251,0.6))' }} />
      </div>
      {exit}

      {/* 进度：第几步 */}
      <div className="absolute left-1/2 -translate-x-1/2 z-10 flex gap-1.5" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1.4rem)' }} aria-label={`故事模式 第 ${index + 1} 步，共 ${STORY_STEPS.length} 步`}>
        {STORY_STEPS.map((_, i) => <span key={i} className={`h-1 rounded-full transition-all ${i === index ? 'w-5 bg-white' : i < index ? 'w-1.5 bg-white/80' : 'w-1.5 bg-white/35'}`} />)}
      </div>

      <div className="absolute inset-0 flex flex-col items-center justify-end gap-4 px-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-16">
        <div className="flex-1 flex items-end justify-center min-h-0">
          <StageAvatar stage={stage} mood={info.mood} brightness={info.brightness} light={info.light} keepsakeId={stage === 'act3' || stage === 'after' ? state.story.shownKeepsake : null} outfitId={state.wallet.wearing.outfit ?? null} fallback={null} height={figureHeight} alt="未来的你" />
        </div>
        {!flipping && box && (
          <div key={`${index}-${reply ? 'reply' : 'ask'}-${confirmRestart}-${crisis}`} className="w-full max-w-lg rounded-3xl px-6 py-5 bg-white/75 backdrop-blur-xl border border-white/80 shadow-float">
            {box}
          </div>
        )}
      </div>

      {/* 翻页：第 N 天 */}
      {flipping && current.day && !confirmRestart && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="story-day-flip rounded-2xl bg-white/90 shadow-float px-10 py-6 text-center">
            <p className="text-xs tracking-[0.3em] text-gray-500">{current.chapter === 1 ? '第一幕' : current.chapter === 2 ? '第二幕' : '第三幕'}</p>
            <p className="font-story text-4xl text-gray-800 mt-1">第 {current.day} 天</p>
          </div>
        </div>
      )}

      {intro && (
        <ChapterIntro
          key={intro}
          id={intro}
          data={introData(state, info.light)}
          onDone={() => {
            setIntro(null)
            next()
          }}
        />
      )}

      {current.step === 'letter' && !flipping && (
        <LetterModal
          dayLog={state.dayLog}
          onWalkOn={() => {
            update(prev => walkOn(prev, voice))
            next()
          }}
          onClose={() => {
            update(prev => walkOn(prev, voice))
            next()
          }}
        />
      )}
    </div>
  )
}

function Continue({ onClick, delay }: { onClick: () => void; delay: number }) {
  return (
    <button type="button" onClick={onClick} className="btn-primary w-full story-in" style={{ animationDelay: `${delay * 0.45 + 0.2}s` }}>
      继续
    </button>
  )
}

export default StoryMode
