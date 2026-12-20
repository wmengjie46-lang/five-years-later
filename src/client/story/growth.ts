// 成长线（SPEC 补充 v1.36）：序章之后每一幕一段。走完一幕，TA 用这一幕里你写过的话和选过的日子写一段小故事
// （AI 写，失败用这里的备用文字）。正在走的一幕只显示走了几天；没走到的空着，不剧透。
import { addDays, isChosen } from '../../../functions/days.mjs'
import { hasCrisisSignal } from '../../../functions/safety.mjs'
import { TODAY } from '../prototype/sample.ts'
import type { DayEntry, PrototypeState } from '../prototype/types.ts'

export type ActN = 1 | 2 | 3
export const GROWTH_ACTS: { n: ActN; name: string }[] = [
  { n: 1, name: '出发' },
  { n: 2, name: '动摇' },
  { n: 3, name: '到达' },
]
const ACT_DAYS = 14

export interface ActMaterial {
  act: ActN
  from: string
  to: string
  days: number
  chosen: number
  pushed: number
  // 这一幕里你写过的话（按日期，带危机信号的不放）
  notes: { day: string; text: string }[]
  struck: string | null
  // 这一幕全是演示补出来的日子
  simulated: boolean
}

export type ActStatus = 'done' | 'current' | 'locked'

export const actStatus = (state: Pick<PrototypeState, 'story'>, act: ActN): ActStatus =>
  state.story.chapter > act ? 'done' : state.story.chapter === act ? 'current' : 'locked'

// 这一幕从哪天到哪天：有进入下一幕的日期就用它，没有就按每幕 14 天算
export function actRange(state: Pick<PrototypeState, 'story'>, act: ActN, startDay: string, today = TODAY) {
  const entered = (n: number) => state.story.enteredAt[String(n)] ?? null
  const from = act === 1 ? startDay : entered(act) ?? addDays(startDay, (act - 1) * ACT_DAYS)
  const next = entered(act + 1)
  const to = next ? addDays(next, -1) : actStatus(state, act) === 'done' ? addDays(from, ACT_DAYS - 1) : today
  return { from, to: to < from ? from : to }
}

export function actMaterial(state: Pick<PrototypeState, 'story' | 'dayLog'>, act: ActN, startDay: string, today = TODAY): ActMaterial {
  const { from, to } = actRange(state, act, startDay, today)
  const inRange = Object.values(state.dayLog).filter((entry): entry is DayEntry => Boolean(entry) && entry.day >= from && entry.day <= to)
  // 有真实的日子就只用真实的；全是演示补的才用演示的（并标出来）
  const real = inRange.filter(entry => !entry.isSimulated)
  const used = (real.length > 0 ? real : inRange).sort((a, b) => a.day.localeCompare(b.day))
  const notes = used
    .filter(entry => entry.note && !hasCrisisSignal(entry.note))
    .map(entry => ({ day: entry.day, text: entry.note!.trim().slice(0, 60) }))
  return {
    act,
    from,
    to,
    days: used.length,
    chosen: used.filter(entry => isChosen(entry.status)).length,
    pushed: used.filter(entry => entry.status === 'pushed').length,
    notes,
    struck: act === 2 ? state.story.struck?.[0] ?? null : null,
    simulated: real.length === 0 && inRange.length > 0,
  }
}

const quote = (text: string) => `“${text.replace(/\s+/g, ' ')}”`

// 备用文字（AI 写不出来时）：只用材料里的东西，不编
export function fallbackStory(m: ActMaterial): string {
  const firstNote = m.notes[0]?.text
  const lastNote = m.notes[m.notes.length - 1]?.text
  const counted = m.days > 0 ? `这一幕你回答了 ${m.days} 天，其中 ${m.chosen} 天是你自己选的。` : '这一幕你很少回答我，没关系。'
  switch (m.act) {
    case 1:
      return [
        '那时候我刚回来，手里攥着那张清单，一件件催你。',
        counted,
        firstNote ? `我其实没注意到，你写过一句${quote(firstNote)}。` : '',
        m.pushed ? `也有 ${m.pushed} 天是被推着过完的。` : '',
      ].join('')
    case 2:
      return [
        '这一幕我开始不太确定了，常常问你：这是你想做的吗？',
        counted,
        m.struck ? `你把清单上的${quote(m.struck.replace(/\s{2,}/g, ' '))}划掉了。` : '',
        lastNote ? `我记得你写过${quote(lastNote)}。` : '',
      ].join('')
    case 3:
      return [
        '我想起来了。那几年什么都没留下，是因为一直在照着别人的清单过。',
        counted,
        lastNote ? `现在留下来的，是你写的${quote(lastNote)}，` : '现在留下来的，',
        '都是你自己选的日子。',
      ].join('')
  }
}

// 发给后端的材料（只这些字段，后端还会再筛一遍）
export const growthPayload = (m: ActMaterial, keywords: string[] = []) => ({
  act: m.act,
  material: { days: m.days, chosen: m.chosen, pushed: m.pushed, notes: m.notes.map(note => note.text), struck: m.struck, keywords },
})

// 材料变了就要重写：用材料拼一个签名
export const materialSignature = (m: ActMaterial) => [m.act, m.from, m.to, m.days, m.chosen, m.pushed, m.struck ?? '', ...m.notes.map(note => note.day + note.text)].join('|')
