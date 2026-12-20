// 成长线（SPEC 补充 v1.36）：每走完一幕，TA 用这一幕里你写过的话和选过的日子，写一段小故事。
// 只用前端发来的这一幕的材料（不读别的数据），AI 失败就返回 null，前端用代码写的备用文字。
import { callAI } from './ai.mjs'
import { hasCrisisSignal } from './safety.mjs'

export const MAX_STORY_LENGTH = 200
const MAX_NOTES = 8
const MAX_NOTE_LENGTH = 60
const ACTS = { 1: '出发', 2: '动摇', 3: '到达' }

const short = (value, max) => (typeof value === 'string' ? value.replace(/[\r\n<>]/g, ' ').trim().slice(0, max) : '')
const count = (value) => (Number.isInteger(value) && value >= 0 && value <= 400 ? value : 0)

// 前端发来的材料 → 只留下允许的字段；带危机信号的话不发给 AI
export function readGrowth(body, isUserId) {
  const { userId, act, material = {} } = body ?? {}
  if (!isUserId(userId) || !(act in ACTS)) return null
  const notes = Array.isArray(material.notes) ? material.notes : []
  if (notes.length > 40) return null
  return {
    userId,
    act: Number(act),
    material: {
      days: count(material.days),
      chosen: count(material.chosen),
      pushed: count(material.pushed),
      notes: notes.map((note) => short(note, MAX_NOTE_LENGTH)).filter((note) => note && !hasCrisisSignal(note)).slice(0, MAX_NOTES),
      struck: short(material.struck, 30) || null,
      keywords: (Array.isArray(material.keywords) ? material.keywords : []).map((word) => short(word, 12)).filter(Boolean).slice(0, 5),
    },
  }
}

export const isValidGrowth = (value) => typeof value?.story === 'string' && value.story.trim().length > 0 && value.story.length <= MAX_STORY_LENGTH

export function writeGrowthStory(config, input, fetchImpl) {
  return callAI(config, {
    system: `你是用户未来的自己，回来陪现在的用户过大学生活。故事里你记不太清自己那几年，只有 TA 自己选的日子会被记住。
现在你们刚走完第 ${input.act} 幕「${ACTS[input.act]}」，请用第一人称（“我”是你，“你”是用户）为这一幕写一段成长线上的小故事。
资料里有这一幕一共几天（days）、TA 自己选的日子（chosen）、被推着过完的日子（pushed）、TA 写过的话（notes）、划掉的清单（struck）、TA 想过的生活（keywords）。
要求：
- 80 到 150 个字，一段话，像写在相册背面的字
- 发生过的事只能来自 notes、struck 和那几个天数；可以原话引用一两句 notes（加引号）
- keywords 是 TA 想过的生活，不是发生过的事：最多在结尾说一句“你说过想要……”，不能写成你们做过、去过
- 不编造没发生的事（不写相册、照片、地点、天气等资料里没有的东西），不编数字
- 第一幕：你还拿着清单催 TA；第二幕：你开始问 TA 想不想；第三幕：你想明白了，留下来的都是 TA 自己选的
- 不说“我当年”“我那时候”，不出现“五年后”或具体年份，不说教，不空洞夸奖`,
    data: input.material,
    schema: '{"story": "string"}',
    validate: isValidGrowth,
    fallback: null,
    tier: 'fast',
    fetchImpl,
  })
}
