import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { DIRECTIONS, QUESTIONS, directionForGoal, scoreAssessment } from '../../functions/assessment.mjs'
import { handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { LETTER_JSON, SKILLS_JSON, envFrom, stubFetch, tempDbPath } from '../helpers.mjs'

// “想过的生活”（SPEC 补充 v1.22）：画像和 3 条路由代码算，AI 只把画像和理由写成人话。
const ANSWERS = QUESTIONS.map((q) => (q.kind === 'multi' ? [1] : 1))
const person = { grade: '大三', major: '理科', isWorking: false }
const expected = scoreAssessment(ANSWERS, '理科')

async function setup(envValues = {}) {
  const dbPath = tempDbPath()
  const supabase = await openLocalDb(dbPath)
  const env = envFrom(envValues)
  const post = (path, body, fetchImpl) => handleApp({
    request: new Request(`http://local.test/api${path}`, { method: 'POST', body: JSON.stringify(body) }),
    supabase,
    env,
    fetchImpl,
  })
  const get = (path) => handleApp({ request: new Request(`http://local.test/api${path}`), supabase, env })
  return { dbPath, supabase, post, get }
}

const userData = (body) => JSON.parse(body.messages[1].content.match(/<user_data>(.*)<\/user_data>/s)[1])

const readingStub = ({ reason = {}, portrait = 'AI 写的画像：我在小城，晚上是自己的。' } = {}) => {
  const stub = async (_url, init) => {
    const body = JSON.parse(init.body)
    stub.calls.push(body)
    const { directions } = userData(body)
    const content = JSON.stringify({ portrait, reasons: directions.map((d) => ({ id: d.id, why: `理由-${d.id}`, ...reason })) })
    return Response.json({ choices: [{ message: { content } }] })
  }
  stub.calls = []
  return stub
}

test('画像关键词和 3 条路由代码决定，AI 只写画像描述和理由', async () => {
  const { post } = await setup()
  const fetchImpl = readingStub()
  const response = await post('/assessment', { userId: randomUUID(), ...person, answers: ANSWERS, envy: '表姐开书店' }, fetchImpl)
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.deepEqual(data.top.map((d) => d.id), expected.top.map((d) => d.id))
  assert.ok(data.top.every((d) => d.why === `理由-${d.id}` && d.fit && d.day && d.cost && d.experiment))
  assert.deepEqual(data.portrait.keywords, expected.portrait.keywords)
  assert.equal(data.portrait.text, 'AI 写的画像：我在小城，晚上是自己的。')
  assert.equal(fetchImpl.calls.length, 1)
  const sent = userData(fetchImpl.calls[0])
  assert.deepEqual(sent.keywords, expected.portrait.keywords)
  assert.equal(sent.envy, '表姐开书店')
  assert.equal(sent.answers.length, QUESTIONS.length)
})

test('AI 写得不合规（超长、方向对不上、空）时画像和理由都用模板，结果照常返回', async () => {
  const cases = [{ reason: { why: '字'.repeat(61) } }, { reason: { id: 'invented' } }, { reason: { why: '' } }, { portrait: '字'.repeat(101) }, { portrait: '' }]
  for (const overrides of cases) {
    const { post } = await setup()
    const response = await post('/assessment', { userId: randomUUID(), ...person, answers: ANSWERS }, readingStub(overrides))
    assert.equal(response.status, 200)
    const { data } = await response.json()
    assert.equal(data.top.length, 3)
    assert.equal(data.portrait.text, expected.portrait.text)
    assert.ok(data.top.every((d) => d.why.startsWith('你想要')), JSON.stringify(data.top[0].why))
  }
})

test('AI 未配置或额度用完时，依然有画像和 3 条路', async () => {
  const supabase = await openLocalDb(tempDbPath())
  const unconfigured = await handleApp({
    request: new Request('http://local.test/api/assessment', {
      method: 'POST',
      body: JSON.stringify({ userId: randomUUID(), ...person, answers: ANSWERS }),
    }),
    supabase,
    env: () => undefined,
  })
  assert.equal(unconfigured.status, 200)
  const { data } = await unconfigured.json()
  assert.equal(data.portrait.text, expected.portrait.text)
  assert.ok(data.top[0].why.startsWith('你想要'))

  const noQuota = await setup({ AI_DAILY_LIMIT_GLOBAL: '1' })
  const userId = randomUUID()
  await noQuota.post('/assessment', { userId, ...person, answers: ANSWERS }, readingStub())
  const fetchImpl = readingStub()
  const limited = await noQuota.post('/assessment', { userId, ...person, answers: ANSWERS }, fetchImpl)
  assert.equal(limited.status, 200)
  assert.equal(fetchImpl.calls.length, 0)
  assert.ok((await limited.json()).data.top[0].why.startsWith('你想要'))
})

test('接口拒绝非法输入，且不调用 AI', async () => {
  const { post } = await setup()
  const fetchImpl = readingStub()
  const bad = [
    { userId: 'x', ...person, answers: ANSWERS },
    { userId: randomUUID(), ...person, grade: '', answers: ANSWERS },
    { userId: randomUUID(), ...person, major: 'x\ny', answers: ANSWERS },
    { userId: randomUUID(), ...person, statusNote: '字'.repeat(21), answers: ANSWERS },
    { userId: randomUUID(), ...person, isWorking: 'no', answers: ANSWERS },
    { userId: randomUUID(), ...person, answers: ANSWERS.slice(1) },
    { userId: randomUUID(), ...person, answers: [...ANSWERS.slice(0, -1), 9] },
    { userId: randomUUID(), ...person, answers: ANSWERS, envy: '字'.repeat(51) },
    { userId: randomUUID(), ...person, answers: ANSWERS, envy: 3 },
  ]
  for (const body of bad) assert.equal((await post('/assessment', body, fetchImpl)).status, 400)
  assert.equal(fetchImpl.calls.length, 0)
})

test('“羡慕谁的生活”里有危机信号：给求助渠道，不调用 AI', async () => {
  const { post } = await setup()
  const fetchImpl = readingStub()
  const result = await (await post('/assessment', { userId: randomUUID(), ...person, answers: ANSWERS, envy: '我不想活了' }, fetchImpl)).json()
  assert.equal(result.crisis, true)
  assert.ok(result.data.resources.length > 0)
  assert.equal(fetchImpl.calls.length, 0)
})

const onboardingBody = (direction, extra = {}) => ({
  userId: randomUUID(),
  ...person,
  goal5y: direction.title,
  painPoints: ['英语'],
  assessment: { answers: ANSWERS, directionId: direction.id },
  portrait: 'AI 写的画像：我在小城，晚上是自己的。',
  ...extra,
})

test('选了 3 条路之一：建档成功，A1/A2 拿到路和画像，档案返回画像和小试验，不存逐题答案', async () => {
  const { post, get, supabase } = await setup()
  const direction = expected.top[0]
  const fetchImpl = stubFetch([SKILLS_JSON, LETTER_JSON])
  const body = onboardingBody(direction)
  const response = await post('/onboarding', body, fetchImpl)
  assert.equal(response.status, 200)
  assert.ok(fetchImpl.calls.every((c) => c.body.messages[1].content.includes(direction.title)))
  assert.ok(fetchImpl.calls.every((c) => c.body.messages[1].content.includes(expected.portrait.keywords[0])))
  assert.ok(fetchImpl.calls[0].body.messages[1].content.includes('goalIsTentative'))

  const profile = (await (await get(`/profile/${body.userId}`)).json()).data
  assert.equal(profile.user.goal5y, direction.title)
  assert.equal(profile.user.direction.cost, direction.cost)
  assert.equal(profile.user.experiment, direction.experiment)
  assert.deepEqual(profile.user.lifePortrait, { keywords: expected.portrait.keywords, text: body.portrait })
  // 世界 → 角色集：选的路在前，后面是另外两条推荐路（SPEC 补充 v1.25 §6）
  assert.deepEqual(profile.user.pathIds, [direction.id, ...expected.top.filter((d) => d.id !== direction.id).map((d) => d.id)])

  const { data: row } = await supabase.from('app_user').select('assessment,life_portrait').eq('id', body.userId).maybeSingle()
  const saved = JSON.parse(row.assessment)
  assert.equal(saved.directionId, direction.id)
  assert.equal(saved.version, 2)
  assert.equal(saved.answers, undefined)
  assert.equal(JSON.parse(row.life_portrait).place, expected.portrait.place)
})

test('前端带回来的画像描述不合规（超长、带标签、危机信号）时，存代码算的模板', async () => {
  for (const portrait of ['字'.repeat(101), '<b>hi</b>', '我不想活了', 42]) {
    const { post, get } = await setup()
    const body = onboardingBody(expected.top[0], { portrait })
    assert.equal((await post('/onboarding', body, stubFetch([SKILLS_JSON, LETTER_JSON]))).status, 200)
    const profile = (await (await get(`/profile/${body.userId}`)).json()).data
    assert.equal(profile.user.lifePortrait.text, expected.portrait.text)
  }
})

test('不信任客户端：路不在结果内、名称对不上、答案非法都返回 400', async () => {
  const { post } = await setup()
  const outside = DIRECTIONS.find((d) => !expected.top.some((t) => t.id === d.id))
  const fetchImpl = stubFetch([SKILLS_JSON, LETTER_JSON])
  const bad = [
    onboardingBody(outside),
    onboardingBody(expected.top[0], { goal5y: '随便写一个目标' }),
    onboardingBody(expected.top[0], { assessment: { answers: ['x'], directionId: expected.top[0].id } }),
    onboardingBody(expected.top[0], { assessment: 'nope' }),
    // 答完题自己选的目标必须在直选列表里
    onboardingBody(expected.top[0], { assessment: { answers: ANSWERS, directionId: null } }),
  ]
  for (const body of bad) assert.equal((await post('/onboarding', body, fetchImpl)).status, 400)
  assert.equal(fetchImpl.calls.length, 0)
})

test('答完题后“我心里已经有一条路”：存下画像，小试验来自最接近的方向', async () => {
  const { post, get } = await setup()
  const body = onboardingBody({ title: '设计师' }, { assessment: { answers: ANSWERS, directionId: null }, goal5yDetail: '做游戏界面' })
  assert.equal((await post('/onboarding', body, stubFetch([SKILLS_JSON, LETTER_JSON]))).status, 200)
  const { user } = (await (await get(`/profile/${body.userId}`)).json()).data
  assert.equal(user.goal5y, '设计师')
  assert.equal(user.direction, null)
  assert.equal(user.experiment, directionForGoal('设计师').experiment)
  assert.deepEqual(user.lifePortrait.keywords, expected.portrait.keywords)
})

test('老的直接选目标仍然可用（没有画像）；“还没想好”已取消', async () => {
  const { post, get } = await setup()
  const fetchImpl = stubFetch([SKILLS_JSON, LETTER_JSON])
  const body = { userId: randomUUID(), ...person, goal5y: '工程师', painPoints: ['英语'] }
  assert.equal((await post('/onboarding', body, fetchImpl)).status, 200)
  const { user } = (await (await get(`/profile/${body.userId}`)).json()).data
  assert.equal(user.direction, null)
  assert.equal(user.lifePortrait, null)
  assert.equal(user.experiment, directionForGoal('工程师').experiment)
  assert.deepEqual(user.pathIds, [directionForGoal('工程师').id])
  assert.equal((await post('/onboarding', { ...body, userId: randomUUID(), goal5y: '还没想好' }, fetchImpl)).status, 400)
})

test('危机信号优先于选路', async () => {
  const { post, get } = await setup()
  const fetchImpl = stubFetch([SKILLS_JSON, LETTER_JSON])
  const body = onboardingBody(expected.top[0], { goal5yDetail: '我不想活了' })
  assert.equal((await (await post('/onboarding', body, fetchImpl)).json()).crisis, true)
  assert.equal(fetchImpl.calls.length, 0)
  assert.equal((await get(`/profile/${body.userId}`)).status, 404)
})
