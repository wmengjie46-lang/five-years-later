// 图片清单（SPEC 补充 v1.26 §3、v1.29）：所有形象图片路径都写在这里，换图只改文件或这一处。
// 角色是大J（v1.29）。全身图都在同一张 400×600 的透明画布上、脚底对齐（scripts/make-dj-assets.py 生成），
// 换衣服、换动作时人物不跳。图片不存在时一律有占位，不出现破图。
import { presetImageUrl } from '../utils/avatar'

export const FIGURE_CANVAS = { width: 400, height: 600 }

// 形象阶段（v1.29）：序章、第一幕一团光 → 第二幕模糊的雏形（base 当蒙版）→ 第三幕看清了脸（base）
// → 之后按最近 3 天切换开心 / 专注 / 疲惫，可以换服装。没有时退回预设 kid，再没有就用光球。
export const STAGE_IMAGES = {
  base: '/story/stage1-base.png',
  happy: '/story/stage3-happy.png',
  focus: '/story/stage3-focus.png',
  tired: '/story/stage3-tired.png',
} as const

// 点一下电子宠物会换的动作（穿默认那套衣服时）
export const POSE_IMAGES = {
  wave: '/story/pose-wave.png',
  walk: '/story/pose-walk.png',
  lie: '/story/pose-lie.png',
  side: '/story/pose-side.png',
} as const

// 衣柜里能选的动作和表情（v1.35）：都是默认那套衣服的图，穿着服装时 TA 是站着的
export const LOOKS = [
  { id: 'happy', label: '开心', kind: 'mood' },
  { id: 'focus', label: '认真', kind: 'mood' },
  { id: 'tired', label: '困了', kind: 'mood' },
  { id: 'wave', label: '挥手', kind: 'pose' },
  { id: 'walk', label: '走路', kind: 'pose' },
  { id: 'side', label: '侧身', kind: 'pose' },
  { id: 'lie', label: '趴着', kind: 'pose' },
] as const
export type LookId = (typeof LOOKS)[number]['id']
export const lookImage = (id: LookId) => (id in POSE_IMAGES ? POSE_IMAGES[id as keyof typeof POSE_IMAGES] : STAGE_IMAGES[id as 'happy' | 'focus' | 'tired'])

// 眨眼：画在眼睛上的眼皮（画布坐标）。正面站着的默认形象和服装图各一套。
export const EYES = {
  base: { left: [162, 284], right: [230, 284], rx: 23, ry: 20, skin: '#eebbb2' },
  outfit: { left: [147, 186], right: [218, 186], rx: 22, ry: 20, skin: '#e6b4a2' },
} as const

// 退回用的预设 kid（416×912）
export const FALLBACK_KID = presetImageUrl('kid')
export const KID_CANVAS = { width: 416, height: 912 }

// 随身物在“手边”的位置（按画布宽高的比例）
export const KEEPSAKE_ANCHOR = { x: 0.76, y: 0.62, size: 0.2 }

// 过来人头像（正方形）。没有时显示剪影。只请求名单里有的（optional.ts，v1.49）
export { CHARACTER_IMAGE_IDS, KEEPSAKE_IMAGE_IDS, characterImage, keepsakeImage } from './optional'

// 服装（之后）：整身图，商店里也用它当小图
export const outfitImage = (id: string) => `/wardrobe/outfit-${id}.png`
export const outfitThumb = outfitImage

// TA 的表情包（v1.29）：大J的脸和动作
export const STICKERS = [
  { id: 'happy', label: '开心' },
  { id: 'think', label: '想想' },
  { id: 'sleepy', label: '困了' },
  { id: 'hi', label: '嗨' },
  { id: 'lazy', label: '趴着' },
] as const
export type StickerId = (typeof STICKERS)[number]['id']
export const stickerImage = (id: string) => `/stickers/${id}.png`


// 背景场景：继续用樱花河道（v1.21）。
export const SCENES = {
  sakura: '/scenes/sakura.jpg',
  sakuraSmall: '/scenes/sakura-sm.jpg',
} as const
