// “想过的生活”（SPEC 补充 v1.22）：题目、方向库、计分和生活画像。前端展示和后端计分共用这一份，分数只由代码计算。
// 先问想过什么样的生活，再从方向库里找出 3 条可能的路。六个兴趣维度参考霍兰德职业兴趣的思路；
// 题目是自己写的，没有做过信效度验证：只用来帮人找起点，不是测评，也不是诊断。
// 版本 1 是 v1.6 的 10 道方向测试，已经停用；库里旧记录只用到 directionId 和 traits，仍然读得出来。
export const ASSESSMENT_VERSION = 2

export const DIMENSIONS = {
  build: '动手实现',
  analyze: '分析研究',
  create: '创作表达',
  help: '帮助他人',
  lead: '影响推动',
  organize: '规范有序',
}

export const VALUES = {
  stable: '稳定有保障',
  grow: '成长得快',
  free: '时间自由',
  impact: '帮到别人',
}

// 题型：single 单选；pair 二选一；multi 多选（最多 max 个）。
// 每个选项给维度（dims）或价值观（values）加分；key 只用于生活画像。第 1 题只进画像，不参与选路。
// 各维度能拿到的最高分只差 1 分（3～4 分），不偏向任何方向；单元测试会检查。
export const QUESTIONS = [
  {
    id: 'place',
    kind: 'single',
    text: '未来一个普通的工作日早上，你在哪里醒来？',
    options: [
      { text: '大城市的小公寓', key: 'city' },
      { text: '家乡附近', key: 'home' },
      { text: '安静的小城', key: 'town' },
      { text: '不固定，到处走', key: 'roam' },
    ],
  },
  {
    id: 'afternoon',
    kind: 'single',
    text: '那天下午，你最可能在做什么？',
    options: [
      { text: '一个人专注地做东西', dims: { build: 2 } },
      { text: '画画、写东西或做设计', dims: { create: 2 } },
      { text: '一个人把问题研究透', dims: { analyze: 2 } },
      { text: '和一群人一起推进一件事', dims: { lead: 2 } },
      { text: '照顾、帮助别人', dims: { help: 2 } },
      { text: '把一堆事情安排得井井有条', dims: { organize: 2 } },
    ],
  },
  {
    id: 'evening',
    kind: 'single',
    text: '晚上 7 点以后的时间，归谁？',
    options: [
      { text: '全是我的', values: { free: 1 }, key: 'own' },
      { text: '偶尔加班没关系', values: { stable: 1 }, key: 'some' },
      { text: '忙也行，只要事情有意思', values: { grow: 1 }, key: 'busy' },
    ],
  },
  {
    id: 'money-time',
    kind: 'pair',
    text: '凭直觉，二选一：',
    options: [
      { text: '多一倍收入', values: { stable: 1 } },
      { text: '每天多 3 小时自己的时间', values: { free: 1 } },
    ],
  },
  {
    id: 'steady-fun',
    kind: 'pair',
    text: '再来一组：',
    options: [
      { text: '稳定，但每天差不多', values: { stable: 1 } },
      { text: '有意思，但说不准明天', values: { grow: 1 } },
    ],
  },
  {
    id: 'known-needed',
    kind: 'pair',
    text: '最后一组：',
    options: [
      { text: '被很多人知道', dims: { lead: 1 } },
      { text: '被身边几个人需要', dims: { help: 1 }, values: { impact: 1 } },
    ],
  },
  {
    id: 'flow',
    kind: 'multi',
    max: 3,
    text: '你做什么的时候，会忘了时间？',
    options: [
      { text: '画画或做设计', dims: { create: 1 } },
      { text: '写东西', dims: { create: 1 } },
      { text: '动手做或修东西', dims: { build: 1 } },
      { text: '钻研一个问题', dims: { analyze: 1 } },
      { text: '组织一场活动', dims: { lead: 1 } },
      { text: '陪人聊天、帮人出主意', dims: { help: 1 } },
      { text: '把东西整理得井井有条', dims: { organize: 1 } },
    ],
  },
  {
    id: 'avoid',
    kind: 'single',
    text: '哪种生活，你绝对不想要？',
    options: [
      { text: '总在担心下个月的收入', values: { stable: 1 } },
      { text: '同样的事重复很多年', values: { grow: 1 } },
      { text: '每天都被别人安排', values: { free: 1 } },
      { text: '忙了很久，不知道有什么意义', values: { impact: 1 } },
    ],
  },
]

