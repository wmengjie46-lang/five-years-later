import { chatAsFutureSelf, extractSkills, generateDirectionContent, generateFirstLetter, testConnection, writeLifeReading } from './ai.mjs'
import { ASSESSMENT_VERSION, MAX_ENVY_LENGTH, MAX_PORTRAIT_LENGTH, QUESTIONS, directionForGoal, getDirection, isValidAnswers, scoreAssessment } from './assessment.mjs'
import { avatarSummary, handleAvatarImage, handleCreateAvatar, handleNextState } from './avatar.mjs'
import { LAST_CHAPTER, abilitiesUpTo, chapterOf } from './chapters.mjs'
import { loadConfig } from './config.mjs'
import { handleErase } from './erase.mjs'
import { handleFeishuCourses } from './feishu.mjs'
import { handleCreatePair, handleGetSettings, handleRedeemPair, handleSaveSettings } from './pair.mjs'
import { UUID, readJsonBody } from './http.mjs'
import { handleGetPresence, handleSavePresence } from './presence.mjs'
import { clientIp, reserveAiCalls, reserveChatCalls } from './limits.mjs'
import { GOALS, MAX_GOAL_DETAIL_LENGTH, MAX_PAIN_POINTS, PAIN_POINTS, cleanOption } from './options.mjs'
import { CRISIS_RESOURCES, hasCrisisSignal } from './safety.mjs'
import { readGrowth, writeGrowthStory } from './growth.mjs'

const MAX_BODY_BYTES = 16 * 1024
const ONBOARDING_AI_CALLS = 2

// 健康检查逐表确认：每张表及其一个已知列。
const TABLE_CHECKS = {
  app_user: 'id',
  avatar: 'user_id',
  avatar_image: 'user_id',
  skill: 'id',
  course_block: 'id',
  inbox_item: 'id',
  task: 'id',
  time_block: 'id',
  action_log: 'id',
  evidence: 'id',
  weekly_review: 'id',
  ai_usage: 'bucket',
  pair_code: 'code',
}

// 地址前缀：平台可能带 /functions/v1/app；线上网关实测转给函数的是 /app-<部署编号>（每次部署可能变，SPEC 补充 v1.52），
// 也兼容 /app；本地走 /api。/apifoo、/appfoo 这种不算前缀。
const ROUTE_PREFIXES = [/^\/functions\/v1\/app(?=\/|$)/, /^\/app(?:-[0-9a-z]+)?(?=\/|$)/, /^\/api(?=\/|$)/]

function routePath(pathname) {
  for (const prefix of ROUTE_PREFIXES) {
    const match = pathname.match(prefix)
    if (match) return routePath(pathname.slice(match[0].length) || '/')
  }
  return pathname
}

function parsePainPoints(raw) {
  try {
    const parsed = JSON.parse(raw || '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function loadProfile(supabase, userId) {
  const { data: user, error } = await supabase.from('app_user').select('*').eq('id', userId).maybeSingle()
  if (error) throw new Error('user_read_failed')
  // 先生成了形象、还没答完问题的用户只有一行空档案，不算建档。
  if (!user || !user.goal_5y) return null

  const { data: skills, error: skillsError } = await supabase.from('skill').select('*').eq('user_id', userId)
  if (skillsError) throw new Error('skills_read_failed')

  return {
    user: {
      id: user.id,
      grade: user.grade,
      major: user.major,
      isWorking: Boolean(user.is_working),
      statusNote: user.status_note ?? null,
      goal5y: user.goal_5y,
      goal5yDetail: user.goal_5y_detail,
      painPoints: parsePainPoints(user.pain_point),
      firstLetter: user.first_letter,
      direction: parseDirection(user.assessment),
      lifePortrait: parseLife(user.life_portrait),
      // 建档时间：前端用它算第几周、第几关（SPEC 补充 v1.23）
      createdAt: user.created_at ?? null,
      // 选的路和另外两条推荐路（世界 → 角色集用来算认识谁，SPEC 补充 v1.25 §6）
      pathIds: parsePathIds(user.assessment, user.goal_5y),
      // 这周先试的一件小事：来自选的路；直接选目标的，用方向库里最接近的那条。
      experiment: parseDirection(user.assessment)?.experiment ?? directionForGoal(user.goal_5y)?.experiment ?? null,
    },
    skills: (skills || []).map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      level: s.level,
      evidenceCount: s.evidence_count,
    })),
    letter: user.first_letter,
    avatar: await avatarSummary(supabase, userId),
  }
}

