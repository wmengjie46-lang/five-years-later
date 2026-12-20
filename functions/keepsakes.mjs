// 随身物库（SPEC 补充 v1.25 §2、§5）：故事给的东西，独一无二，不能买。
// 第二幕从你第一条“换成了别的想做的事”的那句话里挑一件；之后每段路从这段最亮的日子里再挑一件。
// A15（AI 挑）以后再接；现在按关键词表挑，挑不到用“一颗光点”。AI 挑的结果也必须在这个库里。
import { isChosen } from './days.mjs'

export const LIGHT_ID = 'light'

// 序章就带着的东西（SPEC 补充 v1.37）：不靠挑，一开始就在 TA 身上
export const START_KEEPSAKES = [
  { id: 'planner', name: '旧日程本', note: '序章里翻到的那本，满页划掉又重写的计划' },
  { id: 'list', name: '那张清单', note: '“应该做的事”，TA 一开始照着它帮你排' },
  { id: 'campus', name: '旧校园卡', note: '五年前的，早就刷不开门了，TA 还是带着' },
]

export const KEEPSAKES = [
  ...START_KEEPSAKES.map(({ id, name }) => ({ id, name, words: [] })),
  { id: 'goggles', name: '护目镜', words: ['滑雪', '雪', '冰'] },
  { id: 'book', name: '一本书', words: ['书', '读', '图书馆', '看书'] },
  { id: 'camera', name: '相机', words: ['拍', '照', '相机', '摄影'] },
  { id: 'guitar', name: '吉他', words: ['吉他', '琴', '音乐', '唱'] },
  { id: 'coffee', name: '咖啡杯', words: ['咖啡', '奶茶', '茶'] },
  { id: 'shoes', name: '跑鞋', words: ['跑', '健身', '运动', '跳'] },
  { id: 'brush', name: '画笔', words: ['画', '设计', '手账'] },
  { id: 'headphones', name: '耳机', words: ['听', '歌', '播客', '耳机'] },
  { id: 'ticket', name: '票根', words: ['展', '电影', '演出', '演唱会', '票', '话剧'] },
  { id: 'racket', name: '球拍', words: ['羽毛球', '网球', '乒乓', '球'] },
  { id: 'bowl', name: '一碗面', words: ['吃', '面', '火锅', '饭', '做饭', '烤'] },
  { id: 'leaf', name: '一片叶子', words: ['公园', '散步', '爬山', '山', '樱花', '花', '树'] },
  { id: 'shell', name: '贝壳', words: ['海', '旅行', '旅游', '出去玩'] },
  { id: 'umbrella', name: '小伞', words: ['雨'] },
  { id: 'bike', name: '车钥匙', words: ['骑', '车', '兜风'] },
  { id: 'pen', name: '钢笔', words: ['写', '日记', '论文', '笔记'] },
  { id: 'letter', name: '信封', words: ['朋友', '家', '妈', '爸', '聊天', '见面'] },
  { id: 'moon', name: '小月亮', words: ['睡', '休息', '躺', '发呆'] },
  { id: 'plant', name: '小盆栽', words: ['种', '植物', '整理', '收拾'] },
  { id: 'paw', name: '小爪印', words: ['猫', '狗', '宠物'] },
  { id: 'star', name: '一颗星星', words: ['星', '夜空', '天文'] },
  { id: 'cake', name: '一块蛋糕', words: ['蛋糕', '甜', '生日', '烘焙'] },
  { id: 'map', name: '一张地图', words: ['地图', '城市', '逛', '走走'] },
  { id: 'scarf', name: '围巾', words: ['冬', '冷', '织'] },
  { id: 'gamepad', name: '游戏手柄', words: ['游戏'] },
  { id: LIGHT_ID, name: '一颗光点', words: [] },
]

const byId = new Map(KEEPSAKES.map((item) => [item.id, item]))
/** @returns {{ id: string, name: string, words: string[] }} */
export const keepsakeOf = (id) => byId.get(id) ?? KEEPSAKES[KEEPSAKES.length - 1]
export const isKeepsake = (id) => byId.has(id)

// 从一句话里挑一件：优先挑还没有的；都没对上就是“一颗光点”。
export function pickKeepsake(note, owned = []) {
  const text = typeof note === 'string' ? note : ''
  const matches = KEEPSAKES.filter((item) => item.words.some((word) => text.includes(word)))
  return (matches.find((item) => !owned.includes(item.id)) ?? matches[0] ?? byId.get(LIGHT_ID)).id
}

const FEELING_RANK = { great: 3, ok: 2, unsure: 1, tired: 0 }

// 最亮的日子：选过的日子里心情最好的，同样好取有一句话的，再取最早的。
export function brightestDay(entries) {
  const chosen = entries.filter((entry) => isChosen(entry.status))
  if (chosen.length === 0) return null
  const score = (entry) => (FEELING_RANK[entry.feeling] ?? 1) * 2 + (entry.note ? 1 : 0)
  return chosen.reduce((best, entry) => (score(entry) > score(best) || (score(entry) === score(best) && entry.day < best.day) ? entry : best))
}

// 第二幕的随身物来自第一条“换成了别的想做的事”（没有时由调用方给“一颗光点”）
export function firstOtherDay(entries) {
  return entries.filter((entry) => entry.status === 'chosen_other').sort((a, b) => a.day.localeCompare(b.day))[0] ?? null
}