// 第 7 题“你羡慕过谁的生活”自己写，可以跳过：只交给 AI 写画像，不计分，不保存。
export const MAX_ENVY_LENGTH = 50

// 生活画像：三个关键词（地点、最看重的、最喜欢做的）和一段备用描述。
const PLACE_WORDS = { city: '大城市', home: '离家近', town: '安静的小城', roam: '到处走走' }
const PLACE_PHRASES = { city: '住在一个大城市的小公寓里', home: '住在离家不远的地方', town: '住在一个安静的小城', roam: '没有固定住在哪儿，常常在路上' }
export const VALUE_WORDS = { stable: '心里踏实', grow: '一直在长进', free: '时间是自己的', impact: '被人需要' }
const VALUE_PHRASES = { stable: '心里踏实', grow: '每年都比去年多会一点', free: '能自己决定怎么过每一天', impact: '做的事真的帮到了人' }
const DIM_WORDS = { build: '亲手做东西', analyze: '把问题想透', create: '创作和表达', help: '帮助别人', lead: '带着大家往前走', organize: '把事情理顺' }
const DIM_PHRASES = {
  build: '亲手把东西做出来',
  analyze: '把一个问题想透',
  create: '画画、写东西、做设计',
  help: '陪着别人、帮他们解决问题',
  lead: '和一群人一起把事情往前推',
  organize: '把复杂的事情理得井井有条',
}
const EVENING_PHRASES = { own: '晚上的时间都是自己的', some: '偶尔加班，但大多数晚上是自己的', busy: '忙一点也没关系，因为事情有意思' }

export const MAX_PORTRAIT_LENGTH = 100

const direction = (id, title, family, dims, value, majors, fit, day, experiment) => ({
  id, title, family, dims, value, majors, fit, day, experiment,
})

