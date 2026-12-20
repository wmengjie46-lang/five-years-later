// 出去走走（SPEC 补充 v1.39）：周末的“小冒险卡”。学习的事排好了、周末有空档，TA 抽一张卡约你出去走走。
// 规矩：
// - 不用真实位置（不要 GPS、不接地图），地方都是“一类地方”，不点名具体店铺。
// - 都是白天、人多的公共场所，不去偏僻的地方；卡片上写“白天去，到了跟朋友说一声”。
// - 文字由这里写好（以后可以让 AI 按想做清单改写，但仍只从这个库里挑）。
// - 去过了说一句，那一天算你自己选的日子；每天的小冒险最多给一次光点。

export const ADVENTURE_POINTS = 15
export const SAFETY_NOTE = '白天去，挑人多的地方；出门跟朋友说一声。'

// icon 用随身物的线条图（functions/keepsakes.mjs），outfit 是衣柜里配这件事的衣服
export const ADVENTURES = [
  { id: 'bus', title: '坐一趟没坐过的公交，到终点站', line: '终点站会是什么样？我也想知道。', minutes: 120, icon: 'ticket' },
  { id: 'bookstore', title: '找一家没进过的书店', line: '随便翻一本封面好看的。', minutes: 90, icon: 'book', outfit: 'cardigan' },
  { id: 'pink', title: '出门拍三样粉色的东西', line: '拍回来给我看看。', minutes: 60, icon: 'camera', outfit: 'cardigan' },
  { id: 'market', title: '逛一次早市或菜市场', line: '买一样没见过的水果。', minutes: 60, icon: 'bowl' },
  { id: 'noodle', title: '吃一家没吃过的小店', line: '点菜单上第三个。', minutes: 60, icon: 'bowl', outfit: 'puffer' },
  { id: 'tree', title: '去公园找一棵最大的树', line: '在树下坐一会儿。', minutes: 90, icon: 'leaf', outfit: 'overalls' },
  { id: 'river', title: '沿着河或湖走一段', line: '走到不想走了就回来。', minutes: 60, icon: 'shell', outfit: 'linen' },
  { id: 'museum', title: '去一个免费的博物馆或美术馆', line: '只看一个展厅也行。', minutes: 120, icon: 'ticket' },
  { id: 'cafe', title: '在咖啡店坐一小时，什么都不干', line: '手机放包里。', minutes: 60, icon: 'coffee', outfit: 'hoodie' },
  { id: 'postcard', title: '给五年后的自己寄一张明信片', line: '……那就是寄给我了。', minutes: 60, icon: 'letter' },
  { id: 'alley', title: '换一条没走过的路回学校', line: '说不定有一家你会喜欢的店。', minutes: 45, icon: 'map' },
  { id: 'rain', title: '下雨天出门听一会儿雨', line: '穿上雨衣，踩一个小水坑。', minutes: 45, icon: 'umbrella', outfit: 'raincoat' },
  { id: 'snack', title: '买一样从没吃过的零食', line: '好吃的话告诉我。', minutes: 30, icon: 'cake' },
  { id: 'library', title: '去别的学院的图书馆坐坐', line: '换个地方，看看别人在读什么。', minutes: 120, icon: 'book', outfit: 'hoodie' },
  { id: 'sketch', title: '在外面画一张速写', line: '画得不像也没关系。', minutes: 60, icon: 'brush', outfit: 'smock' },
  { id: 'song', title: '在街上听到一首好听的歌，记下名字', line: '回来放给我听。', minutes: 45, icon: 'headphones' },
  { id: 'flowers', title: '去花店买一小枝花', line: '放在桌上，看一个星期。', minutes: 45, icon: 'plant', outfit: 'cardigan' },
  { id: 'sunset', title: '找一个高一点的地方看日落', line: '学校的楼顶平台、商场的天台都行。', minutes: 60, icon: 'star' },
]

const byId = new Map(ADVENTURES.map((item) => [item.id, item]))
export const adventureOf = (id) => byId.get(id) ?? null

// 想做清单里的一件事也可以当小冒险（key 是 want:ID）
export const WANT_PREFIX = 'want:'
export const isWantKey = (key) => typeof key === 'string' && key.startsWith(WANT_PREFIX)

/**
 * 抽一张：先看想做清单（有就 40% 抽它），再从库里抽没去过、没跳过的；都去过了就允许重复。
 * @param {{ wants?: { id: string, title: string }[], done?: string[], skip?: string[] }} input
 * @param {number} random 0～1
 * @returns {string} 卡片的 key（库里的 ID，或 want:想做的 ID）
 */
export function drawAdventure({ wants = [], done = [], skip = [] }, random = Math.random()) {
  const freshWants = wants.filter((want) => !done.includes(WANT_PREFIX + want.id) && !skip.includes(WANT_PREFIX + want.id))
  if (freshWants.length > 0 && random < 0.4) return WANT_PREFIX + freshWants[Math.floor((random / 0.4) * freshWants.length)].id
  const pool = ADVENTURES.filter((item) => !done.includes(item.id) && !skip.includes(item.id))
  const from = pool.length > 0 ? pool : ADVENTURES.filter((item) => !skip.includes(item.id))
  const list = from.length > 0 ? from : ADVENTURES
  return list[Math.min(list.length - 1, Math.floor(random * list.length))].id
}

const MAX_NOTE = 60

// 去过了说的那一句：去掉多余空白，最长 60 字
export const cleanAdventureNote = (text) => (typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE) : '')
