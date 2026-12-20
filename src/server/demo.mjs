// 本地演示入口（npm run demo）：不读 .env、不联网、不碰 dev.db，AI 换成标明“演示”的固定内容。
// 只监听本机。src/server 不进发布包，线上不会用到这个文件。
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { handleApp } from '../../functions/handler.mjs'
import { demoFetch } from './demo-ai.mjs'
import { openLocalDb } from './local-db.mjs'

const PORT = Number(process.env.PORT) || 4173
const DB_PATH = './demo.db'

const DEMO_ENV = {
  AI_BASE_URL: 'http://demo.invalid/v1',
  AI_API_KEY: 'demo',
  AI_MODEL_FAST: 'demo',
  AI_MODEL_STANDARD: 'demo',
  AI_MODEL_VISION: 'demo',
  IMAGE_BASE_URL: 'http://demo.invalid/v1',
  IMAGE_API_KEY: 'demo',
  IMAGE_MODEL: 'demo',
}
const env = (name) => DEMO_ENV[name]

const supabase = await openLocalDb(DB_PATH)
const api = (c) => handleApp({ request: c.req.raw, supabase, env, fetchImpl: demoFetch })

const app = new Hono()
app.all('/functions/v1/app', api)
app.all('/functions/v1/app/*', api)
app.use('/*', serveStatic({ root: './dist' }))
app.get('/*', serveStatic({ path: './dist/index.html' }))

serve({ fetch: app.fetch, port: PORT, hostname: '127.0.0.1' }, () => {
  console.log(`演示已启动：http://localhost:${PORT}（AI 为固定演示内容，数据存在 ${DB_PATH}）`)
})
