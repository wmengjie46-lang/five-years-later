import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ALL_DIRECTIONS, CAST, DAYS_PER_MEETING, meetingInput, metCharacters } from '../../../functions/world.mjs'
import { characterImage } from '../assets/manifest'
import PrototypeLayout from '../prototype/Layout'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import { useImageExists } from '../story/useImage'
import { apiUrl } from '../utils/api'
import { Character, SELFIES, characterOf } from '../world/characters'

// 世界（SPEC 补充 v1.25 §6）：圈子 | 角色集。角色都是虚构的；不做单聊、礼物、发帖。

// 头像：public/characters/{id}.png，没有时是剪影
function CharacterAvatar({ id, size = 48, met = true }: { id: string; size?: number; met?: boolean }) {
  const src = characterImage(id)
  const exists = useImageExists(met ? src : null)
  const box = { width: size, height: size }
  if (met && exists && src) return <img src={src} alt="" style={box} className="rounded-full object-cover bg-white/60 shrink-0" />
  return (
    <span style={box} className={`rounded-full shrink-0 flex items-end justify-center overflow-hidden ${met ? 'bg-indigo-100' : 'bg-gray-200/80'}`} aria-hidden="true">
      <svg viewBox="0 0 40 40" className="w-full h-full">
        <circle cx="20" cy="16" r="7" fill={met ? '#b9a4e8' : '#a6a8b8'} />
        <path d="M6 40c1.5-9 7-13 14-13s12.5 4 14 13z" fill={met ? '#b9a4e8' : '#a6a8b8'} />
      </svg>
    </span>
  )
}

interface SocialStats {
  hasPortrait: boolean
  keywords?: string[]
  byKeyword?: { word: string; count: number | null }[]
  similar?: number | null
  paths?: { title: string; count: number }[]
}
const SAMPLE_COUNTS = [128, 96, 74]
const SAMPLE_PATHS = [
  { title: 'UX 或交互设计师', count: 23 },
  { title: '用户研究员', count: 17 },
  { title: '教育产品或课程设计师', count: 11 },
]

