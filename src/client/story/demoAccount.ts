// 演示账号「看看用了一个月的我」（SPEC 补充 v1.46，F10）：首页一点就进一个已经走完三幕的大J，
// 给评委直接看成长线、衣柜、地图这些“用久了才有”的东西。数据全是模拟的（日子标“模拟”），只存本机。
// 进入时把你自己的身份和进度先收起来，退出演示时原样放回去。
import { nextChapter } from '../../../functions/chapters.mjs'
import { addDays, isChosen } from '../../../functions/days.mjs'
import { demoAdventures } from '../prototype/adventure.ts'
import type { Voice } from '../prototype/chat.ts'
import { SAMPLE_TASKS, TODAY, WEEK_DAYS } from '../prototype/sample.ts'
import { INITIAL_STATE, INITIAL_STORY, INITIAL_WALLET } from '../prototype/types.ts'
import type { ChatMessage, PrototypeState } from '../prototype/types.ts'
import { demoNext } from './demo.ts'
import { enterChapter } from './enter.ts'
import { memoryText } from './story.ts'
import { withSlash } from '../utils/paths.ts'

const PROTOTYPE_KEY = 'fyl-prototype'
const USER_KEY = 'userId'
// 进演示前你自己的身份和进度
export const OWN_KEY = 'fyl-demo-own'

// 模拟的日子里挑几天写上一句话，成长线和“我记得那天”才有内容
const NOTES: { note: string; feeling: 'great' | 'ok' | 'unsure' | 'tired' }[] = [
  { note: '早起背了单词，比想象中快', feeling: 'ok' },
  { note: '和组员把报告交了', feeling: 'great' },
  { note: '去看了一场插画展', feeling: 'great' },
  { note: '写完开题背景的第一段', feeling: 'ok' },
  { note: '一个人去河边走了走', feeling: 'great' },
  { note: '把作品集的第一页排好了', feeling: 'ok' },
]

const say = (id: string, text: string): ChatMessage => ({ id, from: 'pet', text })

// 从“今天刚建档”开始，按真实的推进规则一章一章往前走：补模拟的日子 → 进下一章（TA 说的话、随身物都照常给）
export function demoAccountState(voice: Voice, today = TODAY): PrototypeState {
  let state: PrototypeState = { ...INITIAL_STATE, week: WEEK_DAYS[0], story: { ...INITIAL_STORY, seen: ['act1'] } }
  const startDay = () => addDays(today, -state.story.demoDays)
  const apply = (patch: Partial<PrototypeState>) => {
    state = { ...state, ...patch }
  }
  const advance = (key: 'act2' | 'act3' | 'after') => {
    const n = nextChapter({ chapter: state.story.chapter, startDay: startDay(), today, dayLog: state.dayLog, letterRead: state.story.letterRead })
    if (n <= state.story.chapter) return
    const enteredAt = { ...state.story.enteredAt }
    for (let c = state.story.chapter + 1; c <= n; c++) enteredAt[String(c)] = today
    apply({ story: { ...state.story, chapter: n, enteredAt } })
    apply(enterChapter(state, key, key === 'after' ? 1 : 0, voice))
  }

  for (const key of ['act2', 'act3'] as const) {
    const patch = demoNext(state, startDay())
    if (patch !== 'letter') apply(patch)
    advance(key)
  }
  apply({ story: { ...state.story, letterRead: true } })
  advance('after')

  // 给几天选过的日子写上一句话，再补上“我记得那天”
  const dayLog = { ...state.dayLog }
  const chosen = Object.values(dayLog).filter(entry => isChosen(entry.status)).sort((a, b) => a.day.localeCompare(b.day))
  chosen.forEach((entry, index) => {
    const extra = NOTES[index % NOTES.length]
    const next = index % 2 === 0 ? { ...entry, ...extra, status: 'chosen_other' as const } : entry
    dayLog[entry.day] = { ...next, memoryText: memoryText(next) }
  })
  apply({ dayLog })
  // 规则上三章是“今天”一起进的；成长线按进入日期分段，所以把进入日期摊开到这一个月里：
  // 第 15 天进第二幕、第 25 天进第三幕、今天读完信进“之后”，每一幕都有自己的日子
  const first = Object.keys(dayLog).sort()[0] ?? today
  apply({ story: { ...state.story, enteredAt: { '2': addDays(first, 14), '3': addDays(first, 24), '4': today } } })

  apply(demoAdventures(state))
  const day = Object.keys(dayLog).length + 1
  return {
    ...state,
    // 这周的事已经收好、排好：评委照样能点【帮我开头】
    tasks: SAMPLE_TASKS.map(task => ({ ...task })),
    coursesConfirmed: true,
    gapChoice: 'cut',
    evidenceCount: 9,
    wants: [
      { id: 'demo-w1', title: '一个人去旅行', createdAt: `${today}T00:00:00.000Z`, scheduledCount: 1 },
      { id: 'demo-w2', title: '学吉他', createdAt: `${today}T00:00:00.000Z`, scheduledCount: 0 },
      { id: 'demo-w3', title: '看一场展', createdAt: `${today}T00:00:00.000Z`, scheduledCount: 2 },
    ],
    wallet: {
      ...INITIAL_WALLET,
      ledger: { 'demo:month': 320 },
      spent: 140,
      chestsOpened: 2,
      owned: ['cardigan', 'hoodie'],
      wearing: { outfit: 'cardigan' },
      coupons: [{ id: 'demo-c1', couponId: 'milk-tea', name: '一杯奶茶', price: 40, usedAt: `${addDays(today, -3)}T12:00:00.000Z` }],
    },
    chat: [
      say('demo-0', `回来啦。这是我们一起走过的第 ${day} 天（演示账号，前面的日子是模拟的）。`),
      say('demo-1', '三幕都走完了，那几年我想起来了——点上面的「成长线 ›」看看。'),
      say('demo-2', '今天的事照旧：群消息丢给我，或者让我帮你把难的事开个头。'),
    ],
    prompted: [`evening:${today}`, `catchup:${addDays(today, -1)}`],
  }
}

export const isDemo = () => {
  try {
    return localStorage.getItem(OWN_KEY) !== null
  } catch {
    return false
  }
}

// 进演示：先收好你自己的身份和进度（已经在演示里就不重复收），换一个临时身份，整页跳到对话
export function enterDemo(voice: Voice) {
  try {
    if (!isDemo()) localStorage.setItem(OWN_KEY, JSON.stringify({ userId: localStorage.getItem(USER_KEY), prototype: localStorage.getItem(PROTOTYPE_KEY) }))
    localStorage.setItem(USER_KEY, crypto.randomUUID())
    localStorage.setItem(PROTOTYPE_KEY, JSON.stringify(demoAccountState(voice)))
    // 右栏先停在大J：一眼看到走完三幕的样子
    localStorage.setItem('fyl-main-tab', 'dj')
  } catch {
    // 存不了就进不了演示，停在首页
    return
  }
  window.location.assign(withSlash('/chat'))
}

// 退出演示：放回你自己的身份和进度，回到首页
export function exitDemo() {
  try {
    const own = JSON.parse(localStorage.getItem(OWN_KEY) ?? 'null') as { userId: string | null; prototype: string | null } | null
    localStorage.removeItem(OWN_KEY)
    if (own?.userId) localStorage.setItem(USER_KEY, own.userId)
    else localStorage.removeItem(USER_KEY)
    if (own?.prototype) localStorage.setItem(PROTOTYPE_KEY, own.prototype)
    else localStorage.removeItem(PROTOTYPE_KEY)
  } catch {
    // 读不到备份就当新用户
  }
  window.location.assign('/')
}
