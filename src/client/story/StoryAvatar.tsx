import { useMemo } from 'react'
import { chosenCount } from '../../../functions/days.mjs'
import type { Sprite } from '../pet/sprite'
import { usePrototype } from '../prototype/store'
import type { ProfileData } from '../prototype/useProfile'
import { POSE_IMAGES } from '../assets/manifest'
import StageAvatar, { Reaction } from './StageAvatar'
import { storyInfo } from './story'

interface StoryAvatarProps {
  profile: ProfileData | null
  // 现在的形象（kid、以前生成的形象，或大J本人的图）：阶段图不在时退回它
  sprite: Sprite | null
  // 大J本人的账号用她自己的图，不走阶段
  owner?: boolean
  height: number
  alt: string
  className?: string
  // 预览：按这个阶段、这个表情显示（“我”页的阶段预览、试穿服装）
  stage?: 'prologue' | 'act1' | 'act2' | 'act3' | 'after'
  mood?: 'happy' | 'focus' | 'tired'
  // 预览：试穿的服装，不给时用身上穿的
  outfitId?: string | null
  // 点一下的反应（电子宠物）
  reaction?: Reaction | null
}

// 按当前章节显示形象（SPEC 补充 v1.26 §2）。对话页、角落宠物、桌面版、“我”页都用它。
function StoryAvatar({ profile, sprite, owner = false, height, alt, className = '', stage, mood, outfitId, reaction }: StoryAvatarProps) {
  const { state } = usePrototype()
  const info = useMemo(() => storyInfo(state, profile?.user.createdAt, profile?.user.lifePortrait?.keywords), [state, profile])
  // 衣柜里选的动作和表情（v1.35）：表情盖过“跟着最近几天”的心情，动作当平时的姿势
  const look = state.look
  const lookMood = look === 'happy' || look === 'focus' || look === 'tired' ? look : null
  const restPose = look && look in POSE_IMAGES ? (look as keyof typeof POSE_IMAGES) : null
  if (owner) {
    return sprite ? <img src={sprite.src} alt={alt} draggable={false} style={{ height }} className={`w-auto ${className}`} /> : null
  }
  return (
    <StageAvatar
      stage={stage ?? info.stage}
      mood={mood ?? lookMood ?? info.mood}
      brightness={info.brightness}
      light={info.light}
      keepsakeId={state.story.shownKeepsake}
      fallback={sprite}
      reaction={reaction}
      restPose={restPose}
      outfitId={outfitId === undefined ? state.wallet.wearing.outfit ?? null : outfitId}
      height={height}
      alt={alt}
      // 第一幕：每记下一个“是我选的”日子，光闪一下（TA 自己没注意到，也不解释）
      flashKey={info.chapter === 1 ? chosenCount(state.dayLog) : undefined}
      className={className}
    />
  )
}

export default StoryAvatar
