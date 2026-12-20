// 世界里的过来人（SPEC 补充 v1.25 §6）。全部是虚构的 AI 角色，不是真人。
// 内容由 Claude Code 起草（2026-11-18），待用户审；以后由 A17 定期生成朋友圈。
// 头像放 public/characters/{id}.png（assets/manifest.ts），没有时显示剪影；
// 自拍放进 SELFIES 里（素材到了再上，没有时“自拍”标签隐藏）。

export interface Post {
  id: string
  when: string
  text: string
  likes: number
  comments: { from: string; text: string }[]
}

export interface Character {
  id: string
  name: string
  age: number
  identity: string
  status: string
  posts: Post[]
  about: { day: string; cost: string; dilemma: string; advice: string }
}

export const CHARACTERS: Character[] = [
  {
    id: 'pm',
    name: '林夏',
    age: 29,
    identity: '在一家做学习工具的公司当产品经理',
    status: '正在改第三版需求文档',
    posts: [
      { id: 'pm-1', when: '周一 09:40', text: '周一早会，三个人对同一个需求有三种理解。我在白板上画了一个框，大家才发现说的是同一件事。', likes: 12, comments: [{ from: 'ux', text: '那个框我拍下来了，比原型图好懂。' }] },
      { id: 'pm-2', when: '周二 21:10', text: '用户访谈第 5 个人说了一句：“我不是不想学，是不知道先学哪个。”记在本子第一页。', likes: 30, comments: [{ from: 'researcher', text: '这句话可以写进论文引言。' }] },
      { id: 'pm-3', when: '周三 15:30', text: '下午请了半天假，跑去滑雪。摔了四次，第五次滑下来的时候想通了上周卡住的那个流程。', likes: 41, comments: [{ from: 'founder', text: '下次叫上我。' }, { from: 'pm', text: '你先把早餐店交给别人看半天。' }] },
      { id: 'pm-4', when: '周四 19:00', text: '砍掉了一个做了两周的功能。数据说没人用，我也知道没人用，只是舍不得。', likes: 18, comments: [] },
      { id: 'pm-5', when: '周六 11:20', text: '周末不看工作群，在楼下咖啡店把一本小说读完了。', likes: 25, comments: [{ from: 'public-service', text: '羡慕，我周末还要值班。' }] },
    ],
    about: {
      day: '上午开会对齐需求，下午和设计、开发一起改方案，晚上看一眼数据，想想用户为什么停在那一步。',
      cost: '要说服很多人，自己说了不算；经常被夹在中间，事情做成了功劳是大家的。',
      dilemma: '大三时在考研和找实习之间来回摇摆，怕选错了就回不了头。',
      advice: '先找一件小事，把它从头到尾推完一次。你会知道自己是喜欢“推”，还是只是喜欢“想”。',
    },
  },
  {
    id: 'ux',
    name: '苏禾',
    age: 28,
    identity: 'UX 设计师，在一家做出行 App 的公司',
    status: '正在画一个按钮的第 7 种样子',
    posts: [
      { id: 'ux-1', when: '周一 10:15', text: '把“确认”按钮从右边挪到左边，测试里出错的人少了一半。今天的成就感来自 20 个像素。', likes: 22, comments: [{ from: 'fullstack', text: '然后我改了三行代码。' }] },
      { id: 'ux-2', when: '周二 18:40', text: '下班路上去看了一个插画展，回来在手账上画了一整页。', likes: 35, comments: [{ from: 'pm', text: '那页可以给我看看吗？' }] },
      { id: 'ux-3', when: '周三 14:00', text: '跟着用户坐了一趟早高峰地铁，终于明白为什么他们单手点不到右上角。', likes: 27, comments: [] },
      { id: 'ux-4', when: '周五 22:30', text: '方案被否了。难过十分钟，然后发现他们说的有一半是对的。', likes: 19, comments: [{ from: 'researcher', text: '另一半呢？' }, { from: 'ux', text: '另一半下周再吵。' }] },
      { id: 'ux-5', when: '周日 16:00', text: '周末学了一下午陶艺，捏出来的杯子是歪的，但很好用。', likes: 31, comments: [] },
      { id: 'ux-6', when: '周日 21:00', text: '整理作品集的时候翻到大三画的稿子，很稚嫩，但那时候是真的喜欢。', likes: 40, comments: [{ from: 'founder', text: '现在也是真的喜欢吧。' }] },
    ],
    about: {
      day: '早上看用户反馈，下午画方案、和开发对细节，常常要去现场看人怎么用。',
      cost: '要一直被评价，方案会被否很多次；好看不够，还得讲清楚为什么。',
      dilemma: '一直觉得进大厂才算成功，后来发现我在意的是“东西被人用得顺手”，在哪儿做都行。',
      advice: '多去看真实的人怎么用东西。比学十个软件都有用。',
    },
  },
  {
    id: 'fullstack',
    name: '周一舟',
    age: 27,
    identity: '独立开发者，一个人维护两款小工具',
    status: '正在修一个只有三个人遇到的 bug',
    posts: [
      { id: 'fs-1', when: '周一 08:30', text: '早上醒来看到一封邮件：“你的工具让我每天少加班半小时。”今天不需要咖啡了。', likes: 44, comments: [{ from: 'pm', text: '这封可以裱起来。' }] },
      { id: 'fs-2', when: '周二 02:10', text: '凌晨两点修好了一个 bug，原因是我自己半年前偷的一个懒。', likes: 16, comments: [{ from: 'ux', text: '去睡觉。' }] },
      { id: 'fs-3', when: '周三 16:00', text: '这个月收入比上个月少了三分之一。有点慌，去河边骑了一圈车。', likes: 28, comments: [{ from: 'founder', text: '我第一年每个月都慌，后来慌习惯了。' }] },
      { id: 'fs-4', when: '周五 11:00', text: '用一个周末做的小工具，没想到有 200 个人在用。大部分好东西都是从“解决自己的一个小麻烦”开始的。', likes: 37, comments: [] },
      { id: 'fs-5', when: '周六 20:00', text: '给楼下面馆做了一个点单小程序，老板请我吃了一个月的面。', likes: 52, comments: [{ from: 'public-service', text: '我们社区也想要一个。' }] },
    ],
    about: {
      day: '没有固定的上下班。上午写代码，下午回用户邮件，晚上想下一个版本做什么。',
      cost: '收入不稳定，什么都要自己扛；没人催你，也没人帮你兜底。',
      dilemma: '毕业时拿到大厂 offer，又想自己做东西，最后选了先上两年班攒钱。',
      advice: '先做一个小到不好意思拿出手的东西，发给三个朋友用。',
    },
  },
  {
    id: 'researcher',
    name: '何沐',
    age: 31,
    identity: '博士后，研究城市里的树',
    status: '正在数校园里的银杏',
    posts: [
      { id: 'rs-1', when: '周一 07:30', text: '早上在校园里给 47 棵银杏量胸径。门卫大爷已经认识我了。', likes: 21, comments: [{ from: 'public-service', text: '我们街道也有一排老银杏，欢迎来量。' }] },
      { id: 'rs-2', when: '周二 23:00', text: '论文第三次被拒。审稿人说的问题，其实我自己也隐约知道。', likes: 33, comments: [{ from: 'ux', text: '跟方案被否一个感觉。' }] },
      { id: 'rs-3', when: '周四 14:20', text: '下午没写论文，去图书馆翻了一本 1950 年代的植物志，手写的批注比正文还好看。', likes: 29, comments: [] },
      { id: 'rs-4', when: '周五 18:00', text: '带的本科生第一次自己跑通了模型，比我自己发文章还高兴。', likes: 38, comments: [{ from: 'pm', text: '这就是“推完一件事”的快乐。' }] },
      { id: 'rs-5', when: '周日 10:00', text: '周日不进实验室，去山上走了一圈。顺手认了几种树，职业病。', likes: 24, comments: [] },
    ],
    about: {
      day: '上午做实验或在野外采数据，下午读文献、写论文，晚上和合作者开会。',
      cost: '周期很长，反馈很慢；收入不高，前几年也不稳定，要能忍受很久没有结果。',
      dilemma: '读博第二年想过退学，觉得自己不够聪明。后来发现研究需要的更多是耐心。',
      advice: '去找一个你一直想不通的小问题，花一周把它查到底，看你享不享受那个过程。',
    },
  },
  {
    id: 'founder',
    name: '陈小满',
    age: 30,
    identity: '开了一家只卖早餐的小店，正在开第二家',
    status: '正在试新的豆浆配方',
    posts: [
      { id: 'fd-1', when: '周一 05:30', text: '五点半开门，第一位客人是一个背着书包的高中生。给他多放了一个茶叶蛋。', likes: 47, comments: [{ from: 'researcher', text: '想吃。' }] },
      { id: 'fd-2', when: '周二 15:00', text: '第二家店的房租谈崩了。回来路上去市集逛了一圈，看到别人摆摊卖手作，心情好了一点。', likes: 26, comments: [] },
      { id: 'fd-3', when: '周三 14:30', text: '下午关店，和店员一起去滑雪场。他们说这是入职以来最好的一天。', likes: 39, comments: [{ from: 'pm', text: '原来你们周三也去滑雪。' }] },
      { id: 'fd-4', when: '周五 21:00', text: '算账算到晚上九点。这个月没赚钱，但也没亏，算是站住了。', likes: 31, comments: [{ from: 'fullstack', text: '站住了就是赢。' }] },
      { id: 'fd-5', when: '周六 06:00', text: '新配方的豆浆，十个人里有七个说好喝。剩下三个说“还是老的好”。', likes: 20, comments: [] },
      { id: 'fd-6', when: '周日 20:30', text: '有人问我后不后悔当年没去上班。不后悔，就是有点累。', likes: 35, comments: [{ from: 'ux', text: '累和喜欢可以同时存在。' }] },
    ],
    about: {
      day: '天不亮就到店里，白天处理进货、排班和算账，晚上想怎么把店开好。',
      cost: '什么都要自己负责；可能投进去的钱和时间都收不回来，休息时间很少。',
      dilemma: '毕业后在公司做了三年运营，一直在想“要是自己做会怎样”，拖了很久才辞职。',
      advice: '先用最小的成本试一次：摆一个周末的摊，比写十页计划书知道得多。',
    },
  },
  {
    id: 'public-service',
    name: '王知秋',
    age: 28,
    identity: '在老家的街道办做社区工作',
    status: '正在整理社区活动的报名表',
    posts: [
      { id: 'ps-1', when: '周一 08:50', text: '周一例会，布置了这个月的老人体检。名单我已经能背下来一半了。', likes: 15, comments: [] },
      { id: 'ps-2', when: '周二 17:30', text: '帮一位奶奶在手机上挂了号，她拉着我说了半小时她孙子的事。', likes: 42, comments: [{ from: 'pm', text: '这才是真正的用户访谈。' }] },
      { id: 'ps-3', when: '周三 18:20', text: '下班准时，回家陪我妈去菜市场。工作日能这样，是我当年选这条路的原因之一。', likes: 36, comments: [{ from: 'fullstack', text: '准时下班四个字，看哭了。' }] },
      { id: 'ps-4', when: '周五 16:00', text: '写材料写到头疼。规矩很多，但按规矩办完一件事，心里是踏实的。', likes: 19, comments: [] },
      { id: 'ps-5', when: '周日 09:00', text: '社区组织志愿者给老银杏挂牌，何博士真的来量胸径了。', likes: 28, comments: [{ from: 'researcher', text: '47 棵变成 53 棵了。' }] },
    ],
    about: {
      day: '上午处理居民的事和材料，下午跑社区、开会，大多数日子能准时下班。',
      cost: '要先过考试，晋升慢；按规矩办事，自己发挥的空间有限，写材料很多。',
      dilemma: '同学都去了大城市，我回老家考公，一度觉得自己“没出息”。',
      advice: '想清楚你要的是“稳定”这两个字，还是稳定之后能过的那种日子。',
    },
  },
]

const byId = new Map(CHARACTERS.map(character => [character.id, character]))
export const characterOf = (id: string) => byId.get(id) ?? null

// 自拍（素材到了再上）：id → 图片地址列表。没有时“自拍”标签隐藏。
export const SELFIES: Record<string, string[]> = {}
