// 本地开发入口：运行和线上相同的 functions/handler.mjs，数据库换成本地 SQLite。
import 'dotenv/config'
import { serve } from '@hono/node-server'
import { loadConfig } from '../../functions/config.mjs'
import { handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from './local-db.mjs'

const env = (name) => process.env[name]

const { missing } = loadConfig(env)
if (missing.length > 0) {
  console.error(`缺少环境变量：${missing.join(', ')}。请参考 .env.example 配置。`)
  process.exit(1)
}

const supabase = await openLocalDb(process.env.DATABASE_URL || './dev.db')
const port = Number(process.env.PORT) || 3000

serve({ fetch: (request) => handleApp({ request, supabase, env }), port }, () => {
  console.log(`本地 API 已启动：http://localhost:${port}/api/health`)
})
