import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cutoutPixels } from '../../src/client/pet/cutout.ts'

const W = 100
const H = 120

// 合成一张图：背景色 bg，中间一个人物矩形 body，可以再加几处小色块。
function makeImage(bg, body, extra = []) {
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const inBody = x >= 30 && x < 70 && y >= 20 && y < 100
      let color = inBody ? body : bg
      for (const [x0, y0, x1, y1, c] of extra) if (x >= x0 && x < x1 && y >= y0 && y < y1) color = c
      data.set([...color, 255], (y * W + x) * 4)
    }
  }
  return data
}
const alphaAt = (r, x, y) => r.data[(y * r.width + x) * 4 + 3]

test('纯绿背景被去掉，人物保留，并裁到人物大小', () => {
  const r = cutoutPixels(makeImage([0, 220, 60], [200, 120, 90]), W, H)
  assert.ok(r)
  assert.ok(r.width < W && r.height < H, `${r.width}x${r.height}`)
  assert.ok(r.width >= 40 && r.height >= 80)
  assert.equal(alphaAt(r, 0, 0), 0, '角落是透明的')
  assert.equal(alphaAt(r, Math.floor(r.width / 2), Math.floor(r.height / 2)), 255, '人物中间不透明')
})

test('人物身上和背景同色、但不连着边缘的地方不会被挖掉', () => {
  const bg = [245, 238, 228]
  // 人物中间有一块和背景一样的颜色（比如眼白、白衬衫）。
  const r = cutoutPixels(makeImage(bg, [90, 90, 100], [[45, 50, 55, 60, bg]]), W, H)
  assert.ok(r)
  const offsetX = (W - r.width) / 2
  assert.equal(alphaAt(r, Math.round(50 - offsetX), Math.round(55 - (H - r.height) / 2)), 255)
})

test('绿幕背景：被人物围住的绿色空隙（手臂和身体之间）也去掉', () => {
  const r = cutoutPixels(makeImage([0, 220, 60], [200, 120, 90], [[45, 50, 55, 60, [0, 220, 60]]]), W, H)
  assert.ok(r)
  const offsetX = (W - r.width) / 2
  assert.equal(alphaAt(r, Math.round(50 - offsetX), Math.round(55 - (H - r.height) / 2)), 0)
})

test('角标抠剩的零碎小点被去掉，不会把裁剪范围撑宽', () => {
  // 右下角两个 2x2 的白点，像“AI生成”角标抠剩的碎屑。
  const specks = [[90, 110, 92, 112, [240, 240, 240]], [95, 105, 97, 107, [240, 240, 240]]]
  const r = cutoutPixels(makeImage([0, 220, 60], [200, 120, 90], specks), W, H)
  assert.ok(r)
  assert.ok(r.width <= 40 + 12 && r.height <= 80 + 12, `${r.width}x${r.height}`)
})

test('只靠斜角相连的细笔画不会被当成碎屑删掉', () => {
  // 人物旁边一串 2x2 的小块，只在对角上相连（像斜着的发丝或字母笔画），合起来不算小。
  const diagonal = Array.from({ length: 8 }, (_, k) => [72 + k * 2, 60 + k * 2, 74 + k * 2, 62 + k * 2, [60, 40, 30]])
  const r = cutoutPixels(makeImage([0, 220, 60], [200, 120, 90], diagonal), W, H)
  assert.ok(r)
  assert.ok(r.width >= 40 + 16, `斜线被删掉了：宽 ${r.width}`)
})

test('背景不是纯色（有场景）时不抠，返回 null', () => {
  const data = makeImage([0, 220, 60], [200, 120, 90])
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y += 2) data.set([(x * 37) % 256, (x * 91) % 256, 40, 255], (y * W + x) * 4)
  assert.equal(cutoutPixels(data, W, H), null)
})

test('人物和背景几乎同色时不抠，返回 null', () => {
  assert.equal(cutoutPixels(makeImage([0, 220, 60], [0, 225, 62]), W, H), null)
})

test('绿幕上的阴影（同色相、更暗）一起去掉', () => {
  // 人物脚下一条深绿色的阴影，连着背景。
  const r = cutoutPixels(makeImage([0, 220, 60], [200, 120, 90], [[20, 100, 80, 106, [0, 120, 33]]]), W, H)
  assert.ok(r)
  assert.ok(r.height <= 80 + 12 + 1, `阴影没去掉，高度 ${r.height}`)
})

test('轮廓上去掉了绿幕的反光', () => {
  // 人物边缘一圈混了绿色。
  const data = makeImage([0, 220, 60], [200, 120, 90], [[30, 20, 31, 100, [120, 180, 80]]])
  const r = cutoutPixels(data, W, H)
  assert.ok(r)
  for (let i = 0; i < r.data.length; i += 4) {
    if (r.data[i + 3] === 0) continue
    assert.ok(r.data[i + 1] <= Math.max(r.data[i], r.data[i + 2]) + 1, '可见像素里绿色不占主导')
  }
})
