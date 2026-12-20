import { QUESTIONS } from '../../../functions/assessment.mjs'
import type { CrisisResource } from '../components/CrisisNotice'
import { apiUrl } from './api'

// “想过的生活”（SPEC 补充 v1.22）：题目来自 functions/assessment.mjs，前后端共用一份。
export interface LifeQuestion {
  id: string
  kind: 'single' | 'pair' | 'multi'
  max?: number
  text: string
  options: { text: string }[]
}

export const LIFE_QUESTIONS = QUESTIONS as unknown as LifeQuestion[]

// 单选、二选一是选项下标；多选是下标数组；还没答是 null。
export type LifeAnswer = number | number[] | null

export const emptyLife = (): LifeAnswer[] => LIFE_QUESTIONS.map(() => null)

export const isLifeComplete = (answers: LifeAnswer[]) => answers.every(answer => answer !== null)

export function lifeAnswerText(index: number, answer: LifeAnswer) {
  if (answer === null) return ''
  return [answer].flat().map(i => LIFE_QUESTIONS[index].options[i].text).join('、')
}

export interface LifePath {
  id: string
  title: string
  // 这条路上的日子是什么样（卡片标题）
  fit: string
  day: string
  cost: string
  experiment: string
  why: string
}

export interface LifeReading {
  clear: boolean
  traits: string[]
  portrait: { keywords: string[]; text: string }
  top: LifePath[]
}

interface ReadLifeInput {
  userId: string
  grade: string
  major: string
  isWorking: boolean
  statusNote: string | null
  answers: LifeAnswer[]
  envy: string
}

// 取生活画像和 3 条路。失败时抛错，由页面显示“再试一次”。
export async function readLife(input: ReadLifeInput): Promise<{ crisis: CrisisResource[] } | { reading: LifeReading }> {
  const response = await fetch(apiUrl('/assessment'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, envy: input.envy.trim() || null }),
  })
  if (!response.ok) throw new Error('assessment_failed')
  const result = await response.json()
  return result.crisis ? { crisis: result.data.resources } : { reading: result.data }
}
