import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { QUESTIONS, scoreAssessment } from '../../functions/assessment.mjs'
import { handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { LETTER_JSON, SKILLS_JSON, envFrom, stubFetch, tempDbPath } from '../helpers.mjs'

const NEW_SKILLS = JSON.stringify({
  skills: ['新能力一', '新能力二', '新能力三', '新能力四', '新能力五'].map((name) => ({ name, description: '新说明' })),
})
const NEW_LETTER = JSON.stringify({ letter: '这是新方向的信。' })
const happyAi = () => stubFetch([NEW_SKILLS, NEW_LETTER])

// “想过的生活”的一组答案（SPEC 补充 v1.22）：单选、二选一是下标，多选是下标数组。
const lifeAnswers = (pick = () => 1) => QUESTIONS.map((q, i) => (q.kind === 'multi' ? [pick(i) % q.options.length] : pick(i) % q.options.length))

async function setup(envValues = {}, onboarding = {}) {
  const supabase = await openLocalDb(tempDbPath())
  const env = envFrom(envValues)
  const post = (path, body, { fetchImpl, db = supabase } = {}) => handleApp({
    request: new Request(`http://local.test/api${path}`, { method: 'POST', body: JSON.stringify(body) }),
    supabase: db,
    env,
    fetchImpl,
  })
  const userId = randomUUID()
  const created = await post('/onboarding', {
    userId,
    grade: '大三',
    major: '理科',
    isWorking: true,
    goal5y: '工程师',
    goal5yDetail: '原来的说明',
    painPoints: ['英语'],
    ...onboarding,
  }, { fetchImpl: stubFetch([SKILLS_JSON, LETTER_JSON]) })
  assert.equal(created.status, 200)
  const profile = async () => (await (await handleApp({
    request: new Request(`http://local.test/api/profile/${userId}`),
    supabase,
    env,
  })).json()).data
  return { supabase, userId, post, profile }
}

test('换方向：目标、能力和信都换新，形象不动', async () => {
  const { post, userId, profile, supabase } = await setup()
  await supabase.from('avatar').insert({ user_id: userId, base_image_url: 'preset:cat' })
  const fetchImpl = happyAi()
  const response = await post('/direction', { userId, goal5y: '设计师', goal5yDetail: '想做品牌' }, { fetchImpl })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.changed, true)
  assert.equal(fetchImpl.calls.length, 2)
  assert.ok(fetchImpl.calls[0].body.messages[1].content.includes('设计师'))
  assert.ok(fetchImpl.calls[0].body.messages[1].content.includes('边工作边读书'), '用档案里的身份')

  const data = await profile()
  assert.equal(data.user.goal5y, '设计师')
  assert.equal(data.user.goal5yDetail, '想做品牌')
  assert.equal(data.letter, '这是新方向的信。')
  assert.deepEqual(data.skills.map((s) => s.name).sort(), ['新能力一', '新能力三', '新能力二', '新能力五', '新能力四'].sort())
  assert.equal(data.avatar.presetId, 'cat')
})

test('换方向时更新 updated_at', async () => {
  const { post, userId, supabase } = await setup()
  const old = '2020-01-01T00:00:00.000Z'
  await supabase.from('app_user').update({ updated_at: old }).eq('id', userId)
  await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi() })
  const { data } = await supabase.from('app_user').select('updated_at').eq('id', userId).maybeSingle()
  assert.notEqual(data.updated_at, old)
})

test('换到新目标且没写说明时，清掉旧目标的说明', async () => {
  const { post, userId, profile } = await setup()
  await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi() })
  assert.equal((await profile()).user.goal5yDetail, null)
})

