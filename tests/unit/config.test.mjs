import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../../functions/config.mjs'
import { GRADES } from '../../functions/options.mjs'
import { hasCrisisSignal } from '../../functions/safety.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const run = promisify(execFile)

test('缺配置时列出变量名，并且没有写死的厂商默认值', () => {
  const config = loadConfig(() => undefined)
  assert.deepEqual(config.missing, ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL_FAST', 'AI_MODEL_STANDARD', 'AI_MODEL_VISION'])
  assert.equal(config.ai.baseUrl, '')
  assert.equal(config.ai.models.vision, '')
})

test('配置来自环境变量，上限可覆盖', () => {
  const config = loadConfig(envFrom({ AI_DAILY_LIMIT_PER_USER: '3', ALLOWED_ORIGINS: 'https://a.test, https://b.test' }))
  assert.deepEqual(config.missing, [])
  assert.equal(config.limits.perUser, 3)
  assert.deepEqual(config.allowedOrigins, ['https://a.test', 'https://b.test'])
  assert.equal(config.debugRoutes, false)
})

test('本地入口缺配置时退出，只打印变量名不打印值', async () => {
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, AI_API_KEY: 'fake-secret-value', DATABASE_URL: tempDbPath() }
  await assert.rejects(
    run(process.execPath, [path.join(ROOT, 'src/server/index.mjs')], { env, cwd: path.dirname(env.DATABASE_URL) }),
    (error) => {
      assert.equal(error.code, 1)
      assert.ok(error.stderr.includes('AI_BASE_URL'))
      assert.ok(!error.stderr.includes('AI_API_KEY'))
      assert.ok(!error.stderr.includes('fake-secret-value'))
      return true
    },
  )
})

test('本地入口能读到只写在 .env 文件里的配置', async () => {
  const dir = path.dirname(tempDbPath())
  fs.writeFileSync(path.join(dir, '.env'), [
    'AI_BASE_URL=http://127.0.0.1:9/v1',
    'AI_API_KEY=fake-from-dotenv',
    'AI_MODEL_FAST=f',
    'AI_MODEL_STANDARD=s',
    'AI_MODEL_VISION=v',
    'PORT=0',
    `DATABASE_URL=${path.join(dir, 'from-dotenv.db')}`,
  ].join('\n'))
  const script = `
    import { spawn } from 'node:child_process';
    const child = spawn(process.execPath, [${JSON.stringify(path.join(ROOT, 'src/server/index.mjs'))}], { cwd: ${JSON.stringify(dir)}, env: { PATH: process.env.PATH, HOME: process.env.HOME, DOTENV_CONFIG_QUIET: 'true' } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; if (out.includes('已启动')) { child.kill(); } });
    child.stderr.on('data', (d) => { out += d; });
    child.on('exit', () => { console.log(out); process.exit(0); });
    setTimeout(() => child.kill(), 8000);
  `
  const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script])
  assert.ok(stdout.includes('已启动'), stdout)
  assert.ok(!stdout.includes('缺少环境变量'), stdout)
  assert.ok(fs.existsSync(path.join(dir, 'from-dotenv.db')), 'DATABASE_URL 来自 .env')
})

test('形象配置：默认尺寸满足火山方舟下限，水印默认开启，状态图模型默认同基础模型', () => {
  const defaults = loadConfig(envFrom({ IMAGE_MODEL: 'pro' }))
  assert.equal(defaults.image.size, '1024x1024')
  const [width, height] = defaults.image.size.split('x').map(Number)
  assert.ok(width * height >= 921600)
  assert.equal(defaults.image.watermark, true)
  assert.equal(defaults.image.stateModel, 'pro')
  assert.equal(loadConfig(envFrom({ IMAGE_MODEL: 'pro', IMAGE_MODEL_STATE: 'flash' })).image.stateModel, 'flash')
  assert.equal(loadConfig(envFrom({ IMAGE_WATERMARK: 'false' })).image.watermark, false)
})

test('年级选项无重复且包含大三', () => {
  assert.equal(new Set(GRADES).size, GRADES.length)
  assert.ok(GRADES.includes('大三'))
})

test('危机信号检测', () => {
  for (const text of ['我不想活了', '有时候 想 死', '想结束自己的生命', '我想 kill myself']) {
    assert.equal(hasCrisisSignal(text), true, text)
  }
  for (const text of ['想做教育产品的产品经理', '', undefined, 123]) {
    assert.equal(hasCrisisSignal(text), false, String(text))
  }
})
