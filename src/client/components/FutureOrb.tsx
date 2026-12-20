import { CSSProperties } from 'react'

const SIZES = {
  sm: 'w-12 h-12',
  md: 'w-28 h-28',
  lg: 'w-40 h-40 sm:w-48 sm:h-48',
}

interface FutureOrbProps {
  size?: keyof typeof SIZES
  // 正在生成形象时跳得快一点
  busy?: boolean
  // 光的颜色（SPEC 补充 v1.25 §2：按生活画像里最看重的价值观）；不给时用原来的渐变
  color?: string
  // 亮度 0～1（第三幕之前，状态只表现为光的亮度）
  brightness?: number
  className?: string
  style?: CSSProperties
}

// 还没有样子的“未来的你”：一团会呼吸的光。建档、第一幕、图都不在时用它。
// 有颜色时：外圈是颜色的柔光，中间一颗亮白的芯，在白色卡片上也看得清（v1.28 调亮）。
function FutureOrb({ size = 'md', busy = false, color, brightness = 1, className = '', style }: FutureOrbProps) {
  const pulse = busy ? 'orb-glow-fast' : 'orb-glow'
  if (!color) {
    return (
      <div aria-hidden="true" className={`relative shrink-0 ${SIZES[size]} ${className}`} style={style}>
        <div className={`absolute inset-0 rounded-full bg-gradient-to-br from-indigo-300 via-blush-300 to-mint-300 blur-md ${pulse}`} />
        <div className="absolute inset-[22%] rounded-full bg-white/75 blur-sm" />
      </div>
    )
  }
  return (
    <div aria-hidden="true" className={`relative shrink-0 ${SIZES[size]} ${className}`} style={{ opacity: 0.85 + 0.15 * brightness, ...style }}>
      <div className={`absolute inset-0 rounded-full blur-md ${pulse}`} style={{ background: `radial-gradient(circle, ${color} 0%, ${color} 42%, ${color}00 72%)` }} />
      <div className="absolute inset-[24%] rounded-full blur-[3px]" style={{ background: `radial-gradient(circle at 45% 40%, #ffffff 0%, #fffaf0 45%, ${color} 100%)`, boxShadow: `0 0 24px 6px ${color}` }} />
    </div>
  )
}

export default FutureOrb