const BASE_DIRECTIONS = [
  direction('backend', '后端工程师', 'tech', { build: 3, analyze: 2, organize: 1 }, 'grow', ['工科', '理科'],
    '每天都在把需求变成稳定运行的系统',
    '上午排查一个线上问题，下午设计新功能的数据结构，下班前看着它跑起来。',
    '跟着教程写一个能存取数据的小接口，部署到网上发给朋友试试。'),
  direction('fullstack', '全栈开发者', 'tech', { build: 3, create: 2, analyze: 1 }, 'free', ['工科', '理科', '设计'],
    '一个人就能把想法做成别人能用的产品',
    '早上改界面细节，下午接后端，晚上把新版本发出去，看用户的第一批反馈。',
    '用一个周末做一个只有一页的小工具，解决你自己的一个小麻烦。'),
  direction('ai-engineer', 'AI 应用工程师', 'tech', { build: 3, analyze: 3 }, 'grow', ['工科', '理科'],
    '既要动手做，也要不断判断模型好不好用',
    '上午对比几种模型的效果，下午把效果最好的接进产品，再看真实用户怎么用。',
    '调用一个大模型接口，做一个能帮你总结课堂笔记的小脚本。'),
  direction('hardware', '硬件或嵌入式工程师', 'tech', { build: 3, analyze: 2, organize: 1 }, 'stable', ['工科'],
    '做出来的东西能拿在手上，也经得起反复调试',
    '白天在实验台上调电路和固件，记录每次测试结果，看样机一点点变稳定。',
    '买一块便宜的开发板，让它按你的程序点亮一盏灯，再读一个传感器。'),
  direction('site-engineer', '制造或工程现场工程师', 'tech', { build: 3, organize: 2, help: 1 }, 'stable', ['工科'],
    '要把图纸落到现实里，还要和现场的人一起解决问题',
    '早上去现场看进度，中午和师傅一起解决一个工艺问题，下午更新方案和记录。',
    '找一位做这行的学长聊 20 分钟，问问他最近一周具体做了什么。'),
  direction('data-analyst', '数据分析师', 'data', { analyze: 3, organize: 2, lead: 1 }, 'grow', ['理科', '商科', '工科'],
    '要从一堆数字里找到别人没看到的原因',
    '上午拉数据查一个指标为什么下降，下午做成图表，和业务同事讲清楚该怎么办。',
    '找一份公开数据，用表格或 Python 回答一个你真正好奇的问题。'),
  direction('rd-engineer', '研发工程师（实验室方向）', 'data', { analyze: 3, build: 2, organize: 1 }, 'stable', ['理科', '工科'],
    '每天用实验一点点验证想法',
    '设计一组实验，边做边记录，傍晚分析数据，决定明天要改哪个条件。',
    '读一篇你感兴趣领域的综述，写下三个还没被解决的问题。'),
  direction('researcher', '高校或机构研究者', 'data', { analyze: 3, create: 1, organize: 1 }, 'free', ['理科', '文科', '工科'],
    '可以长期钻研一个问题，并给出自己的回答',
    '上午读文献、跑分析，下午和导师或合作者讨论，晚上继续改论文。',
    '给一位老师发邮件，问能不能旁听一次组会，听听研究到底在做什么。'),
  direction('consultant', '咨询顾问或战略分析师', 'data', { analyze: 3, lead: 2, organize: 1 }, 'grow', ['商科', '文科', '理科'],
    '要快速弄懂陌生行业，再说服别人做决定',
    '上午访谈客户，下午把发现整理成结论清楚的报告，晚上和团队改下一版。',
    '选一家你常用的公司，用一页纸写出它最大的问题和你的建议。'),
  direction('user-researcher', '用户研究员', 'data', { analyze: 2, help: 2, create: 1 }, 'impact', ['文科', '设计', '商科'],
    '要真正听懂别人，再把听到的变成判断',
    '上午做两场用户访谈，下午整理他们卡住的地方，告诉团队接下来先改什么。',
    '访谈三位同学，问他们怎么选课，然后写下一个他们自己都没发现的共同点。'),
  direction('pm', '产品经理', 'product', { lead: 3, analyze: 2, help: 1 }, 'grow', ['工科', '商科', '设计', '文科'],
    '要判断先做什么，再推动不同的人一起做成',
    '早上看用户反馈和数据，下午和设计、开发对方案，晚上决定下周先做哪一件。',
    '挑一个你常用的 App，写一页“如果我来改，先改哪里、为什么”。'),
  direction('growth', '运营或增长负责人', 'product', { lead: 2, organize: 2, create: 1 }, 'grow', ['商科', '文科'],
    '能很快看到自己的动作有没有效果',
    '早上看昨天活动的数据，下午改文案和规则，再策划下周要试的新玩法。',
    '帮社团或朋友的账号策划一次小活动，记下参与人数变化。'),
  direction('ux', 'UX 或交互设计师', 'design', { create: 3, help: 2, analyze: 1 }, 'impact', ['设计', '工科', '文科'],
    '做设计时要时时想着别人怎么用',
    '上午画流程和原型，下午看用户试用时卡在哪里，再回来改版。',
    '挑一个让你生气的界面，重画一版，再找两个人试试是否更好用。'),
  direction('visual', '视觉或品牌设计师', 'design', { create: 3, build: 1, organize: 1 }, 'free', ['设计'],
    '可以把想法直接变成别人一眼能感受到的东西',
    '早上和客户确认方向，下午做几版视觉，晚上挑一版继续打磨细节。',
    '给一个你喜欢的小店免费重做一张海报，发给他们看看反应。'),
  direction('content', '内容创作者或编辑', 'design', { create: 3, lead: 1, help: 1 }, 'free', ['文科', '设计'],
    '可以把自己的观察写出来、拍出来，让别人看到',
    '上午找选题和素材，下午写稿或剪片，发布后看读者的留言，想下一期。',
    '就一个你懂的话题写一篇 500 字的文章，发出去，看有没有陌生人回应。'),
  direction('teacher', '中小学或培训教师', 'people', { help: 3, organize: 2, create: 1 }, 'stable', ['文科', '理科', '其他'],
    '能长期看到一个人因为你而进步',
    '上午上两节课，下午备课和批改，课后和一个卡住的学生聊聊他的问题。',
    '花 30 分钟给一位学弟或学妹讲明白一个知识点，看看你享不享受这个过程。'),
  direction('learning-designer', '教育产品或课程设计师', 'people', { help: 2, create: 2, analyze: 1 }, 'impact', ['文科', '设计', '其他'],
    '既能帮人学会东西，也有创作的空间',
    '上午看学员卡在哪一节，下午重新设计练习和讲解，再找几个人试学。',
    '把一门课里最难的一个概念，做成一页谁都能看懂的图解。'),
  direction('counselor', '心理咨询或生涯辅导方向', 'people', { help: 3, analyze: 1, create: 1 }, 'impact', ['文科', '其他'],
    '工作的核心就是陪别人想清楚自己的事',
    '白天和来访者一对一交谈，之后写记录，定期接受督导和培训。这条路需要长期的专业训练。',
    '去学校心理中心或生涯中心了解一次，问问老师这条路要怎么走。'),
  direction('hr', '人力资源或招聘', 'people', { help: 2, organize: 2, lead: 1 }, 'stable', ['商科', '文科'],
    '每天和人打交道，也要把流程做得清楚公平',
    '上午筛简历和面试，下午协调入职和培训，再和业务部门聊他们缺什么样的人。',
    '帮同学改一份简历，再做一次模拟面试，看看你是否喜欢这种事。'),
  direction('nonprofit', '公益或社会项目负责人', 'people', { help: 3, lead: 1, organize: 1 }, 'impact', ['文科', '其他'],
    '做的事能直接帮到一群具体的人',
    '上午和合作机构对接，下午去项目点听需求，晚上整理进展和筹款材料。',
    '报名一次线下志愿活动，结束后写下你最想改进的一个地方。'),
  direction('bd', '商务拓展或客户经理', 'business', { lead: 3, help: 2 }, 'grow', ['商科', '文科', '其他'],
    '要在和人打交道的过程中把事情谈成',
    '上午拜访一位客户，下午准备方案，晚上跟进还没谈下来的那两家。',
    '帮社团拉一次赞助，或者试着卖出一件二手物品，记下对方说“不”的理由。'),
  direction('founder', '创业者或小团队负责人', 'business', { lead: 3, build: 1, create: 1 }, 'free', ['商科', '工科', '设计', '其他'],
    '什么都要自己拿主意，也要自己承担结果',
    '早上和用户聊需求，下午和伙伴定优先级，晚上算账，决定下个月怎么活下去。',
    '找到一个有人愿意为之付钱的小需求，试着卖给第一个人，哪怕只收 10 块钱。'),
  direction('finance', '财务或审计', 'order', { organize: 3, analyze: 2 }, 'stable', ['商科', '理科'],
    '把数字理清楚本身就让人踏实',
    '上午核对账目和凭证，下午做报表，和同事确认一个对不上的数字。',
    '用一个月记下自己的每一笔开销，月底做一张表，看你是否享受这件事。'),
  direction('compliance', '法务或合规专员', 'order', { organize: 3, analyze: 1, help: 1 }, 'stable', ['文科', '商科'],
    '要把规则读透，帮别人避开风险',
    '上午审一份合同，标出有风险的条款，下午给业务同事解释应该怎么改。',
    '找一份你签过的租房或软件协议，读完后用大白话写出三个要注意的地方。'),
  direction('public-service', '公务员或事业单位', 'order', { organize: 3, help: 2 }, 'stable', ['文科', '商科', '理科', '工科', '其他'],
    '按规则把事办好，也能为身边的人解决问题',
    '上午处理材料和群众来访，下午和其他部门协调，把一项工作往前推一步。',
    '查清楚你想去的地区近两年的岗位和要求，看看你现在差多少。'),
]

