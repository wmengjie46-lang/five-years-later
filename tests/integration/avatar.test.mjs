import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { handleApp } from '../../functions/handler.mjs'
import { AVATAR_STATES } from '../../functions/image.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

const IMAGE_ENV = { IMAGE_BASE_URL: 'https://image.test/v1', IMAGE_API_KEY: 'fake-image-key', IMAGE_MODEL: 'image-model' }

const pngBase64 = (marker = 'generated') => Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from(marker),
]).toString('base64')
const PHOTO_MARKER = 'private-face-photo-bytes'
const PHOTO = `data:image/png;base64,${pngBase64(PHOTO_MARKER)}`

function imageStub(replies = [() => Response.json({ data: [{ b64_json: pngBase64() }] })]) {
  const stub = async (url, init) => {
    stub.calls.push({ url, body: init?.body ? JSON.parse(init.body) : undefined })
    const reply = replies[Math.min(stub.calls.length - 1, replies.length - 1)]
    return reply(url, init)
  }
  stub.calls = []
  return stub
}

async function setup(envValues = IMAGE_ENV) {
  const supabase = await openLocalDb(tempDbPath())
  const userId = randomUUID()
  const { error } = await supabase.from('app_user').insert({ id: userId, goal_5y: '设计师' })
  assert.equal(error, null)
  const env = envFrom(envValues)
  const call = (path, { fetchImpl, ...init } = {}) => handleApp({
    request: new Request(`http://local.test/api${path}`, init),
    supabase,
    env,
    fetchImpl,
  })
  const create = (body, options = {}) => call('/avatar', {
    method: 'POST',
    body: JSON.stringify({ userId, ...body }),
    ...options,
  })
  const next = (fetchImpl) => call(`/avatar/${userId}/next-state`, { method: 'POST', fetchImpl })
  return { supabase, userId, call, create, next }
}

const photoBody = (overrides = {}) => ({ mode: 'photo', photoConsent: true, photo: PHOTO, ...overrides })

test('选预设形象：不调用生成接口，也不需要配置', async () => {
  const { create } = await setup({})
  const fetchImpl = imageStub()
  const response = await create({ mode: 'preset', presetId: 'cat' }, { fetchImpl })
  assert.equal(response.status, 200)
  const { generated, avatar } = await response.json()
  assert.equal(generated, true)
  assert.equal(avatar.presetId, 'cat')
  assert.equal(avatar.remaining, 0)
  assert.equal(fetchImpl.calls.length, 0)
})

test('不存在的预设和未知模式返回 400', async () => {
  const { create } = await setup()
  assert.equal((await create({ mode: 'preset', presetId: 'nope' })).status, 400)
  assert.equal((await create({ mode: 'other' })).status, 400)
})

test('上传照片必须勾选同意', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub()
  for (const consent of [false, undefined, 'true']) {
    const response = await create(photoBody({ photoConsent: consent }), { fetchImpl })
    assert.equal(response.status, 400)
  }
  assert.equal(fetchImpl.calls.length, 0)
})

test('照片内容不是位图时拒绝，包括声明成 PNG 的 SVG', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub()
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script></svg>').toString('base64')
  for (const photo of [`data:image/png;base64,${svg}`, `data:image/svg+xml;base64,${svg}`, 'https://evil.test/a.png', 123]) {
    assert.equal((await create(photoBody({ photo }), { fetchImpl })).status, 400)
  }
  assert.equal(fetchImpl.calls.length, 0)
})

test('照片过大返回 413，声明长度和实际长度都检查', async () => {
  const { create, call, userId } = await setup()
  const huge = `data:image/png;base64,${'A'.repeat(5 * 1024 * 1024)}`
  assert.equal((await create(photoBody({ photo: huge }))).status, 413)
  const declared = await call('/avatar', {
    method: 'POST',
    headers: { 'content-length': String(50 * 1024 * 1024) },
    body: JSON.stringify({ userId }),
  })
  assert.equal(declared.status, 413)
})