test('重新答题换路：记下选的路和画像；再直接选别的目标时清掉路的记录，画像保留', async () => {
  const { post, userId, profile } = await setup()
  const answers = lifeAnswers()
  const { top, portrait } = scoreAssessment(answers, '理科')
  const body = { userId, goal5y: top[0].title, assessment: { answers, directionId: top[0].id }, portrait: '新的画像' }
  const fetchImpl = happyAi()
  assert.equal((await post('/direction', body, { fetchImpl })).status, 200)
  assert.ok(fetchImpl.calls.every((c) => c.body.messages[1].content.includes(portrait.keywords[0])))
  const changed = (await profile()).user
  assert.equal(changed.experiment, top[0].experiment)
  assert.deepEqual(changed.lifePortrait, { keywords: portrait.keywords, text: '新的画像' })

  const again = happyAi()
  assert.equal((await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: again })).status, 200)
  // 没重新答题时，A1/A2 用档案里原来的画像
  assert.ok(again.calls.every((c) => c.body.messages[1].content.includes('新的画像')))
  const after = (await profile()).user
  assert.equal(after.direction, null)
  assert.equal(after.lifePortrait.text, '新的画像')
})

test('路先不换，只更新画像：不调用 AI，路和内容都不变', async () => {
  const { post, userId, profile } = await setup()
  const before = await profile()
  const answers = lifeAnswers((i) => i)
  const fetchImpl = happyAi()
  const response = await post('/direction', { userId, keepPath: true, assessment: { answers }, portrait: '只换画像' }, { fetchImpl })
  assert.equal((await response.json()).changed, false)
  assert.equal(fetchImpl.calls.length, 0)
  const after = await profile()
  assert.equal(after.user.goal5y, before.user.goal5y)
  assert.equal(after.letter, before.letter)
  assert.deepEqual(after.skills, before.skills)
  assert.deepEqual(after.user.lifePortrait, { keywords: scoreAssessment(answers, '理科').portrait.keywords, text: '只换画像' })

  assert.equal((await post('/direction', { userId, keepPath: true, assessment: { answers: ['x'] } }, { fetchImpl })).status, 400)
  assert.equal((await post('/direction', { userId: randomUUID(), keepPath: true, assessment: { answers } }, { fetchImpl })).status, 404)
})

test('用档案里的专业计分：客户端伪造专业拿不到结果之外的方向', async () => {
  const { post, userId, profile } = await setup()
  // 找一组答案：某个方向在“设计”专业的结果里，但不在档案专业“理科”的结果里。
  let answers
  let outside
  for (let seed = 0; seed < 4 ** 4 && !outside; seed++) {
    answers = lifeAnswers((index) => (seed >> (index % 4) * 2) & 3)
    const realTop = scoreAssessment(answers, '理科').top
    outside = scoreAssessment(answers, '设计').top.find((d) => !realTop.includes(d))
  }
  assert.ok(outside, '要能找到因专业不同而不同的结果')
  const fetchImpl = happyAi()
  const forged = await post('/direction', {
    userId,
    major: '设计',
    goal5y: outside.title,
    assessment: { answers, directionId: outside.id },
  }, { fetchImpl })
  assert.equal(forged.status, 400)
  assert.equal(fetchImpl.calls.length, 0)
  assert.equal((await profile()).user.goal5y, '工程师')
})

test('目标和说明都没变：不调用 AI，内容不变', async () => {
  const { post, userId, profile } = await setup()
  const before = await profile()
  const fetchImpl = happyAi()
  for (const body of [
    { userId, goal5y: '工程师' },
    { userId, goal5y: '工程师', goal5yDetail: '' },
    { userId, goal5y: '工程师', goal5yDetail: ' 原来的说明 ' },
  ]) {
    const response = await post('/direction', body, { fetchImpl })
    assert.equal((await response.json()).changed, false)
  }
  assert.equal(fetchImpl.calls.length, 0)
  assert.deepEqual(await profile(), before)
})

