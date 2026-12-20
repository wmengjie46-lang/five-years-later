import { useCallback, useEffect, useState } from 'react'
import { nextChapter } from '../../../functions/chapters.mjs'
import PetalShower from '../components/PetalShower'
import { isOwner } from '../prototype/owner'
import { TODAY } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import type { PrototypeState } from '../prototype/types'
import { useProfile } from '../prototype/useProfile'
import ChapterIntro from './ChapterIntro'
import type { IntroId } from './intros'
import LetterModal from './LetterModal'
import { enterChapter } from './enter'
import { dueEvent, deliverEvent } from './events'
import { adventureDue, offerAdventure } from '../prototype/adventure'
import { introData, memoryText, missingMemories, storyInfo } from './story'

// 打开第三幕的信（章节卡片上的按钮、演示快进都用它）
export const OPEN_LETTER_EVENT = 'fyl-open-letter'
export const openLetter = () => window.dispatchEvent(new Event(OPEN_LETTER_EVENT))

// 现在该放哪一段开场动画（放过的记在 story.seen）
function pendingIntro(state: PrototypeState, segment: number): { key: string; id: IntroId; title?: string } | null {
  const { chapter, seen } = state.story
  const key = chapter >= 4 ? (segment > 1 ? `after-${segment}` : 'after') : `act${chapter}`
  if (seen.includes(key)) return null
  if (chapter >= 4 && segment > 1) return { key, id: 'segment', title: `第 ${segment} 段路` }
  return { key, id: key as IntroId }
}

// 故事的驱动（SPEC 补充 v1.25 §1、v1.26、v1.30）：章节推进、开场动画、进入时 TA 说的话、随身物、记忆碎片、第三幕的信。
// overlays=false（桌面版）时不放开场动画和信，直接记成放过。
function StoryLoop({ active = true, overlays = true, userId }: { active?: boolean; overlays?: boolean; userId?: string | null }) {
  const { profile, status } = useProfile(active ? 'on' : 'off', userId)
  const { state, update } = usePrototype()
  const [owner] = useState(isOwner)
  const [petals, setPetals] = useState<number | null>(null)
  const [letterOpen, setLetterOpen] = useState(false)
  const ready = active && status === 'ready'
  const info = storyInfo(state, profile?.user.createdAt, profile?.user.lifePortrait?.keywords)
  const voice = owner ? 'dj' : 'generic'

  // 推进章节：只往前走
  useEffect(() => {
    if (!ready) return
    update(prev => {
      const startDay = storyInfo(prev, profile?.user.createdAt).startDay
      const n = nextChapter({ chapter: prev.story.chapter, startDay, today: TODAY, dayLog: prev.dayLog, letterRead: prev.story.letterRead })
      if (n <= prev.story.chapter) return {}
      const enteredAt = { ...prev.story.enteredAt }
      for (let c = prev.story.chapter + 1; c <= n; c++) enteredAt[String(c)] = TODAY
      return { story: { ...prev.story, chapter: n, enteredAt } }
    })
  }, [ready, profile, state.dayLog, state.story.chapter, state.story.letterRead, state.story.demoDays, update])

  // 第二幕起：选过的日子都有一张“我记得那天”（A14 先用模板；第一幕的日子进入第二幕时补上）
  useEffect(() => {
    if (!ready || state.story.chapter < 2 || missingMemories(state.dayLog).length === 0) return
    update(prev => {
      const missing = missingMemories(prev.dayLog)
      if (missing.length === 0) return {}
      const dayLog = { ...prev.dayLog }
      for (const entry of missing) dayLog[entry.day] = { ...entry, memoryText: memoryText(entry) }
      return { dayLog }
    })
  }, [ready, state.story.chapter, state.dayLog, update])

  const intro = ready ? pendingIntro(state, info.segment) : null

  // 小事件（v1.30）：开场动画放完、聊天开始以后，按天来；一天最多一个
  const event = ready && !intro && state.chat.length > 0 ? dueEvent(state, { chapter: info.chapter, day: info.day }) : null
  useEffect(() => {
    if (!event) return
    update(prev => {
      const info = storyInfo(prev, profile?.user.createdAt)
      return dueEvent(prev, { chapter: info.chapter, day: info.day }) === event ? deliverEvent(prev, event) : {}
    })
  }, [event, profile, update])

  // 出去走走（v1.39）：周五到周日，没有小事件的那天，TA 约一次（每周一次）
  const adventure = ready && !intro && !event && adventureDue(state)
  // 晚一会儿再来：先让晚上一问、补问昨天这些日常的话说完
  useEffect(() => {
    if (!adventure) return
    const timer = window.setTimeout(() => {
      const now = new Date()
      update(prev => (adventureDue(prev) ? offerAdventure(prev, { now: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}` }) : {}))
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [adventure, update])

  const finishIntro = useCallback(() => {
    if (!intro) return
    update(prev => (prev.story.seen.includes(intro.key) ? {} : enterChapter(prev, intro.key, info.segment, voice)))
    setPetals(Date.now())
    if (intro.key === 'act3' && overlays) setLetterOpen(true)
  }, [intro?.key, info.segment, voice, overlays, update])

  // 桌面版不放开场动画，直接算放过
  useEffect(() => {
    if (intro && !overlays) finishIntro()
  }, [intro, overlays, finishIntro])

  useEffect(() => {
    const open = () => setLetterOpen(true)
    window.addEventListener(OPEN_LETTER_EVENT, open)
    return () => window.removeEventListener(OPEN_LETTER_EVENT, open)
  }, [])

  useEffect(() => {
    if (petals === null) return
    const timer = window.setTimeout(() => setPetals(null), 3200)
    return () => window.clearTimeout(timer)
  }, [petals])

  const walkOn = () => {
    setLetterOpen(false)
    update(prev => ({ story: { ...prev.story, letterRead: true } }))
  }

  if (!overlays) return null
  return (
    <>
      {intro && <ChapterIntro key={intro.key} id={intro.id} title={intro.title} data={introData(state, info.light)} onDone={finishIntro} />}
      {petals !== null && <PetalShower seed={petals % 1000} />}
      {letterOpen && state.story.chapter === 3 && <LetterModal dayLog={state.dayLog} onWalkOn={walkOn} onClose={() => setLetterOpen(false)} />}
    </>
  )
}

export default StoryLoop