// AI 写的画像描述由前端带回来保存：只收短文本，有问题就用代码算的模板。
function cleanPortrait(text) {
  if (typeof text !== 'string') return null
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > MAX_PORTRAIT_LENGTH || /[\u0000-\u001f<>]/.test(trimmed) || hasCrisisSignal(trimmed)) return null
  return trimmed
}

// “想过的生活”的答案在服务端重新计分，不信任客户端传来的结果（SPEC 补充 v1.22）。
// directionId 为空表示答完题后自己直接选了目标；不为空时必须是这次给出的 3 条路之一。
function resolveAssessment(body) {
  const { assessment } = body
  if (assessment === undefined || assessment === null) return { record: null, direction: null, life: null }
  if (typeof assessment !== 'object' || !isValidAnswers(assessment.answers)) return null
  const result = scoreAssessment(assessment.answers, body.major)
  const hasDirection = assessment.directionId !== undefined && assessment.directionId !== null
  const direction = hasDirection ? result.top.find((item) => item.id === assessment.directionId) : null
  if (hasDirection && (!direction || direction.title !== body.goal5y)) return null
  const { portrait } = result
  return {
    direction,
    traits: result.traits,
    record: {
      version: ASSESSMENT_VERSION,
      dims: result.dims,
      values: result.values,
      traits: result.traits,
      directionId: direction?.id ?? null,
      topIds: result.top.map((item) => item.id),
    },
    life: {
      version: ASSESSMENT_VERSION,
      place: portrait.place,
      evening: portrait.evening,
      keywords: portrait.keywords,
      text: cleanPortrait(body.portrait) ?? portrait.text,
    },
  }
}

function parseDirection(raw) {
  if (!raw) return null
  try {
    const record = JSON.parse(raw)
    const direction = getDirection(record.directionId)
    return direction
      ? { title: direction.title, fit: direction.fit, day: direction.day, cost: direction.cost, experiment: direction.experiment, traits: record.traits }
      : null
  } catch {
    return null
  }
}

// 选的路在前，后面是测出来的另外两条；直接选目标的，只有方向库里最接近的那一条。
function parsePathIds(raw, goal) {
  const fallback = directionForGoal(goal)?.id
  try {
    const record = raw ? JSON.parse(raw) : null
    const top = Array.isArray(record?.topIds) ? record.topIds.filter((id) => getDirection(id)) : []
    const first = getDirection(record?.directionId)?.id ?? fallback
    return [...new Set([first, ...top].filter(Boolean))].slice(0, 3)
  } catch {
    return fallback ? [fallback] : []
  }
}

function parseLife(raw) {
  if (!raw) return null
  try {
    const life = JSON.parse(raw)
    return Array.isArray(life.keywords) && typeof life.text === 'string' ? { keywords: life.keywords, text: life.text } : null
  } catch {
    return null
  }
}

const statusText = (isWorking, statusNote) => statusNote || (isWorking ? '边工作边读书' : '全职上学')

// 阶段、专业、状态：选项或自己填的文字。statusNote 是状态选了“其他”时填的内容，没填是 null。
function readPerson(body) {
  const grade = cleanOption(body.grade)
  const major = cleanOption(body.major)
  const hasNote = body.statusNote !== undefined && body.statusNote !== null
  const statusNote = hasNote ? cleanOption(body.statusNote) : null
  if (!grade || !major || typeof body.isWorking !== 'boolean' || (hasNote && !statusNote)) return null
  return { grade, major, isWorking: body.isWorking, statusNote }
}

// 自己填的文字也要做危机检测。
const crisisIn = (body) => [body.goal5yDetail, body.grade, body.major, body.statusNote].some(hasCrisisSignal)

