// 世界 → 角色集（SPEC 补充 v1.25 §6）：方向库的 25 个方向各对应一位“过来人”（虚构的 AI 角色）。
// 现在只写了 6 位的完整内容（CAST），其余 19 位一直是剪影。认识谁全部由代码算：
// - 建档选完路：认识这条路的那位，以及另外两条推荐路各一位（不在 6 位里的，按和你那条路的相似度从 6 位里补）
// - 之后每攒 4 个选过的日子认识一位：优先和你的想做清单 / 日子里提到的事相关的（关键词表），其次按相似度
import { DIRECTIONS, getDirection } from './assessment.mjs'
import { isChosen } from './days.mjs'

export const CAST = ['pm', 'ux', 'fullstack', 'researcher', 'founder', 'public-service']
export const DAYS_PER_MEETING = 4
export const FIRST_MEETINGS = 3

// 和想做清单、日子里那句话对得上的词
export const CAST_WORDS = {
  pm: ['产品', '需求', '用户', '组织', '活动', '团队', '开会', '社团'],
  ux: ['设计', '画', '展', '交互', '手账', '拍', '照片'],
  fullstack: ['代码', '编程', '网站', '小程序', '小工具', '做了个', '修'],
  researcher: ['论文', '读', '书', '图书馆', '实验', '研究', '数据'],
  founder: ['创业', '摆摊', '卖', '项目', '小店', '市集', '做饭'],
  'public-service': ['考', '公务员', '回家', '社区', '志愿', '老人', '帮'],
}

const cosine = (a = {}, b = {}) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  let dot = 0
  let na = 0
  let nb = 0
  for (const key of keys) {
    dot += (a[key] ?? 0) * (b[key] ?? 0)
    na += (a[key] ?? 0) ** 2
    nb += (b[key] ?? 0) ** 2
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0
}

// 6 位按和你那条路的相似度排；同分按 CAST 的顺序
export function castBySimilarity(pathId) {
  const mine = getDirection(pathId)?.dims ?? {}
  return [...CAST].sort((a, b) => cosine(mine, getDirection(b)?.dims) - cosine(mine, getDirection(a)?.dims) || CAST.indexOf(a) - CAST.indexOf(b))
}

const matches = (id, texts) => CAST_WORDS[id].filter((word) => texts.some((text) => text.includes(word))).length

// 现在认识的人（按认识的先后）。pathIds：选的路在前，后面是另外两条推荐路。
// chosen：选过的日子数；texts：想做清单和日子里那句话。
/**
 * @param {{ pathIds?: string[], chosen?: number, texts?: string[] }} args
 * @returns {string[]}
 */
export function metCharacters({ pathIds = [], chosen = 0, texts = [] }) {
  const ranked = castBySimilarity(pathIds[0])
  const met = []
  for (const id of pathIds.slice(0, FIRST_MEETINGS)) if (CAST.includes(id) && !met.includes(id)) met.push(id)
  for (const id of ranked) if (met.length < FIRST_MEETINGS && !met.includes(id)) met.push(id)
  const more = Math.floor(chosen / DAYS_PER_MEETING)
  for (let i = 0; i < more && met.length < CAST.length; i++) {
    const rest = ranked.filter((id) => !met.includes(id))
    const best = [...rest].sort((a, b) => matches(b, texts) - matches(a, texts) || rest.indexOf(a) - rest.indexOf(b))[0]
    met.push(best)
  }
  return met
}

// 从原型进度里取出算“认识谁”要用的东西
/** @returns {{ pathIds: string[], chosen: number, texts: string[] }} */
export function meetingInput(pathIds, dayLog = {}, wants = []) {
  const days = Object.values(dayLog)
  return {
    pathIds,
    chosen: days.filter((day) => isChosen(day.status)).length,
    texts: [...wants.map((want) => want.title), ...days.map((day) => day.note).filter(Boolean)],
  }
}

export const ALL_DIRECTIONS = DIRECTIONS.map((item) => ({ id: item.id, title: item.title }))
