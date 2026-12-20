import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import FutureOrb from '../components/FutureOrb'
import PetalShower from '../components/PetalShower'
import { INTROS, IntroData, IntroFigure, IntroId, IntroScene, IntroShot, TITLE_CARDS, fillText } from './intros'
import IntroReceipt from './IntroReceipt'
import KeepsakeIcon from './KeepsakeIcon'
import StageAvatar from './StageAvatar'

interface ChapterIntroProps {
  id: IntroId
  // 标题卡上的字；不给时用 TITLE_CARDS 里的
  title?: string
  data?: IntroData
  onDone: () => void
}

// 场景图不在时，背后的渐变色先顶上（不出破图）
const SCENE_BG: Record<IntroScene, string> = {
  black: '#0b0a10',
  desk: "url('/scenes/desk.jpg') center / cover no-repeat, linear-gradient(160deg, #f6e7da, #e8d2c4)",
  sakura: "url('/scenes/sakura.jpg') center / cover no-repeat, linear-gradient(180deg, #cfe3f5, #f6d7e4)",
  bridge: "url('/scenes/bridge.jpg') center / cover no-repeat, linear-gradient(180deg, #d9e6f6, #f3d3e0)",
}
const SCENE_SRC = ['desk', 'sakura', 'bridge'].map(name => `/scenes/${name}.jpg`)
const AI_SCENES = new Set<IntroScene>(['desk', 'bridge'])

const DEFAULT_LIGHT = '#f6c58f'

function Figure({ kind, data, height, durationMs }: { kind: IntroFigure; data: IntroData; height: number; durationMs: number }) {
  const light = data.light ?? DEFAULT_LIGHT
  const timing = { animationDuration: `${durationMs}ms` } as CSSProperties
  const avatar = (stage: 'act2' | 'act3' | 'after', extra?: Partial<Parameters<typeof StageAvatar>[0]>) => (
    <StageAvatar stage={stage} mood="happy" brightness={1} light={light} fallback={null} height={height} alt="未来的你" outfitId={stage === 'after' ? data.outfitId : null} {...extra} />
  )
  switch (kind) {
    case 'orb':
    case 'orb-dim':
    case 'orb-pass':
    case 'orb-bright':
      return (
        <div className={`intro-${kind}`} style={timing}>
          <FutureOrb size="md" color={light} brightness={kind === 'orb-dim' ? 0.2 : 1} style={{ width: height * 0.42, height: height * 0.42 }} />
        </div>
      )
    case 'shape':
      return avatar('act2')
    case 'reveal':
      // 模糊的雏形慢慢变清楚：两层叠在一起，上面一层从模糊到清楚
      return (
        <div className="relative" style={{ height }}>
          <div className="intro-reveal-out" style={timing}>{avatar('act2')}</div>
          <div className="intro-reveal-in absolute inset-0 flex justify-center" style={timing}>{avatar('act3')}</div>
        </div>
      )
    case 'clear':
      return avatar('act3')
    case 'walk':
      return (
        <div className="intro-walk" style={timing}>
          {avatar('after', { reaction: data.outfitId ? null : { kind: 'walk', key: 1 } })}
        </div>
      )
  }
}