function aiProfile({ grade, major, isWorking, statusNote, goal5y, goal5yDetail, painPoints, assessment, life = assessment.life }) {
  return {
    grade,
    major,
    status: statusText(isWorking, statusNote),
    goal: goal5y,
    goalDetail: goal5yDetail || undefined,
    painPoints,
    // 目标来自测试：这是用户选的暂定方向，不是已经确定的人生决定。
    ...(assessment.direction && {
      goalIsTentative: true,
      interests: assessment.traits,
      typicalDay: assessment.direction.day,
    }),
    // 想过的生活（SPEC 补充 v1.22）：比职业目标更重要。
    ...(life && { lifeKeywords: life.keywords, portrait: life.text }),
  }
}

function validateOnboarding(body) {
  const { userId, goal5y, goal5yDetail, painPoints } = body
  const detail = goal5yDetail ?? ''
  const person = readPerson(body)
  if (!person) return null
  const assessment = resolveAssessment({ ...body, major: person.major })
  if (!assessment) return null
  const valid = typeof userId === 'string' && UUID.test(userId)
    && (Boolean(assessment.direction) || GOALS.includes(goal5y))
    && typeof detail === 'string' && detail.length <= MAX_GOAL_DETAIL_LENGTH
    && Array.isArray(painPoints) && painPoints.length >= 1 && painPoints.length <= MAX_PAIN_POINTS
    && new Set(painPoints).size === painPoints.length
    && painPoints.every((p) => PAIN_POINTS.includes(p))
  if (!valid) return null
  return { userId, ...person, goal5y, goal5yDetail: detail.trim(), painPoints, assessment }
}

async function handleOnboarding({ request, supabase, config, fetchImpl, json }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)

  // 危机检测放在最前面：这些文字不校验、不调用 AI，也不保存。
  if (crisisIn(body)) {
    return json({ success: true, crisis: true, data: { resources: CRISIS_RESOURCES } })
  }

  const input = validateOnboarding(body)
  if (!input) return json({ error: 'invalid_request' }, 400)

  // 已建档就直接返回，不再消耗 AI 调用。先生成形象的用户已经有一行空档案，这次把内容补上。
  const { data: row, error: rowError } = await supabase.from('app_user').select('id,goal_5y').eq('id', input.userId).maybeSingle()
  if (rowError) throw new Error('user_read_failed')
  if (row?.goal_5y) return json({ success: true, data: await loadProfile(supabase, input.userId) })

  const quota = await reserveAiCalls(supabase, config, { userId: input.userId, ip: clientIp(request) }, ONBOARDING_AI_CALLS)
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  const profile = aiProfile(input)
  const skills = await extractSkills(config, profile, fetchImpl)
  const letter = await generateFirstLetter(config, profile, skills, fetchImpl)

  const fields = {
    grade: input.grade,
    major: input.major,
    is_working: input.isWorking,
    status_note: input.statusNote,
    goal_5y: input.goal5y,
    goal_5y_detail: input.goal5yDetail || null,
    pain_point: JSON.stringify(input.painPoints),
    first_letter: letter,
    assessment: input.assessment.record ? JSON.stringify(input.assessment.record) : null,
    life_portrait: input.assessment.life ? JSON.stringify(input.assessment.life) : null,
  }

  let filledPlaceholder = Boolean(row)
  if (!filledPlaceholder) {
    const { error: userError } = await supabase.from('app_user').insert({ id: input.userId, ...fields })
    if (userError) {
      if (userError.code !== '23505') throw new Error('user_write_failed')
      // 并发：另一个请求已经建好了档案，或者刚刚生成形象建了空档案。
      const raced = await loadProfile(supabase, input.userId)
      if (raced) return json({ success: true, data: raced })
      filledPlaceholder = true
    }
  }
  if (filledPlaceholder) {
    const { error: updateError } = await supabase.from('app_user').update({ ...fields, updated_at: new Date().toISOString() }).eq('id', input.userId)
    if (updateError) throw new Error('user_write_failed')
    // 重复提交：另一个请求已经写好了能力，不再写第二份。
    const { data: written, error: writtenError } = await supabase.from('skill').select('id').eq('user_id', input.userId)
    if (writtenError) throw new Error('skills_read_failed')
    if (written?.length) return json({ success: true, data: await loadProfile(supabase, input.userId) })
  }

  const { error: skillError } = await supabase.from('skill').insert(skills.map((s) => ({
    id: crypto.randomUUID(),
    user_id: input.userId,
    name: s.name,
    description: s.description,
  })))
  if (skillError) {
    // 不留下只写了一半的档案，让用户可以重新提交。已经有形象的用户保留空档案（形象还挂在上面），只清空内容。
    if (filledPlaceholder) {
      await supabase.from('app_user').update(Object.fromEntries(Object.keys(fields).map((key) => [key, key === 'is_working' ? false : null]))).eq('id', input.userId)
    } else {
      await supabase.from('app_user').delete().eq('id', input.userId)
    }
    throw new Error('skill_write_failed')
  }

  return json({ success: true, data: await loadProfile(supabase, input.userId) })
}

