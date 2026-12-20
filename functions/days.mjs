// 每天的核心循环（SPEC 补充 v1.25 §1.7）：晚上一问、落空追问、日子记录。
// 前后端共用的纯函数：原型阶段数据存在本机原型进度里，接后端时按 day_log / want_item 建表（v1.25 §7）。
// 这里只算“该不该问、问哪个、算不算选过的日子”，不碰存储。

export const DAY_STATUSES = ['chosen_plan', 'chosen_other', 'pushed', 'undecided']
export const STATUS_LABELS = {
  chosen_plan: '按计划做了',
  chosen_other: '换成了别的想做的事',
  pushed: '被推着过完了',
  undecided: '还没想好',
}

export const FEELINGS = ['great', 'ok', 'tired', 'unsure']
export const FEELING_LABELS = { great: '很开心', ok: '还不错', tired: '有点累', unsure: '说不清' }
export const FEELING_ICONS = { great: '😊', ok: '🙂', tired: '😮‍💨', unsure: '😶' }

export const DAY_SOURCES = ['evening', 'gap', 'chat', 'manual']

// 落空追问的四个选项；最后一项接到“换成了别的想做的事”
export const GAP_REASONS = ['太累了', '时间不够', '太难了', '去做别的想做的事了']
export const GAP_OTHER = GAP_REASONS[3]

export const MAX_NOTE_LENGTH = 50
export const MAX_WANT_LENGTH = 20
export const DEFAULT_EVENING_AT = '21:30'

// 选过的日子：按计划做了，或者换成了别的想做的事（两种都算）
export const isChosen = (status) => status === 'chosen_plan' || status === 'chosen_other'

// 本地日期 YYYY-MM-DD（按用户自己的时区，一天从 0 点算）
export function dateKey(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number)
  return dateKey(new Date(y, m - 1, d + n))
}

