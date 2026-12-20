import { CSSProperties, useEffect, useRef, useState } from 'react'
import FutureOrb from '../components/FutureOrb'
import { EYES, FALLBACK_KID, FIGURE_CANVAS, KEEPSAKE_ANCHOR, KID_CANVAS, POSE_IMAGES, STAGE_IMAGES, outfitImage } from '../assets/manifest'
import type { Sprite } from '../pet/sprite'
import KeepsakeIcon from './KeepsakeIcon'
import { useFirstImage } from './useImage'

export type Stage = 'prologue' | 'act1' | 'act2' | 'act3' | 'after'
export type StageMood = 'happy' | 'focus' | 'tired'
// 点一下电子宠物时的反应（v1.29）：眨眼、换个动作、跳一下、扭一扭
export type ReactionKind = 'blink' | 'wave' | 'walk' | 'lie' | 'side' | 'hop' | 'wiggle'
export interface Reaction {
  kind: ReactionKind
  // 每点一次换一个 key，同一种反应也能再来一次
  key: number
}

interface StageAvatarProps {
  stage: Stage
  mood: StageMood
  // 第三幕之前，状态只表现为光的亮度（0～1）
  brightness: number
  // 光的颜色（按生活画像）
  light: string
  // 形象上显示的随身物（第三幕起）
  keepsakeId?: string | null
  // 身上的服装（之后）
  outfitId?: string | null
  reaction?: Reaction | null
  // 平时摆的动作（衣柜里选的，v1.35）；点一下的反应会临时盖过它
  restPose?: keyof typeof POSE_IMAGES | null
  // 阶段图都不在时退回的形象：预设 kid，或以前生成的形象
  fallback: Sprite | null
  height: number
  alt: string
  // 变了就闪一下（第一幕：记下一个“是我选的”日子时，TA 的光闪一下，v1.25 §1.2）
  flashKey?: number
  className?: string
}

const REACTION_MS: Record<ReactionKind, number> = { blink: 900, wave: 1800, walk: 1800, lie: 2200, side: 1600, hop: 900, wiggle: 900 }

function useFlash(key: number | undefined) {
  const first = useRef(key)
  const [flashing, setFlashing] = useState(false)
  useEffect(() => {
    if (key === undefined || key === first.current) return
    first.current = key
    setFlashing(true)
    const timer = window.setTimeout(() => setFlashing(false), 1300)
    return () => window.clearTimeout(timer)
  }, [key])
  return flashing
}

// 反应只持续一小会儿，然后回到平时的样子
function useReaction(reaction: Reaction | null | undefined) {
  const [active, setActive] = useState<ReactionKind | null>(null)
  useEffect(() => {
    if (!reaction) return
    setActive(reaction.kind)
    const timer = window.setTimeout(() => setActive(null), REACTION_MS[reaction.kind])
    return () => window.clearTimeout(timer)
  }, [reaction?.key, reaction?.kind])
  return active
}

// 每个阶段先试哪几张图（v1.29）
function sourcesOf(stage: Stage, mood: StageMood, outfitId: string | null | undefined, pose: string | null): string[] {
  switch (stage) {
    case 'prologue':
    case 'act1':
      return []
    case 'act2':
      return [STAGE_IMAGES.base]
    case 'act3':
      return [...(pose ? [pose] : []), STAGE_IMAGES.base]
    default:
      return [...(outfitId ? [outfitImage(outfitId)] : pose ? [pose] : []), STAGE_IMAGES[mood], STAGE_IMAGES.base]
  }
}