// 换条路（SPEC 补充 v1.7、v1.22）：重写能力和信。有证据的能力保留，因为 evidence.skill_id 是级联删除，删了能力证据也没了。
// keepPath：重新答了“想过的生活”，但路先不换——只更新画像，不调用 AI。
async function handleChangeDirection({ request, supabase, config, fetchImpl, json }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)

  if (hasCrisisSignal(body.goal5yDetail)) {
    return json({ success: true, crisis: true, data: { resources: CRISIS_RESOURCES } })
  }

  const { userId, goal5y, goal5yDetail } = body
  const detailOk = goal5yDetail === undefined || goal5yDetail === null
    || (typeof goal5yDetail === 'string' && goal5yDetail.length <= MAX_GOAL_DETAIL_LENGTH)
  if (typeof userId !== 'string' || !UUID.test(userId) || !detailOk) return json({ error: 'invalid_request' }, 400)

  const { data: user, error: userError } = await supabase.from('app_user').select('*').eq('id', userId).maybeSingle()
  if (userError) throw new Error('user_read_failed')
  if (!user || !user.goal_5y) return json({ error: 'not_found' }, 404)

  if (body.keepPath === true) {
    const answered = resolveAssessment({ goal5y: user.goal_5y, assessment: { answers: body.assessment?.answers, directionId: null }, major: user.major, portrait: body.portrait })
    if (!answered?.life) return json({ error: 'invalid_request' }, 400)
    const { error } = await supabase.from('app_user').update({ life_portrait: JSON.stringify(answered.life), updated_at: new Date().toISOString() }).eq('id', userId)
    if (error) throw new Error('user_write_failed')
    return json({ success: true, changed: false, data: await loadProfile(supabase, userId) })
  }

  // 用档案里的专业重新计分，不信任客户端传来的。
  const assessment = resolveAssessment({ goal5y, assessment: body.assessment, major: user.major, portrait: body.portrait })
  if (!assessment || !(assessment.direction || GOALS.includes(goal5y))) return json({ error: 'invalid_request' }, 400)

  const sameGoal = user.goal_5y === goal5y
  const detail = goal5yDetail?.trim() || (sameGoal ? user.goal_5y_detail || '' : '')
  const answeredFields = assessment.record
    ? { assessment: JSON.stringify(assessment.record), life_portrait: JSON.stringify(assessment.life) }
    : {}

  if (sameGoal && detail === (user.goal_5y_detail || '')) {
    // 路没变就不花 AI 调用；如果这次重新答了题才选到它，只记下答题结果和画像。
    if (assessment.record) {
      const { error } = await supabase.from('app_user').update(answeredFields).eq('id', userId)
      if (error) throw new Error('user_write_failed')
    }
    return json({ success: true, changed: false, data: await loadProfile(supabase, userId) })
  }

  const quota = await reserveAiCalls(supabase, config, { userId, ip: clientIp(request) }, ONBOARDING_AI_CALLS)
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  const content = await generateDirectionContent(config, aiProfile({
    grade: user.grade,
    major: user.major,
    isWorking: Boolean(user.is_working),
    statusNote: user.status_note ?? null,
    goal5y,
    goal5yDetail: detail,
    painPoints: parsePainPoints(user.pain_point),
    assessment,
    // 这次没重新答题，就用档案里原来的画像
    life: assessment.life ?? parseLife(user.life_portrait),
  }), fetchImpl)
  if (!content) return json({ error: 'ai_unavailable' }, 503)

  const { data: oldSkills, error: skillsError } = await supabase.from('skill').select('id,name').eq('user_id', userId)
  if (skillsError) throw new Error('skills_read_failed')
  const { data: evidence, error: evidenceError } = await supabase.from('evidence').select('skill_id').eq('user_id', userId)
  if (evidenceError) throw new Error('evidence_read_failed')

  const provenIds = new Set((evidence || []).map((row) => row.skill_id))
  const kept = (oldSkills || []).filter((skill) => provenIds.has(skill.id))
  const removeIds = (oldSkills || []).filter((skill) => !provenIds.has(skill.id)).map((skill) => skill.id)
  const keptNames = new Set(kept.map((skill) => skill.name))
  const newRows = content.skills
    .filter((skill) => !keptNames.has(skill.name))
    .map((skill) => ({ id: crypto.randomUUID(), user_id: userId, name: skill.name, description: skill.description }))

  // 顺序：先加新能力，再改档案，最后删旧能力。中途失败时用户原来的内容还在。
  if (newRows.length > 0) {
    const { error } = await supabase.from('skill').insert(newRows)
    if (error) throw new Error('skill_write_failed')
  }
  const { error: updateError } = await supabase.from('app_user').update({
    goal_5y: goal5y,
    goal_5y_detail: detail || null,
    first_letter: content.letter,
    // 直接选目标、没重新答题时，清掉旧的方向记录（它指向的是旧的路），画像保留。
    assessment: assessment.record ? JSON.stringify(assessment.record) : null,
    ...(assessment.life && { life_portrait: JSON.stringify(assessment.life) }),
    updated_at: new Date().toISOString(),
  }).eq('id', userId)
  if (updateError) {
    if (newRows.length > 0) await supabase.from('skill').delete().in('id', newRows.map((row) => row.id))
    throw new Error('user_write_failed')
  }
  if (removeIds.length > 0) {
    const { error } = await supabase.from('skill').delete().in('id', removeIds)
    // 路已经换好了，这里失败只会多留几项旧能力，不让用户重做一遍。
    if (error) console.error('request_failed', { path: 'direction', code: 'old_skill_delete_failed' })
  }

  return json({ success: true, changed: true, data: await loadProfile(supabase, userId) })
}

