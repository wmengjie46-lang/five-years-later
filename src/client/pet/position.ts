import { useCallback, useState } from 'react'

// 宠物的位置记成“离右边和下边多远”，窗口变大变小时它还在右下角附近。
export interface PetPosition {
  right: number
  bottom: number
}

export function clampPosition(pos: PetPosition, size: { width: number; height: number }, viewport: { width: number; height: number }): PetPosition {
  const margin = 4
  return {
    right: Math.min(Math.max(margin, pos.right), Math.max(margin, viewport.width - size.width - margin)),
    bottom: Math.min(Math.max(margin, pos.bottom), Math.max(margin, viewport.height - size.height - margin)),
  }
}

function read(key: string, fallback: PetPosition): PetPosition {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null')
    return value && Number.isFinite(value.right) && Number.isFinite(value.bottom) ? value : fallback
  } catch {
    return fallback
  }
}

export function usePetPosition(key: string, fallback: PetPosition) {
  const [position, setPosition] = useState(() => read(key, fallback))
  // 拖动中只改界面，松手时才存下来。
  const save = useCallback((next: PetPosition) => {
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // 存不了也没关系，只是刷新后回到默认位置
    }
  }, [key])
  const reset = useCallback(() => {
    setPosition(fallback)
    save(fallback)
  }, [fallback, save])
  return { position, setPosition, save, reset }
}

const PANEL_WIDTH = 380
const PANEL_MIN_HEIGHT = 360
const PANEL_MAX_HEIGHT = 600

// 电脑上聊天框不挡住宠物：上方放得下就放上方，否则放左边，都放不下才和宠物重叠。
// 网页和桌宠共用。
export function desktopPanel(position: { right: number; bottom: number }, petHeight: number, viewport = { width: window.innerWidth, height: window.innerHeight }) {
  const gap = 12
  const margin = 8
  const right = Math.max(margin, Math.min(position.right, viewport.width - PANEL_WIDTH - margin))
  const above = viewport.height - (position.bottom + petHeight + gap) - margin
  if (above >= PANEL_MIN_HEIGHT) {
    return { right, bottom: position.bottom + petHeight + gap, width: PANEL_WIDTH, height: Math.min(PANEL_MAX_HEIGHT, above) }
  }
  const petWidth = petHeight * 0.75
  const leftRight = position.right + petWidth + gap
  const height = Math.min(PANEL_MAX_HEIGHT, viewport.height - 2 * margin)
  if (viewport.width - leftRight - margin >= PANEL_WIDTH) {
    return { right: leftRight, bottom: Math.max(margin, Math.min(position.bottom, viewport.height - height - margin)), width: PANEL_WIDTH, height }
  }
  return { right, bottom: margin, width: PANEL_WIDTH, height }
}
