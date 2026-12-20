import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DIMENSIONS, DIRECTIONS, MAX_PORTRAIT_LENGTH, QUESTIONS, VALUES, directionForGoal, isValidAnswers, scoreAssessment } from '../../functions/assessment.mjs'
import { GOALS, MAJORS } from '../../functions/options.mjs'

// “想过的生活”（SPEC 补充 v1.22）：题目、计分、画像都由代码决定。

// 固定种子的伪随机，结果可复现。
function random(seed) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

const pickOne = (next, n) => Math.floor(next() * n)

function randomAnswers(next) {
  return QUESTIONS.map((q) => {
    if (q.kind !== 'multi') return pickOne(next, q.options.length)
    const count = 1 + pickOne(next, q.max)
    const all = q.options.map((_, i) => i).sort(() => next() - 0.5)
    return all.slice(0, count).sort((a, b) => a - b)
  })
}

// 每道题都尽量选给某个维度加分的回答；价值观题选给 value 加分的那个。
function answersFavoring(dim, value = 'grow') {
  return QUESTIONS.map((q) => {
    const matching = q.options.map((o, i) => (o.dims?.[dim] || o.values?.[value] ? i : -1)).filter((i) => i >= 0)
    if (q.kind === 'multi') return matching.length ? matching.slice(0, q.max) : [0]
    return matching[0] ?? 0
  })
}

test('题库结构：题型合法，每个选项都有用处', () => {
  assert.equal(QUESTIONS.length, 8)
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length)
  for (const question of QUESTIONS) {
    assert.ok(['single', 'pair', 'multi'].includes(question.kind), question.id)
    if (question.kind === 'pair') assert.equal(question.options.length, 2, question.id)
    if (question.kind === 'multi') assert.ok(question.max >= 1 && question.max < question.options.length, question.id)
    for (const option of question.options) {
      assert.ok(option.dims || option.values || option.key, option.text)
      assert.ok(Object.keys(option.dims ?? {}).every((key) => key in DIMENSIONS), option.text)
      assert.ok(Object.keys(option.values ?? {}).every((key) => key in VALUES), option.text)
    }
  }
})

test('题库均衡：每个兴趣维度能拿到的最高分最多差 1 分，不偏向任何方向', () => {
  const best = Object.fromEntries(Object.keys(DIMENSIONS).map((key) => [key, 0]))
  for (const question of QUESTIONS) {
    for (const key of Object.keys(DIMENSIONS)) {
      const points = question.options.map((o) => o.dims?.[key] ?? 0).sort((a, b) => b - a)
      best[key] += question.kind === 'multi' ? points.slice(0, question.max).reduce((a, b) => a + b, 0) : points[0]
    }
  }
  const values = Object.values(best)
  assert.ok(Math.max(...values) - Math.min(...values) <= 1, JSON.stringify(best))
})

test('方向库：内容完整，字段合法，ID 和名称不重复，且不与直选目标重名', () => {
  assert.equal(new Set(DIRECTIONS.map((d) => d.id)).size, DIRECTIONS.length)
  assert.equal(new Set(DIRECTIONS.map((d) => d.title)).size, DIRECTIONS.length)
  for (const item of DIRECTIONS) {
    assert.ok(item.fit && item.day && item.experiment, item.id)
    assert.ok(item.cost && item.cost.length <= 40, `${item.id} 要付出什么：${item.cost}`)
    assert.ok(item.majors.every((major) => MAJORS.includes(major)), item.id)
    assert.ok(Object.keys(item.dims).every((key) => key in DIMENSIONS), item.id)
    assert.ok(!GOALS.includes(item.title) || item.title === '产品经理', item.title)
  }
})

test('每个直选目标都对应到方向库里的一条，拿得到“这周先试一件小事”', () => {
  for (const goal of GOALS) assert.ok(directionForGoal(goal)?.experiment, goal)
  assert.equal(directionForGoal('不存在'), null)
})

test('计分是确定的：同样的回答得到同样的结果和画像', () => {
  const answers = randomAnswers(random(7))
  assert.deepEqual(scoreAssessment(answers, '设计'), scoreAssessment(answers, '设计'))
})

test('每种倾向都能得到对应的方向', () => {
  const expected = { build: 'tech', analyze: 'data', create: 'design', help: 'people', lead: 'business', organize: 'order' }
  for (const [dim, family] of Object.entries(expected)) {
    const result = scoreAssessment(answersFavoring(dim), '其他')
    assert.equal(result.traits[0], DIMENSIONS[dim])
    assert.equal(result.clear, true)
    assert.ok(result.top.some((d) => d.family === family), `${dim}: ${result.top.map((d) => d.id)}`)
  }
})

test('结果总是 3 条路，同一类最多 2 条', () => {
  const next = random(11)
  for (let i = 0; i < 2000; i++) {
    const result = scoreAssessment(randomAnswers(next), MAJORS[i % MAJORS.length])
    assert.equal(result.top.length, 3)
    const families = result.top.map((d) => d.family)
    assert.ok(families.every((f) => families.filter((x) => x === f).length <= 2))
  }
})

