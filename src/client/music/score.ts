// 背景音乐的谱子（SPEC 补充 v1.54）：纯函数，Node 能直接测；怎么发声在 player.ts。
// F 大调，四个和弦一轮：Fmaj7 → Am7 → Dm7 → B♭maj7，每个和弦 8 拍，64 拍 / 分钟，一轮约 30 秒。
// 三层：铺底和弦（pad）、低音（bass）、音乐盒（bell，只用五声音阶，怎么排都不刺耳）。
// 音乐盒每一轮按轮数换一种排法（固定种子），听着不像在循环，同一轮每次都一样。

export const BPM = 64
export const BEAT = 60 / BPM
export const BEATS_PER_CHORD = 8

interface Chord {
  name: string
  bass: number
  pad: number[]
  tones: number[]
}

// MIDI 音高：60 = 中央 C
export const CHORDS: Chord[] = [
  { name: 'Fmaj7', bass: 41, pad: [57, 60, 64, 65], tones: [77, 81, 84] },
  { name: 'Am7', bass: 45, pad: [55, 60, 64, 69], tones: [76, 79, 81, 84] },
  { name: 'Dm7', bass: 38, pad: [57, 60, 62, 65], tones: [74, 77, 81, 86] },
  { name: 'B♭maj7', bass: 34, pad: [58, 62, 65, 69], tones: [74, 77, 81] },
]

export const LOOP_BEATS = CHORDS.length * BEATS_PER_CHORD
export const LOOP_SECONDS = LOOP_BEATS * BEAT

// 音乐盒能用的音：F 大调五声音阶 C5 到 D6，外加 Am7 里的 E5（76）
export const BELL_SCALE = [72, 74, 76, 77, 79, 81, 84, 86]

export type MusicEvent =
  | { kind: 'pad'; beat: number; beats: number; notes: number[] }
  | { kind: 'bass'; beat: number; beats: number; note: number }
  | { kind: 'bell'; beat: number; note: number; velocity: number }

export const frequency = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// 小的可复现随机数（mulberry32）
function seeded(seed: number) {
  let value = seed >>> 0
  return () => {
    value = (value + 0x6d2b79f5) >>> 0
    let t = value
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const nearest = (target: number, options: number[]) => options.reduce((best, note) => (Math.abs(note - target) < Math.abs(best - target) ? note : best), options[0])

// 第 loop 轮的全部音符，beat 从这一轮开头算
export function loopEvents(loop: number): MusicEvent[] {
  const random = seeded(loop * 7919 + 17)
  const events: MusicEvent[] = []
  let last = 81
  CHORDS.forEach((chord, index) => {
    const start = index * BEATS_PER_CHORD
    events.push({ kind: 'pad', beat: start, beats: BEATS_PER_CHORD, notes: chord.pad })
    events.push({ kind: 'bass', beat: start, beats: BEATS_PER_CHORD, note: chord.bass })
    // 半拍一格；和弦第一拍一定有一声，落在和弦音上
    for (let step = 0; step < BEATS_PER_CHORD * 2; step++) {
      const beat = start + step / 2
      const downbeat = step === 0
      // 一轮最后两拍留白，换轮时喘口气
      if (beat >= LOOP_BEATS - 2) break
      const chance = downbeat ? 1 : step % 2 === 0 ? 0.34 : 0.1
      if (random() >= chance) continue
      let note: number
      if (downbeat || random() < 0.55) {
        note = nearest(last + Math.round((random() - 0.5) * 6), chord.tones)
      } else {
        const position = BELL_SCALE.indexOf(nearest(last, BELL_SCALE))
        const move = [-2, -1, -1, 1, 1, 2][Math.floor(random() * 6)]
        note = BELL_SCALE[Math.min(BELL_SCALE.length - 1, Math.max(0, position + move))]
      }
      last = note
      events.push({ kind: 'bell', beat, note, velocity: downbeat ? 0.85 : 0.45 + random() * 0.3 })
    }
  })
  return events
}
