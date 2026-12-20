// 飞书「课表」日历当课表（SPEC 补充 v1.31）：只读。用飞书自建应用的身份（tenant_access_token）读应用名下叫「课表」的日历，
// 把一段日期里的日程转成本周页用的课。日历由应用建、用户是所有者，用户在飞书里改课，这里读到的就跟着变。
//
// 环境变量：FEISHU_APP_ID、FEISHU_APP_SECRET（应用凭证）；FEISHU_OWNER_USER_ID（谁能看到这份课表：本产品里那个人的用户 ID）；
// FEISHU_CALENDAR_NAME（可选，默认「课表」）。课表是个人信息，线上接口公开可访问，所以只返回给 FEISHU_OWNER_USER_ID 这一个人。
const BASE = 'https://open.feishu.cn/open-apis'
const TIMEZONE_OFFSET_MS = 8 * 3600 * 1000 // 课表按北京时间（没有夏令时）
const MAX_RANGE_DAYS = 62
const TIMEOUT_MS = 10000

export function feishuConfig(env) {
  const appId = env('FEISHU_APP_ID') || ''
  const appSecret = env('FEISHU_APP_SECRET') || ''
  return {
    configured: Boolean(appId && appSecret),
    appId,
    appSecret,
    ownerUserId: env('FEISHU_OWNER_USER_ID') || '',
    calendarName: env('FEISHU_CALENDAR_NAME') || '课表',
  }
}

// 应用令牌缓存（2 小时有效，提前 5 分钟换）
let cached = null

async function call(fetchImpl, method, path, token, body) {
  const response = await fetchImpl(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const result = await response.json().catch(() => ({}))
  if (result.code !== 0) {
    const error = new Error(`feishu ${path} code=${result.code ?? response.status}`)
    error.feishuCode = result.code ?? response.status
    throw error
  }
  return result
}

async function tenantToken(fetchImpl, feishu, now = Date.now()) {
  if (cached && cached.appId === feishu.appId && cached.expiresAt > now) return cached.token
  const result = await call(fetchImpl, 'POST', '/auth/v3/tenant_access_token/internal', null, { app_id: feishu.appId, app_secret: feishu.appSecret })
  cached = { appId: feishu.appId, token: result.tenant_access_token, expiresAt: now + (Number(result.expire) || 7200) * 1000 - 300_000 }
  return cached.token
}

export const resetFeishuCache = () => {
  cached = null
}

async function findCalendar(fetchImpl, token, name) {
  let page = ''
  do {
    const result = await call(fetchImpl, 'GET', `/calendar/v4/calendars?page_size=50${page ? `&page_token=${encodeURIComponent(page)}` : ''}`, token)
    const hit = (result.data?.calendar_list ?? []).find((calendar) => calendar.summary === name)
    if (hit) return hit.calendar_id
    page = result.data?.has_more ? result.data.page_token : ''
  } while (page)
  return null
}

const pad = (n) => String(n).padStart(2, '0')
// 秒级时间戳 → 北京时间的日期和时刻
export function localParts(timestampSeconds) {
  const date = new Date(Number(timestampSeconds) * 1000 + TIMEZONE_OFFSET_MS)
  return {
    date: `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`,
    time: `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`,
  }
}
// 北京时间某天 0 点的秒级时间戳
const dayStart = (day) => Math.floor((Date.parse(`${day}T00:00:00Z`) - TIMEZONE_OFFSET_MS) / 1000)

// 飞书日程 → 课。跨天和全天的日程不当课。
export function toCourses(events) {
  return events
    .filter((event) => event.status !== 'cancelled' && event.start_time?.timestamp && event.end_time?.timestamp)
    .map((event) => {
      const start = localParts(event.start_time.timestamp)
      const end = localParts(event.end_time.timestamp)
      return { id: event.event_id, title: event.summary || '（没有标题）', location: event.location?.name || '', date: start.date, start: start.time, end: end.time, endDate: end.date }
    })
    .filter((course) => course.endDate === course.date)
    .map(({ endDate, ...course }) => course)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

// GET /calendar/feishu?userId=…&from=YYYY-MM-DD&to=YYYY-MM-DD（to 不含）
export async function handleFeishuCourses({ request, json, env, fetchImpl = fetch, isUserId }) {
  const feishu = feishuConfig(env)
  if (!feishu.configured) return json({ configured: false })
  const url = new URL(request.url)
  const userId = url.searchParams.get('userId')
  const from = url.searchParams.get('from') ?? ''
  const to = url.searchParams.get('to') ?? ''
  // 不是这份课表的主人：当作没接飞书，不说明原因
  if (!isUserId(userId) || !feishu.ownerUserId || userId !== feishu.ownerUserId) return json({ configured: false })
  if (!DAY.test(from) || !DAY.test(to) || to <= from || (dayStart(to) - dayStart(from)) / 86400 > MAX_RANGE_DAYS) {
    return json({ error: 'invalid_range' }, 400)
  }
  try {
    const token = await tenantToken(fetchImpl, feishu)
    const calendarId = await findCalendar(fetchImpl, token, feishu.calendarName)
    if (!calendarId) return json({ configured: true, success: false, error: 'calendar_not_found', calendar: feishu.calendarName })
    const events = []
    let page = ''
    do {
      const query = `page_size=100&start_time=${dayStart(from)}&end_time=${dayStart(to)}${page ? `&page_token=${encodeURIComponent(page)}` : ''}`
      const result = await call(fetchImpl, 'GET', `/calendar/v4/calendars/${encodeURIComponent(calendarId)}/events?${query}`, token)
      events.push(...(result.data?.items ?? []))
      page = result.data?.has_more ? result.data.page_token : ''
    } while (page)
    const courses = toCourses(events).filter((course) => course.date >= from && course.date < to)
    return json({ configured: true, success: true, calendar: feishu.calendarName, courses })
  } catch (error) {
    // 不把飞书的报错原文和令牌带出去，只给错误码
    console.error('feishu_courses_failed', { code: error.feishuCode ?? 'network' })
    return json({ configured: true, success: false, error: 'feishu_failed', code: error.feishuCode ?? 'network' }, 502)
  }
}