test('方向库里没有“永远不会出现”或“几乎总出现”的方向', () => {
  const next = random(23)
  const seen = new Map(DIRECTIONS.map((d) => [d.id, 0]))
  const runs = 20000
  for (let i = 0; i < runs; i++) {
    for (const item of scoreAssessment(randomAnswers(next), MAJORS[i % MAJORS.length]).top) {
      seen.set(item.id, seen.get(item.id) + 1)
    }
  }
  for (const [id, count] of seen) {
    assert.ok(count > 0, `${id} 从未出现`)
    assert.ok(count / runs < 0.35, `${id} 出现比例过高：${(count / runs).toFixed(2)}`)
  }
})

test('专业只微调，不会把人框死：同样的回答换专业，至少还有相同的方向', () => {
  const next = random(31)
  for (let i = 0; i < 500; i++) {
    const answers = randomAnswers(next)
    const designIds = scoreAssessment(answers, '设计').top.map((d) => d.id)
    const scienceIds = scoreAssessment(answers, '理科').top.map((d) => d.id)
    assert.ok(designIds.some((id) => scienceIds.includes(id)), `${designIds} / ${scienceIds}`)
  }
})

test('价值观会影响结果：同样的兴趣，选“稳定”比选“自由”得到更多稳定型方向', () => {
  const next = random(41)
  const preferring = (answers, value) => QUESTIONS.map((q, i) => {
    const index = q.options.findIndex((o) => o.values?.[value] && !o.dims)
    return index === -1 ? answers[i] : index
  })
  const countStable = (answers) => scoreAssessment(answers, '其他').top.filter((d) => d.value === 'stable').length
  let whenStable = 0
  let whenFree = 0
  for (let i = 0; i < 2000; i++) {
    const answers = randomAnswers(next)
    whenStable += countStable(preferring(answers, 'stable'))
    whenFree += countStable(preferring(answers, 'free'))
  }
  assert.ok(whenStable > whenFree, `${whenStable} / ${whenFree}`)
})

test('回答分散时标记为倾向不明确', () => {
  const index = (id, text) => QUESTIONS.find((q) => q.id === id).options.findIndex((o) => o.text === text)
  const answers = QUESTIONS.map((q) => (q.kind === 'multi' ? [0] : 0))
  answers[QUESTIONS.findIndex((q) => q.id === 'afternoon')] = index('afternoon', '一个人专注地做东西')
  answers[QUESTIONS.findIndex((q) => q.id === 'known-needed')] = index('known-needed', '被身边几个人需要')
  answers[QUESTIONS.findIndex((q) => q.id === 'flow')] = [index('flow', '写东西'), index('flow', '钻研一个问题'), index('flow', '把东西整理得井井有条')]
  assert.equal(scoreAssessment(answers, '其他').clear, false)
})

test('生活画像：三个关键词，描述不超长，同样的回答画像一样', () => {
  const next = random(53)
  for (let i = 0; i < 3000; i++) {
    const answers = randomAnswers(next)
    const { portrait } = scoreAssessment(answers, '其他')
    assert.equal(portrait.keywords.length, 3)
    assert.ok(portrait.keywords.every((word) => typeof word === 'string' && word.length > 0))
    assert.ok(portrait.text.length <= MAX_PORTRAIT_LENGTH, portrait.text)
    assert.deepEqual(scoreAssessment(answers, '理科').portrait, portrait)
  }
})

test('画像的地点只来自第 1 题，不参与选路', () => {
  const base = randomAnswers(random(61))
  const placeIndex = QUESTIONS.findIndex((q) => q.id === 'place')
  const tops = QUESTIONS[placeIndex].options.map((_, i) => {
    const answers = base.map((a, j) => (j === placeIndex ? i : a))
    return scoreAssessment(answers, '其他')
  })
  assert.ok(tops.every((r) => JSON.stringify(r.top) === JSON.stringify(tops[0].top)))
  assert.equal(new Set(tops.map((r) => r.portrait.keywords[0])).size, QUESTIONS[placeIndex].options.length)
})

test('答案校验', () => {
  const ok = QUESTIONS.map((q) => (q.kind === 'multi' ? [0] : 0))
  const flow = QUESTIONS.findIndex((q) => q.kind === 'multi')
  const withFlow = (value) => ok.map((a, i) => (i === flow ? value : a))
  assert.equal(isValidAnswers(ok), true)
  assert.equal(isValidAnswers(withFlow([0, 2, 4])), true)
  assert.equal(isValidAnswers(withFlow([])), false)
  assert.equal(isValidAnswers(withFlow([0, 1, 2, 3])), false)
  assert.equal(isValidAnswers(withFlow([1, 1])), false)
  assert.equal(isValidAnswers(withFlow(0)), false)
  assert.equal(isValidAnswers(ok.map((a, i) => (i === 0 ? [0] : a))), false)
  assert.equal(isValidAnswers(ok.slice(1)), false)
  assert.equal(isValidAnswers([...ok.slice(0, -1), 9]), false)
  assert.equal(isValidAnswers([...ok.slice(0, -1), -1]), false)
  assert.equal(isValidAnswers([...ok.slice(0, -1), 0.5]), false)
  assert.equal(isValidAnswers([...ok.slice(0, -1), '0']), false)
  assert.equal(isValidAnswers('0000'), false)
  assert.equal(isValidAnswers(undefined), false)
})
