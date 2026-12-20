// 章节（SPEC 补充 v1.25 §1、v1.26）：序章 → 第一幕 出发 → 第二幕 动摇 → 第三幕 到达 → 之后（旅伴）。
// 替代 v1.23 的按周关卡（levels.mjs）。前后端共用：
// 前端算现在在哪一章、显示形象阶段和标题卡；后端把这一章的语气和已经解锁的本事交给 AI。
// 推进条件只看“建档后第几天”和“选过的日子数”，两个都要满足；只满足时间时 TA 不催，也不提示还差几天。
import { VALUE_WORDS } from './assessment.mjs'
import { addDays, chosenCount, daysBetween, isChosen } from './days.mjs'

// 第一幕就有的本事（v1.25 §1.2）
const BASE_ABILITIES = ['收群消息拆成任务', '按课表空档排时间', '到点准备好第一步', '晚上问你今天是不是自己选的', '计划落空时问你去干嘛了']

export const CHAPTERS = [
  {
    n: 0,
    // 界面上“这一幕里的 TA”
    about: '还没有样子，只是一团光。',
    id: 'prologue',
    name: '回来',
    title: '序章 · 回来',
    tone: '你刚回来，还没有样子，只是一团光。好奇、轻声，多问少说。',
    unlocks: [],
    enter: [],
    idle: ['我还没有样子。', '先听听你的。'],
  },
  {
    n: 1,
    // 界面上“这一幕里的 TA”
    about: '像教练：认真，什么都想帮你排好，但不催你。',
    id: 'act1',
    name: '出发',
    title: '第一幕 · 出发',
    tone: '你像教练：认真，什么都想帮 TA 排好，但语气平和、不催、不急。偶尔提起你带回来的清单（比如“清单上写着 6:30 起床，今天几点起的？”），但不训人、不说教。',
    unlocks: [],
    enter: ['……能看见了。', '原来我那时候，是这个样子。', '我们从今天开始。'],
    idle: ['今天先做哪一件？我都排好了。', '清单上写着 6:30 起床，今天几点起的？', '有新的群消息直接发我。'],
  },
  {
    n: 2,
    // 界面上“这一幕里的 TA”
    about: '开始迟疑：问得比说得多，常问你“怎么样？”。',
    id: 'act2',
    name: '动摇',
    title: '第二幕 · 动摇',
    tone: '你开始迟疑：问得比说得多，不再拿清单说事；会追问 TA “怎么样？心情怎么样？”。',
    unlocks: ['记得你选过的那些日子（记忆碎片）', '把想做清单里的事排进周末'],
    enter: ['……这一天，我记得。', '这个……我一直留着。'],
    idle: ['今天怎么样？心情怎么样？', '想做清单里的事，要不要排进周末？', '那天你说的话，我还记得。'],
  },
  {
    n: 3,
    // 界面上“这一幕里的 TA”
    about: '想明白了：话少，温和。',
    id: 'act3',
    name: '到达',
    title: '第三幕 · 到达',
    tone: '你想明白了：话少，温和。不再当教练，TA 想去哪儿你陪着去。',
    unlocks: [],
    enter: ['这张我也留着。那是我以前的样子。'],
    idle: ['我在。', '今天想怎么过，你说了算。'],
  },
  {
    n: 4,
    // 界面上“这一幕里的 TA”
    about: '像老搭档：少指挥，多问你怎么想。',
    id: 'after',
    name: '旅伴',
    title: '之后 · 旅伴',
    tone: '你们像老搭档：少指挥，多问 TA 自己怎么想，把决定留给 TA；不再提清单。',
    unlocks: [],
    enter: ['接下来我不当教练了。你想去哪儿，我陪你去。'],
    idle: ['这周你想怎么过？你先说。', '下一段路想去哪儿？', '回头看看，已经走了挺远。'],
  },
]

export const LAST_CHAPTER = CHAPTERS.length - 1
export const chapterOf = (n) => CHAPTERS.find((chapter) => chapter.n === n) ?? CHAPTERS[1]

// 到这一章为止的本事（序章没有本事）
export const abilitiesUpTo = (n) => (n < 1 ? [] : [...BASE_ABILITIES, ...CHAPTERS.filter((chapter) => chapter.n <= n).flatMap((chapter) => chapter.unlocks)])

// 推进条件（v1.25 §1.6）。第 1 天是建档那天。
export const ADVANCE = {
  1: { fromDay: 15, chosen: 5 },
  2: { fromDay: 29, chosen: 12 },
}
export const SEGMENT_DAYS = 28

export const dayNumber = (startDay, today) => daysBetween(startDay, today) + 1

// 现在该在哪一章：章节只往前走，不因为删了日子记录退回去。第三幕 → 之后要读完信、点【一起往前走】。
export function nextChapter({ chapter, startDay, today, dayLog, letterRead = false }) {
  let n = Math.max(1, chapter)
  const day = dayNumber(startDay, today)
  const chosen = chosenCount(dayLog)
  while (ADVANCE[n] && day >= ADVANCE[n].fromDay && chosen >= ADVANCE[n].chosen) n++
  if (n === 3 && letterRead) n = 4
  return n
}

