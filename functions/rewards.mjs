// 光点、宝箱、装扮（SPEC 补充 v1.25 §5）。奖励的是“选择”，不是“服从”：
// - 晚上一问 / 落空追问得到一个选过的日子 +20；回答了但不是选过的日子 +5（来了就有）
// - 完成一个启动包 +10
// - 每攒 3 个选过的日子（不要求连续）开一个宝箱：随机一套还没有的服装，全都有了给 30 光点
// - 同一件事只奖励一次；模拟数据不给；没有连续天数，也没有断签惩罚
// 原型存本机（wallet），接后端时建 wallet / wardrobe 表（v1.25 §7）。
import { isChosen } from './days.mjs'

export const POINTS = { chosenDay: 20, answeredDay: 5, pack: 10, todo: 10, fullChest: 30 }
// 自己写的待办完成了也给光点（v1.28），但每天最多算这么多件，免得刷
export const TODO_POINTS_PER_DAY = 5
export const MAX_TODO_LENGTH = 30
export const DAYS_PER_CHEST = 3

// 服装（SPEC 补充 v1.27、v1.29）：大J的 10 套整身服装，每次穿一整套。
// v1.36：每套衣服带一件想做的事——穿上后 TA 在对话里说一句（line），提议一起去做（wish），可以一键放进“想做”。
// 图片：public/wardrobe/outfit-{id}.png（assets/manifest.ts），商店小图也用它
export const WARDROBE_SLOTS = ['outfit']
export const SLOT_LABELS = { outfit: '服装' }

export const WARDROBE = [
  { id: 'hoodie', slot: 'outfit', name: '灰色卫衣', price: 60, line: '穿这个就想去图书馆窝一下午。', wish: '去图书馆窝一个下午' },
  { id: 'overalls', slot: 'outfit', name: '背带裤', price: 80, line: '背带裤！适合出去走走。', wish: '去公园走一圈' },
  { id: 'cardigan', slot: 'outfit', name: '粉色开衫', price: 70, line: '软软的，像春天。', wish: '去拍一组樱花' },
  { id: 'linen', slot: 'outfit', name: '蓝衬衫短裤', price: 50, line: '这身适合去海边。', wish: '去看一次海' },
  { id: 'pajamas', slot: 'outfit', name: '粉色睡衣', price: 50, line: '今天允许自己早点睡。', wish: '今晚 11 点前睡' },
  { id: 'uniform', slot: 'outfit', name: '背心百褶裙', price: 70, line: '有点像高中的时候。', wish: '给高中的朋友发条消息' },
  { id: 'smock', slot: 'outfit', name: '画画罩衫', price: 40, line: '有点想画点什么。', wish: '画一张画' },
  { id: 'raincoat', slot: 'outfit', name: '紫色雨衣', price: 60, line: '下雨也可以出门。', wish: '雨天出去散个步' },
  { id: 'puffer', slot: 'outfit', name: '羽绒服和围巾', price: 100, line: '冬天的感觉，好想吃火锅。', wish: '去吃一顿火锅' },
  { id: 'ski', slot: 'outfit', name: '滑雪服', price: 120, line: '这周末，要不要去滑雪？', wish: '去滑一次雪' },
]

const itemById = new Map(WARDROBE.map((item) => [item.id, item]))
export const wardrobeItem = (id) => itemById.get(id) ?? null

export const EMPTY_WALLET = { ledger: {}, spent: 0, chestsOpened: 0, owned: [], wearing: {}, coupons: [] }

// 礼券（v1.28）：用光点换给自己的小奖励，用掉时点一下“用了”。也可以自己写一张。
export const COUPONS = [
  { id: 'episode', name: '追一集剧', price: 30 },
  { id: 'snack', name: '买个零食', price: 30 },
  { id: 'milk-tea', name: '一杯奶茶', price: 40 },
  { id: 'sleep-in', name: '睡个懒觉', price: 50 },
  { id: 'no-alarm', name: '一天不定闹钟', price: 60 },
  { id: 'half-day', name: '出去玩半天', price: 100 },
]
export const CUSTOM_COUPON_PRICES = [30, 50, 100]
export const MAX_COUPON_NAME = 12

// 按日子记录和启动包补上该得的光点。事件 ID 当键：同一件事只记一次。
// 一天先答了“还没想好”（+5）、后来改成选过的日子：补到 +20，不重复给。
// 删掉一天的记录不扣光点（不惩罚）。
/**
 * @param {Record<string, number>} ledger
 * @param {{ dayLog?: Record<string, any>, logs?: Record<string, any>, week?: string, todos?: { id: string, status: string, doneDay: string | null }[] }} input
 * @returns {Record<string, number>}
 */
