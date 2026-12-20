// 可点击原型的示例数据：全部写死，接上后端后逐步替换。
// 示例周跟着真实日期走（SPEC 补充 v1.26）：显示当前这一周，示例课程和时间块按星期几摆放，日子记录才对得上。
import { addDays, dateKey } from '../../../functions/days.mjs'
export type TaskType = 'english' | 'paper' | 'review' | 'group' | 'other'
export type PackType = 'english' | 'paper' | 'review' | 'message'

export interface SampleTask {
  id: string
  title: string
  type: TaskType
  deadline: string | null
  deadlineConfirmed: boolean
  estMinutes: number
  skillIndex: number
  quote: string
  isHabit: boolean
}

export interface CourseBlock {
  weekday: number
  start: string
  end: string
  title: string
  location?: string
}

export interface TimeBlock {
  id: string
  taskId: string
  date: string
  weekday: number
  start: string
  end: string
  title: string
  pack: PackType
}

export const TYPE_LABELS: Record<TaskType, string> = {
  english: '英语',
  paper: '论文',
  review: '复习',
  group: '小组',
  other: '其他',
}

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
// 这一周的周一（本地日期）。页面打开时算一次；跨过午夜要刷新页面才会换到新的一天。
const NOW = new Date()
export const TODAY_WEEKDAY = (NOW.getDay() + 6) % 7
export const TODAY = dateKey(NOW)
const MONDAY = addDays(TODAY, -TODAY_WEEKDAY)
// 每天的完整日期（YYYY-MM-DD），日子记录用它
export const WEEK_DAYS: string[] = Array.from({ length: 7 }, (_, i) => addDays(MONDAY, i))
// 显示用的 MM-DD
export const WEEK_DATES: string[] = WEEK_DAYS.map(day => day.slice(5))

// 示例群消息里的日期跟着今天算（v1.46）：周一到周四打开，报告是这周五；周五以后打开，整体挪到下周，DDL 不会一出来就过期。
const LATE_IN_WEEK = TODAY_WEEKDAY >= 4
const BASE = addDays(MONDAY, LATE_IN_WEEK ? 7 : 0)
const REPORT_DAY = addDays(BASE, 4)
const SHOW_DAY = addDays(BASE, 9)
const THESIS_DAY = addDays(BASE, 11)
const DELAY_DAY = addDays(THESIS_DAY, 2)
const cn = (day: string) => `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`
const mmdd = (day: string) => day.slice(5)

export const SAMPLE_MESSAGE = `【用户研究课程通知】各位同学：
1. 小组报告请在周五（${cn(REPORT_DAY)}）22:00 前提交到学习通，每组一份；
2. 下周三（${cn(SHOW_DAY)}）课上每组做 10 分钟展示；
3. 毕业论文开题报告初稿请在 ${Number(THESIS_DAY.slice(5, 7))} 月 ${Number(THESIS_DAY.slice(8))} 日前发给各自导师。
另外，英语六级报名时间学校另行通知，请留意教务处公告。`

export const SAMPLE_HABIT = '我想每周练 3 次英语'

export const SAMPLE_TASKS: SampleTask[] = [
  {
    id: 't1',
    title: '提交用户研究小组报告',
    type: 'group',
    deadline: `${mmdd(REPORT_DAY)} 22:00`,
    deadlineConfirmed: true,
    estMinutes: 120,
    skillIndex: 1,
    quote: `小组报告请在周五（${cn(REPORT_DAY)}）22:00 前提交到学习通，每组一份`,
    isHabit: false,
  },
  {
    id: 't2',
    title: '准备 10 分钟课堂展示',
    type: 'group',
    deadline: `${mmdd(SHOW_DAY)} 课上`,
    deadlineConfirmed: false,
    estMinutes: 90,
    skillIndex: 2,
    quote: `下周三（${cn(SHOW_DAY)}）课上每组做 10 分钟展示`,
    isHabit: false,
  },
  {
    id: 't3',
    title: '开题报告初稿发给导师',
    type: 'paper',
    deadline: mmdd(THESIS_DAY),
    deadlineConfirmed: true,
    estMinutes: 300,
    skillIndex: 0,
    quote: `毕业论文开题报告初稿请在 ${Number(THESIS_DAY.slice(5, 7))} 月 ${Number(THESIS_DAY.slice(8))} 日前发给各自导师`,
    isHabit: false,
  },
  {
    id: 't4',
    title: '六级报名',
    type: 'other',
    deadline: null,
    deadlineConfirmed: false,
    estMinutes: 15,
    skillIndex: -1,
    quote: '英语六级报名时间学校另行通知，请留意教务处公告',
    isHabit: false,
  },
  {
    id: 't5',
    title: '练英语（每周 3 次，每次 20 分钟）',
    type: 'english',
    deadline: null,
    deadlineConfirmed: true,
    estMinutes: 60,
    skillIndex: 4,
    quote: SAMPLE_HABIT,
    isHabit: true,
  },
]