test('重新答题选到相同的路：只记下结果和画像，不调用 AI', async () => {
  const answers = lifeAnswers()
  const direction = scoreAssessment(answers, '理科').top[0]
  const { post, userId, profile, supabase } = await setup()
  await supabase.from('app_user').update({ goal_5y: direction.title, goal_5y_detail: null }).eq('id', userId)
  const before = await profile()
  assert.equal(before.user.direction, null)
  const fetchImpl = happyAi()
  const response = await post('/direction', {
    userId,
    goal5y: direction.title,
    assessment: { answers, directionId: direction.id },
  }, { fetchImpl })
  assert.equal((await response.json()).changed, false)
  assert.equal(fetchImpl.calls.length, 0)
  const after = await profile()
  assert.equal(after.user.direction.title, direction.title)
  assert.deepEqual(after.user.lifePortrait.keywords, scoreAssessment(answers, '理科').portrait.keywords)
  assert.deepEqual(after.skills, before.skills)
  assert.equal(after.letter, before.letter)
})

test('只改说明也算换方向，会重写内容', async () => {
  const { post, userId, profile } = await setup()
  const response = await post('/direction', { userId, goal5y: '工程师', goal5yDetail: '想做机器人' }, { fetchImpl: happyAi() })
  assert.equal((await response.json()).changed, true)
  assert.equal((await profile()).user.goal5yDetail, '想做机器人')
})

test('AI 失败时什么都不改，也不换成备用文案', async () => {
  const failures = {
    '拆能力失败': stubFetch([() => new Response('x', { status: 500 })]),
    '拆能力不合规': stubFetch(['{"skills":[]}']),
    '只有拆能力失败，写信成功': stubFetch(['{"skills":[]}', '{"skills":[]}', NEW_LETTER]),
    '写信失败': stubFetch([NEW_SKILLS, () => new Response('x', { status: 500 })]),
  }
  for (const [name, fetchImpl] of Object.entries(failures)) {
    const { post, userId, profile } = await setup()
    const before = await profile()
    const response = await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl })
    assert.equal(response.status, 503, name)
    assert.deepEqual(await profile(), before, name)
  }
})

test('危机信号：不调用 AI、不保存，内容不变', async () => {
  const { post, userId, profile } = await setup()
  const before = await profile()
  const fetchImpl = happyAi()
  const response = await post('/direction', { userId, goal5y: '设计师', goal5yDetail: '我不想活了' }, { fetchImpl })
  const result = await response.json()
  assert.equal(result.crisis, true)
  assert.ok(result.data.resources.some((r) => r.contact === '12356'))
  assert.equal(fetchImpl.calls.length, 0)
  assert.deepEqual(await profile(), before)
})

test('额度用完返回 429，内容不变', async () => {
  const { post, userId, profile } = await setup({ AI_DAILY_LIMIT_PER_USER: '2' })
  const before = await profile()
  const fetchImpl = happyAi()
  const response = await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl })
  assert.equal(response.status, 429)
  assert.equal(fetchImpl.calls.length, 0)
  assert.deepEqual(await profile(), before)
})

test('非法输入和未知用户', async () => {
  const { post, userId } = await setup()
  const fetchImpl = happyAi()
  const cases = [
    [400, { userId: "x' OR '1'='1", goal5y: '设计师' }],
    [400, { userId, goal5y: '不存在的目标' }],
    [400, { userId, goal5y: '还没想好' }],
    [400, { userId, goal5y: '设计师', goal5yDetail: '字'.repeat(201) }],
    [400, { userId, goal5y: '设计师', goal5yDetail: 123 }],
    [400, { userId, goal5y: '后端工程师' }],
    [404, { userId: randomUUID(), goal5y: '设计师' }],
  ]
  for (const [status, body] of cases) {
    assert.equal((await post('/direction', body, { fetchImpl })).status, status, JSON.stringify(body))
  }
  assert.equal(fetchImpl.calls.length, 0)
})

async function seedEvidence(supabase, userId, skillId) {
  await supabase.from('task').insert({ id: `${userId}-t`, user_id: userId, title: 't', type: 'other', est_minutes: 10, skill_id: skillId })
  const { error } = await supabase.from('evidence').insert({ id: `${userId}-e`, user_id: userId, task_id: `${userId}-t`, skill_id: skillId, summary: '做过的事' })
  assert.equal(error, null)
}