// 眼皮：盖住眼睛（边缘渐隐，和脸融在一起），中间一道弯弯的睫毛线；眨眼时从上往下合上再睁开
function Eyelids({ eyes }: { eyes: (typeof EYES)[keyof typeof EYES] }) {
  const id = `lid-${eyes.skin.slice(1)}`
  return (
    <svg viewBox={`0 0 ${FIGURE_CANVAS.width} ${FIGURE_CANVAS.height}`} className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
      <defs>
        <radialGradient id={id}>
          <stop offset="0%" stopColor={eyes.skin} />
          <stop offset="72%" stopColor={eyes.skin} />
          <stop offset="100%" stopColor={eyes.skin} stopOpacity="0" />
        </radialGradient>
      </defs>
      {[eyes.left, eyes.right].map(([x, y]) => (
        <g key={x} className="eyelid" style={{ transformOrigin: `${x}px ${y - eyes.ry}px` }}>
          <ellipse cx={x} cy={y} rx={eyes.rx} ry={eyes.ry} fill={`url(#${id})`} />
          <path d={`M${x - eyes.rx * 0.7} ${y + 1} Q${x} ${y + eyes.ry * 0.55} ${x + eyes.rx * 0.7} ${y + 1}`} fill="none" stroke="#4a2e28" strokeWidth={2} strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

// 形象阶段（SPEC 补充 v1.29）：序章、第一幕一团光 → 第二幕模糊的雏形 → 第三幕看清了脸 → 之后换服装、表情跟着最近几天变。
// 图片按 assets/manifest.ts 的清单加载；不在时退回 kid，再没有就是光球。点一下会有反应（眨眼、换动作）。
function StageAvatar({ stage, mood, brightness, light, keepsakeId, outfitId, reaction, restPose, fallback, height, alt, flashKey, className = '' }: StageAvatarProps) {
  const active = useReaction(reaction)
  const pose = active && active in POSE_IMAGES ? POSE_IMAGES[active as keyof typeof POSE_IMAGES] : restPose ? POSE_IMAGES[restPose] : null
  const found = useFirstImage(sourcesOf(stage, mood, outfitId, pose))
  const flashing = useFlash(flashKey)
  const early = stage === 'prologue' || stage === 'act1' || stage === 'act2'
  const glowOpacity = early ? 0.25 + 0.6 * brightness : 0.45
  const motion = active === 'hop' ? 'pet-hop' : active === 'wiggle' ? 'pet-wiggle' : ''

  if (stage === 'prologue' || stage === 'act1' || (found === null && !fallback)) {
    // 一团光：放在和形象一样高的框里，底部对齐，换阶段时不跳；记下“是我选的”日子时闪一下，点一下跳快一点
    return (
      <div role="img" aria-label={alt} className={`relative inline-flex items-center justify-center ${motion} ${className}`} style={{ height, width: height * 0.6 }}>
        <FutureOrb size="md" color={light} brightness={brightness} busy={Boolean(active)} style={{ width: height * 0.5, height: height * 0.5 }} />
        {flashing && <span aria-hidden="true" className="absolute inset-0 rounded-full stage-flash" style={{ background: `radial-gradient(circle, #ffffff 0%, ${light} 35%, ${light}00 70%)` }} />}
      </div>
    )
  }

  const kid = !found && fallback?.src === FALLBACK_KID
  const ratio = found ? found.info.width / found.info.height : kid ? KID_CANVAS.width / KID_CANVAS.height : null
  const box: CSSProperties = ratio ? { height, width: height * ratio } : { height }
  const src = found?.src ?? fallback?.src
  // 第二幕：只有个雏形——把图当成蒙版填上光的颜色，再整体糊开，边缘不明显、看不清脸
  const shape = stage === 'act2' && Boolean(ratio)
  const showKeepsake = Boolean(keepsakeId) && stage !== 'act2' && !pose
  // 眨眼：只有正面站着的图（默认形象、服装）知道眼睛在哪
  const eyes = active === 'blink' && found ? (found.src === STAGE_IMAGES.base || found.src === STAGE_IMAGES.focus ? EYES.base : outfitId && found.src === outfitImage(outfitId) ? EYES.outfit : null) : null

  return (
    <div className={`relative inline-block ${motion} ${className}`} style={box}>
      {/* 身后的光：第三幕前跟着最近几天变亮变暗 */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 top-[45%] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-700"
        style={{ width: height * 0.75, height: height * 0.75, background: `radial-gradient(circle, ${light} 0%, ${light}00 70%)`, opacity: glowOpacity }}
      />
      {found !== undefined && src && shape && (
        // 模糊要放在外层：CSS 先做 filter 再做蒙版，放在同一层边缘还是清楚的
        <div role="img" aria-label={alt} className="relative w-full h-full" style={{ filter: `blur(${Math.max(4, height / 22)}px) saturate(1.4)`, opacity: 0.75 + 0.25 * brightness }}>
          <div
            className="w-full h-full"
            style={{
              WebkitMaskImage: `url(${src})`,
              maskImage: `url(${src})`,
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              background: `radial-gradient(ellipse at 50% 35%, #fffdf6 0%, ${light} 45%, ${light} 100%)`,
            }}
          />
        </div>
      )}
      {found !== undefined && src && !shape && (
        <img
          src={src}
          alt={alt}
          draggable={false}
          className={`relative ${ratio ? 'w-full h-full' : 'h-full w-auto'} object-contain ${!found && fallback && !fallback.cut ? 'rounded-2xl bg-white p-1' : ''}`}
        />
      )}
      {eyes && <Eyelids key={reaction?.key} eyes={eyes} />}
      {showKeepsake && keepsakeId && (
        <span
          className="absolute flex items-center justify-center rounded-full bg-white/70 text-indigo-700 shadow-soft border border-white/80 p-[6%]"
          style={{ left: `${(KEEPSAKE_ANCHOR.x - KEEPSAKE_ANCHOR.size / 2) * 100}%`, top: `${KEEPSAKE_ANCHOR.y * 100}%`, width: `${KEEPSAKE_ANCHOR.size * 100}%`, aspectRatio: '1' }}
        >
          <KeepsakeIcon id={keepsakeId} className="w-full h-full" />
        </span>
      )}
      {flashing && <span aria-hidden="true" className="absolute inset-0 rounded-full stage-flash" style={{ background: `radial-gradient(circle, #ffffff 0%, ${light} 35%, ${light}00 70%)` }} />}
    </div>
  )
}

export default StageAvatar