test('照片只用于生成：发给接口一次，之后任何地方都查不到', async () => {
  const { create, supabase, call, userId } = await setup()
  const fetchImpl = imageStub()
  const logged = []
  const original = { log: console.log, error: console.error }
  console.log = (...args) => logged.push(args)
  console.error = (...args) => logged.push(args)
  let response
  try {
    response = await create(photoBody(), { fetchImpl })
  } finally {
    Object.assign(console, original)
  }
  assert.equal(response.status, 200)
  assert.equal((await response.clone().json()).generated, true)
  assert.equal(fetchImpl.calls.length, 1)
  assert.equal(fetchImpl.calls[0].body.image, PHOTO)

  const encoded = pngBase64(PHOTO_MARKER)
  for (const table of ['app_user', 'avatar', 'avatar_image', 'ai_usage']) {
    const { data } = await supabase.from(table).select('*')
    assert.ok(!JSON.stringify(data).includes(encoded), table)
  }
  assert.ok(!JSON.stringify(logged).includes(encoded))
  assert.ok(!(await response.text()).includes(encoded))

  const image = await call(`/avatar/${userId}/image/base`)
  assert.equal(image.status, 200)
  assert.equal(image.headers.get('content-type'), 'image/png')
  assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
  assert.ok(Buffer.from(await image.arrayBuffer()).includes('generated'))
})

test('文字描述：提示词只带描述，不带参考图', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub()
  const response = await create({ mode: 'text', description: '短发\n戴眼镜' }, { fetchImpl })
  assert.equal((await response.json()).generated, true)
  assert.equal(fetchImpl.calls[0].body.image, undefined)
  assert.ok(fetchImpl.calls[0].body.prompt.includes('短发 戴眼镜'))
})

test('描述过长或为空返回 400', async () => {
  const { create } = await setup()
  assert.equal((await create({ mode: 'text', description: '字'.repeat(101) })).status, 400)
  assert.equal((await create({ mode: 'text', description: '   ' })).status, 400)
})

test('描述里出现危机信号：不调用接口、不保存，返回求助渠道', async () => {
  const { create, supabase } = await setup()
  const fetchImpl = imageStub()
  const response = await create({ mode: 'text', description: '我不想活了' }, { fetchImpl })
  const result = await response.json()
  assert.equal(result.crisis, true)
  assert.ok(result.data.resources.some((r) => r.contact === '12356'))
  assert.equal(fetchImpl.calls.length, 0)
  assert.equal((await supabase.from('avatar').select('*')).data.length, 0)
})

test('生成失败：重试 1 次后告知失败，不留半成品，不泄露上游内容', async () => {
  const { create, supabase } = await setup()
  const fetchImpl = imageStub([() => new Response('sk-secret upstream detail', { status: 500 })])
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  let response
  try {
    response = await create(photoBody(), { fetchImpl })
  } finally {
    console.error = original
  }
  const text = await response.text()
  assert.equal(JSON.parse(text).generated, false)
  assert.ok(!text.includes('sk-secret'))
  assert.ok(logged.length > 0, '失败应该留下错误代码')
  assert.ok(!JSON.stringify(logged).includes('sk-secret'))
  assert.equal(fetchImpl.calls.length, 2)
  assert.equal((await supabase.from('avatar').select('*')).data.length, 0)
})

test('第一次失败、重试成功时正常保存', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub([
    () => new Response('busy', { status: 503 }),
    () => Response.json({ data: [{ b64_json: pngBase64() }] }),
  ])
  assert.equal((await (await create(photoBody(), { fetchImpl })).json()).generated, true)
})

test('接口没配置时明确失败，不消耗额度', async () => {
  const { create, supabase } = await setup({})
  const fetchImpl = imageStub()
  assert.equal((await (await create(photoBody(), { fetchImpl })).json()).generated, false)
  assert.equal(fetchImpl.calls.length, 0)
  assert.equal((await supabase.from('ai_usage').select('*')).data.length, 0)
})

test('接口返回链接时下载保存；非 https 和非图片都算失败', async () => {
  const good = await setup()
  const download = imageStub([
    () => Response.json({ data: [{ url: 'https://cdn.test/a.png' }] }),
    () => new Response(Buffer.from(pngBase64(), 'base64')),
  ])
  assert.equal((await (await good.create(photoBody(), { fetchImpl: download })).json()).generated, true)
  assert.equal(download.calls[1].url, 'https://cdn.test/a.png')

  const insecure = await setup()
  const plain = imageStub([() => Response.json({ data: [{ url: 'http://169.254.169.254/latest' }] })])
  assert.equal((await (await insecure.create(photoBody(), { fetchImpl: plain })).json()).generated, false)
  assert.ok(plain.calls.every((c) => !c.url.startsWith('http://169')))

  const notImage = await setup()
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')
  const svgStub = imageStub([() => Response.json({ data: [{ b64_json: svg }] })])
  assert.equal((await (await notImage.create(photoBody(), { fetchImpl: svgStub })).json()).generated, false)
})