// 这条路要付出什么（SPEC 补充 v1.22）：每条 ≤ 40 字，说实话，不吓人。
const COSTS = {
  backend: '要长期对着代码和线上问题，出了故障半夜也得有人管。',
  fullstack: '什么都要懂一点，技术更新快，得一直自学。',
  'ai-engineer': '技术几个月就变一轮，要一直追，效果也常常不稳定。',
  hardware: '调试周期长，一个问题可能卡好几周，要耐得住。',
  'site-engineer': '常在现场跑，环境辛苦，有时要出差或倒班。',
  'data-analyst': '大量时间在整理数据，结论常被质疑，要讲得清楚。',
  'rd-engineer': '实验经常失败，进展慢，通常需要读研。',
  researcher: '读博要好几年，发论文压力大，收入起步不高。',
  consultant: '节奏快，常加班出差，要不断说服客户。',
  'user-researcher': '要不停找人、约访谈，结论不一定被采纳。',
  pm: '夹在各方中间协调，事情多又碎，还要为结果负责。',
  growth: '天天看数据，指标压力大，节奏跟着热点走。',
  ux: '方案常被推翻重来，要能接受反复修改和各种意见。',
  visual: '审美要一直练，意见多，作品集要不断更新。',
  content: '收入不稳定，要持续产出，还要面对评论和数据。',
  teacher: '重复的工作多，要有耐心，下班后还有备课和家长。',
  'learning-designer': '行业起伏大，要同时懂教学和产品。',
  counselor: '培训和督导周期长、花费不少，情绪消耗也大。',
  hr: '琐事多，常常夹在公司和员工之间为难。',
  nonprofit: '收入通常不高，资源少，很多时候靠信念撑着。',
  bd: '业绩压力大，要不断被拒绝，再继续去谈。',
  founder: '收入和前途都不确定，压力大，大多数尝试会失败。',
  finance: '细节多、容不得错，月底和年底特别忙。',
  compliance: '要读大量条文，工作偏保守，常当“踩刹车”的人。',
  'public-service': '要先过考试，晋升慢，按规矩办事，自己发挥的空间有限。',
}