export function syncLedger(ledger, { dayLog = {}, logs = {}, week = '', todos = [] }) {
  let next = ledger
  const set = (key, value) => {
    if ((next[key] ?? 0) >= value) return
    if (next === ledger) next = { ...ledger }
    next[key] = value
  }
  for (const entry of Object.values(dayLog)) {
    if (entry.isSimulated) continue
    set(`day:${entry.day}`, isChosen(entry.status) ? POINTS.chosenDay : POINTS.answeredDay)
  }
  for (const [blockId, log] of Object.entries(logs)) {
    if (blockId === 'try' || log?.result !== 'done') continue
    set(`pack:${week}:${blockId}`, POINTS.pack)
  }
  // 完成的待办：按完成那天计，每天最多 TODO_POINTS_PER_DAY 件。改回没完成、删掉都不扣。
  for (const todo of todos) {
    if (todo.status !== 'done' || !todo.doneDay) continue
    const key = `todo:${todo.doneDay}:${todo.id}`
    if (next[key]) continue
    const today = Object.keys(next).filter((k) => k.startsWith(`todo:${todo.doneDay}:`)).length
    if (today >= TODO_POINTS_PER_DAY) continue
    set(key, POINTS.todo)
  }
  return next
}

export const earned = (ledger) => Object.values(ledger).reduce((sum, n) => sum + n, 0)
export const balanceOf = (wallet) => earned(wallet.ledger) - wallet.spent

// 攒下的选过的日子（按光点账本算：删掉记录也不收回）
export const chosenDaysEarned = (ledger) => Object.entries(ledger).filter(([key, n]) => key.startsWith('day:') && n === POINTS.chosenDay).length

export function chestsAvailable(wallet) {
  return Math.floor(chosenDaysEarned(wallet.ledger) / DAYS_PER_CHEST) - wallet.chestsOpened
}

// 再攒几个选过的日子开下一个宝箱
export const daysToNextChest = (wallet) => DAYS_PER_CHEST - (chosenDaysEarned(wallet.ledger) % DAYS_PER_CHEST)

// 开一个宝箱。random 是 0～1 的随机数（测试时传固定值）。
// 返回 { wallet, item }，item 为 null 表示装扮都有了，给了 30 光点。
export function openChest(wallet, random = Math.random()) {
  if (chestsAvailable(wallet) <= 0) return null
  const n = wallet.chestsOpened + 1
  const missing = WARDROBE.filter((item) => !wallet.owned.includes(item.id))
  if (missing.length === 0) {
    return { wallet: { ...wallet, chestsOpened: n, ledger: { ...wallet.ledger, [`chest:${n}`]: POINTS.fullChest } }, item: null }
  }
  const item = missing[Math.min(missing.length - 1, Math.floor(random * missing.length))]
  return { wallet: { ...wallet, chestsOpened: n, owned: [...wallet.owned, item.id] }, item }
}

// 换一张礼券：商店里的，或者自己写的（名字 ≤ 12 字，价格只能是 CUSTOM_COUPON_PRICES 里的）
/**
 * @param {any} wallet
 * @param {{ couponId?: string | null, name?: string | null, price?: number | null }} input
 * @param {string} id
 */
export function buyCoupon(wallet, { couponId = null, name = null, price = null }, id) {
  const preset = couponId ? COUPONS.find((item) => item.id === couponId) : null
  const title = preset ? preset.name : typeof name === 'string' ? name.replace(/[\r\n<>]/g, '').trim().slice(0, MAX_COUPON_NAME) : ''
  const cost = preset ? preset.price : CUSTOM_COUPON_PRICES.includes(price) ? price : null
  if (!title || cost === null || balanceOf(wallet) < cost) return null
  const coupon = { id, couponId: preset?.id ?? null, name: title, price: cost, usedAt: null }
  return { ...wallet, spent: wallet.spent + cost, coupons: [...(wallet.coupons ?? []), coupon] }
}

export function redeemCoupon(wallet, id, at = new Date().toISOString()) {
  return { ...wallet, coupons: (wallet.coupons ?? []).map((item) => (item.id === id && !item.usedAt ? { ...item, usedAt: at } : item)) }
}

// 用光点买一件。钱不够、已经有了、不在商店里都返回 null。
export function buy(wallet, id) {
  const item = wardrobeItem(id)
  if (!item || wallet.owned.includes(id) || balanceOf(wallet) < item.price) return null
  return { ...wallet, spent: wallet.spent + item.price, owned: [...wallet.owned, id] }
}

// 穿上（同时一套）或脱下
export function wear(wallet, id) {
  const item = wardrobeItem(id)
  if (!item || !wallet.owned.includes(id)) return wallet
  return { ...wallet, wearing: { ...wallet.wearing, [item.slot]: id } }
}

export function takeOff(wallet, slot) {
  if (!wallet.wearing[slot]) return wallet
  const wearing = { ...wallet.wearing }
  delete wearing[slot]
  return { ...wallet, wearing }
}
