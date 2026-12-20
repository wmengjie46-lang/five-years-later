import { FormEvent, ReactNode, useEffect, useRef, useState } from 'react'
import { ImageIcon, MicIcon, SendIcon, SmileIcon } from '../components/Icons'
import { hasCrisisSignal } from '../../../functions/safety.mjs'
import { Action, chatContext, PetAnswer, respond, respondWithAnswer, suggestions, Voice } from '../prototype/chat'
import { ChatCard } from '../prototype/ChatCards'
import { usePrototype } from '../prototype/store'
import type { ChatMessage, PrototypeState } from '../prototype/types'
import { apiUrl } from '../utils/api'
import { shrinkPhoto } from '../utils/avatar'
import { STICKERS, stickerImage } from '../assets/manifest'
import type { Sprite } from './sprite'
import { useSpeechInput } from './useSpeechInput'
import { EMOJI, EMOJI_NAME, autoReact, isLoneEmoji, toggleReaction } from '../prototype/emoji'

const REPLY_DELAY_MS = 700
// 发来的照片压成小图再放进聊天记录：原型的聊天记录存在浏览器里，不上传。
const PHOTO_MAX_SIDE = 640
// AI 回得慢时最多等这么久，超时就用关键词回复
const ASK_TIMEOUT_MS = 20000
const EMOJIS = ['😀', '😂', '🥲', '😅', '😭', '😤', '😴', '🤯', '🥳', '😎', '👍', '👌', '🙏', '💪', '✨', '🔥', '💯', '❤️', '🎉', '📚', '✍️', '⏰', '☕', '🌱']

