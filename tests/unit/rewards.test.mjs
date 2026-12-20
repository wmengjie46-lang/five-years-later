import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  COUPONS,
  CUSTOM_COUPON_PRICES,
  TODO_POINTS_PER_DAY,
  buyCoupon,
  redeemCoupon,
  EMPTY_WALLET,
  POINTS,
  WARDROBE,
  WARDROBE_SLOTS,
  balanceOf,
  buy,
  chestsAvailable,
  daysToNextChest,
  openChest,
  syncLedger,
  takeOff,
  wear,
} from '../../functions/rewards.mjs'

const day = (d, status, extra = {}) => ({ day: d, status, source: 'evening', createdAt: '', ...extra })
const logOf = (...entries) => Object.fromEntries(entries.map((entry) => [entry.day, entry]))

test('光点：选过的日子 +20，回答了 +5，启动包 +10；同一天重复回答不重复加', () => {
  let ledger = syncLedger({}, { dayLog: logOf(day('2026-11-16', 'chosen_plan'), day('2026-11-17', 'pushed')), logs: { b1: { result: 'done' }, b2: { result: 'skipped', reason: '太累了' }, try: { result: 'done' } }, week: '2026-11-16' })
  assert.equal(balanceOf({ ...EMPTY_WALLET, ledger }), POINTS.chosenDay + POINTS.answeredDay + POINTS.pack)
  // 同样的数据再算一次：账本不变（还是同一个对象）
  const again = syncLedger(ledger, { dayLog: logOf(day('2026-11-16', 'chosen_other', { note: '改了一句' }), day('2026-11-17', 'pushed')), logs: { b1: { result: 'done' } }, week: '2026-11-16' })
  assert.equal(again, ledger)
  // 先答“被推着”，后来改成选过的：补到 20，不是 25
  const upgraded = syncLedger(ledger, { dayLog: logOf(day('2026-11-17', 'chosen_plan')) })
  assert.equal(upgraded['day:2026-11-17'], POINTS.chosenDay)
  // 删掉记录不扣
  assert.equal(syncLedger(upgraded, { dayLog: {} }), upgraded)
})

test('模拟数据不给光点', () => {
  const ledger = syncLedger({}, { dayLog: logOf(day('2026-11-10', 'chosen_plan', { isSimulated: true })) })
  assert.deepEqual(ledger, {})
})

test('第 3 个选过的日子开宝箱，不要求连续；被推着的日子不算', () => {
  const two = syncLedger({}, { dayLog: logOf(day('2026-11-01', 'chosen_plan'), day('2026-11-09', 'chosen_other'), day('2026-11-10', 'pushed')) })
  assert.equal(chestsAvailable({ ...EMPTY_WALLET, ledger: two }), 0)
  assert.equal(daysToNextChest({ ...EMPTY_WALLET, ledger: two }), 1)
  const three = syncLedger(two, { dayLog: logOf(day('2026-11-20', 'chosen_plan')) })
  const wallet = { ...EMPTY_WALLET, ledger: three }
  assert.equal(chestsAvailable(wallet), 1)
  const opened = openChest(wallet, 0)
  assert.equal(opened.item.id, WARDROBE[0].id)
  assert.deepEqual(opened.wallet.owned, [WARDROBE[0].id])
  assert.equal(chestsAvailable(opened.wallet), 0)
  assert.equal(openChest(opened.wallet, 0), null, '没有宝箱时开不了')
})

test('宝箱只给还没有的装扮；全都有了给 30 光点', () => {
  const ledger = Object.fromEntries(Array.from({ length: 3 }, (_, i) => [`day:2026-11-0${i + 1}`, POINTS.chosenDay]))
  const almost = { ...EMPTY_WALLET, ledger, owned: WARDROBE.slice(1).map((item) => item.id) }
  assert.equal(openChest(almost, 0.99).item.id, WARDROBE[0].id)
  const full = { ...EMPTY_WALLET, ledger, owned: WARDROBE.map((item) => item.id) }
  const result = openChest(full, 0.5)
  assert.equal(result.item, null)
  assert.equal(balanceOf(result.wallet), balanceOf(full) + POINTS.fullChest)
})