// 答完“想过的生活”和“现在的你”之后：算画像和 3 条路，再请 AI 把画像和理由写成人话（SPEC 补充 v1.22）。
async function handleAssessment({ request, supabase, config, fetchImpl, json }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)

  const { userId, answers, envy } = body
  const person = readPerson(body)
  const envyOk = envy === undefined || envy === null || (typeof envy === 'string' && envy.length <= MAX_ENVY_LENGTH)
  if (typeof userId !== 'string' || !UUID.test(userId) || !person || !isValidAnswers(answers) || !envyOk) return json({ error: 'invalid_request' }, 400)
  // 自己写的“羡慕谁的生活”有危机信号：跳出角色给求助渠道，不发给 AI。
  if (hasCrisisSignal(envy)) return json({ success: true, crisis: true, data: { resources: CRISIS_RESOURCES } })
  const { grade, major, isWorking, statusNote } = person

  const result = scoreAssessment(answers, major)
  const { keywords } = result.portrait
  const fallback = {
    portrait: result.portrait.text,
    reasons: result.top.map((item) => ({ id: item.id, why: `你想要“${keywords[1]}”，也喜欢“${keywords[2]}”，而这条路${item.fit}。` })),
  }

  // 这几句话是锦上添花：额度用完时直接用模板，不让结果拿不到。
  // 自己填的阶段、专业、状态里有危机信号时也只用模板，不发给 AI；提示由建档提交时给出。
  const quota = crisisIn(body) ? { allowed: false } : await reserveAiCalls(supabase, config, { userId, ip: clientIp(request) }, 1)
  const reading = quota.allowed
    ? await writeLifeReading(config, {
        grade,
        major,
        status: statusText(isWorking, statusNote),
        keywords,
        answers: QUESTIONS.map((question, index) => ({
          question: question.text,
          answer: [answers[index]].flat().map((i) => question.options[i].text),
        })),
        envy: typeof envy === 'string' && envy.trim() ? envy.trim() : undefined,
        directions: result.top.map((item) => ({ id: item.id, title: item.title, fit: item.fit })),
      }, fallback, fetchImpl)
    : { portrait: fallback.portrait, reasons: new Map(fallback.reasons.map((r) => [r.id, r.why])) }

  return json({
    success: true,
    data: {
      clear: result.clear,
      traits: result.traits,
      portrait: { keywords, text: reading.portrait },
      top: result.top.map((item) => ({
        id: item.id,
        title: item.title,
        fit: item.fit,
        day: item.day,
        cost: item.cost,
        experiment: item.experiment,
        why: reading.reasons.get(item.id),
      })),
    },
  })
}

