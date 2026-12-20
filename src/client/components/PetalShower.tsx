import { CSSProperties, useMemo } from 'react'
import { createPortal } from 'react-dom'

const COUNT = 22

// 进入新的一关时飘过的一阵樱花（SPEC 补充 v1.24）。不挡点击；“减少动态效果”时不显示（index.css）。
function PetalShower({ seed, className = 'z-40' }: { seed: number; className?: string }) {
  const petals = useMemo(
    () =>
      Array.from({ length: COUNT }, (_, index) => {
        // 用 seed 和序号算伪随机，同一次过关的花瓣位置固定
        const r = (n: number) => {
          const v = Math.sin(seed * 97 + index * 13.7 + n * 7.1) * 10000
          return v - Math.floor(v)
        }
        return {
          left: `${r(1) * 100}%`,
          ['--drift' as string]: `${(r(2) - 0.5) * 30}vw`,
          ['--spin' as string]: `${(r(3) - 0.5) * 720}deg`,
          ['--duration' as string]: `${1.6 + r(4) * 1.2}s`,
          ['--delay' as string]: `${r(5) * 0.6}s`,
          width: `${10 + r(6) * 8}px`,
          height: `${7 + r(6) * 6}px`,
        } as CSSProperties
      }),
    [seed],
  )
  // 挂在 body 上：页面内容有淡入动画，放在里面 fixed 会跟着页面走
  return createPortal(
    <div className={`fixed inset-0 pointer-events-none overflow-hidden ${className}`} aria-hidden="true">
      {petals.map((style, index) => (
        <span key={index} className="petal" style={style} />
      ))}
    </div>,
    document.body,
  )
}

export default PetalShower