// 一个设计专业大三学生的一周（示例）。时间块都排在这些课的空档里。
export const SAMPLE_COURSES: CourseBlock[] = [
  { weekday: 0, start: '08:00', end: '09:40', title: '用户研究', location: '设计楼 A301' },
  { weekday: 0, start: '14:00', end: '15:40', title: '数据分析', location: '机房 2' },
  { weekday: 1, start: '10:00', end: '11:40', title: '交互设计', location: '设计楼 B204' },
  { weekday: 1, start: '15:50', end: '17:30', title: '体育（羽毛球）', location: '体育馆' },
  { weekday: 2, start: '08:00', end: '09:40', title: '用户研究', location: '设计楼 A301' },
  { weekday: 2, start: '13:30', end: '15:10', title: '设计心理学', location: '文科楼 305' },
  { weekday: 3, start: '10:00', end: '11:40', title: '大学英语', location: '外语楼 112' },
  { weekday: 3, start: '13:00', end: '14:40', title: '马克思主义基本原理', location: '公教 201' },
  { weekday: 4, start: '08:00', end: '09:40', title: '设计方法论', location: '设计楼 B204' },
  { weekday: 4, start: '14:00', end: '15:40', title: '设计史', location: '图书馆报告厅' },
]

export const SLEEP_WINDOW = { start: '23:30', end: '07:30' }

// “试一试”（SPEC 补充 v1.22）：选了路之后，这条路的“这周先试一件小事”排在这个空档。
export const TRY_SLOT = { weekday: 5, start: '15:00', end: '15:40' }
export const TRY_FEELINGS = ['还想继续', '不太对', '说不清'] as const
export type TryFeeling = (typeof TRY_FEELINGS)[number]

