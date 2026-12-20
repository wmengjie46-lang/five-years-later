import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { CHARACTER_IMAGE_IDS, KEEPSAKE_IMAGE_IDS, characterImage, keepsakeImage } from '../../src/client/assets/optional.ts'

// 可选的图（SPEC 补充 v1.49）：名单里的必须有文件；放了文件也必须写进名单，否则页面不会用它
const filesIn = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)) : [])

for (const [name, ids, dir, url] of [
  ['随身物', KEEPSAKE_IMAGE_IDS, 'public/keepsakes', keepsakeImage],
  ['过来人头像', CHARACTER_IMAGE_IDS, 'public/characters', characterImage],
]) {
  test(`${name}：图片名单和 ${dir} 里的文件对得上`, () => {
    const files = filesIn(dir)
    assert.deepEqual([...ids].sort(), files.sort(), `改 src/client/assets/manifest.ts 里的名单，让它和 ${dir} 一致`)
    // 不在名单里的不请求
    assert.equal(url('没有这张图'), null)
  })
}

test('网页图标指向一张存在的图', () => {
  for (const page of ['index.html', 'desk.html']) {
    const href = fs.readFileSync(page, 'utf8').match(/rel="icon"[^>]*href="([^"]+)"/)?.[1]
    assert.ok(href, `${page} 要有网页图标，不然浏览器会去请求 /favicon.ico`)
    assert.ok(fs.existsSync(`public${href}`), `${page} 的图标 ${href} 不存在`)
  }
})
