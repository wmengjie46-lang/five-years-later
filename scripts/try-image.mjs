// 形象生成实测：直接用 .env 里的 IMAGE_* 配置调用真实接口，结果存到 dev/image-trials/（不进版本库）。
// 走的是产品同一个 generateImage 和同一套提示词，所以这里看到的效果就是用户会看到的效果。
// 不打印 key，不复制你的照片；照片只在这次请求里发给厂商。
//
// 用法：
//   npm run try:image -- --text "短发、戴圆框眼镜、爱穿卫衣的女生"
//   npm run try:image -- --photo ~/Desktop/me.jpg
//   npm run try:image -- --text "..." --states all --goal "成为游戏策划"
//   npm run try:image -- --text "..." --states none        只生成基础形象
import 'dotenv/config'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { loadConfig } from '../functions/config.mjs'
import { AVATAR_STATES, generateImage, parsePhoto, photoPrompt, statePrompt, textPrompt, toDataUrl } from '../functions/image.mjs'

const { values } = parseArgs({
  options: {
    text: { type: 'string' },
    photo: { type: 'string' },
    states: { type: 'string', default: 'happy,stage1' },
    goal: { type: 'string', default: '' },
  },
})

function fail(message) {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

const config = loadConfig((name) => process.env[name])
if (!config.image.configured) {
  const missing = ['IMAGE_BASE_URL', 'IMAGE_API_KEY', 'IMAGE_MODEL'].filter((name) => !process.env[name])
  fail(`.env 里还缺：${missing.join('、')}。照 .env.example 填好再跑。`)
}
if (!values.text === !values.photo) fail('--text 和 --photo 二选一，必须给一个。')

const states = values.states === 'all' ? AVATAR_STATES : values.states === 'none' ? [] : values.states.split(',').map((s) => s.trim())
const unknown = states.filter((s) => !AVATAR_STATES.includes(s))
if (unknown.length) fail(`不认识的状态：${unknown.join('、')}。可选：${AVATAR_STATES.join('、')}、all、none`)

let reference
if (values.photo) {
  const path = resolve(values.photo.replace(/^~(?=\/)/, process.env.HOME))
  const mime = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[extname(path).toLowerCase()]
  if (!mime) fail('照片只支持 jpg / png / webp。')
  const bytes = await readFile(path).catch(() => fail(`读不到照片：${path}`))
  // 和产品同一个校验和同一个 3MB 上限。
  reference = parsePhoto(`data:${mime};base64,${bytes.toString('base64')}`, 3 * 1024 * 1024)
  if (!reference) fail('照片不合格：超过 3MB，或者文件内容和扩展名对不上。')
}

const outDir = join('dev', 'image-trials', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19))
await mkdir(outDir, { recursive: true })

const ERROR_HINTS = {
  rejected: '被内容审核拦下了（换张照片或换个说法）',
  timeout: `超时（超过 IMAGE_TIMEOUT_MS=${config.image.timeoutMs}ms）`,
  upstream_error: '接口报错，看上面 image_call_failed 那行的 status 和 vendorCode',
  invalid_response: '接口返回了，但里面没有可用的图片',
}

const results = []
async function run(name, model, options) {
  process.stdout.write(`生成 ${name.padEnd(6)}（${model}）… `)
  const started = Date.now()
  const { image, error } = await generateImage(config, options)
  const seconds = ((Date.now() - started) / 1000).toFixed(1)
  if (!image) {
    console.log(`失败，${seconds}s：${ERROR_HINTS[error] || error}`)
    results.push({ name, model, seconds, prompt: options.prompt, error: ERROR_HINTS[error] || error })
    return null
  }
  const file = `${name}.${image.mime.split('/')[1]}`
  await writeFile(join(outDir, file), Buffer.from(image.base64, 'base64'))
  console.log(`成功，${seconds}s → ${file}`)
  results.push({ name, model, seconds, prompt: options.prompt, file })
  return image
}

console.log(`\n接口：${config.image.baseUrl}　尺寸：${config.image.size}　角标：${config.image.watermark ? '开' : '关'}\n`)

const base = await run('base', config.image.model, {
  prompt: values.photo ? photoPrompt() : textPrompt(values.text),
  reference,
})

if (base) {
  for (const state of states) {
    await run(state, config.image.stateModel, {
      prompt: statePrompt(state, values.goal),
      reference: toDataUrl(base),
      purpose: 'state',
    })
  }
} else if (states.length) {
  console.log('基础形象没出来，状态图跳过（产品里也是这样）。')
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const cards = results
  .map((r) => `<figure>${r.file ? `<img src="${r.file}">` : `<div class="err">${escape(r.error)}</div>`}
<figcaption><b>${r.name}</b> · ${r.seconds}s · ${escape(r.model)}<p>${escape(r.prompt)}</p></figcaption></figure>`)
  .join('\n')
await writeFile(
  join(outDir, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>形象实测</title>
<style>body{font:14px system-ui;margin:24px;background:#faf8f5}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
figure{margin:0;background:#fff;border-radius:12px;padding:12px;box-shadow:0 1px 3px #0002}img{width:100%;border-radius:8px}
p{color:#666;font-size:12px}.err{aspect-ratio:1;display:grid;place-items:center;background:#fee;color:#a00;border-radius:8px;padding:12px}</style>
<h2>形象实测 · ${values.photo ? '照片' : '文字描述'}</h2>
<main>${cards}</main>`,
)

console.log(`\n对比页：${resolve(outDir, 'index.html')}\n`)
process.exit(results.some((r) => r.error) ? 1 : 0)