export const DIRECTIONS = BASE_DIRECTIONS.map((item) => ({ ...item, cost: COSTS[item.id] }))

const directionById = new Map(DIRECTIONS.map((item) => [item.id, item]))

export const getDirection = (id) => directionById.get(id) ?? null

// 直接选目标（options.mjs 的 GOALS）时，对应到方向库里最接近的一条，用它的“这周先试一件小事”。
export const GOAL_DIRECTIONS = {
  产品经理: 'pm',
  设计师: 'ux',
  工程师: 'fullstack',
  研究者或读博: 'researcher',
  创业: 'founder',
  考公或进体制: 'public-service',
}
export const directionForGoal = (goal) => getDirection(GOAL_DIRECTIONS[goal]) ?? null

// 答案：每题一项。单选和二选一是选项下标；多选是 1～max 个不重复的下标。
export function isValidAnswers(answers) {
  if (!Array.isArray(answers) || answers.length !== QUESTIONS.length) return false
  const inRange = (question, choice) => Number.isInteger(choice) && choice >= 0 && choice < question.options.length
  return answers.every((choice, index) => {
    const question = QUESTIONS[index]
    if (question.kind !== 'multi') return inRange(question, choice)
    return Array.isArray(choice)
      && choice.length >= 1
      && choice.length <= question.max
      && new Set(choice).size === choice.length
      && choice.every((item) => inRange(question, item))
  })
}

