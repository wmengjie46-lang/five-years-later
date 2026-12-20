// 故事的纯函数（不依赖 React，可以用 Node 直接测）：现在在哪一章、形象阶段、记忆碎片、第三幕的信。
import { abilitiesUpTo, brightnessOfRatio, chapterOf, dayNumber, lightOf, moodOfRatio, segmentOf, stageOf } from '../../../functions/chapters.mjs'
import { FEELING_LABELS, STATUS_LABELS, addDays, dayOfTimestamp, isChosen, recentChosenRatio } from '../../../functions/days.mjs'
import { LIGHT_ID, brightestDay, firstOtherDay, pickKeepsake } from '../../../functions/keepsakes.mjs'
import { TODAY } from '../prototype/sample.ts'
import type { DayEntry, PrototypeState } from '../prototype/types.ts'
import type { IntroData } from './intros.ts'

export interface StoryInfo {
  chapter: number
  stage: 'prologue' | 'act1' | 'act2' | 'act3' | 'after'
  title: string
  name: string
  // 建档那天（演示快进时往前挪过）
  startDay: string
  // 建档后第几天
  day: number
  // 之后：第几段路
  segment: number
  mood: 'happy' | 'focus' | 'tired'
  brightness: number
  light: string
  abilities: string[]
}

export function storyInfo(state: PrototypeState, createdAt: string | null | undefined, keywords?: string[] | null, today = TODAY): StoryInfo {
  const real = dayOfTimestamp(createdAt ?? null) ?? today
  const startDay = addDays(real, -state.story.demoDays)
  const chapter = state.story.chapter
  const ratio = recentChosenRatio(state.dayLog, today)
  const info = chapterOf(chapter)
  const segment = chapter >= 4 ? segmentOf(state.story.enteredAt['4'] ?? null, today) : 0
  return {
    chapter,
    stage: stageOf(chapter) as StoryInfo['stage'],
    title: chapter >= 4 && segment > 1 ? `第 ${segment} 段路` : info.title,
    name: info.name,
    startDay,
    day: dayNumber(startDay, today),
    segment,
    mood: moodOfRatio(ratio),
    brightness: brightnessOfRatio(ratio),
    light: lightOf(keywords),
    abilities: abilitiesUpTo(chapter),
  }
}

const shortDay = (day: string) => `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`
const clip = (text: string, max: number) => ([...text].length <= max ? text : `${[...text].slice(0, max - 1).join('')}…`)

// 记忆碎片“我记得那天”（A14 的模板，≤ 60 字）：只用当天的那句话和心情。
export function memoryText(entry: Pick<DayEntry, 'status' | 'note' | 'feeling'>) {
  const what = entry.note ? clip(entry.note, 30) : entry.status === 'chosen_other' ? '去做了别的想做的事' : '按计划把事情做了'
  const feeling = entry.feeling ? `，说感觉${FEELING_LABELS[entry.feeling]}` : ''
  return clip(`那天你${what}${feeling}。`, 60)
}

const FEELING_ORDER: Record<string, number> = { great: 3, ok: 2, unsure: 1, tired: 0 }

// 第三幕的信（v1.25 §3.4，模板 + 数据；A2 润色以后再接，润色失败也用这份）。
// 分支 A 取“换成了别的想做的事”里心情最好的一条（同样好取最早的）；只用真实记录，不用模拟的。
export function thirdActLetter(dayLog: Record<string, DayEntry>): string[] {
  const others = Object.values(dayLog)
    .filter(entry => entry.status === 'chosen_other' && entry.note && !entry.isSimulated)
    .sort((a, b) => (FEELING_ORDER[b.feeling ?? ''] ?? -1) - (FEELING_ORDER[a.feeling ?? ''] ?? -1) || a.day.localeCompare(b.day))
  const best = others[0]
  const branch = best
    ? `包括${shortDay(best.day)}，你说“${best.note}”的那一天。`
    : '哪怕只是按计划背完了单词，只要那天是你选的，我都记得。'
  return [
    '回来的时候，我口袋里揣着一张清单。上面是我觉得你“应该”做的事：早起，背单词，别浪费时间。我以为只要你照着做，我就能过得比现在好。',
    `后来我发现，我的记忆是跟着你亮起来的。亮起来的，从来不是清单上划掉最多的那天，是你自己选的那些天。${branch}`,
    '所以这张新清单，是你写的，不是我。',
    '接下来我不当教练了。你想去哪儿，我陪你去。',
  ]
}

// 第二幕那一问（只问一次）：进入第二幕时还没有过“换成了别的想做的事”
export const hasOtherDay = (dayLog: Record<string, DayEntry>) => Object.values(dayLog).some(entry => entry.status === 'chosen_other')

// 还没有记忆碎片的选过的日子（第二幕起补上）
export const missingMemories = (dayLog: Record<string, DayEntry>) => Object.values(dayLog).filter(entry => isChosen(entry.status) && !entry.memoryText)

// 填进开场动画的数据（SPEC 补充 v1.30）。真实记录优先；只有模拟的日子时才用模拟的。
export function introData(state: PrototypeState, light?: string, today = TODAY): IntroData {
  const entries = Object.values(state.dayLog)
  const real = entries.filter(entry => !entry.isSimulated)
  const prefer = <T,>(pick: (list: DayEntry[]) => T | null) => pick(real) ?? pick(entries)
  const first = prefer(firstOtherDay)
  const firstChosen = prefer(list => list.filter(entry => isChosen(entry.status)).sort((a, b) => a.day.localeCompare(b.day))[0] ?? null)
  const recent = (list: DayEntry[]) => brightestDay(list.filter(entry => entry.day > addDays(today, -28)))
  const best = prefer(recent)
  const owned = state.keepsakes.map(item => item.itemId)
  const chosen = (real.some(entry => isChosen(entry.status)) ? real : entries).filter(entry => isChosen(entry.status)).sort((a, b) => a.day.localeCompare(b.day))
  const slash = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`
  return {
    firstOther: first?.note ?? null,
    firstChosenDay: firstChosen ? shortDay(firstChosen.day) : null,
    lastNote: best?.note ? `那天你说“${clip(best.note, 20)}”。` : null,
    keepsakeId: state.story.shownKeepsake ?? (first ? pickKeepsake(first.note, owned) : LIGHT_ID),
    chosenLines: chosen.slice(-5).map(entry => `${slash(entry.day)}  ${clip(entry.note || STATUS_LABELS[entry.status], 12)}`),
    light,
    outfitId: state.wallet.wearing.outfit ?? null,
    struck: state.story.struck ?? [],
  }
}