// 每天至少两块（示例周跟着真实日期走，哪天打开都能走完评委路线）。同一天的块按时间先后排。
export const SAMPLE_BLOCKS: TimeBlock[] = [
  { id: 'b9', taskId: 't5', date: WEEK_DATES[0], weekday: 0, start: '10:30', end: '10:50', title: '英语：读一篇短文', pack: 'english' },
  { id: 'b10', taskId: 't3', date: WEEK_DATES[0], weekday: 0, start: '19:30', end: '19:55', title: '开题报告：只写研究背景的提纲', pack: 'paper' },
  { id: 'b1', taskId: 't5', date: WEEK_DATES[1], weekday: 1, start: '14:00', end: '14:20', title: '英语：读一篇短文', pack: 'english' },
  { id: 'b2', taskId: 't3', date: WEEK_DATES[1], weekday: 1, start: '19:30', end: '19:55', title: '开题报告：只写研究背景的提纲', pack: 'paper' },
  { id: 'b3', taskId: 't1', date: WEEK_DATES[2], weekday: 2, start: '10:10', end: '10:30', title: '复习：用户研究方法', pack: 'review' },
  { id: 'b4', taskId: 't1', date: WEEK_DATES[2], weekday: 2, start: '21:00', end: '21:10', title: '给组员发分工消息', pack: 'message' },
  { id: 'b5', taskId: 't1', date: WEEK_DATES[3], weekday: 3, start: '15:00', end: '15:25', title: '小组报告：只写访谈结论这一段', pack: 'paper' },
  { id: 'b6', taskId: 't5', date: WEEK_DATES[3], weekday: 3, start: '20:00', end: '20:20', title: '英语：读一篇短文', pack: 'english' },
  { id: 'b11', taskId: 't1', date: WEEK_DATES[4], weekday: 4, start: '10:30', end: '10:50', title: '复习：用户研究方法', pack: 'review' },
  { id: 'b12', taskId: 't5', date: WEEK_DATES[4], weekday: 4, start: '19:00', end: '19:20', title: '英语：读一篇短文', pack: 'english' },
  { id: 'b7', taskId: 't3', date: WEEK_DATES[5], weekday: 5, start: '10:00', end: '10:25', title: '开题报告：只写研究问题这一段', pack: 'paper' },
  { id: 'b13', taskId: 't1', date: WEEK_DATES[5], weekday: 5, start: '19:30', end: '19:40', title: '给组员发分工消息', pack: 'message' },
  { id: 'b14', taskId: 't3', date: WEEK_DATES[6], weekday: 6, start: '10:00', end: '10:25', title: '开题报告：只写研究问题这一段', pack: 'paper' },
  { id: 'b8', taskId: 't5', date: WEEK_DATES[6], weekday: 6, start: '16:00', end: '16:20', title: '英语：读一篇短文', pack: 'english' },
]

// 现实检查：本周可用时间不够时，不硬塞，给出砍 / 延 / 求助。
export const REALITY = {
  availableHours: 12,
  neededHours: 14,
  options: [
    { id: 'cut', label: '砍', detail: '英语这周先练 2 次，下周再恢复 3 次', removes: 'b8' },
    { id: 'delay', label: '延', detail: `开题报告初稿和导师商量，推迟到 ${Number(DELAY_DAY.slice(5, 7))} 月 ${Number(DELAY_DAY.slice(8))} 日`, removes: 'b7' },
    { id: 'help', label: '求助', detail: '请组员分担展示 PPT，给他们发一条消息', removes: null },
  ],
}

export const ENGLISH_PACK = {
  minutes: 20,
  passage:
    'Many students wait until they feel ready before they start a big task. But research on habits suggests the opposite: starting small often creates the feeling of being ready. Writing one sentence, reading one page, or opening the file is enough to lower the barrier. Once you have started, continuing is usually easier than beginning.',
  words: [
    { w: 'suggest', meaning: '表明；暗示' },
    { w: 'lower the barrier', meaning: '降低门槛' },
    { w: 'continue', meaning: '继续' },
    { w: 'opposite', meaning: '相反的情况' },
  ],
  questions: [
    { q: 'What do many students wait for before starting?', options: ['A deadline', 'Feeling ready', 'A friend'], answer: 1 },
    { q: 'What does starting small help create?', options: ['The feeling of being ready', 'More homework', 'A longer plan'], answer: 0 },
    { q: 'According to the passage, what is usually easier?', options: ['Beginning', 'Planning', 'Continuing'], answer: 2 },
  ],
  speaking: '用英语说 30 秒：你今天最想开始、但一直没开始的一件事是什么？',
}

// 论文启动包只给提纲、要点和资料，不写可以直接提交的正文。
export const PAPER_PACK = {
  minutes: 25,
  todayOnly: '今天只写“研究背景”的第一段，写满 5 句就算完成。',
  outline: ['先说现象：大学生普遍存在“知道该做却不开始”的情况', '再说已有做法：计划类工具能提醒，但很少帮人迈出第一步', '最后引出问题：怎样降低开始的门槛'],
  notes: ['你在笔记里记过：同学们常说“等有整块时间再做”（示例笔记）', '课件第 3 章提到“任务拆小”的方法（示例课件）'],
  sources: ['你上传的课件第 3 章（示例）', '导师推荐的阅读清单（示例，接入后来自你的资料）'],
}

