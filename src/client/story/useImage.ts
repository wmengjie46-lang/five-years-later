import { useEffect, useState } from 'react'

// 先在后台试着加载一张图，知道它在不在、多大，再决定显示它还是占位，不出现破图。
// 结果按地址缓存：同一张图整个页面只试一次。
export interface ImageInfo {
  ok: boolean
  width: number
  height: number
}

const cache = new Map<string, Promise<ImageInfo>>()

export function probeImage(src: string): Promise<ImageInfo> {
  let pending = cache.get(src)
  if (!pending) {
    pending = new Promise(resolve => {
      const image = new Image()
      image.onload = () => resolve({ ok: image.naturalWidth > 0, width: image.naturalWidth, height: image.naturalHeight })
      image.onerror = () => resolve({ ok: false, width: 0, height: 0 })
      image.src = src
    })
    cache.set(src, pending)
  }
  return pending
}

// 按顺序试一串地址，返回第一张在的；都不在返回 null。还在试的时候是 undefined。
export function useFirstImage(sources: (string | null | undefined)[]): { src: string; info: ImageInfo } | null | undefined {
  const key = sources.filter(Boolean).join('|')
  const [found, setFound] = useState<{ key: string; value: { src: string; info: ImageInfo } | null } | null>(null)

  useEffect(() => {
    let active = true
    const list = key ? key.split('|') : []
    ;(async () => {
      for (const src of list) {
        const info = await probeImage(src)
        if (!active) return
        if (info.ok) return setFound({ key, value: { src, info } })
      }
      if (active) setFound({ key, value: null })
    })()
    return () => {
      active = false
    }
  }, [key])

  return found && found.key === key ? found.value : undefined
}

export function useImageExists(src: string | null | undefined) {
  const found = useFirstImage([src])
  return found === undefined ? undefined : found !== null
}
