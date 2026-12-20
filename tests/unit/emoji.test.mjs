import assert from 'node:assert/strict'
import { test } from 'node:test'
import { autoReact, isLoneEmoji, pickEmoji, toggleReaction } from '../../src/client/prototype/emoji.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

// emoji 回应（SPEC 补充 v1.30，照念响）
test('按关键词挑一个；说到严肃的事不贴“真好”“加油”；危机信号不贴', () => {
  assert.equal(pickEmoji('今天写论文写得好累'), '🫂')
  assert.equal(pickEmoji('作业交了'), '✨')
  assert.equal(pickEmoji('困了 晚安'), '🌙')
  assert.equal(pickEmoji('好的'), '👍')
  assert.equal(pickEmoji('嗯'), '👍')
  assert.equal(pickEmoji('外婆住院了，论文也交了'), null)
  assert.equal(pickEmoji('不想活了'), null)
  assert.equal(pickEmoji('这是一条没有关键词但是很长很长很长很长的消息哦'), '👀')
  assert.equal(pickEmoji('哈'), null)
})

test('TA 连续 3 条里最多贴 1 次；关掉就不贴', () => {
  const first = autoReact(INITIAL_STATE, 'm1', '好累')
  assert.equal(first.emoji, '🫂')
  const s1 = { ...INITIAL_STATE, ...first.patch }
  assert.equal(s1.reactions.m1, '🫂')
  const second = autoReact(s1, 'm2', '作业交了')
  assert.equal(second.emoji, null)
  const s2 = { ...s1, ...second.patch }
  const third = autoReact(s2, 'm3', '作业交了')
  assert.equal(third.emoji, null)
  const s3 = { ...s2, ...third.patch }
  assert.equal(autoReact(s3, 'm4', '作业交了').emoji, '✨')
  assert.equal(autoReact({ ...INITIAL_STATE, emojiOn: false }, 'm1', '好累').emoji, null)
})

test('你给 TA 贴：再点同一个取消，点别的替换；只有一个 emoji 的消息大字显示', () => {
  const on = toggleReaction(INITIAL_STATE, 'p1', '✨')
  assert.equal(on.reactions.p1, '✨')
  const swapped = toggleReaction({ ...INITIAL_STATE, ...on }, 'p1', '🫂')
  assert.equal(swapped.reactions.p1, '🫂')
  const off = toggleReaction({ ...INITIAL_STATE, ...swapped }, 'p1', '🫂')
  assert.equal(off.reactions.p1, undefined)
  assert.ok(isLoneEmoji('✨'))
  assert.ok(!isLoneEmoji('好 ✨'))
})