export const REVIEW_PACK = {
  minutes: 20,
  questions: [
    { q: '用户访谈和问卷最主要的区别是什么？', a: '访谈适合深入了解原因，问卷适合了解分布和比例。', page: 12 },
    { q: '什么是“用户画像”？', a: '基于研究数据概括出的典型用户描述。', page: 15 },
    { q: '可用性测试一般需要多少名参与者就能发现大部分问题？', a: '课件给出的经验值是 5 名左右。', page: 21 },
    { q: '“出声思维”指的是什么？', a: '让用户边操作边说出自己的想法。', page: 22 },
    { q: '亲和图法用来做什么？', a: '把零散的观察按主题归类，找出规律。', page: 27 },
    { q: '定性研究和定量研究各回答什么问题？', a: '定性回答“为什么”，定量回答“有多少”。', page: 9 },
    { q: '访谈中为什么要避免引导性问题？', a: '引导性问题会让用户顺着你的预期回答。', page: 13 },
    { q: '用户旅程图展示的是什么？', a: '用户完成一件事的步骤、情绪和痛点。', page: 30 },
    { q: '什么情况下适合做 A/B 测试？', a: '已有两个可比较的方案，并且有足够的用户量。', page: 34 },
    { q: '研究报告的结论部分应该写什么？', a: '发现、依据和建议，而不是罗列原始数据。', page: 38 },
  ],
}

export const MESSAGE_PACK = {
  minutes: 10,
  to: '用户研究小组群',
  draft:
    '大家好～小组报告周五 22:00 截止，我先列个分工草稿：\n1. 访谈结论：我来写\n2. 用户画像：@同学A\n3. 改进建议和排版：@同学B\n大家看看有没有要调整的，周四晚上我们对一下进度？',
}

// 最后一项接到“换成了别的想做的事”（SPEC 补充 v1.25 §0）
export const SKIP_REASONS = ['太大了，不知道从哪开始', '太累了', '时间被占了', '忘了', '不想做这件事', '去做别的想做的事了']

// 快进一周的模拟结果（is_simulated）。周信里的数字全部取自这里，不由 AI 编。
export const SIM_STATS = {
  pushed: 12,
  started: 8,
  completed: 6,
  newEvidence: 3,
  bySlot: [
    { slot: '上午', pushed: 3, started: 3 },
    { slot: '下午', pushed: 4, started: 2 },
    { slot: '晚上', pushed: 4, started: 3 },
    { slot: '深夜', pushed: 1, started: 0 },
  ],
}

export const SIM_LETTER = `这周推给你 12 次，你开始了 8 次，做完 6 次。上午那 3 次你全都开始了，看来你上午最有劲 ✨

深夜那一次没开始，不怪你，我们下周就不往深夜排了。

报告已经交了，这是实打实的一条证据。下周先做下面三件事。`

export const NEXT_THREE = [`准备 10 分钟课堂展示（${mmdd(SHOW_DAY)} 课上）`, '开题报告研究问题部分', '英语练 3 次，都排在上午']

export const SAMPLE_EVIDENCE = {
  summary: '完成用户研究小组报告的访谈结论部分',
  resumeLine: '负责小组用户研究报告的访谈结论撰写，归纳出 3 个主要用户痛点（示例）',
}

// 做完一块后新增的能力证据（v1.46）：跟着做完的那件事走，不再每次都是同一条
const RESUME_LINES: Record<PackType, string> = {
  english: '坚持每周 3 次英语阅读，完成短文精读和理解练习（示例）',
  paper: '独立完成毕业论文开题报告的分段提纲，按计划推进写作（示例）',
  review: '系统复习用户研究方法，完成 10 道回忆练习（示例）',
  message: '组织小组分工并跟进进度，按时提交用户研究报告（示例）',
}
export function evidenceFor(blockId: string | null | undefined) {
  const block = SAMPLE_BLOCKS.find(item => item.id === blockId)
  if (!block) return SAMPLE_EVIDENCE
  return { summary: `完成「${block.title}」`, resumeLine: RESUME_LINES[block.pack] }
}
