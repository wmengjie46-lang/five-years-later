// 原型共用的类型。单独放一个文件，聊天逻辑才能不依赖 React，用 Node 直接测试。
import type { SampleTask, TryFeeling } from './sample.ts'
import type { MyCourse } from './courses.ts'
import type { LookId } from '../assets/manifest.ts'

export type BlockResult = { result: 'done' } | { result: 'skipped'; reason: string }

// day：晚上一问（ref 是哪一天，label 是 evening / catchup / other）；gap：落空追问（ref 是时间块）；
// record：聊天里顺手采集（ref 是猜出来的那句话）。SPEC 补充 v1.25 §1.7
// event：小事件的按钮（ref 是事件的 key，label 是事件 ID）。SPEC 补充 v1.30
// outfit：换上了一套衣服（ref 是服装 ID），提议一件想做的事。SPEC 补充 v1.36
// adventure：周末的小冒险卡（ref 是卡片 key，label 是建议的空档“星期|开始|结束”）。SPEC 补充 v1.39
export type CardKind = 'courses' | 'tasks' | 'reality' | 'pack' | 'evidence' | 'review' | 'crisis' | 'link' | 'day' | 'gap' | 'record' | 'event' | 'outfit' | 'adventure' | 'letter'

export type DayStatus = 'chosen_plan' | 'chosen_other' | 'pushed' | 'undecided'
export type Feeling = 'great' | 'ok' | 'tired' | 'unsure'
export type DaySource = 'evening' | 'gap' | 'chat' | 'manual'

// 一天的记录（v1.25 §7 的 day_log，原型存本机）。同一天一条。
export interface DayEntry {
  day: string
  status: DayStatus
  note?: string | null
  feeling?: Feeling | null
  feelingNote?: string | null
  source: DaySource
  // 记忆碎片（第二幕起）和这一天带来的随身物
  memoryText?: string | null
  itemId?: string | null
  // 演示快进补出来的日子：标注“模拟”，不进统计和奖励
  isSimulated?: boolean
  createdAt: string
}

// 去过的小冒险（v1.39）：地图上的一个点
export interface AdventureLog {
  id: string
  // 哪张卡（库里的 ID 或 want:想做的 ID）、从哪条消息去的
  key: string
  messageId: string | null
  title: string
  icon: string
  day: string
  note: string | null
  at: string
  // 演示补的：标“模拟”，不给光点
  isSimulated?: boolean
}

export interface GrowthStory {
  text: string
  ai: boolean
  signature: string
}

// 想做清单（v1.25 §4.1）
export interface WantItem {
  id: string
  title: string
  createdAt: string
  scheduledCount: number
}

// 排进本周的“想做的事”时间块。week 是那一周的周一，换了一周就不显示。
export interface WantBlock {
  id: string
  wantId: string
  week: string
  weekday: number
  start: string
  end: string
  title: string
}

export interface ChatMessage {
  id: string
  from: 'pet' | 'me'
  text?: string
  card?: CardKind
  // pack 卡片的时间块 ID，或 link 卡片的地址
  ref?: string
  label?: string
  // 发来的照片（压缩过的小图，只存在本机）
  image?: string
  // 表情包（v1.28）：public/stickers/{id}.png
  sticker?: string
}

// 故事进度（v1.25 §7 的 app_user.story，原型存本机）
export interface StoryState {
  // 1 第一幕 … 3 第三幕，4 之后（序章在建档里）
  chapter: number
  // 进入各章的日期（之后的段落从 enteredAt[4] 算起）
  enteredAt: Record<string, string>
  // 标题卡已经放过的章（“之后”的段落记成 after-段号）
  seen: string[]
  // 演示快进挪了多少天（把建档日往前挪）
  demoDays: number
  // 第三幕的信读完、点了【一起往前走】
  letterRead: boolean
  // 第二幕那一问“你是真的想做，还是因为我让你做？”问过了
  askedWhy: boolean
  // 形象上显示哪一件随身物
  shownKeepsake: string | null
  // 小事件（v1.30）：来过的事件 key、最近一次来事件的日子（一天最多一个）、每个事件选了哪个按钮
  events: string[]
  eventDay: string | null
  answers: Record<string, string>
  // TA 带回来的清单上被划掉的行（第二幕每周一次）
  struck: string[]
}

// 随身物（v1.25 §5）：故事给的，每件记着那一天和那句话
export interface Keepsake {
  id: string
  itemId: string
  day: string | null
  note: string | null
  gotAt: string
  // 第二幕 / 第 N 段路
  from: string
  isSimulated?: boolean
}

