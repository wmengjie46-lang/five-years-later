import { useEffect, useState } from 'react'
import { DJ_SPRITES } from '../prototype/owner'
import type { PrototypeState } from '../prototype/types'
import { AvatarSummary, baseImageUrl, isTransparentPreset, presetImageUrl, stateImageUrl } from '../utils/avatar'
import { DEFAULT_PRESET_ID } from '../../../functions/options.mjs'
import { cutoutImage } from './cutout'

// idle 是平时趴着的样子；greet 是刚打招呼；其余三种跟着今天的完成情况变。
export type PetMood = 'idle' | 'greet' | 'happy' | 'focus' | 'tired'

export function moodOf(state: PrototypeState, greeting: boolean): PetMood {
  const results = Object.values(state.logs)
  if (results.some(r => r.result === 'skipped')) return 'tired'
  if (results.some(r => r.result === 'done')) return 'happy'
  if (greeting) return 'greet'
  // 已经推送了一件事、还没结果：在等你开始，显得专注一点。
  if (state.lastPushed && !state.logs[state.lastPushed]) return 'focus'
  return 'idle'
}

export interface Sprite {
  src: string
  // false：没抠成透明底（预设形象，或者背景不是纯色），界面给它加圆角卡片。
  cut: boolean
}

interface SpriteSource {
  userId: string | null
  avatar: AvatarSummary | null
  owner: boolean
}

function rawSource({ userId, avatar, owner }: SpriteSource, mood: PetMood): Sprite & { needsCut: boolean } {
  if (owner) {
    const key = mood === 'idle' ? 'idle' : mood
    return { src: DJ_SPRITES[key], cut: true, needsCut: false }
  }
  if (!userId || !avatar) {
    const src = presetImageUrl(DEFAULT_PRESET_ID)
    return { src, cut: isTransparentPreset(src), needsCut: false }
  }
  if (avatar.presetId) {
    const src = baseImageUrl(userId, avatar)
    return { src, cut: isTransparentPreset(src), needsCut: false }
  }
  const state = mood === 'happy' || mood === 'focus' || mood === 'tired' ? mood : null
  const src = state && avatar.states[state] === 'ready' ? stateImageUrl(userId, avatar, state) : baseImageUrl(userId, avatar)
  return { src, cut: true, needsCut: true }
}

// 返回当前心情对应的形象。生成的形象先抠成透明底再显示；抠图期间保留上一张，避免闪一下绿底。
export function usePetSprite(source: SpriteSource, mood: PetMood): Sprite | null {
  const raw = rawSource(source, mood)
  const [sprite, setSprite] = useState<Sprite | null>(raw.needsCut ? null : raw)

  useEffect(() => {
    if (!raw.needsCut) {
      setSprite({ src: raw.src, cut: raw.cut })
      return
    }
    let active = true
    cutoutImage(raw.src).then(url => {
      if (active) setSprite(url ? { src: url, cut: true } : { src: raw.src, cut: false })
    })
    return () => {
      active = false
    }
  }, [raw.src, raw.cut, raw.needsCut])

  return sprite
}
