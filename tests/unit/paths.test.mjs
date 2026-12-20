import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bare, withSlash } from '../../src/client/utils/paths.ts'

// 线上 Qoder Sites 只对带斜杠的页面地址回退到首页（SPEC 补充 v1.50）
test('页面地址补上结尾的斜杠，查询和井号原样保留；首页和文件不动', () => {
  assert.equal(withSlash('/chat'), '/chat/')
  assert.equal(withSlash('/chat/'), '/chat/')
  assert.equal(withSlash('/chat?tab=week'), '/chat/?tab=week')
  assert.equal(withSlash('/onboarding?story=1#x'), '/onboarding/?story=1#x')
  assert.equal(withSlash('/pack/b1'), '/pack/b1/')
  assert.equal(withSlash('/'), '/')
  assert.equal(withSlash('/?replay=1'), '/?replay=1')
  assert.equal(withSlash('/desk.html'), '/desk.html')
  assert.equal(withSlash('/dj/avatar.webp'), '/dj/avatar.webp')
})

test('比较页面时去掉结尾的斜杠', () => {
  assert.equal(bare('/chat/'), '/chat')
  assert.equal(bare('/chat'), '/chat')
  assert.equal(bare('/'), '/')
})