test('买和穿：钱不够、已有的买不了；同时穿一套，可以脱', () => {
  const rich = { ...EMPTY_WALLET, ledger: { 'day:a': 100 } }
  const pajamas = WARDROBE.find((item) => item.id === 'pajamas')
  const afterBuy = buy(rich, 'pajamas')
  assert.equal(balanceOf(afterBuy), 100 - pajamas.price)
  assert.equal(buy(afterBuy, 'pajamas'), null, '已经有了')
  assert.equal(buy(afterBuy, 'ski'), null, '钱不够')
  assert.equal(buy(rich, 'nope'), null)
  const both = { ...afterBuy, owned: [...afterBuy.owned, 'ski'] }
  let worn = wear(both, 'pajamas')
  worn = wear(worn, 'ski')
  assert.deepEqual(worn.wearing, { outfit: 'ski' }, '换一套会替掉上一套')
  assert.deepEqual(takeOff(worn, 'outfit').wearing, {})
  assert.equal(wear(rich, 'pajamas'), rich, '没有的穿不上')
})

test('服装 10 套（大J的服装图），每套 30～120 光点，整身图都在', async () => {
  const { existsSync } = await import('node:fs')
  assert.equal(WARDROBE.length, 10)
  for (const item of WARDROBE) {
    assert.ok(item.price >= 30 && item.price <= 120, item.id)
    assert.ok(WARDROBE_SLOTS.includes(item.slot), item.id)
    assert.ok(existsSync(new URL(`../../public/wardrobe/outfit-${item.id}.png`, import.meta.url)), `${item.id} 的整身图`)
  }
  assert.equal(new Set(WARDROBE.map((item) => item.id)).size, WARDROBE.length)
})

test('待办：完成一件 +10，同一件只算一次，每天最多 5 件；改回没做完不扣', () => {
  const todos = Array.from({ length: 7 }, (_, i) => ({ id: `t${i}`, status: 'done', doneDay: '2026-11-18' }))
  const ledger = syncLedger({}, { todos })
  assert.equal(balanceOf({ ...EMPTY_WALLET, ledger }), TODO_POINTS_PER_DAY * POINTS.todo)
  assert.equal(syncLedger(ledger, { todos }), ledger, '再算一次不变')
  const nextDay = syncLedger(ledger, { todos: [{ id: 'x', status: 'done', doneDay: '2026-11-19' }] })
  assert.equal(balanceOf({ ...EMPTY_WALLET, ledger: nextDay }), (TODO_POINTS_PER_DAY + 1) * POINTS.todo, '第二天重新算')
  assert.equal(syncLedger(ledger, { todos: todos.map((t) => ({ ...t, status: 'todo' })) }), ledger)
  assert.deepEqual(syncLedger({}, { todos: [{ id: 'a', status: 'doing', doneDay: null }] }), {}, '进行中的不给')
})

test('礼券：商店里的和自己写的都能换；光点不够、价格不对换不了；用了记下时间', () => {
  const rich = { ...EMPTY_WALLET, ledger: { 'day:a': 100 } }
  const tea = COUPONS.find((c) => c.id === 'milk-tea')
  const one = buyCoupon(rich, { couponId: 'milk-tea' }, 'c1')
  assert.equal(balanceOf(one), 100 - tea.price)
  assert.deepEqual(one.coupons[0], { id: 'c1', couponId: 'milk-tea', name: tea.name, price: tea.price, usedAt: null })
  const custom = buyCoupon(one, { name: '去看海<script>', price: CUSTOM_COUPON_PRICES[0] }, 'c2')
  assert.equal(custom.coupons[1].name, '去看海script')
  assert.equal(buyCoupon(rich, { name: '随便', price: 7 }, 'x'), null, '价格只能选给定的')
  assert.equal(buyCoupon(rich, { name: '   ', price: 30 }, 'x'), null)
  assert.equal(buyCoupon(EMPTY_WALLET, { couponId: 'milk-tea' }, 'x'), null, '光点不够')
  const used = redeemCoupon(custom, 'c1', '2026-11-18T10:00:00Z')
  assert.equal(used.coupons[0].usedAt, '2026-11-18T10:00:00Z')
  assert.equal(redeemCoupon(used, 'c1', 'later').coupons[0].usedAt, '2026-11-18T10:00:00Z', '用过的不再改')
})