const picked = (answers, index) => {
  const choice = answers[index]
  return (Array.isArray(choice) ? choice : [choice]).map((i) => QUESTIONS[index].options[i])
}

function countAnswers(answers) {
  const dims = Object.fromEntries(Object.keys(DIMENSIONS).map((key) => [key, 0]))
  const values = Object.fromEntries(Object.keys(VALUES).map((key) => [key, 0]))
  QUESTIONS.forEach((_, index) => {
    for (const option of picked(answers, index)) {
      for (const [key, n] of Object.entries(option.dims ?? {})) dims[key] += n
      for (const [key, n] of Object.entries(option.values ?? {})) values[key] += n
    }
  })
  return { dims, values }
}

function cosine(a, b) {
  let dot = 0
  let normA = 0
  let normB = 0
  for (const key of Object.keys(DIMENSIONS)) {
    dot += (a[key] || 0) * (b[key] || 0)
    normA += (a[key] || 0) ** 2
    normB += (b[key] || 0) ** 2
  }
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0
}

const VALUE_WEIGHT = 0.12
// 新题每题分数少、更容易打平，专业权重从 0.05 降到 0.03，只在打平时起作用（SPEC 补充 v1.22）。
const MAJOR_WEIGHT = 0.03
const MAX_PER_FAMILY = 2
const TOP_COUNT = 3

// 分数相同时按定义的先后取第一个，保证同样的答案每次结果都一样。
const topKey = (counts) => Object.entries(counts).reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0]

const keyOf = (answers, id) => {
  const index = QUESTIONS.findIndex((question) => question.id === id)
  return QUESTIONS[index].options[answers[index]].key
}

// 生活画像：关键词由代码算；描述先给一段模板，AI 能写时再换成 TA 口吻的话。
export function lifePortrait(answers, { dims, values }) {
  const place = keyOf(answers, 'place')
  const evening = keyOf(answers, 'evening')
  const value = topKey(values)
  const dim = topKey(dims)
  return {
    place,
    evening,
    keywords: [PLACE_WORDS[place], VALUE_WORDS[value], DIM_WORDS[dim]],
    text: `我${PLACE_PHRASES[place]}，大部分时间在${DIM_PHRASES[dim]}，${EVENING_PHRASES[evening]}。对我来说，${VALUE_PHRASES[value]}比什么都重要。`,
  }
}

// 专业和价值观只微调：不能因为专业把人框死，兴趣是主要依据。
export function scoreAssessment(answers, major) {
  const { dims, values } = countAnswers(answers)
  const answeredValues = Object.values(values).reduce((sum, n) => sum + n, 0) || 1
  const ranked = DIRECTIONS
    .map((item) => ({
      item,
      score: cosine(dims, item.dims)
        + (VALUE_WEIGHT * values[item.value]) / answeredValues
        + (item.majors.includes(major) ? MAJOR_WEIGHT : 0),
    }))
    .sort((a, b) => b.score - a.score)

  const top = []
  const perFamily = {}
  for (const { item } of ranked) {
    if ((perFamily[item.family] || 0) >= MAX_PER_FAMILY) continue
    perFamily[item.family] = (perFamily[item.family] || 0) + 1
    top.push(item)
    if (top.length === TOP_COUNT) break
  }

  const sortedDims = Object.entries(dims).sort((a, b) => b[1] - a[1])
  const totalDims = sortedDims.reduce((sum, [, n]) => sum + n, 0) || 1
  return {
    dims,
    values,
    traits: sortedDims.slice(0, 2).map(([key]) => DIMENSIONS[key]),
    // 前两个维度占了七成以上才算倾向明确。
    clear: (sortedDims[0][1] + sortedDims[1][1]) / totalDims >= 0.7,
    top,
    portrait: lifePortrait(answers, { dims, values }),
  }
}