// 和分身聊天（SPEC 补充 v1.18）：只发最近几句，聊天记录本身不存服务端。
const MAX_CHAT_TEXT = 2000
const MAX_CHAT_HISTORY = 10
const MAX_HISTORY_TEXT = 500
const MAX_TODAY_ITEMS = 10

function readChat(body) {
  const { userId, text, history = [], progress = {}, chapter = 1 } = body ?? {}
  if (typeof userId !== 'string' || !UUID.test(userId)) return null
  if (!Number.isInteger(chapter) || chapter < 1 || chapter > LAST_CHAPTER) return null
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_CHAT_TEXT) return null
  if (!Array.isArray(history) || history.length > MAX_CHAT_HISTORY) return null
  const lines = history.map((item) => (
    (item?.from === 'me' || item?.from === 'pet') && typeof item.text === 'string' && item.text.length <= MAX_HISTORY_TEXT
      ? { from: item.from, text: item.text }
      : null
  ))
  if (lines.includes(null)) return null
  const today = Array.isArray(progress.today) ? progress.today : []
  if (today.length > MAX_TODAY_ITEMS || !today.every((item) => typeof item === 'string' && item.length <= 100)) return null
  return {
    userId,
    text: text.trim(),
    chapter,
    history: lines,
    progress: {
      coursesConfirmed: Boolean(progress.coursesConfirmed),
      hasTasks: Boolean(progress.hasTasks),
      today,
    },
  }
}

async function handleChat({ request, supabase, config, fetchImpl, json }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)
  const input = readChat(body)
  if (!input) return json({ error: 'invalid_request' }, 400)

  // 危机信号：跳出角色给求助渠道，这句话不发给 AI。
  if (hasCrisisSignal(input.text)) {
    return json({ success: true, crisis: true, data: { resources: CRISIS_RESOURCES } })
  }

  const quota = await reserveChatCalls(supabase, config, { userId: input.userId, ip: clientIp(request) })
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)

  const profile = await loadProfile(supabase, input.userId)
  const user = profile?.user
  const result = await chatAsFutureSelf(config, {
    profile: user
      ? {
          grade: user.grade,
          major: user.major,
          status: statusText(user.isWorking, user.statusNote),
          goal: user.direction?.title || user.goal5y,
          goalDetail: user.goal5yDetail || null,
          painPoints: user.painPoints,
          lifeKeywords: user.lifePortrait?.keywords,
          portrait: user.lifePortrait?.text,
        }
      : null,
    // 章节（SPEC 补充 v1.25 §8）：这一章说话的方式和已经解锁的本事。章节由前端算，只影响语气，不影响数据。
    stage: (() => {
      const chapter = chapterOf(input.chapter)
      return { chapter: chapter.n, name: chapter.title, tone: chapter.tone, abilities: abilitiesUpTo(chapter.n) }
    })(),
    history: input.history,
    progress: input.progress,
    message: input.text,
  }, fetchImpl)

  // AI 没回上来时 data 为空，前端退回原来的规则回复。
  return json({ success: true, data: result.error ? null : result.data })
}

