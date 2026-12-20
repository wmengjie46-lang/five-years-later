import { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react'

// 叙事场景（SPEC 补充 v1.18）：一张铺满容器的场景图（object-fit: cover），上面的路标钉在图里的地标上。
// 图会被裁切，所以路标位置按“图片坐标”（0～1）给，再换算成容器里的像素；裁到画面外的路标不显示。
export const SCENES = {
  // 樱花河道（SPEC 补充 v1.21，用户提供的图）：全站背景、首页、序章都用它。
  sakura: { src: '/scenes/sakura.jpg', small: '/scenes/sakura-sm.jpg', ratio: 16 / 9 },
  journey: { src: '/scenes/journey.jpg', small: '/scenes/journey-sm.jpg', ratio: 16 / 9 },
  dusk: { src: '/scenes/dusk.jpg', small: '/scenes/dusk-sm.jpg', ratio: 16 / 9 },
}

export type SceneName = keyof typeof SCENES

interface Box {
  width: number
  height: number
}

// 图片坐标 → 容器像素
export function coverPoint(box: Box, ratio: number, x: number, y: number) {
  const scale = Math.max(box.width / ratio, box.height)
  const imageWidth = scale * ratio
  const imageHeight = scale
  return {
    left: (box.width - imageWidth) / 2 + x * imageWidth,
    top: (box.height - imageHeight) / 2 + y * imageHeight,
    scale: imageWidth,
  }
}

interface SceneProps {
  name: SceneName
  // 叠在图上的一层纱，保证文字看得清
  veil?: string
  className?: string
  children?: (place: (x: number, y: number, margin?: number) => CSSProperties | null, box: Box) => ReactNode
}

function Scene({ name, veil, className = 'fixed inset-0', children }: SceneProps) {
  const scene = SCENES[name]
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Box>({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => setBox({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // 放在图片坐标 (x, y) 上；离容器边缘不到 margin 像素就不显示
  const place = (x: number, y: number, margin = 24): CSSProperties | null => {
    if (!box.width) return null
    const point = coverPoint(box, scene.ratio, x, y)
    if (point.left < margin || point.left > box.width - margin || point.top < margin || point.top > box.height - margin) return null
    return { position: 'absolute', left: point.left, top: point.top }
  }

  return (
    <div ref={ref} className={`${className} overflow-hidden`} aria-hidden={children ? undefined : true}>
      <picture>
        <source media="(max-width: 767px)" srcSet={scene.small} />
        <img src={scene.src} alt="" className="absolute inset-0 w-full h-full object-cover" draggable={false} />
      </picture>
      {veil && <div className="absolute inset-0" style={{ background: veil }} />}
      {children?.(place, box)}
    </div>
  )
}

export default Scene
