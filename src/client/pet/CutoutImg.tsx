import { useEffect, useState } from 'react'
import { isPresetImage, isTransparentPreset } from '../utils/avatar'
import { cutoutImage } from './cutout'

interface CutoutImgProps {
  src: string
  alt: string
  className?: string
}

// 显示生成的形象：先抠成透明底；抠不了（预设的 SVG、背景不是纯色）就显示原图加圆角白底。透明底的预设 PNG 原样显示。
function CutoutImg({ src, alt, className = '' }: CutoutImgProps) {
  const needsCut = !isPresetImage(src)
  const [shown, setShown] = useState<{ src: string; cut: boolean } | null>(needsCut ? null : { src, cut: isTransparentPreset(src) })

  useEffect(() => {
    if (!needsCut) {
      setShown({ src, cut: isTransparentPreset(src) })
      return
    }
    let active = true
    cutoutImage(src).then(url => {
      if (active) setShown(url ? { src: url, cut: true } : { src, cut: false })
    })
    return () => {
      active = false
    }
  }, [src, needsCut])

  if (!shown) return <div className={className} />
  return <img src={shown.src} alt={alt} className={`${className} object-contain ${shown.cut ? '' : 'rounded-2xl bg-white'}`} />
}

export default CutoutImg