// 成长线的小故事（SPEC 补充 v1.36）：AI 写不出来时 data 为空，前端用备用文字
async function handleGrowth({ request, supabase, config, fetchImpl, json, isUserId }) {
  const { body, tooLarge, invalid } = await readJsonBody(request, MAX_BODY_BYTES)
  if (tooLarge) return json({ error: 'payload_too_large' }, 413)
  if (invalid) return json({ error: 'invalid_request' }, 400)
  const input = readGrowth(body, isUserId)
  if (!input) return json({ error: 'invalid_request' }, 400)
  const quota = await reserveChatCalls(supabase, config, { userId: input.userId, ip: clientIp(request) })
  if (!quota.allowed) return json({ error: 'rate_limited' }, 429)
  const result = await writeGrowthStory(config, input, fetchImpl)
  return json({ success: true, data: result.error ? null : { story: result.data.story.trim() } })
}

// 社交页的匿名统计（SPEC 补充 v1.23）：只用生活画像的关键词和选的路，在服务端算好再返回。
// 人数不到 MIN_GROUP 的数字一律不返回，返回里没有任何用户 ID 或文字。
export const MIN_GROUP = 5
const MAX_SOCIAL_ROWS = 5000

async function handleSocial({ supabase, json }, userId) {
  const { data: rows, error } = await supabase.from('app_user').select('id,goal_5y,life_portrait').limit(MAX_SOCIAL_ROWS)
  if (error) throw new Error('social_read_failed')
  const mine = parseLife((rows || []).find((row) => row.id === userId)?.life_portrait)
  if (!mine) return json({ success: true, data: { hasPortrait: false } })

  const peers = (rows || [])
    .filter((row) => row.id !== userId && row.goal_5y)
    .map((row) => ({ goal: row.goal_5y, words: parseLife(row.life_portrait)?.keywords }))
    .filter((peer) => Array.isArray(peer.words))
  const shown = (count) => (count >= MIN_GROUP ? count : null)
  const similar = peers.filter((peer) => peer.words.filter((word) => mine.keywords.includes(word)).length >= 2)
  const tally = new Map()
  for (const peer of similar) tally.set(peer.goal, (tally.get(peer.goal) || 0) + 1)
  const paths = similar.length >= MIN_GROUP
    ? [...tally].filter(([, count]) => count >= MIN_GROUP).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([title, count]) => ({ title, count }))
    : []

  return json({
    success: true,
    data: {
      hasPortrait: true,
      keywords: mine.keywords,
      peers: shown(peers.length),
      byKeyword: mine.keywords.map((word) => ({ word, count: shown(peers.filter((peer) => peer.words.includes(word)).length) })),
      similar: shown(similar.length),
      paths,
    },
  })
}

async function handleHealth({ supabase, config, json }) {
  const checks = await Promise.all(Object.entries(TABLE_CHECKS).map(async ([table, column]) => {
    try {
      const { error } = await supabase.from(table).select(column).limit(1)
      return !error
    } catch {
      return false
    }
  }))
  const databaseOk = checks.every(Boolean)
  const aiConfigured = config.missing.length === 0
  const ok = databaseOk && aiConfigured
  return json({
    status: ok ? 'ok' : 'degraded',
    database: databaseOk ? 'connected' : 'unavailable',
    ai: aiConfigured ? 'configured' : 'not_configured',
    // 没配形象接口时还能选预设形象，所以不算故障。
    image: config.image.configured ? 'configured' : 'not_configured',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  }, ok ? 200 : 503)
}

