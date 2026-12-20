// 建档选项。前端展示和后端校验共用这一份。
// 阶段、专业、状态的最后一项“其他”可以自己填（建档改版，SPEC 补充 v1.14）。
export const OTHER = '其他'
export const GRADES = ['大一', '大二', '大三', '大四', '研一', '研二', '研三', OTHER]
export const MAJORS = ['设计', '工科', '理科', '商科', '文科', '其他']
export const WORK_STATUS = ['全职上学', '边工作边读书', OTHER]
export const MAX_CUSTOM_OPTION_LENGTH = 20
export const GOALS = ['产品经理', '设计师', '工程师', '研究者或读博', '创业', '考公或进体制']
export const PAIN_POINTS = [
  '拖延，开始不了',
  '事情太多排不过来',
  '不知道方向',
  '英语',
  '论文',
  '小组作业',
  '作品集或简历',
]
export const MAX_PAIN_POINTS = 2
export const MAX_GOAL_DETAIL_LENGTH = 200
export const MAX_AVATAR_DESCRIPTION_LENGTH = 100
// 不传照片时可选的预设形象，图片在 public/presets/<id>.svg（kid 是透明底的 png）。
// kid 是现在建档默认用的角色（SPEC 补充 v1.21）。
export const DEFAULT_PRESET_ID = 'kid'
export const PRESET_AVATARS = [
  { id: 'kid', name: '小男孩' },
  { id: 'sprout', name: '小芽' },
  { id: 'cat', name: '小猫' },
  { id: 'bear', name: '小熊' },
  { id: 'bird', name: '小鸟' },
]

// 选项或自己填的内容：去掉首尾空格后 1～20 个字，不含换行等控制字符。合法返回整理后的文字，否则返回 null。
// 自己填的内容写进 AI 提示词时和其他资料一样放在 <user_data> 里，只当数据。
export function cleanOption(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || text.length > MAX_CUSTOM_OPTION_LENGTH || /[\u0000-\u001f\u007f]/.test(text)) return null
  return text
}
