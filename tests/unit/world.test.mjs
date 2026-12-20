import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_DIRECTIONS, CAST, CAST_WORDS, DAYS_PER_MEETING, castBySimilarity, meetingInput, metCharacters } from '../../functions/world.mjs'
import { CHARACTERS, characterOf } from '../../src/client/world/characters.ts'

test('25 个方向；写好内容的 6 位都在方向库里，每位 5～8 条动态和“关于”的四段', () => {
  assert.equal(ALL_DIRECTIONS.length, 25)
  assert.deepEqual(CHARACTERS.map((c) => c.id).sort(), [...CAST].sort())
  for (const character of CHARACTERS) {
    assert.ok(ALL_DIRECTIONS.some((d) => d.id === character.id), character.id)
    assert.ok(character.posts.length >= 5 && character.posts.length <= 8, character.id)
    assert.ok(character.about.day && character.about.cost && character.about.dilemma && character.about.advice)
    for (const post of character.posts) for (const comment of post.comments) assert.ok(characterOf(comment.from), `${post.id} 的评论来自不存在的人`)
    assert.ok(CAST_WORDS[character.id].length > 0)
  }
  const ids = CHARACTERS.flatMap((c) => c.posts.map((p) => p.id))
  assert.equal(new Set(ids).size, ids.length, '动态 ID 不重复')
  // 角色不出现“五年后”（v1.22）
  assert.ok(!JSON.stringify(CHARACTERS).includes('五年后'))
})

test('建档选完路：认识这条路的那位和另外两条推荐路各一位', () => {
  assert.deepEqual(metCharacters({ pathIds: ['ux', 'pm', 'researcher'] }), ['ux', 'pm', 'researcher'])
})

test('推荐路不在 6 位里：按和你那条路的相似度从 6 位里补够 3 位', () => {
  const met = metCharacters({ pathIds: ['visual', 'content', 'ux'] })
  assert.equal(met.length, 3)
  assert.equal(met[0], 'ux', '在 6 位里的先认识')
  assert.ok(met.every((id) => CAST.includes(id)))
  assert.deepEqual(met.slice(1), castBySimilarity('visual').filter((id) => id !== 'ux').slice(0, 2))
  assert.equal(metCharacters({}).length, 3, '没有路时也认识 3 位')
})

test('每攒 4 个选过的日子认识一位，优先和想做清单、日子里提到的事相关的；最多 6 位', () => {
  const base = { pathIds: ['ux', 'pm', 'researcher'] }
  assert.equal(metCharacters({ ...base, chosen: DAYS_PER_MEETING - 1 }).length, 3)
  const four = metCharacters({ ...base, chosen: DAYS_PER_MEETING, texts: ['周末去市集摆摊'] })
  assert.deepEqual(four, ['ux', 'pm', 'researcher', 'founder'])
  assert.equal(metCharacters({ ...base, chosen: 100 }).length, 6)
})

test('从原型进度取输入：选过的日子含模拟（演示能看到推进），文字来自想做清单和日子里的那句话', () => {
  const dayLog = {
    a: { day: 'a', status: 'chosen_other', note: '去摆摊' },
    b: { day: 'b', status: 'pushed' },
    c: { day: 'c', status: 'chosen_plan', isSimulated: true },
  }
  const input = meetingInput(['pm'], dayLog, [{ title: '学吉他' }])
  assert.equal(input.chosen, 2)
  assert.deepEqual(input.texts, ['学吉他', '去摆摊'])
})
