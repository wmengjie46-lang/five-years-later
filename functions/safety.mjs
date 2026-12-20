// 危机信号的关键词初筛。宁可多提示，也不漏掉明确的表达；漏检和误判都可能发生，不能替代专业判断。
const CRISIS_PATTERNS = [
  /自杀|轻生|自尽|寻死|自残|自伤|割腕|跳楼|上吊|服毒|烧炭/,
  /不想活|活不下去|活着没意思|活着没有意义|想死|想去死|死了算了|不如死了|一死了之/,
  /结束(自己|我)?的?生命|了结自己|伤害自己|消失在这个世界/,
  /suicid|kill myself|self[- ]?harm|end my life|want to die/i,
]

export function hasCrisisSignal(text) {
  if (typeof text !== 'string') return false
  const normalized = text.replace(/\s+/g, '')
  return CRISIS_PATTERNS.some((pattern) => pattern.test(normalized) || pattern.test(text))
}

export const CRISIS_RESOURCES = [
  { name: '全国统一心理援助热线', contact: '12356', note: '各地接听时段可能不同' },
  { name: '医疗急救', contact: '120', note: '有紧急危险时拨打' },
  { name: '报警', contact: '110', note: '有紧急危险时拨打' },
  { name: '你所在学校的心理中心', contact: '', note: '可以通过辅导员或学校官网找到入口' },
]