// 之后：每 28 天一段路，从进入“之后”那天算起。第 1 段从 1 开始。
export function segmentOf(afterDay, today) {
  if (!afterDay) return 1
  return Math.floor(Math.max(0, daysBetween(afterDay, today)) / SEGMENT_DAYS) + 1
}

// 段名（A16 的备用）：“第 N 段路”
export const segmentTitle = (n, name = null) => (name ? `第 ${n} 段路 · ${name}` : `第 ${n} 段路`)

// 形象阶段（v1.26 §2）
export const STAGES = ['prologue', 'act1', 'act2', 'act3', 'after']
export const stageOf = (chapter) => STAGES[Math.min(Math.max(chapter, 0), LAST_CHAPTER)]

// 第三幕起的表情：最近 3 天选过的日子占比
export function moodOfRatio(ratio) {
  if (ratio >= 2 / 3) return 'happy'
  if (ratio >= 1 / 3) return 'focus'
  return 'tired'
}

// 第三幕之前，状态只表现为光的亮度：最近 3 天选过的日子越多越亮（0.35～1）
export const brightnessOfRatio = (ratio) => 0.35 + 0.65 * Math.min(1, Math.max(0, ratio))

// 光的颜色：生活画像里最看重的价值观（v1.25 §2）
export const LIGHT_COLORS = {
  stable: '#f3c69a', // 暖杏
  grow: '#7ccfb8', // 青绿
  free: '#f6a25a', // 暖橙
  impact: '#f2a3c4', // 樱粉
}
export const DEFAULT_LIGHT = '#c9b8f0'
export function lightOf(keywords) {
  const word = Array.isArray(keywords) ? keywords[1] : null
  const value = Object.entries(VALUE_WORDS).find(([, text]) => text === word)?.[0]
  return value ? LIGHT_COLORS[value] : DEFAULT_LIGHT
}

// 演示：快进到下一章（v1.25 §1.6）。把建档日往前挪，并在空着的日子里补上标“模拟”的记录，
// 让时间和选过的日子都够数。模拟的日子不进统计和奖励（决策 6）。
// 第三幕没有时间条件（读完信才往前走），这里不挪；“之后”每次快进到下一段路。
const SIM_PATTERN = [
  { status: 'chosen_plan', feeling: 'ok' },
  { status: 'chosen_other', note: '去图书馆待了一下午', feeling: 'great' },
  { status: 'chosen_plan', feeling: 'tired' },
  { status: 'pushed' },
  { status: 'chosen_other', note: '和室友去吃了火锅', feeling: 'great' },
  { status: 'undecided' },
  { status: 'chosen_plan', feeling: 'ok' },
]

/**
 * @param {{ chapter: number, startDay: string, today: string, dayLog: Record<string, any>, demoDays?: number, afterDay?: string | null }} args
 * @returns {{ extra: number, demoDays: number, simulated: any[] }}
 */
export function demoForward({ chapter, startDay, today, dayLog, demoDays = 0, afterDay = null }) {
  let extra = chapter >= 4
    ? SEGMENT_DAYS - (Math.max(0, daysBetween(afterDay ?? today, today)) % SEGMENT_DAYS)
    : ADVANCE[chapter]
      ? Math.max(0, ADVANCE[chapter].fromDay - dayNumber(startDay, today))
      : 0
  let start = addDays(startDay, -extra)
  const need = ADVANCE[chapter]?.chosen ?? 0
  const simulated = []
  let chosen = chosenCount(dayLog)
  let index = 0
  for (let day = start; day < today; day = addDays(day, 1)) {
    if (dayLog[day]) continue
    const pattern = SIM_PATTERN[index++ % SIM_PATTERN.length]
    // 选过的日子已经够数后，剩下的空日子照样补上（让时间线看起来连续），但不再特意补“选过的”
    const entry = { day, source: 'manual', isSimulated: true, createdAt: '', note: null, feeling: null, feelingNote: null, ...pattern }
    simulated.push(entry)
    if (isChosen(entry.status)) chosen++
  }
  // 极少数情况下（真实记录里很多“被推着”）仍不够：把模拟的日子改成选过的
  for (const entry of simulated) {
    if (chosen >= need) break
    if (!isChosen(entry.status)) {
      entry.status = 'chosen_plan'
      entry.feeling = 'ok'
      chosen++
    }
  }
  // 还不够（真实的日子几乎都是“被推着”）：再往前多挪几天，补上选过的日子
  while (chosen < need) {
    extra++
    start = addDays(start, -1)
    if (dayLog[start]) continue
    simulated.unshift({ day: start, source: 'manual', isSimulated: true, createdAt: '', note: null, feeling: 'ok', feelingNote: null, status: 'chosen_plan' })
    chosen++
  }
  const nextDemoDays = demoDays + extra
  // extra：这次往前挪了几天（“之后”的段落起点也要跟着挪）
  return { extra, demoDays: nextDemoDays, simulated }
}
