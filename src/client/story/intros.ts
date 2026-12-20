// 开场动画的分镜（SPEC 补充 v1.25 §1.0～§1.5、v1.30；剧本在 doc/STORY.md）。
// 改文字、换时长只改这里，不用改 ChapterIntro。
export type IntroId = 'prologue' | 'act1' | 'act2' | 'act3' | 'after' | 'segment' | 'newTrip'

// 背景：黑场或一张场景图（public/scenes/）。图不在时退回渐变色，不出破图。
export type IntroScene = 'black' | 'desk' | 'sakura' | 'bridge'

// 画面里的 TA：
// orb 一团光；orb-dim 光暗下去；orb-pass 光从画面一侧飘到路口；orb-bright 光亮起来；
// shape 模糊的雏形（第二幕）；reveal 雏形慢慢变清楚、露出脸（第三幕）；clear 看得清的样子；walk 往前走。
export type IntroFigure = 'orb' | 'orb-dim' | 'orb-pass' | 'orb-bright' | 'shape' | 'reveal' | 'clear' | 'walk'

// 小票：print 逐行打印；stow 收起来；fade 清单变淡、只剩你写过的那句话；split 左旧清单、右你选过的日子；fold 旧清单夹进新小票
export type IntroReceipt = 'print' | 'stow' | 'fade' | 'split' | 'fold'

export interface IntroShot {
  scene: IntroScene
  // 樱花河道压暗成夜里（第二幕）
  night?: boolean
  // 背景慢慢推近
  pan?: boolean
  figure?: IntroFigure
  // 第二幕起：TA 手里的随身物
  keepsake?: boolean
  receipt?: IntroReceipt
  // 花瓣飘过
  petals?: boolean
  // 文字里的 {键|备用文字} 由代码从数据里取，取不到用备用文字（fillText）
  text?: string
  // 标题卡：这一镜只放标题
  title?: boolean
  // 毫秒；null 表示停在这一镜，等点按钮
  durationMs: number | null
  button?: string
  // 按钮下面的一行小字
  note?: string
}

// 序章打出来的清单：还没建档，是通用的（v1.25 §1.1）。第三幕的旧清单也用它。
export const OPENING_LIST = ['06:30  起床', '07:00  背 50 个单词', '不刷短视频', '每天读 20 页论文', '周末也别停', '……']

