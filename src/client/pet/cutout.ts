// 把纯色背景的形象图抠成透明底，桌宠和网页角落的宠物都用它。
// 纯函数部分（cutoutPixels）不依赖浏览器，方便在 Node 里测试；cutoutImage 负责读图和出图。
//
// 做法：用四条边估出背景色 → 从边缘开始把和背景色连成一片的像素去掉 → 轮廓处做柔化并去掉背景色的残留
// → 裁到人物所在范围。抠得不可信时返回 null，界面改用原图，不显示一张抠坏的图。

export interface Cutout {
  data: Uint8ClampedArray<ArrayBuffer>
  width: number
  height: number
}

// 和背景色的距离（RGB 欧氏距离）在这以内就算背景。
const NEAR = 48
// 轮廓上的像素在 NEAR 和 FAR 之间按距离给半透明。
const FAR = 120
// 轮廓向内几像素内：混进背景色越多越透明（蓬松发梢和绿底混色的范围有好几像素宽，Pro 实测）。
const BAND = 6
const PAD = 6

const dist = (r: number, g: number, b: number, bg: number[]) => Math.hypot(r - bg[0], g - bg[1], b - bg[2])

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[sorted.length >> 1]
}

export function cutoutPixels(src: Uint8ClampedArray, width: number, height: number): Cutout | null {
  const n = width * height
  if (width < 8 || height < 8 || src.length !== n * 4) return null

  const borderIdx: number[] = []
  for (let x = 0; x < width; x++) borderIdx.push(x, (height - 1) * width + x)
  for (let y = 1; y < height - 1; y++) borderIdx.push(y * width, y * width + width - 1)
  const bg = [0, 1, 2].map((c) => median(borderIdx.map((i) => src[i * 4 + c])))

  // 背景不均匀（比如有场景、有渐变）就不抠。
  const uniform = borderIdx.filter((i) => dist(src[i * 4], src[i * 4 + 1], src[i * 4 + 2], bg) < NEAR).length / borderIdx.length
  if (uniform < 0.85) return null

  // 背景是鲜艳的纯色（如绿幕）时，颜色同一色相、只是更暗的像素算作阴影，一起去掉。
  // 米色这类不鲜艳的背景不这样做，因为肤色和它色相接近。
  // 门槛 45：Seedream 5.0 Flash 画的绿偏灰，主色只比其他通道高 70 多（2026-11-11 实测）。
  const dominant = [0, 1, 2].find((c) => bg[c] - Math.max(...[0, 1, 2].filter((o) => o !== c).map((o) => bg[o])) > 45)
  const bgSum = bg[0] + bg[1] + bg[2] || 1
  const similar = (i: number) => {
    const r = src[i * 4], g = src[i * 4 + 1], b = src[i * 4 + 2]
    if (dist(r, g, b, bg) < NEAR) return true
    if (dominant === undefined) return false
    const sum = r + g + b || 1
    const chroma = Math.abs(r / sum - bg[0] / bgSum) + Math.abs(g / sum - bg[1] / bgSum) + Math.abs(b / sum - bg[2] / bgSum)
    return chroma < 0.08 && sum < bgSum
  }

  // 从边缘开始的连通区域才算背景，人物身上和背景同色的地方（比如白色的眼白）不会被挖掉。
  const isBg = new Uint8Array(n)
  const queue = new Int32Array(n)
  let head = 0, tail = 0
  for (const i of borderIdx) {
    if (!isBg[i] && similar(i)) {
      isBg[i] = 1
      queue[tail++] = i
    }
  }
  while (head < tail) {
    const i = queue[head++]
    const x = i % width
    const neighbors = [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]
    for (const j of neighbors) {
      if (j >= 0 && j < n && !isBg[j] && similar(j)) {
        isBg[j] = 1
        queue[tail++] = j
      }
    }
  }
  // 绿幕这类鲜艳的背景：被人物围住的背景（手臂和身体之间的空隙）也去掉。提示词要求人物身上不用绿色。
  // 米色这类不鲜艳的背景不这样做，否则眼白、白衬衫会被挖掉。
  if (dominant !== undefined) {
    for (let i = 0; i < n; i++) {
      if (!isBg[i] && similar(i)) {
        isBg[i] = 1
        tail++
      }
    }
  }
  const removed = tail / n
  // 几乎没去掉（背景和人物连成一片）或几乎全去掉（把人也当成背景）都说明抠坏了。
  if (removed < 0.2 || removed > 0.97) return null

  // 每个前景像素到背景的距离（只算到 BAND 层），用来找轮廓。
  const depth = new Uint8Array(n)
  let frontier: number[] = []
  for (let i = 0; i < n; i++) if (isBg[i]) frontier.push(i)
  for (let layer = 1; layer <= BAND && frontier.length; layer++) {
    const next: number[] = []
    for (const i of frontier) {
      const x = i % width
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
        if (j >= 0 && j < n && !isBg[j] && !depth[j]) {
          depth[j] = layer
          next.push(j)
        }
      }
    }
    frontier = next
  }

  const out = new Uint8ClampedArray(src)
  for (let i = 0; i < n; i++) {
    const p = i * 4
    if (isBg[i]) {
      out[p + 3] = 0
      continue
    }
    if (depth[i] === 1) {
      // 最外一圈：越像背景越透明，再把混进来的背景色减掉。
      const d = dist(src[p], src[p + 1], src[p + 2], bg)
      const a = Math.min(1, Math.max(0, (d - NEAR) / (FAR - NEAR)))
      if (a < 0.15) {
        out[p + 3] = 0
        continue
      }
      for (let c = 0; c < 3; c++) out[p + c] = (src[p + c] - (1 - a) * bg[c]) / a
      out[p + 3] = Math.round(a * 255 * (src[p + 3] / 255))
    }
    if (dominant !== undefined) {
      const others = [0, 1, 2].filter((c) => c !== dominant)
      if (depth[i]) {
        // 轮廓附近：绿得越明显，说明混进的绿底越多，就越透明，颜色也往回拉得更多（不超过另外两个通道的平均）。
        const spill = src[p + dominant] - Math.max(...others.map((c) => src[p + c]))
        const bgSpill = bg[dominant] - Math.max(...others.map((c) => bg[c]))
        if (spill > 0) {
          out[p + 3] = Math.round(out[p + 3] * Math.max(0, 1 - spill / bgSpill))
          out[p + dominant] = Math.min(out[p + dominant], (out[p + others[0]] + out[p + others[1]]) / 2)
        }
      }
      // 去掉绿幕的反光：只处理“绿得比红和蓝都多”的像素，把绿压到红蓝的平均（压到较大值会留下橄榄绿，Pro 实测）。
      // 对整个人物都做；肤色、头发、米色衣服都是红多于绿，不受影响。人物身上本来就不用绿色。
      if (out[p + dominant] > Math.max(...others.map((c) => out[p + c]))) {
        out[p + dominant] = Math.min(out[p + dominant], (out[p + others[0]] + out[p + others[1]]) / 2)
      }
    }
  }

  removeSpecks(out, width, height)

  let minX = width, minY = height, maxX = -1, maxY = -1
  for (let i = 0; i < n; i++) {
    if (out[i * 4 + 3] === 0) continue
    const x = i % width, y = (i - x) / width
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  if (maxX < 0) return null

  // 裁到人物所在范围，桌宠按人物本身的大小显示。
  const x0 = Math.max(0, minX - PAD), y0 = Math.max(0, minY - PAD)
  const w = Math.min(width, maxX + PAD + 1) - x0, h = Math.min(height, maxY + PAD + 1) - y0
  const data = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) data.set(out.subarray(((y0 + y) * width + x0) * 4, ((y0 + y) * width + x0 + w) * 4), y * w * 4)
  return { data, width: w, height: h }
}

