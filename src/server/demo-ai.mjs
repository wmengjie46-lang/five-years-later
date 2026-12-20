// 演示用的 AI 替身：不联网，返回写死的内容，并在内容里标明“演示”，避免被当成真实 AI 结果。
import { deflateSync } from 'node:zlib'

const DELAY_MS = 600
const IMAGE_DELAY_MS = 1500

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readProfile(messages) {
  const match = messages[1]?.content?.match?.(/<user_data>(.*)<\/user_data>/s)
  try {
    return match ? JSON.parse(match[1]) : {}
  } catch {
    return {}
  }
}

function skillsFor({ goal = '你的目标' }) {
  const items = [
    ['专业基础', '把核心知识学扎实'],
    ['项目实践', '做出能拿给别人看的成果'],
    ['沟通表达', '把想法讲清楚并说服别人'],
    ['时间安排', '把大目标拆成每天能做的事'],
    ['持续复盘', '每周看清哪里有进步'],
  ]
  return {
    skills: items.map(([name, reason]) => ({ name, description: `演示内容：实现「${goal}」，要${reason}` })),
  }
}

function letterFor({ goal = '你的目标', painPoints = [] }) {
  const pain = painPoints[0] ?? '眼前的事'
  return {
    letter: `【演示内容，真实版本由 AI 根据你的资料来写】\n\n“${pain}”确实头疼 🫂 想成为「${goal}」，不用一下子全想明白。\n\n今天就做一件小事：花 10 分钟，写下这周最想解决的一个问题。`,
  }
}

// 生活画像 + 每条路的理由（A13 + A11，SPEC 补充 v1.22）
function lifeFor({ keywords = [], directions = [] }) {
  const [place = '某个地方', value = '自己想要的', dim = '喜欢的事'] = keywords
  return {
    portrait: `演示内容：我在${place}，每天做着“${dim}”的事，${value}。`.slice(0, 100),
    reasons: directions.map(({ id, title }) => ({ id, why: `演示内容：你想要“${value}”，可以试试${title}。`.slice(0, 40) })),
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

// “DEMO” 的点阵，每张图都带上，一眼能看出不是真实生成的形象。
const DEMO_GLYPHS = ['11100 11111 10001 01110', '10010 10000 11011 10001', '10010 11110 10101 10001', '10010 10000 10001 10001', '11100 11111 10001 01110']
  .map((row) => row.replace(/ /g, '0'))

// 和真实提示词一样画在纯绿色背景上，这样本地也能看到抠图效果；不同状态用脸色和嘴型区分。
const GREEN = [40, 200, 90]
const MOODS = [
  { match: '开心', face: [253, 186, 116], mouth: 1 },
  { match: '专注', face: [251, 207, 160], mouth: 0 },
  { match: '疲惫', face: [214, 196, 180], mouth: -1 },
  { match: '刚出发', face: [254, 215, 170], mouth: 1 },
  { match: '正在实习', face: [252, 196, 140], mouth: 1 },
  { match: '五年后已经', face: [240, 170, 110], mouth: 1 },
]

function demoPng(prompt) {
  const size = 256
  const mood = MOODS.find((item) => prompt.includes(item.match)) ?? { face: [253, 186, 116], mouth: 1 }
  const raw = Buffer.alloc((size * 3 + 1) * size)
  const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let color = GREEN
      if (inCircle(x, y, 128, 118, 76)) color = mood.face
      if (inCircle(x, y, 100, 104, 9) || inCircle(x, y, 156, 104, 9)) color = [67, 20, 7]
      const dx = x - 128
      const curve = 142 + mood.mouth * (12 - (dx * dx) / 42)
      if (Math.abs(dx) < 22 && Math.abs(y - curve) < 3) color = [67, 20, 7]
      const gx = Math.floor((x - 76) / 4)
      const gy = Math.floor((y - 212) / 4)
      if (DEMO_GLYPHS[gy]?.[gx] === '1') color = [79, 70, 229]
      raw.set(color, y * (size * 3 + 1) + 1 + x * 3)
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

export async function demoFetch(url, init) {
  const body = JSON.parse(init.body)
  if (String(url).endsWith('/images/generations')) {
    await wait(IMAGE_DELAY_MS)
    return Response.json({ data: [{ b64_json: demoPng(body.prompt).toString('base64') }] })
  }

  const { messages } = body
  const system = messages[0].content
  // 聊天没有演示替身：直接失败，前端退回关键词回复，不假装是 AI。
  if (system.includes('"intent"')) return new Response(null, { status: 503 })
  // 成长线的小故事也不假装：直接失败，前端用备用文字
  if (system.includes('"story"')) return new Response(null, { status: 503 })
  await wait(DELAY_MS)
  const profile = readProfile(messages)
  let content = { test: 'success' }
  if (system.includes('"skills"')) content = skillsFor(profile)
  if (system.includes('"letter"')) content = letterFor(profile)
  if (system.includes('"portrait"')) content = lifeFor(profile)
  return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }] })
}