export const INTROS: Record<IntroId, IntroShot[]> = {
  // 序章 · 回来（≤ 16 秒，v1.46 为了 3 分钟评委路线缩短）
  prologue: [
    { scene: 'black', text: '很多年后，春天的一个周三下午。', durationMs: 2500 },
    { scene: 'desk', pan: true, text: 'TA 翻到一本很旧的日程本。', durationMs: 2500 },
    { scene: 'desk', pan: true, figure: 'orb', text: '写得满满的。可是，一天也想不起来。', durationMs: 2500 },
    { scene: 'desk', figure: 'orb-dim', text: '一定是那时候不够努力吧。', durationMs: 2500 },
    { scene: 'desk', figure: 'orb-dim', receipt: 'print', text: '于是 TA 写了一张清单。', durationMs: 3500 },
    { scene: 'sakura', figure: 'orb-pass', text: '然后，回到了这里。', durationMs: 2500 },
    { scene: 'sakura', figure: 'orb', text: 'TA 还没有样子。得先看看现在的你。', durationMs: null, button: '去见 TA', note: '大约 3 分钟 · 不用注册' },
  ],
  // 第一幕 · 出发：TA 还是一团光，第一次看清现在的你
  act1: [
    { scene: 'sakura', figure: 'orb-bright', text: '……能看见了。', durationMs: 2500 },
    { scene: 'sakura', figure: 'orb', receipt: 'print', text: '原来我那时候，是这个样子。', durationMs: 2500 },
    { scene: 'sakura', pan: true, figure: 'orb', receipt: 'stow', text: '我们从今天开始。', durationMs: 2000 },
    { scene: 'sakura', title: true, durationMs: 1500 },
  ],
  // 第二幕 · 动摇：夜里的河边，清单上只剩你写过的那句话
  act2: [
    { scene: 'sakura', night: true, figure: 'orb', receipt: 'print', durationMs: 3000 },
    { scene: 'sakura', night: true, figure: 'orb', receipt: 'fade', text: '{firstOther|{firstChosenDay|你自己选}的那一天}', durationMs: 4000 },
    { scene: 'sakura', night: true, figure: 'shape', text: '……这一天，我记得。', durationMs: 3000 },
    { scene: 'sakura', night: true, figure: 'shape', keepsake: true, text: '这个……我一直留着。', durationMs: 3000 },
    { scene: 'sakura', night: true, title: true, durationMs: 2000 },
  ],
  // 第三幕 · 到达：桥上，旧清单和你选过的日子；第一次露出脸；TA 说破
  act3: [
    { scene: 'bridge', figure: 'shape', keepsake: true, durationMs: 3000 },
    { scene: 'bridge', receipt: 'split', durationMs: 5000 },
    { scene: 'bridge', receipt: 'fold', figure: 'shape', text: '这张我也留着。那是我以前的样子。', durationMs: 3500 },
    { scene: 'bridge', figure: 'reveal', petals: true, durationMs: 3500 },
    { scene: 'bridge', figure: 'clear', text: '我以为我忘了那几年，是因为不够努力。', durationMs: 3500 },
    { scene: 'bridge', figure: 'clear', text: '其实那几年，我一直在照着别人的清单过。所以什么都没留下。', durationMs: 4000 },
    { scene: 'bridge', figure: 'clear', text: '现在留下来的，都是你选的。', durationMs: 3500 },
    { scene: 'bridge', title: true, durationMs: 2000 },
  ],
  // 之后 · 旅伴：并肩往前走一段
  after: [
    { scene: 'sakura', pan: true, figure: 'walk', text: '接下来我不当教练了。你想去哪儿，我陪你去。', durationMs: 4500 },
    { scene: 'sakura', title: true, durationMs: 2000 },
  ],
  // 之后的每一段路（6～8 秒）
  segment: [
    { scene: 'sakura', pan: true, figure: 'walk', text: '{lastNote|又走了一段。}', durationMs: 4500 },
    { scene: 'sakura', title: true, durationMs: 2000 },
  ],
  // 换条路 = 新的旅行：TA 还是同一个 TA，换个方向走
  newTrip: [
    { scene: 'bridge', pan: true, figure: 'walk', text: '换个方向，还是我陪你。', durationMs: 4000 },
    { scene: 'bridge', title: true, durationMs: 2000 },
  ],
}

// 标题卡的字
export const TITLE_CARDS: Record<IntroId, string> = {
  prologue: '序章 · 回来',
  act1: '第一幕 · 出发',
  act2: '第二幕 · 动摇',
  act3: '第三幕 · 到达',
  after: '之后 · 旅伴',
  segment: '第 {n} 段路',
  newTrip: '新的旅行',
}

// 填进分镜的数据（story.ts 的 introData 从原型进度里算）
export interface IntroData {
  // 第一次“换成了别的想做的事”时写的那句话
  firstOther?: string | null
  // 第一个选过的日子，“11月12日”
  firstChosenDay?: string | null
  // 上一段路最亮那天的那句话
  lastNote?: string | null
  // 第二幕起手里的随身物
  keepsakeId?: string | null
  // 你选过的日子（第三幕的新小票）：“11/12  去滑雪了”
  chosenLines?: string[]
  // 光的颜色
  light?: string
  // 身上的服装（之后）
  outfitId?: string | null
  // 清单上被你划掉的行（第二幕，v1.30）
  struck?: string[]
}

// {键|备用文字}：备用文字里可以再套一层 {键|备用}。取不到、是空的就用备用文字；没有备用文字就是空的。
export function fillText(template: string, data: IntroData): string {
  let out = ''
  let i = 0
  while (i < template.length) {
    if (template[i] !== '{') {
      out += template[i++]
      continue
    }
    // 找到配对的右括号
    let depth = 0
    let j = i
    for (; j < template.length; j++) {
      if (template[j] === '{') depth++
      else if (template[j] === '}' && --depth === 0) break
    }
    const inner = template.slice(i + 1, j)
    const bar = inner.indexOf('|')
    const key = (bar < 0 ? inner : inner.slice(0, bar)).trim() as keyof IntroData
    const value = data[key]
    out += typeof value === 'string' && value.trim() ? value : bar < 0 ? '' : fillText(inner.slice(bar + 1), data)
    i = j + 1
  }
  return out
}

// 一段动画自动播放的总时长（停住等按钮的那一镜不算）
export const introDuration = (id: IntroId) => INTROS[id].reduce((sum, shot) => sum + (shot.durationMs ?? 0), 0)