// 去掉零碎的小色块（比如“AI生成”角标抠剩的几个点），否则它们会把裁剪范围撑宽。
// 比最大一块小得多的才去掉；人物手里单独的小物件通常远大于这个门槛。
function removeSpecks(out: Uint8ClampedArray, width: number, height: number) {
  const n = width * height
  const label = new Int32Array(n).fill(-1)
  const sizes: number[] = []
  const stack = new Int32Array(n)
  for (let start = 0; start < n; start++) {
    if (label[start] !== -1 || out[start * 4 + 3] === 0) continue
    const id = sizes.length
    let top = 0, size = 0
    stack[top++] = start
    label[start] = id
    while (top > 0) {
      const i = stack[--top]
      size++
      const x = i % width
      // 八个方向都算相连：斜着连的细发丝、字母笔画不会被拆成碎块误删。
      const left = x > 0, right = x < width - 1
      for (const j of [left ? i - 1 : -1, right ? i + 1 : -1, i - width, i + width,
        left ? i - width - 1 : -1, right ? i - width + 1 : -1, left ? i + width - 1 : -1, right ? i + width + 1 : -1]) {
        if (j >= 0 && j < n && label[j] === -1 && out[j * 4 + 3] > 0) {
          label[j] = id
          stack[top++] = j
        }
      }
    }
    sizes.push(size)
  }
  if (sizes.length < 2) return
  const minSize = Math.max(24, Math.max(...sizes) * 0.003)
  for (let i = 0; i < n; i++) if (label[i] >= 0 && sizes[label[i]] < minSize) out[i * 4 + 3] = 0
}

const MAX_SIDE = 512
const cache = new Map<string, Promise<string | null>>()

// 返回抠好的透明 PNG 的 blob 地址；失败（读不到图、背景不是纯色）返回 null，由调用方改用原图。
export function cutoutImage(url: string): Promise<string | null> {
  let pending = cache.get(url)
  if (!pending) {
    pending = runCutout(url).catch(() => null)
    cache.set(url, pending)
  }
  return pending
}

async function runCutout(url: string): Promise<string | null> {
  const response = await fetch(url)
  if (!response.ok) return null
  const bitmap = await createImageBitmap(await response.blob())
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale), height = Math.round(bitmap.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return null
    context.drawImage(bitmap, 0, 0, width, height)
    const result = cutoutPixels(context.getImageData(0, 0, width, height).data, width, height)
    if (!result) return null
    canvas.width = result.width
    canvas.height = result.height
    context.putImageData(new ImageData(result.data, result.width, result.height), 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    return blob ? URL.createObjectURL(blob) : null
  } finally {
    bitmap.close()
  }
}
