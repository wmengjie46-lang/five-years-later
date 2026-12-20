// 背景音乐怎么发声（SPEC 补充 v1.54）：浏览器里用 Web Audio 现场合成，不放音频文件，没有版权问题。
// 谱子在 score.ts。只在用户点过页面以后才能出声（浏览器的规矩），所以 start() 要在点击里调用。
import { BEAT, LOOP_SECONDS, frequency, loopEvents } from './score.ts'
import type { MusicEvent } from './score.ts'

export const VOLUME = 0.55
const FADE_IN = 3
const FADE_OUT = 1.2
// 每 0.25 秒看一次，把接下来 1.5 秒里的音排好
const TICK_MS = 250
const AHEAD = 1.5

type Ctx = AudioContext

function reverbImpulse(ctx: BaseAudioContext, seconds = 3.2) {
  const length = Math.floor(ctx.sampleRate * seconds)
  const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3
  }
  return impulse
}

// 一条输出线：干声 + 混响，最后过一道柔和的低通
export interface Bus {
  input: GainNode
  send: GainNode
}

export function makeBus(ctx: BaseAudioContext, destination: AudioNode): Bus {
  const input = ctx.createGain()
  const send = ctx.createGain()
  const reverb = ctx.createConvolver()
  reverb.buffer = reverbImpulse(ctx)
  const wet = ctx.createGain()
  wet.gain.value = 0.5
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = 5200
  input.connect(tone)
  send.connect(reverb)
  reverb.connect(wet)
  wet.connect(tone)
  tone.connect(destination)
  return { input, send }
}

function voice(ctx: BaseAudioContext, bus: Bus, sendLevel: number) {
  const gain = ctx.createGain()
  gain.gain.value = 0
  const send = ctx.createGain()
  send.gain.value = sendLevel
  gain.connect(bus.input)
  gain.connect(send)
  send.connect(bus.send)
  return gain
}

// 把一个音排到 time（秒，音频时钟）
export function playEvent(ctx: BaseAudioContext, bus: Bus, event: MusicEvent, time: number) {
  if (event.kind === 'pad') {
    const length = event.beats * BEAT
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1100
    const gain = voice(ctx, bus, 0.6)
    filter.connect(gain)
    const level = 0.03
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(level, time + 2.2)
    gain.gain.setValueAtTime(level, time + length - 0.4)
    gain.gain.linearRampToValueAtTime(0, time + length + 2.6)
    for (const note of event.notes) {
      for (const [type, detune, amount] of [['sine', 0, 1], ['triangle', 6, 0.35]] as const) {
        const osc = ctx.createOscillator()
        osc.type = type
        osc.frequency.value = frequency(note)
        osc.detune.value = detune
        const mix = ctx.createGain()
        mix.gain.value = amount
        osc.connect(mix)
        mix.connect(filter)
        osc.start(time)
        osc.stop(time + length + 2.8)
      }
    }
    return
  }
  if (event.kind === 'bass') {
    const length = event.beats * BEAT
    const gain = voice(ctx, bus, 0.2)
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = frequency(event.note + 12)
    osc.connect(gain)
    gain.gain.setValueAtTime(0, time)
    gain.gain.linearRampToValueAtTime(0.07, time + 0.9)
    gain.gain.linearRampToValueAtTime(0.045, time + length * 0.6)
    gain.gain.linearRampToValueAtTime(0, time + length + 1.5)
    osc.start(time)
    osc.stop(time + length + 1.6)
    return
  }
  // 音乐盒：很快响起、慢慢消失，再加一点高八度的泛音
  const gain = voice(ctx, bus, 0.75)
  const peak = 0.15 * event.velocity
  for (const [ratio, amount, decay] of [[1, 1, 2.4], [2, 0.22, 0.9], [3, 0.06, 0.5]] as const) {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = frequency(event.note) * ratio
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, time)
    env.gain.exponentialRampToValueAtTime(peak * amount, time + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, time + decay)
    osc.connect(env)
    env.connect(gain)
    osc.start(time)
    osc.stop(time + decay + 0.05)
  }
  gain.gain.setValueAtTime(1, time)
}

class SoftMusic {
  private ctx: Ctx | null = null
  private master: GainNode | null = null
  private bus: Bus | null = null
  private timer: ReturnType<typeof setInterval> | null = null
  private loop = 0
  private loopStart = 0
  private queue: { time: number; event: MusicEvent }[] = []
  private hiddenPause = false
  playing = false

  constructor() {
    if (typeof document !== 'undefined') {
      // 切到别的标签页就停，回来接着放
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx || !this.playing) return
        if (document.hidden) {
          this.hiddenPause = true
          void this.ctx.suspend()
        } else if (this.hiddenPause) {
          this.hiddenPause = false
          void this.ctx.resume()
        }
      })
    }
  }

  private ensure() {
    if (this.ctx) return this.ctx
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Context) return null
    this.ctx = new Context()
    this.master = this.ctx.createGain()
    this.master.gain.value = 0
    this.master.connect(this.ctx.destination)
    return this.ctx
  }

  start() {
    if (this.playing) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    this.playing = true
    void ctx.resume()
    // 每次开始换一条新线：停的时候排好的音跟着旧线一起断掉
    this.bus = makeBus(ctx, this.master)
    const now = ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(this.master.gain.value, now)
    this.master.gain.linearRampToValueAtTime(VOLUME, now + FADE_IN)
    this.loop = 0
    this.loopStart = now + 0.1
    this.queue = this.eventsOf(this.loop, this.loopStart)
    this.tick()
    this.timer = setInterval(() => this.tick(), TICK_MS)
  }

  stop() {
    if (!this.playing) return
    this.playing = false
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    const ctx = this.ctx
    const bus = this.bus
    this.bus = null
    this.queue = []
    if (!ctx || !this.master) return
    const now = ctx.currentTime
    this.master.gain.cancelScheduledValues(now)
    this.master.gain.setValueAtTime(this.master.gain.value, now)
    this.master.gain.linearRampToValueAtTime(0, now + FADE_OUT)
    setTimeout(() => {
      bus?.input.disconnect()
      bus?.send.disconnect()
      if (!this.playing) void ctx.suspend()
    }, FADE_OUT * 1000 + 100)
  }

  private eventsOf(loop: number, start: number) {
    return loopEvents(loop).map(event => ({ time: start + event.beat * BEAT, event }))
  }

  private tick() {
    const ctx = this.ctx
    if (!ctx || !this.bus || !this.playing) return
    const horizon = ctx.currentTime + AHEAD
    while (this.loopStart + LOOP_SECONDS < horizon) {
      this.loop += 1
      this.loopStart += LOOP_SECONDS
      this.queue.push(...this.eventsOf(this.loop, this.loopStart))
    }
    while (this.queue.length && this.queue[0].time < horizon) {
      const { time, event } = this.queue.shift()!
      // 页面卡住太久错过的音就不补了
      if (time < ctx.currentTime - 0.05) continue
      playEvent(ctx, this.bus, event, time)
    }
  }
}

export const music = new SoftMusic()