// 章节开场动画（SPEC 补充 v1.25 §1.0、v1.30）：按 intros.ts 的分镜一镜一镜地播。
// 右上角“跳过”；点屏幕、回车、空格进入下一镜；播完自动进入；最后一镜有按钮时停住等点。
// “减少动态效果”时每一镜是静态画面 + 文字（index.css 里关掉了动画），功能不变。
function ChapterIntro({ id, title, data = {}, onDone }: ChapterIntroProps) {
  const shots = INTROS[id]
  const [index, setIndex] = useState(0)
  const [height, setHeight] = useState(() => Math.min(340, Math.round(window.innerHeight * 0.38)))
  const done = useRef(onDone)
  done.current = onDone
  const current = useRef(0)
  current.current = index
  const shot: IntroShot | undefined = shots[index]

  const next = useCallback(() => {
    const at = current.current
    if (at < shots.length - 1) return setIndex(at + 1)
    // 最后一镜有按钮：只能点按钮进入
    if (!shots[at]?.button) done.current()
  }, [shots])

  // 没有分镜的（以前的数据）直接结束
  useEffect(() => {
    if (shots.length === 0) done.current()
  }, [shots.length])

  useEffect(() => {
    if (!shot || shot.durationMs === null) return
    const timer = window.setTimeout(next, shot.durationMs)
    return () => window.clearTimeout(timer)
  }, [index, shot, next])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') done.current()
      else if ((event.key === 'Enter' || event.key === ' ') && !(event.target as HTMLElement | null)?.closest('button')) {
        event.preventDefault()
        next()
      }
    }
    const onResize = () => setHeight(Math.min(340, Math.round(window.innerHeight * 0.38)))
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
    }
  }, [next])

  if (!shot) return null
  const heading = (title ?? TITLE_CARDS[id]).replace('{n}', '')
  const text = shot.text ? fillText(shot.text, data) : ''
  const dark = shot.scene === 'black' || shot.night
  const duration = shot.durationMs ?? 3000

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={heading} onClick={next} className="fixed inset-0 z-[60] overflow-clip cursor-pointer select-none bg-[#0b0a10]">
      {/* 背景：换镜时只有场景变了才淡入，同一个场景接着推近 */}
      <div key={shot.scene + (shot.night ? '-night' : '')} className="absolute inset-0 intro-scene-in">
        <div className={`absolute inset-[-4%] ${shot.pan ? 'intro-pan' : ''}`} style={{ background: SCENE_BG[shot.scene], filter: shot.night ? 'brightness(0.5) saturate(0.75)' : undefined, animationDuration: `${duration + 1500}ms` }} />
        {shot.night && <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(20,24,70,0.55), rgba(40,30,80,0.35))' }} />}
        {!dark && <div className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: 'linear-gradient(to bottom, rgba(255,250,253,0), rgba(255,247,251,0.55))' }} />}
      </div>

      {/* desk、bridge 两张场景图是用 AI 生成的（scripts/make-scene.mjs），出现时在角落标一下（v1.48） */}
      {AI_SCENES.has(shot.scene) && (
        // 左上角（v1.55）：左下角是音乐开关，右下角线上有平台的“Made with Qoder”标签
        <p className="absolute left-3 z-10 text-[11px] text-gray-700/80 bg-white/50 rounded-full px-2 py-0.5" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}>场景图由 AI 生成</p>
      )}

      {/* 预先加载这一段要用的场景图 */}
      <div className="hidden" aria-hidden="true">{SCENE_SRC.map(src => <img key={src} src={src} alt="" />)}</div>

      <button
        type="button"
        onClick={event => {
          event.stopPropagation()
          done.current()
        }}
        className={`absolute right-4 z-10 text-sm font-medium rounded-full px-4 py-1.5 backdrop-blur border ${dark ? 'text-white bg-white/20 border-white/40 hover:bg-white/30' : 'text-gray-800 bg-white/80 border-white hover:bg-white'}`}
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 1rem)' }}
      >
        跳过动画 ›
      </button>

      {shot.title ? (
        <div key={`title-${index}`} className="absolute inset-0 flex items-center justify-center">
          <p className={`intro-title font-story text-3xl sm:text-4xl tracking-widest px-8 py-4 rounded-3xl backdrop-blur-md ${dark ? 'text-white bg-white/10' : 'text-gray-800 bg-white/55'}`}>{heading}</p>
        </div>
      ) : (
        <div key={`shot-${index}`} className="absolute inset-0 flex flex-col items-center justify-end gap-6 px-4 pb-[max(2rem,env(safe-area-inset-bottom,0px))] pt-16">
          <div className="flex-1 w-full flex items-center justify-center gap-6 flex-wrap min-h-0">
            {shot.figure && (
              <div className="relative flex items-end justify-center" style={{ minHeight: height }}>
                <Figure kind={shot.figure} data={data} height={height} durationMs={duration} />
                {shot.keepsake && data.keepsakeId && (
                  <span className="intro-keepsake absolute flex items-center justify-center rounded-full bg-white/80 text-indigo-700 shadow-soft p-2" style={{ width: height * 0.2, height: height * 0.2, left: '62%', top: '52%' }}>
                    <KeepsakeIcon id={data.keepsakeId} className="w-full h-full" />
                  </span>
                )}
              </div>
            )}
            {shot.receipt && (
              <IntroReceipt mode={shot.receipt} durationMs={duration} chosenLines={data.chosenLines ?? []} struck={data.struck} highlight={shot.receipt === 'fade' ? text : undefined} />
            )}
          </div>

          {text && shot.receipt !== 'fade' && (
            <p aria-live="polite" className={`story-in font-story text-lg sm:text-xl text-center leading-relaxed max-w-md rounded-3xl px-6 py-4 ${dark ? 'text-white' : 'text-gray-800 bg-white/65 backdrop-blur-xl border border-white/80 shadow-float'}`}>
              {text}
            </p>
          )}

          {shot.button && (
            <div className="w-full max-w-md space-y-2 story-in">
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation()
                  done.current()
                }}
                className="btn-primary w-full"
              >
                {shot.button}
              </button>
              {shot.note && <p className="text-xs text-center text-gray-600">{shot.note}</p>}
            </div>
          )}

          {/* 进度：第几镜 */}
          <div className="flex gap-1.5" aria-hidden="true">
            {shots.map((_, i) => <span key={i} className={`h-1 rounded-full transition-all ${i === index ? 'w-5' : 'w-1.5'} ${dark ? (i <= index ? 'bg-white/80' : 'bg-white/25') : i <= index ? 'bg-gray-700/70' : 'bg-gray-700/20'}`} />)}
          </div>
        </div>
      )}

      {shot.petals && <PetalShower seed={index + 7} className="z-[61]" />}
    </div>,
    document.body,
  )
}

export default ChapterIntro
