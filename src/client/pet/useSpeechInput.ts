import { useCallback, useEffect, useRef, useState } from 'react'

// 语音输入：用浏览器自带的语音识别（Web Speech API），边说边把文字填进输入框。
// 注意：Chrome 的识别要连谷歌的服务器，国内网络可能用不了；Safari 走苹果的服务；Electron 桌面版不支持。
// 正式版可以改成录音后交给后端的语音识别（比如火山引擎），这里先做原型。

// 浏览器的类型定义里没有这个接口，只声明用到的部分。
interface Recognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

const ERRORS: Record<string, string> = {
  'not-allowed': '没有麦克风权限，可以在浏览器地址栏旁边打开',
  'service-not-allowed': '没有麦克风权限，可以在浏览器地址栏旁边打开',
  'no-speech': '没听到声音，再说一次试试',
  network: '语音服务连不上（这个浏览器的语音识别要连国外服务器），先打字吧',
  'audio-capture': '没找到麦克风',
}

export function useSpeechInput(onText: (text: string) => void) {
  const Ctor = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition })
  const RecognitionCtor = Ctor.SpeechRecognition ?? Ctor.webkitSpeechRecognition
  const supported = Boolean(RecognitionCtor)
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const recognition = useRef<Recognition | null>(null)
  const latest = useRef(onText)
  latest.current = onText

  const start = useCallback(() => {
    if (!RecognitionCtor) return
    setError('')
    const rec = new RecognitionCtor()
    rec.lang = 'zh-CN'
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = event => {
      let text = ''
      for (let i = 0; i < event.results.length; i++) text += event.results[i][0].transcript
      latest.current(text)
    }
    rec.onerror = event => {
      if (event.error !== 'aborted') setError(ERRORS[event.error] ?? '语音输入出了点问题，先打字吧')
      setListening(false)
    }
    rec.onend = () => setListening(false)
    try {
      rec.start()
      recognition.current = rec
      setListening(true)
    } catch {
      setError('语音输入没能开始，再点一次试试')
    }
  }, [RecognitionCtor])

  const stop = useCallback(() => recognition.current?.stop(), [])

  useEffect(() => () => recognition.current?.abort(), [])

  return { supported, listening, error, start, stop, clearError: () => setError('') }
}