test('每个用户只生成一次', async () => {
  const { create } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  const fetchImpl = imageStub()
  const response = await create(photoBody(), { fetchImpl })
  assert.equal((await response.json()).generated, true)
  assert.equal(fetchImpl.calls.length, 0)
})

test('还没建档也能先生成形象：先建一行空档案，空档案不算建档', async () => {
  const { call } = await setup()
  const newId = randomUUID()
  const response = await call('/avatar', {
    method: 'POST',
    body: JSON.stringify({ userId: newId, mode: 'preset', presetId: 'cat' }),
  })
  assert.equal(response.status, 200)
  assert.equal((await response.json()).avatar.presetId, 'cat')
  assert.equal((await call(`/profile/${newId}`)).status, 404, '还没答问题，不算建档')
  const summary = await (await call(`/avatar/${newId}`)).json()
  assert.equal(summary.avatar.presetId, 'cat')
  assert.equal((await (await call(`/avatar/${randomUUID()}`)).json()).avatar, null)
})

test('同一个 IP 一天最多先建 30 个空档案', async () => {
  const { call } = await setup()
  const headers = { 'x-real-ip': '203.0.113.5' }
  const make = () => call('/avatar', { method: 'POST', headers, body: JSON.stringify({ userId: randomUUID(), mode: 'preset', presetId: 'cat' }) })
  for (let i = 0; i < 30; i++) assert.equal((await make()).status, 200)
  assert.equal((await make()).status, 429)
})

test('照片可以附一段穿搭描述，只当外观特征写进提示词', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub()
  const response = await create(photoBody({ description: '常穿卫衣\n和帆布鞋' }), { fetchImpl })
  assert.equal(response.status, 200)
  assert.match(fetchImpl.calls[0].body.prompt, /补充的穿搭和特点（只作为外观描述）：常穿卫衣 和帆布鞋。/)
  assert.equal((await create(photoBody({ description: '字'.repeat(101) }))).status, 400)
})

test('还没选五年目标时只画表情图，成长阶段图等选了目标再画', async () => {
  const { supabase, create, next } = await setup()
  await supabase.from('app_user').update({ goal_5y: null }).eq('id', (await supabase.from('app_user').select('id')).data[0].id)
  const fetchImpl = imageStub()
  await create({ mode: 'text', description: '短发' }, { fetchImpl })
  let avatar
  for (let i = 0; i < 6; i++) avatar = (await (await next(fetchImpl)).json()).avatar
  assert.deepEqual(Object.entries(avatar.states).filter(([, s]) => s === 'ready').map(([k]) => k).sort(), ['focus', 'happy', 'tired'])
  assert.equal(avatar.remaining, 3)
  assert.ok(fetchImpl.calls.every((c) => !/刚出发|正在实习|五年后已经/.test(c.body.prompt)))

  await supabase.from('app_user').update({ goal_5y: '设计师' }).eq('id', (await supabase.from('app_user').select('id')).data[0].id)
  for (let i = 0; i < 3; i++) avatar = (await (await next(fetchImpl)).json()).avatar
  assert.equal(avatar.remaining, 0)
  assert.ok(fetchImpl.calls.slice(-3).every((c) => c.body.prompt.includes('设计师')))
})

test('状态图逐张生成：以基础形象为参考，全部完成后不再调用', async () => {
  const { create, next, call, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub([() => Response.json({ data: [{ b64_json: pngBase64('base-image') }] })]) })

  const fetchImpl = imageStub()
  for (let index = 0; index < AVATAR_STATES.length; index++) {
    const { avatar } = await (await next(fetchImpl)).json()
    assert.equal(avatar.remaining, AVATAR_STATES.length - index - 1)
    assert.equal(avatar.states[AVATAR_STATES[index]], 'ready')
  }
  assert.equal(fetchImpl.calls.length, AVATAR_STATES.length)
  assert.ok(fetchImpl.calls.every((c) => c.body.image === `data:image/png;base64,${pngBase64('base-image')}`))
  assert.ok(fetchImpl.calls[3].body.prompt.includes('设计师'))

  await next(fetchImpl)
  assert.equal(fetchImpl.calls.length, AVATAR_STATES.length)
  assert.equal((await call(`/avatar/${userId}/image/stage3`)).status, 200)
})

