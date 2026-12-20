import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { MIN_GROUP, handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

// 社交页的匿名统计（SPEC 补充 v1.23）：人数不到 5 的不返回；返回里没有用户 ID 和文字。
async function setup() {
  const supabase = await openLocalDb(tempDbPath())
  const get = (userId) => handleApp({ request: new Request(`http://local.test/api/social/${userId}`), supabase, env: envFrom({}) })
  const addUser = async (keywords, goal, text = '我的私人描述') => {
    const id = randomUUID()
    await supabase.from('app_user').insert({
      id,
      grade: '大三',
      major: '设计',
      is_working: false,
      goal_5y: goal,
      pain_point: '[]',
      life_portrait: keywords ? JSON.stringify({ version: 2, keywords, text }) : null,
    })
    return id
  }
  return { get, addUser }
}

const ME = ['安静的小城', '时间是自己的', '创作和表达']

test('没有画像：提示先补画像，不返回任何统计', async () => {
  const { get, addUser } = await setup()
  const id = await addUser(null, '设计师')
  const { data } = await (await get(id)).json()
  assert.deepEqual(data, { hasPortrait: false })
})

test('人数不到 5 的数字一律不返回', async () => {
  const { get, addUser } = await setup()
  const me = await addUser(ME, 'UX 或交互设计师')
  for (let i = 0; i < MIN_GROUP - 1; i++) await addUser(ME, 'UX 或交互设计师')
  const { data } = await (await get(me)).json()
  assert.equal(data.peers, null)
  assert.equal(data.similar, null)
  assert.ok(data.byKeyword.every((item) => item.count === null))
  assert.deepEqual(data.paths, [])
})

test('人够了：按关键词和选的路计数，少于 5 人的路不显示，不含 ID 和任何人的文字', async () => {
  const { get, addUser } = await setup()
  const me = await addUser(ME, 'UX 或交互设计师', '只属于我的描述')
  const others = []
  for (let i = 0; i < 6; i++) others.push(await addUser(['安静的小城', '时间是自己的', '帮助别人'], '视觉或品牌设计师', `别人的描述${i}`))
  for (let i = 0; i < 2; i++) others.push(await addUser(['大城市', '时间是自己的', '创作和表达'], '内容创作者或编辑'))
  for (let i = 0; i < 3; i++) others.push(await addUser(['大城市', '心里踏实', '把事情理顺'], '财务或审计'))
  const response = await get(me)
  const { data } = await response.json()
  assert.equal(data.peers, 11)
  assert.deepEqual(data.byKeyword, [
    { word: '安静的小城', count: 6 },
    { word: '时间是自己的', count: 8 },
    { word: '创作和表达', count: null },
  ])
  assert.equal(data.similar, 8)
  assert.deepEqual(data.paths, [{ title: '视觉或品牌设计师', count: 6 }])
  const raw = JSON.stringify(data)
  for (const id of [me, ...others]) assert.ok(!raw.includes(id))
  assert.ok(!raw.includes('描述'))
})

test('非法 ID 返回 400', async () => {
  const { get } = await setup()
  assert.equal((await get('x')).status, 400)
})