// 问后端的分身（SPEC 补充 v1.18）。没配对、演示模式、额度用完或网络失败都返回 null，由调用方退回关键词回复。
async function askPet(text: string, state: PrototypeState, chapter?: number): Promise<PetAnswer | null> {
  const userId = localStorage.getItem('userId')
  if (!userId) return null
  try {
    const response = await fetch(apiUrl('/chat'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, text, ...chatContext(state), ...(chapter && { chapter }) }),
      signal: AbortSignal.timeout(ASK_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const result = await response.json()
    return result.crisis ? null : (result.data ?? null)
  } catch {
    return null
  }
}

interface ChatPanelProps {
  voice: Voice
  name: string
  sprite: Sprite | null
  // 小窗可以收起；“对话”整页没有收起按钮
  onClose?: () => void
  onTypingChange?: (typing: boolean) => void
  // panel：角落的小聊天框；page：导航里的“对话”整页（SPEC 补充 v1.23）
  variant?: 'panel' | 'page'
  // 当前章节：交给 AI，照这一章的语气说话（SPEC 补充 v1.25 §8）
  chapter?: number
  // 先等第一幕的标题卡放完再打招呼（有档案时）；桌面版没配对时不用等
  waitForStory?: boolean
  // 标题栏的小头像：按章节画好的形象（StoryAvatar）；不给时用 sprite
  face?: ReactNode
  // 回复要求主界面切到某一项（v1.46：排好时间后右栏切到“本周”）；角落小窗和桌宠不传
  onFocus?: (target: 'week') => void
}

const toolButton = 'w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-gray-600 hover:bg-white/50 hover:text-indigo-700 transition-colors disabled:opacity-40 disabled:hover:bg-transparent'

// 和分身聊天：网页角落的小窗、桌宠和“对话”整页共用。课表、群消息、启动包都在这里完成；可以发照片、表情和语音。
function ChatPanel({ voice, name, sprite, onClose, onTypingChange, variant = 'panel', chapter, waitForStory = true, face, onFocus }: ChatPanelProps) {
  const page = variant === 'page'
  const { state, update } = usePrototype()
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [emojiTab, setEmojiTab] = useState<'emoji' | 'sticker'>('sticker')
  const [notice, setNotice] = useState('')
  // emoji 回应（v1.30）：TA 头像上冒一下的 emoji；正在给哪条 TA 的消息挑 emoji
  const [emote, setEmote] = useState<{ emoji: string; key: number } | null>(null)
  const [reactingTo, setReactingTo] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // 打开时已有的消息不做动画，之后新来的从两侧弹入（SPEC 补充 v1.24）
  const shownAtOpen = useRef(state.chat.length)
  const inputRef = useRef<HTMLInputElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const speechBase = useRef('')
  const speech = useSpeechInput(spoken => setText(`${speechBase.current}${spoken}`))

  // 第一次打开时分身先打招呼。用函数式更新，开发模式下的重复执行也只会加一次。
  // 第一幕的标题卡还没放时先不打招呼：放完由 StoryLoop 说“……能看见了”再接着打招呼。
  useEffect(() => {
    update(prev => (prev.chat.length > 0 || (waitForStory && !prev.story.seen.includes('act1')) ? {} : { chat: respond({ type: 'open' }, prev, voice).messages }))
  }, [update, voice, waitForStory])

  useEffect(() => {
    const list = listRef.current
    if (list) list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
  }, [state.chat.length, typing])

  useEffect(() => {
    onTypingChange?.(typing)
  }, [typing, onTypingChange])

  useEffect(() => {
    if (!emote) return
    const timer = window.setTimeout(() => setEmote(null), 1500)
    return () => window.clearTimeout(timer)
  }, [emote])

  // TA 发来只有一个 emoji 的消息（代替一句描写）：头像上也冒一下
  const lastText = state.chat[state.chat.length - 1]
  useEffect(() => {
    if (lastText?.from === 'pet' && isLoneEmoji(lastText.text) && state.chat.length > shownAtOpen.current) setEmote({ emoji: lastText.text!.trim(), key: Date.now() })
  }, [lastText?.id])

  const react = (messageId: string, emoji: string) => {
    const added = state.reactions[messageId] !== emoji
    update(prev => toggleReaction(prev, messageId, emoji))
    setReactingTo(null)
    if (added) setEmote({ emoji, key: Date.now() })
  }

  useEffect(() => {
    // 手机上不自动弹出键盘，免得挡住刚打开的聊天。
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus({ preventScroll: true })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const dispatch = (action: Action) => {
    if (typing) return
    setEmojiOpen(false)
    const reply = respond(action, state, voice)
    if (reply.messages.length === 0) return
    const firstPet = reply.messages.findIndex(m => m.from === 'pet')
    const mine = firstPet === -1 ? reply.messages : reply.messages.slice(0, firstPet)
    const theirs = firstPet === -1 ? [] : reply.messages.slice(firstPet)
    update(prev => ({ chat: [...prev.chat, ...mine] }))
    if (theirs.length === 0) {
      update(reply.patch)
      if (reply.focus) onFocus?.(reply.focus)
      return
    }
    setTyping(true)
    window.setTimeout(() => {
      update(prev => ({ ...reply.patch, chat: [...prev.chat, ...theirs] }))
      setTyping(false)
      if (reply.focus) onFocus?.(reply.focus)
    }, REPLY_DELAY_MS)
  }

  // 文字消息：先把你的话放上去，等分身想好再回；危机信号不发给 AI，直接给求助渠道。
  const sendText = async (said: string) => {
    if (typing) return
    setEmojiOpen(false)
    if (hasCrisisSignal(said)) return dispatch({ type: 'text', text: said })
    const mine: ChatMessage = { id: `me-${Date.now().toString(36)}`, from: 'me', text: said }
    const before = state
    const tag = autoReact(state, mine.id, said)
    update(prev => ({ ...tag.patch, chat: [...prev.chat, mine] }))
    if (tag.emoji) setEmote({ emoji: tag.emoji, key: Date.now() })
    setTyping(true)
    const answer = await askPet(said, before, chapter)
    const reply = answer ? respondWithAnswer(said, answer, before, voice) : respond({ type: 'text', text: said }, before, voice)
    const theirs = reply.messages[0]?.from === 'me' ? reply.messages.slice(1) : reply.messages
    update(prev => ({ ...reply.patch, chat: [...prev.chat, ...theirs] }))
    setTyping(false)
  }

  const send = (event: FormEvent) => {
    event.preventDefault()
    if (speech.listening) speech.stop()
    const said = text.trim()
    if (!said || typing) return
    setText('')
    sendText(said)
  }

  const sendPhoto = async (file: File | undefined) => {
    setNotice('')
    if (!file) return
    try {
      dispatch({ type: 'image', image: await shrinkPhoto(file, PHOTO_MAX_SIDE) })
    } catch {
      setNotice('这张图片读不出来，换一张 JPG 或 PNG 试试')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const toggleSpeech = () => {
    setNotice('')
    if (speech.listening) return speech.stop()
    speechBase.current = text ? `${text} ` : ''
    speech.start()
  }

  const chips = suggestions(state)
  const hint = notice || speech.error

  return (
    <div
      data-pet-hit
      role={page ? 'region' : 'dialog'}
      aria-label={`和${name}聊天`}
      // 主界面上（v1.35）不要卡片框，对话直接摆在画面中间；角落宠物的聊天框照旧是一张玻璃卡片
      className={`flex flex-col h-full overflow-hidden ${page ? '' : 'chat-glass bg-gradient-to-b from-white/60 to-indigo-50/50 backdrop-blur-2xl backdrop-saturate-150 rounded-[28px] border border-white/60 shadow-float pet-pop'}`}
    >
      <div className={`flex items-center gap-3 px-4 py-3 ${page ? '' : 'border-b border-white/40 bg-white/20'}`}>
        <div className="relative w-10 h-10 shrink-0">
          {face ? (
            <div className="w-10 h-10 flex items-end justify-center overflow-visible">{face}</div>
          ) : sprite && (
            <img src={sprite.src} alt="" className={`w-10 h-10 object-contain ${sprite.cut ? '' : 'rounded-full bg-white/70'}`} />
          )}
          {emote && <span key={emote.key} aria-hidden="true" className="emoji-orb">{emote.emoji}</span>}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-gray-800 text-sm">{name}</p>
          <p className="text-xs text-gray-500 truncate flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${typing ? 'bg-amber-400' : 'bg-mint-500'}`} />
            <span className="truncate">{typing ? '正在输入…' : page ? '有什么想问的都可以直接问我，群消息、截图也行' : '群消息、截图、想做的事都可以直接发我'}</span>
            <span className="shrink-0 text-gray-400">· 回复含 AI 生成</span>
          </p>
        </div>
        {onClose && (
          <button onClick={onClose} aria-label="收起聊天" className="w-8 h-8 rounded-full text-gray-600 hover:bg-white/50 text-lg leading-none">
            ×
          </button>
        )}
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {state.chat.map((message, index) => {
          const fresh = index >= shownAtOpen.current
          const enter = fresh ? (message.from === 'me' ? 'bubble-in-right' : 'bubble-in-left') : ''
          return message.card ? (
            <div key={message.id} className={`flex justify-start pr-4 ${enter}`}>
              <ChatCard message={message} state={state} dispatch={dispatch} busy={typing} />
            </div>
          ) : message.sticker ? (
            <div key={message.id} className={`flex ${message.from === 'me' ? 'justify-end pl-12' : 'justify-start pr-12'} ${enter}`}>
              <img src={stickerImage(message.sticker)} alt="表情包" className="w-24 h-24 object-contain drop-shadow-[0_4px_8px_rgba(72,66,140,0.18)]" />
            </div>
          ) : message.image ? (
            <div key={message.id} className={`flex justify-end pl-12 ${enter}`}>
              <img src={message.image} alt="你发来的图片" className="max-h-56 rounded-2xl rounded-br-md border-2 border-white/70 shadow-soft" />
            </div>
          ) : isLoneEmoji(message.text) ? (
            // 只有一个 emoji：不放气泡，大字（TA 用表情代替一句描写）
            <div key={message.id} className={`flex ${message.from === 'me' ? 'justify-end pl-12' : 'justify-start pr-12'} ${enter}`}>
              <span className="text-4xl leading-none px-1 emoji-font" role="img" aria-label={EMOJI_NAME[message.text!.trim()] ?? message.text}>{message.text}</span>
            </div>
          ) : (
            <div key={message.id} className={`flex ${message.from === 'me' ? 'justify-end pl-8' : 'justify-start pr-8'} ${enter}`}>
              <div className={`group relative max-w-full ${state.reactions[message.id] ? 'mb-2.5' : ''}`}>
                <p
                  className={`px-3.5 py-2 rounded-2xl text-[15px] leading-relaxed whitespace-pre-line ${
                    message.from === 'me'
                      ? 'bg-gradient-to-br from-indigo-500/95 to-blush-700/90 text-white rounded-br-md border border-white/40 shadow-[0_6px_16px_rgba(209,79,134,0.18)]'
                      : 'bg-white/75 backdrop-blur-md text-gray-800 rounded-bl-md border border-white/70 shadow-sm'
                  }`}
                >
                  {message.text}
                </p>
                {state.reactions[message.id] && (
                  <span
                    key={state.reactions[message.id]}
                    role="img"
                    aria-label={`${message.from === 'me' ? 'TA 的回应' : '你的回应'}：${EMOJI_NAME[state.reactions[message.id]] ?? ''}`}
                    className={`emoji-badge absolute -bottom-3 ${message.from === 'me' ? '-left-1' : '-right-1'}`}
                  >
                    {state.reactions[message.id]}
                  </span>
                )}
                {message.from === 'pet' && state.emojiOn && (
                  <>
                    <button
                      type="button"
                      aria-label="给这条消息一个 emoji 回应"
                      aria-expanded={reactingTo === message.id}
                      onClick={() => setReactingTo(current => (current === message.id ? null : message.id))}
                      className={`absolute top-1/2 -translate-y-1/2 -right-9 w-7 h-7 rounded-full bg-white/70 border border-white/80 text-gray-500 hover:text-indigo-700 flex items-center justify-center shadow-sm transition-opacity ${reactingTo === message.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-60'}`}
                    >
                      <SmileIcon className="w-4 h-4" />
                    </button>
                    {reactingTo === message.id && (
                      <div role="toolbar" aria-label="选择一个 emoji 回应" className="absolute left-0 bottom-full mb-1.5 z-10 flex gap-0.5 p-1 rounded-2xl bg-white/95 border border-white shadow-float">
                        {EMOJI.map(([emoji, label]) => (
                          <button
                            key={emoji}
                            type="button"
                            title={label}
                            aria-label={label}
                            aria-pressed={state.reactions[message.id] === emoji}
                            onClick={() => react(message.id, emoji)}
                            className={`w-8 h-8 rounded-xl text-lg emoji-font hover:bg-indigo-50 ${state.reactions[message.id] === emoji ? 'bg-indigo-100' : ''}`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )
        })}
        {typing && (
          <div className="flex justify-start">
            <p className="px-3.5 py-2 rounded-2xl bg-white/55 backdrop-blur-md border border-white/70 text-gray-500 shadow-sm">···</p>
          </div>
        )}
      </div>

      <div className="relative border-t border-white/40 bg-white/20 px-3 pt-2.5 pb-3 space-y-2">
        {chips.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {chips.map(chip => (
              <button
                key={chip.label}
                onClick={() => chip.action && dispatch(chip.action)}
                disabled={!chip.action || typing}
                className="shrink-0 px-3 py-1.5 fill-glass text-indigo-700 rounded-full text-sm hover:bg-white/70 disabled:text-gray-400"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {emojiOpen && (
          <div className="absolute bottom-full left-3 right-3 mb-2 card-solid p-2 z-10 space-y-2">
            <div className="flex gap-1" role="tablist" aria-label="表情">
              {(['sticker', 'emoji'] as const).map(tab => (
                <button key={tab} type="button" role="tab" aria-selected={emojiTab === tab} onClick={() => setEmojiTab(tab)} className={`px-3 py-0.5 rounded-full text-xs ${emojiTab === tab ? 'fill-pink text-white' : 'bg-white/70 text-gray-600'}`}>
                  {tab === 'sticker' ? 'TA 的表情包' : '表情'}
                </button>
              ))}
            </div>
            {emojiTab === 'sticker' ? (
              <div className="grid grid-cols-5 gap-1.5" role="listbox" aria-label="TA 的表情包">
                {STICKERS.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => {
                      setEmojiOpen(false)
                      dispatch({ type: 'sticker', id: item.id })
                    }}
                    className="rounded-xl p-1 hover:bg-indigo-50 flex flex-col items-center"
                  >
                    <img src={stickerImage(item.id)} alt={item.label} className="w-12 h-12 object-contain" />
                    <span className="text-[10px] text-gray-500">{item.label}</span>
                  </button>
                ))}
              </div>
            ) : (
            <div className="grid grid-cols-8 gap-1" role="listbox" aria-label="表情">
            {EMOJIS.map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  setText(prev => prev + emoji)
                  setEmojiOpen(false)
                  inputRef.current?.focus()
                }}
                className="w-8 h-8 rounded-lg text-lg hover:bg-indigo-50"
              >
                {emoji}
              </button>
            ))}
            </div>
            )}
          </div>
        )}

        {hint && (
          <p role="status" className="text-xs text-amber-900 bg-amber-50/80 backdrop-blur rounded-xl px-3 py-1.5 flex justify-between gap-2">
            {hint}
            <button
              type="button"
              onClick={() => {
                setNotice('')
                speech.clearError()
              }}
              className="shrink-0 underline"
            >
              知道了
            </button>
          </p>
        )}

        <form onSubmit={send} className="flex items-center gap-1.5 bg-white/50 backdrop-blur-md rounded-2xl border border-white/70 shadow-sm pl-1.5 pr-1.5 py-1.5">
          <button type="button" onClick={() => fileRef.current?.click()} disabled={typing} className={toolButton} aria-label="发一张图片（课表、群消息截图）" title="发图片">
            <ImageIcon />
          </button>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} onChange={event => sendPhoto(event.target.files?.[0])} />
          <button type="button" onClick={() => setEmojiOpen(open => !open)} className={toolButton} aria-label="表情" aria-expanded={emojiOpen} title="表情">
            <SmileIcon />
          </button>
          <input
            ref={inputRef}
            value={text}
            onChange={event => setText(event.target.value)}
            onFocus={() => setEmojiOpen(false)}
            maxLength={2000}
            placeholder={speech.listening ? '在听，说完点麦克风结束…' : '说点什么，或者把群消息粘贴过来'}
            aria-label={`发给${name}的消息`}
            className="flex-1 min-w-0 px-2 py-1.5 bg-transparent focus:outline-none text-[15px] placeholder:text-gray-500"
          />
          <button
            type="button"
            onClick={toggleSpeech}
            disabled={!speech.supported}
            className={`${toolButton} ${speech.listening ? '!bg-blush-100 !text-blush-700 animate-pulse' : ''}`}
            aria-label={speech.listening ? '结束语音输入' : '语音输入'}
            aria-pressed={speech.listening}
            title={speech.supported ? '语音输入' : '这个浏览器不支持语音输入'}
          >
            <MicIcon />
          </button>
          <button type="submit" disabled={!text.trim() || typing} className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center bg-gradient-to-br from-indigo-500 to-blush-500 text-white disabled:opacity-40" aria-label="发送">
            <SendIcon className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}

export default ChatPanel