test('状态图失败只记一次，不再重复调用', async () => {
  const { create, next, call, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  const failing = imageStub([() => new Response('x', { status: 500 })])
  const { avatar } = await (await next(failing)).json()
  assert.equal(avatar.states.happy, 'failed')
  assert.equal(avatar.remaining, AVATAR_STATES.length - 1)
  assert.equal(failing.calls.length, 2)
  assert.equal((await call(`/avatar/${userId}/image/happy`)).status, 404)
})

test('同一张状态图被别的请求认领时不会重复调用接口', async () => {
  const { create, next, supabase, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  // 模拟另一个请求在读状态和认领之间抢先认领。
  let raced = false
  const racingFetch = imageStub()
  const originalInsert = supabase.from
  supabase.from = (table) => {
    const query = originalInsert(table)
    if (table === 'avatar_image' && !raced) {
      const realInsert = query.insert.bind(query)
      query.insert = (row) => {
        raced = true
        return { then: async (resolve) => {
          await originalInsert('avatar_image').insert({ user_id: userId, state: row.state, status: 'pending' })
          resolve(await realInsert(row))
        } }
      }
    }
    return query
  }
  const response = await next(racingFetch)
  supabase.from = originalInsert
  assert.equal(response.status, 200)
  assert.equal(racingFetch.calls.length, 0)
  const { avatar } = await response.json()
  assert.equal(avatar.states.happy, 'pending')
})

test('接口暂时没配置时状态图保持等待，不记为失败', async () => {
  const configured = await setup()
  await configured.create(photoBody(), { fetchImpl: imageStub() })
  const unconfigured = await handleApp({
    request: new Request(`http://local.test/api/avatar/${configured.userId}/next-state`, { method: 'POST' }),
    supabase: configured.supabase,
    env: envFrom({}),
  })
  const { avatar } = await unconfigured.json()
  assert.equal(avatar.states.happy, 'waiting')
  assert.equal(avatar.remaining, AVATAR_STATES.length)
})

test('超过形象每日上限返回 429，且不影响文字额度', async () => {
  const { create, next, supabase } = await setup({ ...IMAGE_ENV, IMAGE_DAILY_LIMIT_PER_USER: '1' })
  const fetchImpl = imageStub()
  await create(photoBody(), { fetchImpl })
  assert.equal((await next(fetchImpl)).status, 429)
  assert.equal(fetchImpl.calls.length, 1)
  const { data } = await supabase.from('ai_usage').select('bucket')
  assert.ok(data.every((row) => row.bucket.startsWith('img:')))
})

test('换 userId 绕不过形象的 IP 上限', async () => {
  const supabase = await openLocalDb(tempDbPath())
  const env = envFrom({ ...IMAGE_ENV, IMAGE_DAILY_LIMIT_PER_IP: '1' })
  const attempt = async () => {
    const userId = randomUUID()
    await supabase.from('app_user').insert({ id: userId })
    return handleApp({
      request: new Request('http://local.test/api/avatar', {
        method: 'POST',
        headers: { 'x-real-ip': '203.0.113.7' },
        body: JSON.stringify({ userId, ...photoBody() }),
      }),
      supabase,
      env,
      fetchImpl: imageStub(),
    })
  }
  assert.equal((await attempt()).status, 200)
  assert.equal((await attempt()).status, 429)
})

test('图片接口：非法 ID、未知状态、未生成的图都拿不到', async () => {
  const { create, call, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  assert.equal((await call("/avatar/x'%20OR%201=1/image/base")).status, 400)
  assert.equal((await call(`/avatar/${userId}/image/secret`)).status, 404)
  assert.equal((await call(`/avatar/${userId}/image/happy`)).status, 404)
  assert.equal((await call(`/avatar/${randomUUID()}/image/base`)).status, 404)
})

test('档案接口带上形象状态，但不返回图片内容', async () => {
  const { create, call, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  const text = await (await call(`/profile/${userId}`)).text()
  assert.ok(!text.includes(pngBase64()))
  assert.equal(JSON.parse(text).data.avatar.remaining, AVATAR_STATES.length)
})

test('删除用户时形象图片一起删除', async () => {
  const { create, supabase, userId } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  assert.equal((await supabase.from('avatar_image').select('state').eq('user_id', userId)).data.length, 1)
  await supabase.from('app_user').delete().eq('id', userId)
  assert.equal((await supabase.from('avatar_image').select('state').eq('user_id', userId)).data.length, 0)
  assert.equal((await supabase.from('avatar').select('user_id').eq('user_id', userId)).data.length, 0)
})

test('健康检查报告形象接口状态，但没配置不算故障', async () => {
  const { call } = await setup({})
  const response = await call('/health')
  assert.equal(response.status, 200)
  assert.equal((await response.json()).image, 'not_configured')
})

const arkError = (status, code, message = 'sk-secret detail from vendor') => () => Response.json({ error: { code, message } }, { status })

test('请求格式符合火山方舟：默认 1024x1024、带水印、要 base64，不发送文档没有的参数', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub()
  await create(photoBody(), { fetchImpl })
  const body = fetchImpl.calls[0].body
  assert.equal(fetchImpl.calls[0].url, 'https://image.test/v1/images/generations')
  assert.equal(body.size, '1024x1024')
  assert.equal(body.watermark, true)
  assert.equal(body.response_format, 'b64_json')
  assert.equal(body.model, 'image-model')
  assert.equal(body.n, undefined)
  assert.deepEqual(Object.keys(body).sort(), ['image', 'model', 'prompt', 'response_format', 'size', 'watermark'])
})

test('水印和尺寸可以配置', async () => {
  const { create } = await setup({ ...IMAGE_ENV, IMAGE_WATERMARK: 'false', IMAGE_SIZE: '1K' })
  const fetchImpl = imageStub()
  await create(photoBody(), { fetchImpl })
  assert.equal(fetchImpl.calls[0].body.watermark, false)
  assert.equal(fetchImpl.calls[0].body.size, '1K')
})

test('基础形象和状态图可以用不同模型；不配状态图模型时用同一个', async () => {
  const split = await setup({ ...IMAGE_ENV, IMAGE_MODEL_STATE: 'flash-model' })
  const fetchImpl = imageStub()
  await split.create(photoBody(), { fetchImpl })
  await split.next(fetchImpl)
  assert.deepEqual(fetchImpl.calls.map((c) => c.body.model), ['image-model', 'flash-model'])

  const same = await setup()
  const sameFetch = imageStub()
  await same.create(photoBody(), { fetchImpl: sameFetch })
  await same.next(sameFetch)
  assert.deepEqual(sameFetch.calls.map((c) => c.body.model), ['image-model', 'image-model'])
})

test('被内容审核拦截：不重试，告诉用户换照片，日志只有错误码', async () => {
  for (const code of ['OutputImageSensitiveContentDetected', 'InputImageSensitiveContentDetected', 'OutputImageSensitiveContentDetected.DeepFake', 'InputImageRiskDetection']) {
    const { create, supabase } = await setup()
    const fetchImpl = imageStub([arkError(400, code)])
    const logged = []
    const original = console.error
    console.error = (...args) => logged.push(args)
    let result
    try {
      result = await (await create(photoBody(), { fetchImpl })).json()
    } finally {
      console.error = original
    }
    assert.equal(fetchImpl.calls.length, 1, code)
    assert.deepEqual({ generated: result.generated, reason: result.reason }, { generated: false, reason: 'rejected' })
    assert.ok(JSON.stringify(logged).includes(code))
    assert.ok(!JSON.stringify(logged).includes('sk-secret'))
    assert.equal((await supabase.from('avatar').select('*')).data.length, 0)
  }
})

test('参数错误不重试；限流和服务端错误重试一次', async () => {
  const cases = [
    [arkError(400, 'InvalidParameter'), 1, 'unavailable'],
    [arkError(401, 'AuthenticationError'), 1, 'unavailable'],
    [arkError(403, 'AccountOverdueError'), 1, 'unavailable'],
    [arkError(429, 'ModelAccountIpmRateLimitExceeded'), 2, 'unavailable'],
    [arkError(500, 'InternalServiceError'), 2, 'unavailable'],
  ]
  for (const [reply, calls, reason] of cases) {
    const { create } = await setup()
    const fetchImpl = imageStub([reply])
    const result = await (await create(photoBody(), { fetchImpl })).json()
    assert.equal(fetchImpl.calls.length, calls)
    assert.equal(result.reason, reason)
  }
})

test('厂商错误码格式异常时不写进日志', async () => {
  const { create } = await setup()
  const fetchImpl = imageStub([arkError(500, 'evil code with spaces <script>')])
  const logged = []
  const original = console.error
  console.error = (...args) => logged.push(args)
  try {
    await create(photoBody(), { fetchImpl })
  } finally {
    console.error = original
  }
  assert.ok(!JSON.stringify(logged).includes('evil'))
})

test('状态图被审核拦截：记为失败且不重试', async () => {
  const { create, next } = await setup()
  await create(photoBody(), { fetchImpl: imageStub() })
  const fetchImpl = imageStub([arkError(400, 'OutputImageSensitiveContentDetected')])
  const { avatar } = await (await next(fetchImpl)).json()
  assert.equal(avatar.states.happy, 'failed')
  assert.equal(fetchImpl.calls.length, 1)
})

// 重画形象（SPEC 补充 v1.20）
const imageBytesOf = async (call, userId, version) => {
  const response = await call(`/avatar/${userId}/image/base?v=${encodeURIComponent(version)}`)
  return Buffer.from(await response.arrayBuffer()).toString()
}

test('重画：新形象画好后替换旧的，状态图清空重画，图片地址的版本变了', async () => {
  const { create, next, call, userId, supabase } = await setup()
  const first = await (await create({ mode: 'text', description: '短发' }, { fetchImpl: imageStub([() => Response.json({ data: [{ b64_json: pngBase64('old-look') }] })]) })).json()
  await next(imageStub())
  assert.ok((await supabase.from('avatar_image').select('state').eq('user_id', userId)).data.length >= 2)

  // 不带 replace：仍然返回旧的，不调用接口
  const noop = imageStub()
  await create({ mode: 'text', description: '长发' }, { fetchImpl: noop })
  assert.equal(noop.calls.length, 0)

  await new Promise((resolve) => setTimeout(resolve, 1100))
  const redraw = imageStub([() => Response.json({ data: [{ b64_json: pngBase64('new-look') }] })])
  const second = await (await create({ mode: 'text', description: '长发', replace: true }, { fetchImpl: redraw })).json()
  assert.equal(redraw.calls.length, 1)
  assert.equal(second.generated, true)
  assert.notEqual(second.avatar.version, first.avatar.version)
  assert.equal(second.avatar.remaining, AVATAR_STATES.length)
  assert.match(await imageBytesOf(call, userId, second.avatar.version), /new-look/)
})

test('重画失败时旧形象保持不变', async () => {
  const { create, call, userId } = await setup()
  const first = await (await create({ mode: 'text', description: '短发' }, { fetchImpl: imageStub([() => Response.json({ data: [{ b64_json: pngBase64('old-look') }] })]) })).json()
  const failing = imageStub([() => new Response('boom', { status: 500 })])
  const result = await (await create({ mode: 'text', description: '长发', replace: true }, { fetchImpl: failing })).json()
  assert.equal(result.generated, false)
  assert.match(await imageBytesOf(call, userId, first.avatar.version), /old-look/)
})

test('重画也可以换成预设形象', async () => {
  const { create } = await setup()
  await create({ mode: 'text', description: '短发' }, { fetchImpl: imageStub() })
  const result = await (await create({ mode: 'preset', presetId: 'cat', replace: true })).json()
  assert.equal(result.avatar.presetId, 'cat')
})

test('每人每天最多重画 3 次', async () => {
  const { create } = await setup()
  await create({ mode: 'preset', presetId: 'cat' })
  const statuses = []
  for (let i = 0; i < 4; i++) statuses.push((await create({ mode: 'preset', presetId: i % 2 ? 'cat' : 'bear', replace: true })).status)
  assert.deepEqual(statuses, [200, 200, 200, 429])
})
