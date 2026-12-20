import { apiUrl } from './api'

export type AvatarState = 'happy' | 'focus' | 'tired' | 'stage1' | 'stage2' | 'stage3'

export interface AvatarSummary {
  presetId: string | null
  // 形象的版本（创建时间）。重画后会变，图片地址带上它来避开浏览器缓存。
  version?: string
  states: Record<AvatarState, 'waiting' | 'pending' | 'ready' | 'failed'>
  total: number
  remaining: number
}

export const STATE_LABELS: { state: AvatarState; label: string; badge: string }[] = [
  { state: 'happy', label: '开心', badge: '😊' },
  { state: 'focus', label: '专注', badge: '🧐' },
  { state: 'tired', label: '疲惫', badge: '😴' },
  { state: 'stage1', label: '阶段一', badge: '🌱' },
  { state: 'stage2', label: '阶段二', badge: '🌿' },
  { state: 'stage3', label: '阶段三', badge: '🌳' },
]

const versioned = (avatar: AvatarSummary) => (avatar.version ? `?v=${encodeURIComponent(avatar.version)}` : '')

// 预设形象的图片：大多是 SVG；kid 是透明底的 PNG（SPEC 补充 v1.21）。
const PRESET_FILES: Record<string, string> = { kid: '/presets/kid.png' }
export function presetImageUrl(presetId: string) {
  return PRESET_FILES[presetId] ?? `/presets/${presetId}.svg`
}

// 预设形象不用抠绿底；透明底的 PNG 预设不用再垫白色圆角卡片。
export const isPresetImage = (src: string) => src.startsWith('/presets/')
export const isTransparentPreset = (src: string) => isPresetImage(src) && src.endsWith('.png')

export function baseImageUrl(userId: string, avatar: AvatarSummary) {
  return avatar.presetId ? presetImageUrl(avatar.presetId) : apiUrl(`/avatar/${userId}/image/base${versioned(avatar)}`)
}

export function stateImageUrl(userId: string, avatar: AvatarSummary, state: AvatarState) {
  return apiUrl(`/avatar/${userId}/image/${state}${versioned(avatar)}`)
}

// 在浏览器里缩小并重新编码成 JPEG：减小上传体积，同时去掉照片里的拍摄地点等元数据。
export async function shrinkPhoto(file: File, maxSide = 1024): Promise<string> {
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas_unavailable')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    bitmap.close()
  }
}
