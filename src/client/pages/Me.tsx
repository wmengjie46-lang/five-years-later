import { type RefObject, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CHAPTERS } from '../../../functions/chapters.mjs'
import { ADVENTURE_POINTS } from '../../../functions/adventures.mjs'
import { START_KEEPSAKES, keepsakeOf } from '../../../functions/keepsakes.mjs'
import {
  COUPONS,
  CUSTOM_COUPON_PRICES,
  DAYS_PER_CHEST,
  MAX_COUPON_NAME,
  POINTS,
  buyCoupon,
  redeemCoupon,
  WARDROBE,
  balanceOf,
  buy,
  chestsAvailable,
  daysToNextChest,
  openChest,
  takeOff,
  wardrobeItem,
  wear,
} from '../../../functions/rewards.mjs'
import { LOOKS, outfitThumb } from '../assets/manifest'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import CrisisNotice from '../components/CrisisNotice'
import { moodOf, usePetSprite } from '../pet/sprite'
import { isOwner } from '../prototype/owner'
import { wearMessages } from '../prototype/outfits'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import ChapterIntro from '../story/ChapterIntro'
import type { IntroId } from '../story/intros'
import KeepsakeIcon from '../story/KeepsakeIcon'
import StoryAvatar from '../story/StoryAvatar'
import { demoNext } from '../story/demo'
import { openLetter } from '../story/StoryLoop'
import { introData, storyInfo } from '../story/story'

const CHEST_MS = 1400

// 礼券的小图（v1.43）；自己写的用 🎟️
const COUPON_ICONS: Record<string, string> = { episode: '📺', snack: '🍪', 'milk-tea': '🧋', 'sleep-in': '😴', 'no-alarm': '⏰', 'half-day': '🎡' }

// 试衣镜是竖的（v1.38），3:4。v1.43 起总是左右排：镜子占卡片 40%，在 112～210px 之间；右边是穿着、拿着、动作和表情
const MIRROR_W = { min: 112, max: 210, share: 0.4 }
// 用回调 ref：节点什么时候挂上都能量到
function useWidth<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return
    const style = getComputedStyle(node)
    setWidth(node.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight))
    const observer = new ResizeObserver(entries => setWidth(entries[0].contentRect.width))
    observer.observe(node)
    return () => observer.disconnect()
  }, [node])
  return [setNode, width] as const
}

// 光点：一颗小小的光
function LightDot({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
      <circle cx="8" cy="8" r="7" fill="#f6c3d8" opacity="0.45" />
      <circle cx="8" cy="8" r="4" fill="#fff6d8" stroke="#e66a9c" strokeWidth="1.4" />
    </svg>
  )
}

function ChestIcon({ open = false, className = 'w-16 h-16' }: { open?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" fill="none" stroke="#8a5a3c" strokeWidth="2.4" strokeLinejoin="round">
      {open ? <path d="M10 26 L16 10 H48 L54 26 Z" fill="#f4c97a" /> : <path d="M10 28 Q32 12 54 28 Z" fill="#f4c97a" />}
      <rect x="10" y="28" width="44" height="26" rx="4" fill="#f9dda0" />
      <path d="M10 38 H54" />
      <rect x="28" y="33" width="8" height="9" rx="2" fill="#e66a9c" />
      {open && <circle cx="32" cy="22" r="6" fill="#fff6d8" stroke="#e66a9c" />}
    </svg>
  )
}

// TA 的样子会怎么变（v1.28）：一条线串起四幕。还没走到的显示问号，不剧透；
// “演示：故事全览”可以一次看全部，“演示：跳到下一幕”往前走一步。
// v1.29：角色换成大J
const STAGE_PREVIEW: { stage: 'act1' | 'act2' | 'act3' | 'after'; chapter: number; label: string }[] = [
  { stage: 'act1', chapter: 1, label: '第一幕 · 一团光' },
  { stage: 'act2', chapter: 2, label: '第二幕 · 有个雏形' },
  { stage: 'act3', chapter: 3, label: '第三幕 · 看清了脸' },
  { stage: 'after', chapter: 4, label: '之后 · 换衣服' },
]
const MOODS = [
  { mood: 'happy', label: '开心' },
  { mood: 'focus', label: '专注' },
  { mood: 'tired', label: '疲惫' },
] as const

// “我”的两部分（SPEC 补充 v1.33）：衣柜标签（光点和宝箱、礼券、服装）和成长线弹窗（TA 的样子会怎么变、TA 带着的东西、旅途回放）。档案挪到设置页。
export type MePart = 'wardrobe' | 'growth'