// 光点和装扮（v1.25 §5，规则在 functions/rewards.mjs）
export interface Wallet {
  // 事件 ID → 得到的光点（day:日期、pack:周:时间块、chest:第几个）
  ledger: Record<string, number>
  spent: number
  chestsOpened: number
  owned: string[]
  // 身上穿的服装（同时一套，v1.27）
  wearing: { outfit?: string }
  // 换来的礼券（v1.28）
  coupons: Coupon[]
}

export interface Coupon {
  id: string
  couponId: string | null
  name: string
  price: number
  usedAt: string | null
}

// 自己写的待办（v1.28）：写下 → 开始 → 完成；完成了给光点
export interface Todo {
  id: string
  title: string
  status: 'todo' | 'doing' | 'done'
  createdAt: string
  doneDay: string | null
}

export const INITIAL_WALLET: Wallet = { ledger: {}, spent: 0, chestsOpened: 0, owned: [], wearing: {}, coupons: [] }

export const INITIAL_STORY: StoryState = { chapter: 1, enteredAt: {}, seen: [], demoDays: 0, letterRead: false, askedWhy: false, shownKeepsake: null, events: [], eventDay: null, answers: {}, struck: [] }

export interface PrototypeState {
  coursesConfirmed: boolean
  tasks: SampleTask[] | null
  gapChoice: string | null
  logs: Record<string, BlockResult>
  evidenceCount: number
  fastForwarded: boolean
  nextWeekConfirmed: boolean
  chat: ChatMessage[]
  lastPushed: string | null
  // 试过“试一试”之后的感觉，换路时的依据（SPEC 补充 v1.22）
  tryFeeling: TryFeeling | null
  // 世界 → 圈子里点过赞的动态（v1.25 §6，原型存本机）
  likes: string[]
  // 待办（v1.28）
  todos: Todo[]
  // 课的备注（课 → 文字，每周一样）和每节课的笔记（课:日期 → 文字）（v1.29）
  courseNotes: Record<string, string>
  classNotes: Record<string, string>
  // 自己的课表（v1.32）：null 时用示例课表；termStart 是第 1 周里的某一天（用来算第几周、单双周）
  myCourses: MyCourse[] | null
  termStart: string | null
  // 衣柜里选的动作或表情（v1.35）；null = 跟着最近几天的心情
  look: LookId | null
  // 成长线每一幕的小故事（v1.36）：幕号 → 文字、是不是 AI 写的、按什么材料写的
  growth: Record<string, GrowthStory>
  // 出去走走（v1.39）：去过的小冒险、这周主动约过没有（那一周的周一）、换掉或不去的卡片消息
  adventures: AdventureLog[]
  adventureWeek: string | null
  adventureClosed: string[]
  // 每天的循环（SPEC 补充 v1.25 §1.7、§4.1）
  dayLog: Record<string, DayEntry>
  wants: WantItem[]
  wantBlocks: WantBlock[]
  // 已经问过的：evening:日期、catchup:日期、gap:日期
  prompted: string[]
  // 这份进度属于哪一周（周一的日期）。换了一周，时间块的完成情况清零，课表和任务保留。
  week: string
  // 章节和随身物（SPEC 补充 v1.25 §1、§2）
  story: StoryState
  keepsakes: Keepsake[]
  wallet: Wallet
  // emoji 回应（v1.30）：消息 ID → emoji（你的消息上是 TA 贴的，TA 的消息上是你贴的）；开关；距上次 TA 贴过了几条你的消息
  reactions: Record<string, string>
  emojiOn: boolean
  emojiSince: number
}

export const INITIAL_STATE: PrototypeState = {
  coursesConfirmed: false,
  tasks: null,
  gapChoice: null,
  logs: {},
  evidenceCount: 0,
  fastForwarded: false,
  nextWeekConfirmed: false,
  chat: [],
  lastPushed: null,
  tryFeeling: null,
  likes: [],
  todos: [],
  courseNotes: {},
  classNotes: {},
  myCourses: null,
  termStart: null,
  look: null,
  growth: {},
  adventures: [],
  adventureWeek: null,
  adventureClosed: [],
  dayLog: {},
  wants: [],
  wantBlocks: [],
  prompted: [],
  week: '',
  story: INITIAL_STORY,
  keepsakes: [],
  wallet: INITIAL_WALLET,
  reactions: {},
  emojiOn: true,
  emojiSince: 2,
}
