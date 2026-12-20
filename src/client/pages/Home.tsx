import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import FutureOrb from '../components/FutureOrb'
import Scene from '../components/Scene'
import ChapterIntro from '../story/ChapterIntro'
import { apiUrl } from '../utils/api'
import { enterDemo, isDemo } from '../story/demoAccount'
import { isOwner } from '../prototype/owner'

// 首页 = 沉浸式开场（SPEC 补充 v1.35）：一进来先用一屏讲清楚“这是一个什么故事”（给评委看），
// 点【开始这个故事】→ 序章动画 → 建档（大J一个个问，不选照片）→ 对话主界面。
// 建过档的人直接进对话；带 ?replay=1（设置页“重看开场”）时照样从这里开始，看完回到对话。

const ACTS = [
  { n: '一', name: '出发', note: 'TA 像教练，帮你拆任务、排时间、把难的事开个头。' },
  { n: '二', name: '动摇', note: 'TA 开始问你：这是你想做的，还是我让你做的？' },
  { n: '三', name: '到达', note: 'TA 想起了那几年，第一次露出完整的样子。' },
]

// 每一行依次淡入（秒）
// v1.46：整体快一倍，按钮 3 秒内出来（评委路线）
const at = (seconds: number) => ({ animationDelay: `${seconds / 2}s` })

function Home() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const replay = params.get('replay') === '1'
  const [phase, setPhase] = useState<'check' | 'premise' | 'prologue'>(() => (replay ? 'premise' : 'check'))
  const [returning, setReturning] = useState(false)

  // 建过档：不带 replay 直接进对话；带 replay 看完开场也回到对话
  useEffect(() => {
    let active = true
    let userId: string | null = null
    try {
      userId = localStorage.getItem('userId')
    } catch {
      // 读不到就当新用户
    }
    // 正在看演示账号：回到演示里的对话（退出演示在对话页顶部）
    if (isDemo() && !replay) {
      navigate('/chat', { replace: true })
      return
    }
    if (!userId) {
      setPhase('premise')
      return
    }
    fetch(apiUrl(`/profile/${userId}`))
      .then(response => {
        if (!active) return
        if (response.ok && !replay) return navigate('/chat', { replace: true })
        setReturning(response.ok)
        setPhase(current => (current === 'check' ? 'premise' : current))
      })
      .catch(() => active && setPhase(current => (current === 'check' ? 'premise' : current)))
    return () => {
      active = false
    }
  }, [navigate, replay])

  const begin = () => (returning ? setPhase('prologue') : navigate('/onboarding'))

  if (phase === 'check') return <div className="min-h-screen bg-[#0b0a10]" />
  if (phase === 'prologue') return <ChapterIntro id="prologue" onDone={() => navigate('/chat')} />

  return (
    <div className="relative min-h-[100dvh] overflow-x-clip bg-[#0b0a10] text-white">
      <Scene name="sakura" className="fixed inset-0 intro-scene-in" veil="linear-gradient(180deg, rgba(12,10,28,0.78) 0%, rgba(24,18,48,0.62) 55%, rgba(12,10,28,0.82) 100%)" />

      <button
        type="button"
        onClick={begin}
        className="fixed right-4 z-10 text-sm rounded-full px-3 py-1 backdrop-blur text-white/80 bg-white/10 hover:bg-white/20"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
      >
        跳过
      </button>

      {/* 手机上（v1.48）：三幕只留名字、上下留白收小，两个按钮要在第一屏里 */}
      <main className="relative z-[1] min-h-[100dvh] flex flex-col items-center justify-center px-4 py-10 sm:py-16 text-center">
        <div className="w-full max-w-3xl flex flex-col items-center gap-5 sm:gap-6">
          <div className="story-in" style={at(0.2)}>
            <FutureOrb size="md" style={{ width: 72, height: 72 }} />
          </div>
          <p className="story-in text-xs tracking-[0.3em] text-white/60" style={at(0.6)}>一个关于未来的你的故事</p>
          <h1 className="story-in font-story text-4xl sm:text-5xl font-bold tracking-widest" style={at(1)}>五年后的我</h1>

          <div className="space-y-3 font-story text-lg sm:text-xl leading-relaxed text-white/90 max-w-xl">
            <p className="story-in" style={at(1.8)}>很多年后，TA 翻到一本写满计划的旧日程本，却一天也想不起来。</p>
            <p className="story-in" style={at(2.8)}>于是 TA 带着一张“应该做的事”的清单，回到了你的大学，想陪你把日子过好。</p>
            <p className="story-in text-white" style={at(3.8)}>这一次，哪些日子会被记住？</p>
          </div>

          {/* 三幕 */}
          <ol className="story-in w-full grid grid-cols-3 divide-x divide-white/15 sm:pt-2" style={at(3.2)}>
            {ACTS.map(act => (
              <li key={act.n} className="px-2 sm:px-4 space-y-1">
                <p className="text-sm text-white/60">第{act.n}幕</p>
                <p className="font-story text-lg sm:text-xl font-bold">{act.name}</p>
                <p className="hidden sm:block text-sm text-white/75 leading-relaxed">{act.note}</p>
              </li>
            ))}
          </ol>

          <p className="story-in text-sm text-white/75 leading-relaxed max-w-xl" style={at(3.6)}>
            在这里，你把群消息丢给 TA，TA 拆成任务、排进课表的空档、把第一步做好；每天晚上 TA 只问一句：今天是你自己选的吗？
          </p>

          {/* 按钮 2 秒开始出现、2.7 秒完全显示（v1.53：线上实测原来要 5 秒） */}
          <div className="story-in w-full max-w-xs space-y-3 pt-2" style={at(4)}>
            <button type="button" onClick={begin} className="btn-primary w-full">开始这个故事</button>
            {/* 演示账号（F10，v1.46）：直接看一个已经走完三幕的大J，日子是模拟的，不动你自己的进度 */}
            {!returning && (
              <button type="button" onClick={() => enterDemo(isOwner() ? 'dj' : 'generic')} className="btn-ghost w-full !text-white !bg-none !bg-white/15 !border-white/30 hover:!bg-white/25">
                看看用了一个月的我（演示）
              </button>
            )}
            <p className="text-xs text-white/55">
              {returning ? '重看序章，看完回到对话' : '不用注册 · 不用照片 · 大约 3 分钟'}
              {!returning && (
                <>
                  <span className="mx-1.5">·</span>
                  <Link to="/onboarding?story=1" className="underline hover:text-white">8 分钟看完三幕</Link>
                </>
              )}
            </p>
          </div>
        </div>
      </main>
      <p className="relative z-[1] pb-4 text-center text-[11px] text-white/35">2026 Qoder 高校创造力大赛 · StudyHack</p>
    </div>
  )
}

export default Home