function Me({ part }: { part: MePart }) {
  const navigate = useNavigate()
  const { userId, profile } = useProfile()
  const { state, update } = usePrototype()
  const [owner] = useState(isOwner)
  const [trying, setTrying] = useState<string | null>(null)
  // 第一、二幕还没看清 TA 的脸：试衣镜里先是现在的样子，点“演示”才换成之后的样子（不剧透）
  const [peek, setPeek] = useState(false)
  const [previewMood, setPreviewMood] = useState<'happy' | 'focus' | 'tired'>('happy')
  const [overview, setOverview] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customPrice, setCustomPrice] = useState(CUSTOM_COUPON_PRICES[1])
  const [couponCrisis, setCouponCrisis] = useState(false)
  const [chest, setChest] = useState<'idle' | 'opening' | { item: string | null }>('idle')
  const [replay, setReplay] = useState<{ id: IntroId; title?: string } | null>(null)
  const [mirrorRef, mirrorBox] = useWidth<HTMLElement>()
  const mirrorW = Math.round(Math.min(MIRROR_W.max, Math.max(MIRROR_W.min, (mirrorBox || 300) * MIRROR_W.share)))
  const mirrorH = Math.round(mirrorW / 0.75)
  // 点开的说明：光点小卡（tip）、礼券（pickedCoupon）；服装用 trying
  const [tip, setTip] = useState<string | null>(null)
  const [pickedCoupon, setPickedCoupon] = useState<string | null>(null)
  const [couponDone, setCouponDone] = useState<string | null>(null)
  const pointsRef = useRef<HTMLElement>(null)
  const couponRef = useRef<HTMLElement>(null)
  const wardrobeRef = useRef<HTMLElement>(null)
  const jump = (ref: RefObject<HTMLElement>) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const sprite = usePetSprite({ userId, avatar: profile?.avatar ?? null, owner }, moodOf(state, false))
  const info = useMemo(() => storyInfo(state, profile?.user.createdAt, profile?.user.lifePortrait?.keywords), [state, profile])
  const wallet = state.wallet
  const balance = balanceOf(wallet)
  const chests = chestsAvailable(wallet)

  const open = () => {
    // 同一个随机数：动画后真正开箱时拿到的是同一件
    const random = Math.random()
    const result = openChest(wallet, random)
    if (!result) return
    setChest('opening')
    window.setTimeout(() => {
      update(prev => {
        const again = openChest(prev.wallet, random)
        return again ? { wallet: again.wallet } : {}
      })
      setChest({ item: result.item?.id ?? null })
    }, window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : CHEST_MS)
  }

  const outfit = trying ?? wallet.wearing.outfit ?? null
  const tryingItem = trying ? wardrobeItem(trying) : null
  const ownedOutfits = WARDROBE.filter(item => wallet.owned.includes(item.id))
  // 手里能拿的：序章三件 + 一路上想起来的，不重复
  const carried = [...new Set([...START_KEEPSAKES.map(item => item.id), ...state.keepsakes.map(item => item.itemId)])]
  const wearOutfit = (id: string) => {
    update(prev => ({ wallet: wear(prev.wallet, id), chat: [...prev.chat, ...wearMessages(id)] }))
    setTrying(null)
  }
  const couponTip = pickedCoupon ? COUPONS.find(item => item.id === pickedCoupon) ?? null : null
  const cheapest = Math.min(...COUPONS.map(item => item.price))
  const EARN = [
    { id: 'day', label: '选日子', points: POINTS.chosenDay, how: `晚上 TA 会问“今天是你选的吗”，选“按计划做了”或“换成了别的想做的事”就 +${POINTS.chosenDay}；每 ${DAYS_PER_CHEST} 天还能开一个宝箱。`, action: '去对话', go: () => navigate('/chat') },
    { id: 'answer', label: '晚上一问', points: POINTS.answeredDay, how: `不管今天怎么过的，回答了晚上那一问就 +${POINTS.answeredDay}。`, action: '去对话', go: () => navigate('/chat') },
    { id: 'pack', label: '启动包', points: POINTS.pack, how: `对话里点“帮我开头”，把一件难开头的事拆小，做完 +${POINTS.pack}。`, action: '去对话', go: () => navigate('/chat') },
    { id: 'todo', label: '待办', points: POINTS.todo, how: `本周里的待办做完勾掉一件 +${POINTS.todo}，每天最多算 5 件。`, action: '去本周', go: () => navigate('/chat?tab=week') },
    { id: 'adventure', label: '小冒险', points: ADVENTURE_POINTS, how: `周末 TA 会约你出去走走，去过了回来说一句 +${ADVENTURE_POINTS}。`, action: '抽一张', go: () => navigate('/chat?tab=wish') },
  ]
  const SPEND = [
    { id: 'outfit', label: '衣服', value: '40–120', how: `给 TA 换一身衣服，每套带一件 TA 想和你做的事。`, action: '去挑衣服', go: () => { setTip(null); jump(wardrobeRef) } },
    { id: 'coupon', label: '礼券', value: '30–100', how: balance >= cheapest ? '换一张给自己的小奖励：追剧、奶茶、睡懒觉……' : `换一张给自己的小奖励，最便宜的 ${cheapest} 光点，还差 ${cheapest - balance}。`, action: '去挑礼券', go: () => { setTip(null); jump(couponRef) } },
    { id: 'chest', label: '宝箱', value: '', how: `每攒 ${DAYS_PER_CHEST} 个你自己选的日子开一个，不用连着，里面随机一套衣服。`, action: '', go: () => {} },
  ]
  const tipItem = [...EARN, ...SPEND].find(item => item.id === tip) ?? null
  const coupons = wallet.coupons ?? []
  const couponId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const exchange = (input: { couponId?: string; name?: string; price?: number }) =>
    update(prev => {
      const next = buyCoupon(prev.wallet, input, couponId())
      return next ? { wallet: next } : {}
    })
  const exchangeCustom = () => {
    if (hasCrisisSignal(customName)) {
      setCustomName('')
      setCouponCrisis(true)
      return
    }
    exchange({ name: customName, price: customPrice })
    setCustomName('')
  }

  return (
    <div className="space-y-4">
      {part === 'wardrobe' && (
        <>
      {/* 试衣镜（v1.43）：左边镜子，右边是 TA 现在穿的、手里拿的、动作和表情，都带小图和名字，点一下就换 */}
      <section ref={mirrorRef} className="card p-3 gap-3 flex flex-row items-start">
        <div
          className="relative shrink-0 rounded-2xl bg-gradient-to-b from-white/85 to-blush-50/70 flex items-end justify-center overflow-hidden"
          style={{ width: mirrorW, height: mirrorH }}
        >
          <StoryAvatar
            profile={profile}
            sprite={sprite}
            owner={owner}
            height={Math.round(mirrorH * 0.9)}
            alt={trying ? `试穿${wardrobeItem(trying)?.name ?? ''}` : 'TA 现在的样子'}
            stage={info.chapter >= 3 || peek ? 'after' : undefined}
            outfitId={info.chapter >= 3 || peek ? outfit : undefined}
          />
          {trying && <span className="absolute top-2 left-2 chip bg-blush-100 text-blush-700 text-[11px]">试穿</span>}
          {info.chapter < 4 && (info.chapter >= 3 || peek) && <span className="absolute top-2 right-2 chip bg-white/85 text-gray-500 text-[10px]">预览</span>}
          {info.chapter < 3 && (
            <button type="button" onClick={() => setPeek(value => !value)} className="absolute bottom-2 inset-x-2 text-[11px] text-indigo-700 underline">
              {peek ? '收起' : '演示：看换上的样子'}
            </button>
          )}
        </div>
        <div className="space-y-3 min-w-0 flex-1">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-gray-800">穿着</p>
            <ul className="flex flex-wrap gap-1.5">
              <li>
                <button type="button" onClick={() => { update(prev => ({ wallet: takeOff(prev.wallet, 'outfit') })); setTrying(null) }} aria-pressed={!wallet.wearing.outfit} className={`w-12 rounded-xl p-0.5 text-center border-2 ${!wallet.wearing.outfit ? 'border-indigo-400 bg-white/80' : 'border-transparent bg-white/50'}`}>
                  <span className="block aspect-[2/3] rounded-lg bg-white/70 flex items-center justify-center text-lg">👕</span>
                  <span className="block text-[10px] text-gray-700 truncate">日常</span>
                </button>
              </li>
              {ownedOutfits.map(item => {
                const worn = wallet.wearing.outfit === item.id
                return (
                  <li key={item.id}>
                    <button type="button" title={item.name} onClick={() => wearOutfit(item.id)} aria-pressed={worn} className={`w-12 rounded-xl p-0.5 text-center border-2 ${worn ? 'border-indigo-400 bg-white/80' : 'border-transparent bg-white/50'}`}>
                      <span className="block aspect-[2/3] rounded-lg bg-gradient-to-b from-white/90 to-indigo-50/80 overflow-hidden">
                        <img src={outfitThumb(item.id)} alt="" className="w-full h-full object-contain" />
                      </span>
                      <span className="block text-[10px] text-gray-700 truncate">{item.name}</span>
                    </button>
                  </li>
                )
              })}
              {ownedOutfits.length < WARDROBE.length && (
                <li>
                  <button type="button" onClick={() => jump(wardrobeRef)} className="w-12 h-full min-h-[86px] rounded-xl border-2 border-dashed border-indigo-200 text-indigo-600 text-[10px] leading-tight flex flex-col items-center justify-center gap-0.5">
                    <span className="text-base">＋</span>{WARDROBE.length - ownedOutfits.length} 套
                  </button>
                </li>
              )}
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-gray-800">手里拿着 <span className="font-normal text-gray-400">· 一路上带着的东西</span></p>
            <ul className="flex flex-wrap gap-1.5">
              {carried.map(id => {
                const held = state.story.shownKeepsake === id
                return (
                  <li key={id}>
                    <button
                      type="button"
                      aria-pressed={held}
                      onClick={() => update(prev => ({ story: { ...prev.story, shownKeepsake: held ? null : id } }))}
                      className={`w-12 rounded-xl p-0.5 text-center border-2 ${held ? 'border-indigo-400 bg-white/80' : 'border-transparent bg-white/50'}`}
                    >
                      <span className="block h-9 rounded-lg bg-white/70 flex items-center justify-center text-indigo-700">
                        <KeepsakeIcon id={id} className="w-6 h-6" />
                      </span>
                      <span className="block text-[10px] text-gray-700 truncate">{keepsakeOf(id).name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-gray-800">动作和表情</p>
            <div className="flex flex-wrap gap-1" role="group" aria-label="动作和表情">
              {[{ id: null, label: '跟着心情' }, ...LOOKS].map(item => {
                const chosen = state.look === item.id
                return (
                  <button
                    key={item.id ?? 'auto'}
                    type="button"
                    aria-pressed={chosen}
                    disabled={Boolean(outfit) && item.id !== null}
                    onClick={() => update({ look: item.id })}
                    className={`px-2.5 py-0.5 rounded-full text-xs border transition-colors ${chosen ? 'fill-pink text-white' : 'fill-glass text-gray-700'} disabled:opacity-40 disabled:hover:border-white`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
            <p className="text-[11px] text-gray-500 truncate">{outfit ? '穿着衣服时是站着的，换回日常才能换。' : '对话里和角落的 TA 都会换成这样。'}</p>
          </div>
        </div>
      </section>

      {/* 光点（v1.43）：小卡都能点，点开说清楚怎么做，带一个“去做”的按钮 */}
      <section ref={pointsRef} className="card p-4 space-y-3">
        <div className="flex items-center gap-1.5 text-gray-800">
          <LightDot className="w-5 h-5" />
          <span className="text-2xl font-bold">{balance}</span>
          <span className="text-sm text-gray-500">光点</span>
          <button type="button" onClick={() => update(prev => ({ wallet: { ...prev.wallet, ledger: { ...prev.wallet.ledger, [`demo:${Date.now()}`]: 100 } } }))} className="ml-auto text-xs text-gray-500 underline">演示：+100</button>
        </div>
        <p className="text-xs text-gray-600 truncate">从你过的日子里攒下的光，断了也不扣。点小卡看看怎么做。</p>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-800">怎么攒</p>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(60px,1fr))] gap-1.5">
            {EARN.map(item => (
              <li key={item.id}>
                <button type="button" aria-expanded={tip === item.id} onClick={() => setTip(tip === item.id ? null : item.id)} className={`w-full rounded-xl border px-1 py-1.5 text-center transition-colors ${tip === item.id ? 'bg-white/90 border-indigo-300' : 'bg-white/60 border-white/80 hover:border-indigo-200'}`}>
                  <span className="block text-[11px] text-gray-600 whitespace-nowrap">{item.label}</span>
                  <span className="block text-sm font-bold text-indigo-700">+{item.points}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-gray-800">能换什么</p>
          <ul className="grid grid-cols-3 gap-1.5">
            {SPEND.map(item => (
              <li key={item.id}>
                <button type="button" aria-expanded={tip === item.id} onClick={() => setTip(tip === item.id ? null : item.id)} className={`w-full rounded-xl border px-1 py-1.5 text-center transition-colors ${tip === item.id ? 'bg-white/90 border-indigo-300' : 'bg-white/60 border-white/80 hover:border-indigo-200'}`}>
                  <span className="text-[11px] text-gray-600 flex items-center justify-center gap-0.5">
                    {item.id === 'chest' && <span className={chest === 'opening' ? 'chest-shake inline-block' : 'inline-block'}><ChestIcon open={typeof chest === 'object'} className="w-3.5 h-3.5" /></span>}
                    {item.id === 'chest' && chests > 0 ? `宝箱 × ${chests}` : item.label}
                  </span>
                  <span className="block text-sm font-bold text-indigo-700">
                    {item.id === 'chest' ? (chest === 'opening' ? '…' : chests > 0 ? '可以开' : `差 ${daysToNextChest(wallet)} 天`) : item.value}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {tipItem && (
          <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3 space-y-2 story-in" role="status">
            <p className="text-sm text-gray-800">{tipItem.how}</p>
            {tipItem.id === 'chest' && typeof chest === 'object' && (
              <p className="text-sm text-indigo-700">{chest.item ? `宝箱里是：${wardrobeItem(chest.item)?.name}，已经放进衣柜。` : `衣服都有了，换成 ${POINTS.fullChest} 光点。`}</p>
            )}
            <div className="flex flex-wrap gap-2">
              {tipItem.id === 'chest' ? (
                <button type="button" disabled={chests === 0 || chest === 'opening'} onClick={open} className="btn-primary !py-1 !px-3 text-sm disabled:opacity-50">
                  {chests > 0 ? '开宝箱' : `再选 ${daysToNextChest(wallet)} 天就能开`}
                </button>
              ) : (
                <button type="button" onClick={tipItem.go} className="btn-primary !py-1 !px-3 text-sm">{tipItem.action}</button>
              )}
              <button type="button" onClick={() => setTip(null)} className="btn-ghost !py-1 !px-3 text-sm">知道了</button>
            </div>
          </div>
        )}
      </section>

      {/* 礼券（v1.43）：每张带小图，点开说清楚换了以后怎么用；光点不够时说还差多少、怎么攒 */}
      <section ref={couponRef} className="card p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <h2 className="font-bold text-gray-800">礼券</h2>
          <span className="text-xs text-gray-500">用光点换给自己的小奖励</span>
        </div>
        <p className="text-xs text-gray-600 truncate">换到以后放进“我的礼券”，真的去做的那天点“用了”。</p>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
          {COUPONS.map(item => {
            const picked = pickedCoupon === item.id
            const enough = balance >= item.price
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-expanded={picked}
                  onClick={() => { setPickedCoupon(picked ? null : item.id); setCouponDone(null) }}
                  className={`w-full rounded-2xl bg-gradient-to-br from-white/90 to-blush-50/80 border border-dashed p-2.5 flex items-center gap-2 text-left transition-colors ${picked ? 'border-indigo-400 ring-2 ring-indigo-200' : 'border-blush-300 hover:border-indigo-300'}`}
                >
                  <span className="text-2xl leading-none" aria-hidden="true">{COUPON_ICONS[item.id] ?? '🎟️'}</span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm text-gray-800 leading-tight">{item.name}</span>
                    <span className={`inline-flex items-center gap-0.5 text-xs ${enough ? 'text-indigo-700' : 'text-gray-400'}`}><LightDot className="w-3 h-3" />{item.price}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {couponTip && (
          <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3 space-y-2 story-in" role="status">
            <p className="text-sm text-gray-800">
              <span className="mr-1">{COUPON_ICONS[couponTip.id] ?? '🎟️'}</span>
              「{couponTip.name}」要 {couponTip.price} 光点。{balance >= couponTip.price ? `换完还剩 ${balance - couponTip.price}。` : `你有 ${balance}，还差 ${couponTip.price - balance}。`}
            </p>
            <div className="flex flex-wrap gap-2">
              {balance >= couponTip.price ? (
                <button type="button" onClick={() => { exchange({ couponId: couponTip.id }); setCouponDone(couponTip.name); setPickedCoupon(null) }} className="btn-primary !py-1 !px-3 text-sm">换这张</button>
              ) : (
                <button type="button" onClick={() => { setPickedCoupon(null); setTip('day'); jump(pointsRef) }} className="btn-primary !py-1 !px-3 text-sm">看看怎么攒</button>
              )}
              <button type="button" onClick={() => setPickedCoupon(null)} className="btn-ghost !py-1 !px-3 text-sm">先不了</button>
            </div>
          </div>
        )}
        {couponDone && <p className="text-sm text-indigo-700" role="status">换到了「{couponDone}」，在下面“我的礼券”里。去享受吧 ✨</p>}
        {couponCrisis ? (
          <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCouponCrisis(false)} backLabel="回到礼券" />
        ) : (
          <form
            className="flex flex-wrap gap-2 items-center"
            onSubmit={event => {
              event.preventDefault()
              exchangeCustom()
            }}
          >
            <input value={customName} maxLength={MAX_COUPON_NAME} onChange={event => setCustomName(event.target.value)} placeholder="自己写一张（例：去看海）" className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl border border-white/80 bg-white/80 text-sm" />
            <select value={customPrice} onChange={event => setCustomPrice(Number(event.target.value))} aria-label="要多少光点" className="px-2 py-1.5 rounded-xl border border-white/80 bg-white/80 text-sm">
              {CUSTOM_COUPON_PRICES.map(price => <option key={price} value={price}>{price} 光点</option>)}
            </select>
            <button type="submit" disabled={!customName.trim() || balance < customPrice} className="px-3 py-1.5 rounded-xl fill-pink text-white text-sm disabled:opacity-50">换</button>
            {customName.trim() && balance < customPrice && <span className="w-full text-xs text-gray-500">还差 {customPrice - balance} 光点</span>}
          </form>
        )}
        {coupons.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-sm font-medium text-gray-800">我的礼券</p>
            <ul className="space-y-1.5">
              {[...coupons].reverse().map(item => (
                <li key={item.id} className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${item.usedAt ? 'bg-white/40 text-gray-400' : 'bg-white/75 text-gray-800'}`}>
                  <span aria-hidden="true">{COUPON_ICONS[item.couponId ?? ''] ?? '🎟️'}</span>
                  <span className={`flex-1 min-w-0 truncate ${item.usedAt ? 'line-through' : ''}`}>{item.name}</span>
                  {item.usedAt ? (
                    <span className="text-xs">{`${new Date(item.usedAt).getMonth() + 1}/${new Date(item.usedAt).getDate()} 用了`}</span>
                  ) : (
                    <button type="button" onClick={() => update(prev => ({ wallet: redeemCoupon(prev.wallet, item.id) }))} className="text-xs text-indigo-700 underline">用了</button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 服装（v1.43）：小图 + 名字 + 状态；点一下在镜子里试穿，下面说清楚想做的事、怎么得到 */}
      <section ref={wardrobeRef} className="card p-4 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="font-bold text-gray-800">服装</h2>
          <span className="text-xs text-gray-500">有了 {ownedOutfits.length} / {WARDROBE.length}</span>
        </div>
        <p className="text-xs text-gray-600 truncate">用光点换，或攒 {DAYS_PER_CHEST} 个你选的日子开宝箱送一套。点小图在镜子里试穿。</p>
        {tryingItem && (
          <div className="rounded-2xl bg-white/80 border border-indigo-100 p-3 flex gap-3 story-in" role="status">
            <span className="w-16 shrink-0 aspect-[2/3] rounded-xl bg-gradient-to-b from-white/90 to-indigo-50/80 overflow-hidden">
              <img src={outfitThumb(tryingItem.id)} alt="" className="w-full h-full object-contain" />
            </span>
            <div className="flex-1 min-w-0 space-y-1.5">
              <p className="text-sm font-medium text-gray-800">{tryingItem.name}</p>
              <p className="text-xs text-gray-600">“{tryingItem.line}” 穿上它，TA 会约你{tryingItem.wish}。</p>
              <div className="flex flex-wrap gap-2 items-center">
                {wallet.owned.includes(tryingItem.id) ? (
                  wallet.wearing.outfit === tryingItem.id ? (
                    <button type="button" onClick={() => { update(prev => ({ wallet: takeOff(prev.wallet, 'outfit') })); setTrying(null) }} className="btn-ghost !py-1 !px-3 text-sm">换回日常</button>
                  ) : (
                    <button type="button" onClick={() => wearOutfit(tryingItem.id)} className="btn-primary !py-1 !px-3 text-sm">穿上</button>
                  )
                ) : balance >= tryingItem.price ? (
                  <button
                    type="button"
                    onClick={() => {
                      update(prev => {
                        const next = buy(prev.wallet, tryingItem.id)
                        return next ? { wallet: wear(next, tryingItem.id), chat: [...prev.chat, ...wearMessages(tryingItem.id)] } : {}
                      })
                      setTrying(null)
                    }}
                    className="btn-primary !py-1 !px-3 text-sm inline-flex items-center gap-1"
                  >
                    用 <LightDot className="w-3 h-3" />{tryingItem.price} 换下来
                  </button>
                ) : (
                  <>
                    <span className="text-xs text-gray-600">要 {tryingItem.price} 光点，还差 {tryingItem.price - balance}</span>
                    <button type="button" onClick={() => { setTrying(null); setTip('day'); jump(pointsRef) }} className="text-xs text-indigo-700 underline">怎么攒</button>
                  </>
                )}
                <button type="button" onClick={() => setTrying(null)} className="text-xs text-gray-500 underline">不试了</button>
              </div>
            </div>
          </div>
        )}
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
          {WARDROBE.map(item => {
            const owned = wallet.owned.includes(item.id)
            const worn = wallet.wearing.outfit === item.id
            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setTrying(trying === item.id ? null : item.id)}
                  aria-pressed={trying === item.id}
                  className={`w-full rounded-2xl p-1.5 text-center bg-white/45 border-2 ${trying === item.id ? 'border-blush-300 bg-white/80' : worn ? 'border-indigo-400' : 'border-transparent hover:border-white'}`}
                >
                  <span className="block w-full aspect-[2/3] rounded-xl bg-gradient-to-b from-white/90 to-indigo-50/80 overflow-hidden">
                    <img src={outfitThumb(item.id)} alt="" className={`w-full h-full object-contain ${owned ? '' : 'opacity-80'}`} />
                  </span>
                  <span className="block text-xs text-gray-800 mt-1 truncate">{item.name}</span>
                  <span className={`text-[11px] inline-flex items-center gap-0.5 ${worn ? 'text-indigo-700 font-medium' : owned ? 'text-gray-600' : balance >= item.price ? 'text-indigo-700' : 'text-gray-400'}`}>
                    {worn ? '穿着' : owned ? '有了' : <><LightDot className="w-3 h-3" />{item.price}</>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

        </>
      )}

      {part === 'growth' && (
        <>
      {/* TA 的样子会怎么变：一条线串起四幕，没走到的是问号 */}
      <section className="card p-5 space-y-4">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <h2 className="font-bold text-gray-800">TA 的样子会怎么变</h2>
          <button type="button" onClick={() => setOverview(value => !value)} aria-pressed={overview} className="text-xs text-indigo-700 underline">
            {overview ? '演示：收起全览' : '演示：故事全览'}
          </button>
        </div>
        <ol className="relative grid grid-cols-4 gap-2">
          {/* 串起四幕的线：走过的一段是实线 */}
          <span aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-[78px] h-0.5 bg-indigo-100" />
          <span aria-hidden="true" className="absolute left-[12.5%] top-[78px] h-0.5 bg-indigo-400 transition-all duration-700" style={{ width: `${(Math.min(info.chapter, 4) - 1) * 25}%` }} />
          {STAGE_PREVIEW.map(item => {
            const reached = info.chapter >= item.chapter
            const shown = reached || overview
            const current = info.chapter === item.chapter
            return (
              <li key={item.stage} className="relative flex flex-col items-center gap-1.5">
                <div className={`relative z-10 h-[156px] w-full rounded-2xl flex items-end justify-center ${current ? 'bg-white/80 ring-2 ring-indigo-300' : 'bg-white/45'}`}>
                  {shown ? (
                    <StoryAvatar profile={profile} sprite={sprite} owner={owner} height={140} alt={item.label} stage={item.stage} mood={previewMood} outfitId={item.stage === 'after' ? outfit : null} />
                  ) : (
                    <span className="self-center w-14 h-14 rounded-full bg-white/80 border border-white flex items-center justify-center font-story text-2xl text-indigo-300" aria-label="还没走到">？</span>
                  )}
                </div>
                <p className={`text-[11px] text-center leading-tight ${shown ? 'text-gray-700' : 'text-gray-400'}`}>{shown ? item.label : '还没走到'}</p>
                {current && <span className="text-[10px] text-indigo-700">现在</span>}
              </li>
            )
          })}
        </ol>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {(info.chapter >= 4 || overview) ? (
            <div className="flex gap-1 items-center" role="group" aria-label="之后的表情">
              <span className="text-xs text-gray-500 mr-1">之后的表情</span>
              {MOODS.map(item => (
                <button key={item.mood} type="button" aria-pressed={previewMood === item.mood} onClick={() => setPreviewMood(item.mood)} className={`px-2.5 py-0.5 rounded-full text-xs ${previewMood === item.mood ? 'fill-pink text-white' : 'bg-white/55 text-gray-700'}`}>
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500">走到下一幕，TA 会多长出一点样子。</p>
          )}
          <button
            type="button"
            onClick={() => {
              const patch = demoNext(state, info.startDay)
              if (patch === 'letter') openLetter()
              else update(patch)
            }}
            className="text-xs text-indigo-700 underline"
          >
            {info.chapter >= 4 ? '演示：快进到下一段路 →' : info.chapter === 3 ? '演示：打开第三幕的信 →' : '演示：跳到下一幕 →'}
          </button>
          <button type="button" onClick={() => navigate('/story')} className="text-xs text-indigo-700 underline ml-4">
            故事模式：5 分钟走完三幕 →
          </button>
        </div>
      </section>

      {/* 随身物：故事给的，不能买 */}
      <section className="card p-5 space-y-3">
        <h2 className="font-bold text-gray-800">TA 带着的东西</h2>
        <ul className="space-y-2">
          {START_KEEPSAKES.map(item => {
            const shown = state.story.shownKeepsake === item.id
            return (
              <li key={item.id} className="flex items-center gap-3 bg-white/45 rounded-2xl p-3">
                <span className="w-10 h-10 rounded-full bg-white/70 flex items-center justify-center text-indigo-700 shrink-0">
                  <KeepsakeIcon id={item.id} className="w-6 h-6" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800">
                    {item.name}
                    <span className="ml-2 text-xs text-gray-400">序章</span>
                  </p>
                  <p className="text-xs text-gray-500 truncate">{item.note}</p>
                </div>
                <button type="button" onClick={() => update(prev => ({ story: { ...prev.story, shownKeepsake: item.id } }))} disabled={shown} className="text-xs text-indigo-700 underline disabled:text-gray-400 disabled:no-underline shrink-0">
                  {shown ? '带在手边' : '带这件'}
                </button>
              </li>
            )
          })}
        </ul>
        {state.keepsakes.length === 0 ? (
          <p className="text-sm text-gray-500">走着走着，TA 还会想起一些东西。</p>
        ) : (
          <ul className="space-y-2">
            {state.keepsakes.map(item => {
              const shown = state.story.shownKeepsake === item.itemId
              return (
                <li key={item.id} className="flex items-center gap-3 bg-white/45 rounded-2xl p-3">
                  <span className="w-10 h-10 rounded-full bg-white/70 flex items-center justify-center text-indigo-700 shrink-0">
                    <KeepsakeIcon id={item.itemId} className="w-6 h-6" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      {keepsakeOf(item.itemId).name}
                      <span className="ml-2 text-xs text-gray-400">{item.from}</span>
                      {item.isSimulated && <span className="ml-1 chip bg-amber-100/80 text-amber-800">模拟</span>}
                    </p>
                    <p className="text-xs text-gray-500 truncate">
                      {item.day ? `${Number(item.day.slice(5, 7))}/${Number(item.day.slice(8))}` : ''}
                      {item.note ? ` · “${item.note}”` : ''}
                    </p>
                  </div>
                  <button type="button" onClick={() => update(prev => ({ story: { ...prev.story, shownKeepsake: item.itemId } }))} disabled={shown} className="text-xs text-indigo-700 underline disabled:text-gray-400 disabled:no-underline shrink-0">
                    {shown ? '带在手边' : '带这件'}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* 旅途回放：重看走过的章节的开场动画（SPEC 补充 v1.30） */}
      <section className="card p-5 space-y-3">
        <h2 className="font-bold text-gray-800">旅途回放</h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setReplay({ id: 'prologue' })} className="btn-ghost !py-1.5 !px-3 text-sm">
            序章 · 回来
          </button>
          {CHAPTERS.filter(chapter => chapter.n >= 1 && (state.story.seen.includes(chapter.id) || chapter.n <= info.chapter)).map(chapter => (
            <button key={chapter.id} type="button" onClick={() => setReplay({ id: chapter.id as IntroId })} className="btn-ghost !py-1.5 !px-3 text-sm">
              {chapter.title}
            </button>
          ))}
          {state.story.seen.filter(key => key.startsWith('after-')).map(key => (
            <button key={key} type="button" onClick={() => setReplay({ id: 'segment', title: `第 ${key.slice(6)} 段路` })} className="btn-ghost !py-1.5 !px-3 text-sm">
              第 {key.slice(6)} 段路
            </button>
          ))}
        </div>
      </section>

        </>
      )}

      {replay && <ChapterIntro key={replay.id + (replay.title ?? '')} id={replay.id} title={replay.title} data={introData(state, info.light)} onDone={() => setReplay(null)} />}
    </div>
  )
}

export default Me