// 交流：v1.23 的匿名统计（人数 < 5 不显示，服务端算好再返回）
function Exchange({ userId, ready }: { userId: string | null; ready: boolean }) {
  const navigate = useNavigate()
  const [stats, setStats] = useState<SocialStats | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!ready || !userId) return
    let active = true
    fetch(apiUrl(`/social/${userId}`))
      .then(response => (response.ok ? response.json() : Promise.reject(new Error('social_failed'))))
      .then(result => active && setStats(result.data))
      .catch(() => active && setFailed(true))
    return () => {
      active = false
    }
  }, [ready, userId])

  if (failed) return <p className="text-sm text-gray-600">统计没有取回来，稍后再看看。</p>
  if (!stats) return <p className="text-sm text-gray-500" role="status">正在数一数…</p>
  if (!stats.hasPortrait) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-gray-700">你还没有“想过的生活”的画像，补上之后才能找到和你想法相近的人。</p>
        <button type="button" onClick={() => navigate('/direction?life=1')} className="btn-ghost !py-2 text-sm">补一下想过的生活</button>
      </div>
    )
  }
  const enough = stats.similar !== null && (stats.paths?.length ?? 0) > 0
  const paths = enough ? stats.paths! : SAMPLE_PATHS
  const max = Math.max(...paths.map(item => item.count))
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-700">和你想过的日子相近的人，选了哪些路：</p>
      {!enough && (
        <p className="text-sm text-amber-800 bg-amber-50/80 rounded-2xl px-3 py-2">
          现在人还少（不到 5 人的数字不显示）。下面是<strong>示例</strong>，等人多了会换成真实统计。
        </p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {(stats.keywords ?? []).map((word, index) => (
          <div key={word} className="bg-white/50 rounded-2xl p-3 text-center">
            <p className="text-xl font-bold text-gray-800">{(enough ? stats.byKeyword?.[index]?.count : SAMPLE_COUNTS[index]) ?? '—'}</p>
            <p className="text-[11px] text-gray-500 leading-tight">人也想要“{word}”</p>
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {paths.map(item => (
          <div key={item.title} className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-gray-700">{item.title}</span>
              <span className="text-gray-500">{item.count} 人</span>
            </div>
            <div className="h-2 rounded-full bg-indigo-50 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-blush-500" style={{ width: `${(item.count / max) * 100}%` }} />
            </div>
          </div>
        ))}
        <p className="text-[11px] text-gray-500">只统计人数，不显示任何人的回答、阶段和专业。同样的日子，可以走不同的路。</p>
      </div>
    </div>
  )
}

type CircleTab = 'moments' | 'selfies' | 'exchange' | 'about'

function Circle({ character, userId, ready }: { character: Character; userId: string | null; ready: boolean }) {
  const { state, update } = usePrototype()
  const selfies = SELFIES[character.id] ?? []
  const tabs: { key: CircleTab; label: string }[] = [
    { key: 'moments', label: '朋友圈' },
    ...(selfies.length > 0 ? [{ key: 'selfies' as const, label: '自拍' }] : []),
    { key: 'exchange', label: '交流' },
    { key: 'about', label: '关于' },
  ]
  const [tab, setTab] = useState<CircleTab>('moments')
  const like = (id: string) => update(prev => ({ likes: prev.likes.includes(id) ? prev.likes.filter(item => item !== id) : [...prev.likes, id] }))

  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-center gap-4">
        <CharacterAvatar id={character.id} size={64} />
        <div className="min-w-0">
          <p className="font-bold text-gray-800 text-lg">{character.name} <span className="text-sm font-normal text-gray-500">{character.age} 岁</span></p>
          <p className="text-sm text-gray-600">{character.identity}</p>
          <p className="text-xs text-gray-500 flex items-center gap-1.5 mt-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-mint-500" />正在：{character.status.replace(/^正在/, '')}
          </p>
        </div>
      </div>

      <div className="flex gap-1.5" role="tablist" aria-label={`${character.name}的圈子`}>
        {tabs.map(item => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)} className={`px-3 py-1 rounded-full text-sm ${tab === item.key ? 'fill-pink text-white' : 'bg-white/55 text-gray-700'}`}>
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'moments' && (
        <ul className="space-y-3">
          {character.posts.map(post => {
            const liked = state.likes.includes(post.id)
            return (
              <li key={post.id} className="bg-white/50 rounded-2xl p-4 space-y-2">
                <p className="text-xs text-gray-400">{post.when}</p>
                <p className="text-gray-800 leading-relaxed">{post.text}</p>
                <button type="button" onClick={() => like(post.id)} aria-pressed={liked} className={`text-xs ${liked ? 'text-blush-700' : 'text-gray-500'}`}>
                  {liked ? '♥' : '♡'} {post.likes + (liked ? 1 : 0)}
                </button>
                {post.comments.length > 0 && (
                  <div className="bg-white/55 rounded-xl px-3 py-2 space-y-1">
                    {post.comments.map((comment, index) => (
                      <p key={index} className="text-sm text-gray-700">
                        <span className="text-indigo-700">{characterOf(comment.from)?.name ?? '有人'}：</span>
                        {comment.text}
                      </p>
                    ))}
                  </div>
                )}
              </li>
            )
          })}
          <p className="text-[11px] text-gray-500 text-center">可以点赞，不能评论（以后再说）。</p>
        </ul>
      )}

      {tab === 'selfies' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {selfies.map(src => <img key={src} src={src} alt={`${character.name}的自拍`} className="rounded-2xl w-full aspect-[3/4] object-cover" />)}
        </div>
      )}

      {tab === 'exchange' && <Exchange userId={userId} ready={ready} />}

      {tab === 'about' && (
        <dl className="space-y-3 text-sm">
          {[
            ['这条路上的一天', character.about.day],
            ['要付出什么', character.about.cost],
            ['当年在纠结什么', character.about.dilemma],
            ['想对你说', character.about.advice],
          ].map(([label, text]) => (
            <div key={label} className="bg-white/45 rounded-2xl p-3">
              <dt className="font-medium text-gray-800">{label}</dt>
              <dd className="text-gray-700 mt-1 leading-relaxed">{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  )
}

function World() {
  const navigate = useNavigate()
  const { userId, profile, status } = useProfile()
  const { state } = usePrototype()
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'cast' ? 'cast' : 'circles'
  const met = useMemo(() => metCharacters(meetingInput(profile?.user.pathIds ?? [], state.dayLog, state.wants)), [profile, state.dayLog, state.wants])
  const who = params.get('who')
  const selected = characterOf(who && met.includes(who) ? who : met[0] ?? CAST[0])

  if (status === 'missing') {
    return (
      <PrototypeLayout banner={false}>
        <div className="card p-6 text-center space-y-3">
          <p className="text-gray-700">先建档，才会在路上遇见别人。</p>
          <button type="button" onClick={() => navigate('/onboarding')} className="btn-primary">开始建档</button>
        </div>
      </PrototypeLayout>
    )
  }

  const setTab = (next: 'circles' | 'cast') => setParams(next === 'cast' ? { tab: 'cast' } : { tab: 'circles' }, { replace: true })
  const castOrder = [...ALL_DIRECTIONS].sort((a, b) => Number(met.includes(b.id)) - Number(met.includes(a.id)) || met.indexOf(a.id) - met.indexOf(b.id))

  return (
    <PrototypeLayout wide>
      <div className="max-w-5xl mx-auto w-full space-y-4 pb-10">
        <div>
          <p className="eyebrow">世界</p>
          <h1 className="text-2xl font-bold text-gray-800 mt-1">路上遇见的人</h1>
          <p className="text-sm text-gray-600 mt-1">迷茫的时候，看看别人是怎么过的。</p>
        </div>

        <div className="flex gap-2" role="tablist" aria-label="世界">
          {(['circles', 'cast'] as const).map(item => (
            <button key={item} type="button" role="tab" aria-selected={tab === item} onClick={() => setTab(item)} className={`px-4 py-1.5 rounded-full text-sm ${tab === item ? 'fill-pink text-white' : 'bg-white/55 text-gray-700'}`}>
              {item === 'circles' ? '圈子' : '角色集'}
            </button>
          ))}
        </div>

        {tab === 'circles' ? (
          <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] items-start">
            <ul className="card p-2 flex lg:flex-col gap-1 overflow-x-auto" aria-label="认识的人">
              {met.map(id => {
                const character = characterOf(id)!
                const active = selected?.id === id
                return (
                  <li key={id} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => setParams({ tab: 'circles', who: id }, { replace: true })}
                      aria-current={active ? 'true' : undefined}
                      className={`w-full flex items-center gap-3 rounded-2xl px-3 py-2 text-left ${active ? 'bg-white/75 shadow-soft' : 'hover:bg-white/45'}`}
                    >
                      <CharacterAvatar id={id} size={40} />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium text-gray-800 whitespace-nowrap">{character.name} 的圈子</span>
                        <span className="hidden lg:block text-xs text-gray-500 truncate">{character.identity}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {selected && <Circle key={selected.id} character={selected} userId={userId} ready={status === 'ready'} />}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              认识了 {met.length} 位。每攒 {DAYS_PER_MEETING} 个你选的日子，会在路上再遇见一位。
            </p>
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {castOrder.map(direction => {
                const known = met.includes(direction.id)
                const character = known ? characterOf(direction.id) : null
                return (
                  <li key={direction.id}>
                    <button
                      type="button"
                      disabled={!character}
                      onClick={() => character && setParams({ tab: 'circles', who: character.id }, { replace: true })}
                      className="card w-full p-4 flex flex-col items-center text-center gap-2 disabled:cursor-default enabled:lift"
                    >
                      <CharacterAvatar id={direction.id} size={56} met={known} />
                      {character ? (
                        <>
                          <span className="text-sm font-medium text-gray-800">{character.name}</span>
                          <span className="text-[11px] text-gray-500 leading-tight">{character.identity}</span>
                        </>
                      ) : (
                        <span className="text-sm text-gray-400">还没遇见</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>

      {/* 页面底部固定一行（v1.25 §6） */}
      <p className="fixed z-20 left-1/2 -translate-x-1/2 bottom-20 lg:bottom-4 glass rounded-full px-4 py-1.5 text-xs text-gray-600 whitespace-nowrap">
        角色均为虚构，内容含 AI 生成
      </p>
    </PrototypeLayout>
  )
}

export default World