test('有证据的能力和证据都保留，其他旧能力删除；重名的新能力不重复', async () => {
  const { post, userId, profile, supabase } = await setup()
  const before = await profile()
  const proven = before.skills[0]
  await seedEvidence(supabase, userId, proven.id)

  const sameName = JSON.stringify({
    skills: [proven.name, '新能力二', '新能力三', '新能力四', '新能力五'].map((name) => ({ name, description: '新说明' })),
  })
  await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: stubFetch([sameName, NEW_LETTER]) })

  const names = (await profile()).skills.map((s) => s.name)
  assert.equal(names.filter((n) => n === proven.name).length, 1)
  assert.ok(names.includes('新能力二'))
  for (const old of before.skills.slice(1)) assert.ok(!names.includes(old.name), old.name)
  const { data: evidence } = await supabase.from('evidence').select('*').eq('user_id', userId)
  assert.equal(evidence.length, 1)
  assert.equal(evidence[0].skill_id, proven.id)
})

test('证据计数字段不准时，也不会误删有证据的能力', async () => {
  const { post, userId, profile, supabase } = await setup()
  const proven = (await profile()).skills[0]
  await seedEvidence(supabase, userId, proven.id)
  await supabase.from('skill').update({ evidence_count: 0 }).eq('id', proven.id)
  await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi() })
  assert.equal((await supabase.from('evidence').select('*').eq('user_id', userId)).data.length, 1)
})

test('写新能力失败：原内容不变', async () => {
  const { post, userId, profile, supabase } = await setup()
  const before = await profile()
  const db = {
    from(table) {
      const query = supabase.from(table)
      if (table === 'skill') query.insert = () => Promise.resolve({ data: null, error: { code: 'X', message: 'boom-detail' } })
      return query
    },
  }
  const response = await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi(), db })
  assert.equal(response.status, 503)
  assert.ok(!(await response.text()).includes('boom-detail'))
  assert.deepEqual(await profile(), before)
})

test('改档案失败：撤销新能力，原内容不变', async () => {
  const { post, userId, profile, supabase } = await setup()
  const before = await profile()
  const db = {
    from(table) {
      const query = supabase.from(table)
      if (table === 'app_user') {
        const real = query.update.bind(query)
        query.update = (values) => (values.first_letter
          ? { eq: () => Promise.resolve({ data: null, error: { code: 'X' } }) }
          : real(values))
      }
      return query
    },
  }
  assert.equal((await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi(), db })).status, 503)
  const after = await profile()
  assert.equal(after.user.goal5y, '工程师')
  assert.deepEqual(after.skills.map((s) => s.id).sort(), before.skills.map((s) => s.id).sort())
})

test('删旧能力失败：方向已换好，返回成功并记录错误代码', async () => {
  const { post, userId, profile, supabase } = await setup()
  const db = {
    from(table) {
      const query = supabase.from(table)
      if (table === 'skill') query.delete = () => ({ in: () => Promise.resolve({ data: null, error: { code: 'X' } }) })
      return query
    },
  }
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  let response
  try {
    response = await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi(), db })
  } finally {
    console.error = original
  }
  assert.equal(response.status, 200)
  assert.equal((await profile()).user.goal5y, '设计师')
  assert.ok(JSON.stringify(logged).includes('old_skill_delete_failed'))
})

test('换方向不影响其他用户', async () => {
  const { post, userId, supabase } = await setup()
  const otherId = randomUUID()
  await post('/onboarding', { userId: otherId, grade: '大一', major: '文科', isWorking: false, goal5y: '创业', painPoints: ['论文'] }, { fetchImpl: stubFetch([SKILLS_JSON, LETTER_JSON]) })
  const before = (await supabase.from('skill').select('*').eq('user_id', otherId)).data
  await post('/direction', { userId, goal5y: '设计师' }, { fetchImpl: happyAi() })
  assert.deepEqual((await supabase.from('skill').select('*').eq('user_id', otherId)).data, before)
  assert.equal((await supabase.from('app_user').select('goal_5y').eq('id', otherId).maybeSingle()).data.goal_5y, '创业')
})