export function daysBetween(fromKey, toKey) {
  const [y1, m1, d1] = fromKey.split('-').map(Number)
  const [y2, m2, d2] = toKey.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

export const hhmm = (date = new Date()) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

// 一句话：去掉首尾空白和换行，限 50 字；空的返回 null
export function cleanNote(text) {
  if (typeof text !== 'string') return null
  const clean = text.replace(/[\r\n\t]+/g, ' ').replace(/[<>]/g, '').trim()
  if (!clean) return null
  return [...clean].slice(0, MAX_NOTE_LENGTH).join('')
}

export function cleanWant(text) {
  if (typeof text !== 'string') return null
  const clean = text.replace(/[\r\n\t<>]+/g, ' ').trim()
  if (!clean) return null
  return [...clean].slice(0, MAX_WANT_LENGTH).join('')
}

const entries = (dayLog) => Object.values(dayLog || {})

// 选过的日子数。includeSimulated=false 时不算模拟数据（统计和奖励都不算，决策 6）。
export function chosenCount(dayLog, { includeSimulated = true } = {}) {
  return entries(dayLog).filter((day) => isChosen(day.status) && (includeSimulated || !day.isSimulated)).length
}

// 最近 3 天（含今天）选过的日子占比：第三幕前决定光的亮度，第三幕起决定表情
export function recentChosenRatio(dayLog, today, days = 3) {
  let chosen = 0
  for (let i = 0; i < days; i++) {
    const day = dayLog?.[addDays(today, -i)]
    if (day && isChosen(day.status)) chosen++
  }
  return chosen / days
}

// 晚上一问：同一天只问一次；错过了，第二天打开时补问一句“昨天呢？”，只补一天。
// prompted 是已经问过的标记（evening:日期、catchup:日期）。since 是建档那天，那之前不补问。
// 返回 { kind: 'evening' | 'catchup', day } 或 null。
/**
 * @param {{ dayLog?: Record<string, any>, prompted?: string[], today: string, now: string, eveningAt?: string, since?: string | null }} args
 * @returns {{ kind: 'evening' | 'catchup', day: string } | null}
 */
export function eveningPrompt({ dayLog = {}, prompted = [], today, now, eveningAt = DEFAULT_EVENING_AT, since = null }) {
  const asked = new Set(prompted)
  const yesterday = addDays(today, -1)
  const yesterdayCounts = !since || since <= yesterday
  if (yesterdayCounts && !dayLog[yesterday] && !asked.has(`catchup:${yesterday}`) && !asked.has(`evening:${today}`)) {
    return { kind: 'catchup', day: yesterday }
  }
  if (!dayLog[today] && now >= eveningAt && !asked.has(`evening:${today}`)) return { kind: 'evening', day: today }
  return null
}

// 落空追问：时间块结束时还没“开始”（没有任何记录），问一次。每天最多 1 次，一天落空好几个只问最近的那个。
// 今天已经有日子记录了（比如晚上一问答过），不再追问。
/**
 * @template {{ id: string, start: string, end: string }} B
 * @param {{ blocks?: B[], logs?: Record<string, any>, dayLog?: Record<string, any>, prompted?: string[], today: string, now: string }} args
 * @returns {B | null}
 */
export function gapPrompt({ blocks = [], logs = {}, dayLog = {}, prompted = [], today, now }) {
  if (dayLog[today] || prompted.includes(`gap:${today}`)) return null
  const missed = blocks.filter((block) => block.end <= now && !logs[block.id])
  if (missed.length === 0) return null
  return missed.reduce((latest, block) => (block.end > latest.end ? block : latest))
}

// “下午那 20 分钟英语没动，去干嘛了？”
export function gapQuestion(block) {
  const [h] = block.start.split(':').map(Number)
  const part = h < 12 ? '上午' : h < 18 ? '下午' : '晚上'
  const toMin = (t) => t.split(':').reduce((a, b, i) => (i === 0 ? Number(b) * 60 : a + Number(b)), 0)
  const minutes = toMin(block.end) - toMin(block.start)
  const what = block.title.split('：')[0]
  return `${part}那 ${minutes} 分钟${what}没动，去干嘛了？`
}

// TA 的一句回应（A10 的模板，≤ 30 字）：只引用你刚说的内容，不评价。
export function dayReply(entry) {
  if (entry.status === 'pushed') return '辛苦了。那天我可能会记不太清。'
  if (entry.status === 'undecided') return '好，想好了再告诉我。'
  const note = entry.note && [...entry.note].length <= 12 ? `“${entry.note}”` : null
  switch (entry.feeling) {
    case 'great':
      return note ? `${note}，听起来真好。我记下了。` : '听起来真好，我记下了。'
    case 'ok':
      return note ? `${note}，还不错就好。` : '还不错就好，我记下了。'
    case 'tired':
      return '有点累也算数，早点休息。'
    default:
      return note ? `${note}，说不清也没关系。` : '说不清也没关系，我记下了。'
  }
}

// 时间线上的符号：● 选过的日子；○ 被推着过完了；· 还没想好或没回答
export const dayMark = (entry) => (!entry ? '·' : isChosen(entry.status) ? '●' : entry.status === 'pushed' ? '○' : '·')

// 聊天里顺手采集：像“今天去滑雪了”这样说今天做了什么。只是猜，确认后才写入。
const RECORD_PATTERN = /^(今天|今儿|刚刚|刚才)(.{0,4})(去|跑去|和|跟|在|做了|学了|看了|吃了|练了|画了|写了|读了)(.{1,30})(了|啦|呢|！|!|。)?$/

export function recordGuess(text) {
  const clean = typeof text === 'string' ? text.trim() : ''
  if (clean.length > MAX_NOTE_LENGTH || !RECORD_PATTERN.test(clean)) return null
  return cleanNote(clean.replace(/^(今天|今儿|刚刚|刚才)/, '').replace(/[。！!]$/, ''))
}

// 数据库时间（没写时区时按 UTC，SQLite 的 CURRENT_TIMESTAMP 是 UTC）→ 本地日期
export function dayOfTimestamp(text) {
  if (!text) return null
  const raw = String(text)
  const iso = /[zZ]$|[+-]\d\d:?\d\d$/.test(raw) ? raw : `${raw.replace(' ', 'T')}Z`
  const time = Date.parse(iso)
  return Number.isNaN(time) ? null : dateKey(new Date(time))
}