// env 由入口注入（线上 Deno.env，本地 process.env）；fetchImpl 只在测试时替换。
export async function handleApp({ request, supabase, env, fetchImpl }) {
  const config = loadConfig(env)
  const origin = request.headers.get('origin')
  const corsHeaders = origin && config.allowedOrigins.includes(origin)
    ? {
        'access-control-allow-origin': origin,
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type',
        vary: 'Origin',
      }
    : {}
  const json = (body, status = 200) => Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store', ...corsHeaders },
  })

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders })

  const path = routePath(new URL(request.url).pathname)
  const context = { request, supabase, config, env, fetchImpl, json, cors: corsHeaders, isUserId: (id) => typeof id === 'string' && UUID.test(id) }

  try {
    if (path === '/' && request.method === 'GET') {
      return json({ message: '五年后的我 API 运行中' })
    }
    if (path === '/health' && request.method === 'GET') {
      return await handleHealth(context)
    }
    if (path === '/test-ai' && request.method === 'GET' && config.debugRoutes) {
      const quota = await reserveAiCalls(supabase, config, { userId: 'debug', ip: clientIp(request) }, 1)
      if (!quota.allowed) return json({ error: 'rate_limited' }, 429)
      return json(await testConnection(config, fetchImpl))
    }
    if (path === '/calendar/feishu' && request.method === 'GET') {
      return await handleFeishuCourses({ ...context, fetchImpl: fetchImpl ?? fetch })
    }
    if (path === '/direction' && request.method === 'POST') {
      return await handleChangeDirection(context)
    }
    if (path === '/chat' && request.method === 'POST') {
      return await handleChat(context)
    }
    if (path === '/growth' && request.method === 'POST') {
      return await handleGrowth(context)
    }
    if (path === '/assessment' && request.method === 'POST') {
      return await handleAssessment(context)
    }
    if (path === '/onboarding' && request.method === 'POST') {
      return await handleOnboarding(context)
    }
    if (path.startsWith('/profile/') && request.method === 'GET') {
      const userId = path.slice('/profile/'.length)
      if (!UUID.test(userId)) return json({ error: 'invalid_request' }, 400)
      const profile = await loadProfile(supabase, userId)
      return profile ? json({ success: true, data: profile }) : json({ error: 'not_found' }, 404)
    }
    if (path.startsWith('/social/') && request.method === 'GET') {
      const userId = path.slice('/social/'.length)
      if (!UUID.test(userId)) return json({ error: 'invalid_request' }, 400)
      return await handleSocial(context, userId)
    }
    if (path === '/pair' && request.method === 'POST') {
      return await handleCreatePair(context)
    }
    if (path === '/pair/redeem' && request.method === 'POST') {
      return await handleRedeemPair(context)
    }
    if (path === '/settings' && request.method === 'POST') {
      return await handleSaveSettings(context)
    }
    if (path.startsWith('/settings/') && request.method === 'GET') {
      const userId = path.slice('/settings/'.length)
      if (!UUID.test(userId)) return json({ error: 'invalid_request' }, 400)
      return await handleGetSettings({ ...context, userId })
    }
    // 删除我的全部数据（v1.48）
    if (path === '/erase' && request.method === 'POST') {
      return await handleErase(context)
    }
    // 网页在不在（v1.45）：网页报，桌宠读
    if (path === '/presence' && request.method === 'POST') {
      return await handleSavePresence(context)
    }
    if (path.startsWith('/presence/') && request.method === 'GET') {
      const userId = path.slice('/presence/'.length)
      if (!UUID.test(userId)) return json({ error: 'invalid_request' }, 400)
      return await handleGetPresence({ ...context, userId })
    }
    if (path === '/avatar' && request.method === 'POST') {
      return await handleCreateAvatar(context)
    }
    const avatarOnly = path.match(/^\/avatar\/([^/]+)$/)
    if (avatarOnly && request.method === 'GET') {
      // 建档前先生成形象时，页面刷新后用它找回已经生成的形象。
      if (!UUID.test(avatarOnly[1])) return json({ error: 'invalid_request' }, 400)
      return json({ success: true, avatar: await avatarSummary(supabase, avatarOnly[1]) })
    }
    const avatarRoute = path.match(/^\/avatar\/([^/]+)\/(?:(next-state)|image\/([^/]+))$/)
    if (avatarRoute) {
      const [, userId, nextState, state] = avatarRoute
      if (!UUID.test(userId)) return json({ error: 'invalid_request' }, 400)
      if (nextState && request.method === 'POST') return await handleNextState({ ...context, userId })
      if (state && request.method === 'GET') return await handleAvatarImage({ ...context, userId, state })
    }
    // 带上函数实际收到的地址（v1.51）：线上排查网关转过来的路径用，只回给发请求的人，不记日志
    return json({ error: 'not_found', path: new URL(request.url).pathname.slice(0, 200) }, 404)
  } catch (error) {
    // 只记录错误代码，不记录请求内容和数据库错误原文。
    console.error('request_failed', { path: path.split('/')[1], code: error?.message })
    return json({ error: 'service_unavailable' }, 503)
  }
}
