import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { INTROS, TITLE_CARDS, fillText, introDuration } from '../../src/client/story/intros.ts'
import { introData } from '../../src/client/story/story.ts'
import { INITIAL_STATE } from '../../src/client/prototype/types.ts'

// 开场动画（SPEC 补充 v1.30）
test('fillText：取得到用数据，取不到用备用文字，备用文字里还能再套一层', () => {
  assert.equal(fillText('{firstOther|那一天}', { firstOther: '去滑雪了' }), '去滑雪了')
  assert.equal(fillText('{firstOther|那一天}', {}), '那一天')
  assert.equal(fillText('{firstOther|那一天}', { firstOther: '  ' }), '那一天')
  assert.equal(fillText('{firstOther|{firstChosenDay|你自己选}的那一天}', { firstChosenDay: '11月12日' }), '11月12日的那一天')
  assert.equal(fillText('{firstOther|{firstChosenDay|你自己选}的那一天}', {}), '你自己选的那一天')
  assert.equal(fillText('没有花括号', {}), '没有花括号')
  assert.equal(fillText('{lastNote}', {}), '')
})

test('每一段都有分镜，场景图都在，时长按剧本', () => {
  for (const [id, shots] of Object.entries(INTROS)) {
    assert.ok(shots.length > 0, `${id} 没有分镜`)
    assert.ok(TITLE_CARDS[id], `${id} 没有标题`)
    for (const shot of shots) {
      if (shot.scene !== 'black') assert.ok(existsSync(`public/scenes/${shot.scene}.jpg`), `缺场景图 ${shot.scene}`)
      assert.ok(shot.durationMs === null || shot.durationMs >= 1500, `${id} 有一镜太短`)
      // 停住的一镜必须有按钮，不然走不出去
      if (shot.durationMs === null) assert.ok(shot.button, `${id} 停住的一镜没有按钮`)
    }
  }
  assert.ok(introDuration('prologue') <= 16000, '序章超过 16 秒')
  assert.ok(introDuration('act1') <= 9000, '第一幕开场超过 9 秒')
  for (const id of ['act1', 'act2', 'after', 'segment', 'newTrip']) assert.ok(introDuration(id) <= 15000, `${id} 超过 15 秒`)
  // 第三幕多了 TA 说破的三句（v1.30），放宽到 30 秒
  assert.ok(introDuration('act3') <= 30000, 'act3 超过 30 秒')
  assert.equal(INTROS.prologue.at(-1).button, '去见 TA')
})

test('第二幕亮起来的是你自己写的那句话；只有模拟的日子时才用模拟的', () => {
  const dayLog = {
    '2026-11-03': { day: '2026-11-03', status: 'chosen_other', note: '模拟：去散步', isSimulated: true },
    '2026-11-05': { day: '2026-11-05', status: 'chosen_plan', note: '背完了单词' },
    '2026-11-07': { day: '2026-11-07', status: 'chosen_other', note: '去滑雪了', feeling: 'great' },
  }
  const data = introData({ ...INITIAL_STATE, dayLog }, '#ffaa00', '2026-11-19')
  assert.equal(data.firstOther, '去滑雪了')
  assert.equal(data.firstChosenDay, '11月5日')
  assert.equal(data.keepsakeId, 'goggles')
  assert.deepEqual(data.chosenLines, ['11/5  背完了单词', '11/7  去滑雪了'])
  assert.equal(fillText(INTROS.act2[1].text, data), '去滑雪了')

  const onlySimulated = introData({ ...INITIAL_STATE, dayLog: { '2026-11-03': dayLog['2026-11-03'] } }, undefined, '2026-11-19')
  assert.equal(onlySimulated.firstOther, '模拟：去散步')

  const empty = introData(INITIAL_STATE, undefined, '2026-11-19')
  assert.equal(fillText(INTROS.act2[1].text, empty), '你自己选的那一天')
  assert.deepEqual(empty.chosenLines, [])
})
