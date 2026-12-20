import 'dotenv/config'
import { openLocalDb } from './local-db.mjs'

const dbPath = process.env.DATABASE_URL || './dev.db'
const db = await openLocalDb(dbPath)
db.close()
console.log(`本地数据库已是最新结构：${dbPath}`)
