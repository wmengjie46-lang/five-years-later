// 背景音乐的谱子（SPEC 补充 v1.54）
import test from 'node:test'
import assert from 'node:assert/strict'
import { BELL_SCALE, CHORDS, LOOP_BEATS, LOOP_SECONDS, frequency, loopEvents } from '../../src/client/music/score.ts'

test('一轮约 30 秒，四个和弦各有铺底和低音', () => {
  assert.ok(LOOP_SECONDS > 25 && LOOP_SECONDS < 35)
  const events = loopEvents(0)
  assert.equal(events.filter(e => e.kind === 'pad').length, CHORDS.length)
  assert.equal(events.filter(e => e.kind === 'bass').length, CHORDS.length)
})

test('音乐盒只用五声音阶，都在一轮里面，最后两拍留白', () => {
  for (let loop = 0; loop < 20; loop++) {
    for (const event of loopEvents(loop)) {
      assert.ok(event.beat >= 0 && event.beat < LOOP_BEATS)
      if (event.kind !== 'bell') continue
      assert.ok(BELL_SCALE.includes(event.note), `第 ${loop} 轮有 ${event.note}`)
      assert.ok(event.beat < LOOP_BEATS - 2)
      assert.ok(event.velocity > 0 && event.velocity <= 1)
    }
  }
})

test('每个和弦第一拍都有一声音乐盒，落在和弦音上', () => {
  const bells = loopEvents(3).filter(e => e.kind === 'bell')
  CHORDS.forEach((chord, index) => {
    const first = bells.find(e => e.beat === index * 8)
    assert.ok(first, `第 ${index + 1} 个和弦`)
    assert.ok(chord.tones.includes(first.note))
  })
})

test('按时间排好；同一轮每次一样，换一轮排法不同', () => {
  const events = loopEvents(5)
  for (let i = 1; i < events.length; i++) assert.ok(events[i].beat >= events[i - 1].beat)
  assert.deepEqual(loopEvents(5), events)
  const bells = loop => loopEvents(loop).filter(e => e.kind === 'bell').map(e => `${e.beat}:${e.note}`).join(',')
  assert.notEqual(bells(0), bells(1))
})

test('音高换算：A4 = 440Hz', () => {
  assert.equal(frequency(69), 440)
  assert.ok(Math.abs(frequency(60) - 261.63) < 0.01)
})
