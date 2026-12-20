import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import initSqlJs from 'sql.js'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { tempDbPath } from '../helpers.mjs'

// SPEC「数据模型」（含补充 v1.3）要求的字段；实际表可以多 created_at 等通用字段。
const SPEC_COLUMNS = {
  app_user: ['id', 'nickname', 'grade', 'major', 'is_working', 'goal_5y', 'goal_5y_detail', 'pain_point', 'first_letter', 'timezone', 'sleep_window', 'commute_window', 'is_demo'],
  avatar: ['user_id', 'base_image_url', 'state_images', 'style_desc'],
  skill: ['id', 'user_id', 'name', 'description', 'level', 'evidence_count'],
  // 时间列不用关键字作列名（SPEC 补充 v1.16）
  course_block: ['id', 'user_id', 'weekday', 'start_time', 'end_time', 'title', 'location', 'source'],
  inbox_item: ['id', 'user_id', 'raw_text', 'image_url', 'created_at', 'parsed'],
  task: ['id', 'user_id', 'title', 'type', 'deadline', 'deadline_confirmed', 'est_minutes', 'skill_id', 'source_inbox_id', 'quote', 'is_habit', 'status'],
  time_block: ['id', 'task_id', 'block_date', 'start_time', 'end_time', 'starter_pack', 'pregen_at'],
  action_log: ['id', 'time_block_id', 'pushed_at', 'slot', 'type', 'size_minutes', 'started', 'started_at', 'completed', 'skip_reason', 'is_simulated'],
  evidence: ['id', 'user_id', 'task_id', 'skill_id', 'summary', 'resume_line', 'attachment_url', 'created_at'],
  weekly_review: ['id', 'user_id', 'week_start', 'stats', 'letter_text', 'next_three', 'printed'],
}

async function readDb(dbPath) {
  const SQL = await initSqlJs()
  return new SQL.Database(fs.readFileSync(dbPath))
}

test('实际表结构符合 SPEC', async () => {
  const dbPath = tempDbPath()
  ;(await openLocalDb(dbPath)).close()
  const db = await readDb(dbPath)
  for (const [table, expected] of Object.entries(SPEC_COLUMNS)) {
    const actual = db.exec(`PRAGMA table_info("${table}")`)[0].values.map((row) => row[1])
    for (const column of expected) assert.ok(actual.includes(column), `${table}.${column}`)
  }
})

test('常用查询列都有索引', async () => {
  const dbPath = tempDbPath()
  ;(await openLocalDb(dbPath)).close()
  const db = await readDb(dbPath)
  const names = db.exec("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'")[0].values.flat()
  for (const name of ['idx_skill_user', 'idx_task_user', 'idx_time_block_task', 'idx_action_log_time_block', 'idx_evidence_user']) {
    assert.ok(names.includes(name), name)
  }
})

async function seedUser(db, id) {
  const must = async (query) => assert.equal((await query).error, null)
  await must(db.from('app_user').insert({ id, is_working: true }))
  await must(db.from('avatar').insert({ user_id: id, base_image_url: 'a.png' }))
  await must(db.from('skill').insert({ id: `${id}-s`, user_id: id, name: 'n' }))
  await must(db.from('course_block').insert({ id: `${id}-c`, user_id: id, weekday: 1, start_time: '08:00', end_time: '09:00', title: 't', source: 'manual' }))
  await must(db.from('inbox_item').insert({ id: `${id}-i`, user_id: id, raw_text: 'r' }))
  await must(db.from('task').insert({ id: `${id}-t`, user_id: id, title: 't', type: 'other', est_minutes: 10, skill_id: `${id}-s`, source_inbox_id: `${id}-i`, quote: 'q' }))
  await must(db.from('time_block').insert({ id: `${id}-b`, task_id: `${id}-t`, block_date: '2026-11-09', start_time: '10:00', end_time: '10:30' }))
  await must(db.from('action_log').insert({ id: `${id}-l`, time_block_id: `${id}-b`, pushed_at: 'now', slot: 'morning', type: 'other', size_minutes: 10 }))
  await must(db.from('evidence').insert({ id: `${id}-e`, user_id: id, task_id: `${id}-t`, skill_id: `${id}-s`, summary: 's' }))
  await must(db.from('weekly_review').insert({ id: `${id}-w`, user_id: id, week_start: '2026-11-02', stats: '{}', letter_text: 'l', next_three: '[]' }))
}

const countAll = async (db, id) => {
  const ids = { app_user: 'id', avatar: 'user_id', skill: 'user_id', course_block: 'user_id', inbox_item: 'user_id', task: 'user_id', evidence: 'user_id', weekly_review: 'user_id' }
  const counts = {}
  for (const [table, column] of Object.entries(ids)) {
    counts[table] = (await db.from(table).select('*').eq(column, id)).data.length
  }
  counts.time_block = (await db.from('time_block').select('*').eq('task_id', `${id}-t`)).data.length
  counts.action_log = (await db.from('action_log').select('*').eq('time_block_id', `${id}-b`)).data.length
  return counts
}

test('删除一个用户：10 张表里该用户的记录全部清空，另一用户不受影响', async () => {
  const db = await openLocalDb(tempDbPath())
  await seedUser(db, 'alice')
  await seedUser(db, 'bob')
  assert.ok(Object.values(await countAll(db, 'alice')).every((n) => n === 1))

  assert.equal((await db.from('app_user').delete().eq('id', 'alice')).error, null)

  assert.ok(Object.values(await countAll(db, 'alice')).every((n) => n === 0))
  assert.ok(Object.values(await countAll(db, 'bob')).every((n) => n === 1))
})

test('外键约束在多次写入（落盘）之后依然生效', async () => {
  const db = await openLocalDb(tempDbPath())
  await db.from('app_user').insert({ id: 'alice' })
  await db.from('app_user').insert({ id: 'bob' })
  const { error } = await db.from('skill').insert({ id: 's', user_id: 'nobody', name: 'n' })
  assert.equal(error?.code, '23503')
})

test('多行写入失败时整体回滚', async () => {
  const db = await openLocalDb(tempDbPath())
  await db.from('app_user').insert({ id: 'alice' })
  const { error } = await db.from('skill').insert([
    { id: 's1', user_id: 'alice', name: 'n' },
    { id: 's2', user_id: 'nobody', name: 'n' },
  ])
  assert.ok(error)
  assert.equal((await db.from('skill').select('*')).data.length, 0)
})

test('旧版数据库迁移后数据不丢失，并生成备份', async () => {
  const dbPath = tempDbPath()
  const SQL = await initSqlJs()
  const legacy = new SQL.Database()
  legacy.exec(`
    CREATE TABLE user (id TEXT PRIMARY KEY, nickname TEXT, grade TEXT, major TEXT, is_working INTEGER NOT NULL DEFAULT 0,
      goal_5y TEXT, goal_5y_detail TEXT, pain_point TEXT, first_letter TEXT, timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
      sleep_window TEXT, commute_window TEXT, is_demo INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE skill (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES user(id), name TEXT NOT NULL, description TEXT,
      level INTEGER NOT NULL DEFAULT 0, evidence_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE task (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES user(id), title TEXT NOT NULL, type TEXT NOT NULL,
      deadline TEXT, deadline_confirmed INTEGER NOT NULL DEFAULT 0, est_minutes INTEGER NOT NULL, skill_id TEXT, source_inbox_id TEXT,
      is_habit INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL DEFAULT (datetime('now')));
    INSERT INTO user (id, grade, first_letter) VALUES ('old-user', '大一', '旧信件');
    INSERT INTO skill (id, user_id, name) VALUES ('old-skill', 'old-user', '旧能力');
    INSERT INTO task (id, user_id, title, type, est_minutes) VALUES ('old-task', 'old-user', '旧任务', 'other', 10);
  `)
  fs.writeFileSync(dbPath, Buffer.from(legacy.export()))
  legacy.close()

  const db = await openLocalDb(dbPath)
  const user = (await db.from('app_user').select('*').eq('id', 'old-user').maybeSingle()).data
  assert.equal(user.first_letter, '旧信件')
  assert.equal((await db.from('skill').select('*').eq('id', 'old-skill').maybeSingle()).data.name, '旧能力')
  const task = (await db.from('task').select('*').eq('id', 'old-task').maybeSingle()).data
  assert.equal(task.title, '旧任务')
  assert.equal(task.quote, null)
  assert.ok(fs.existsSync(`${dbPath}.legacy-backup`))

  // 迁移后已有级联能力；重复打开不会再次迁移。
  db.close()
  const reopened = await openLocalDb(dbPath)
  await reopened.from('app_user').delete().eq('id', 'old-user')
  assert.equal((await reopened.from('skill').select('*').eq('id', 'old-skill')).data.length, 0)
})

test('按旧表名 user 建过的本地库：打开时改名为 app_user，数据和级联都保留', async () => {
  const dbPath = tempDbPath()
  const db = await openLocalDb(dbPath)
  await db.from('app_user').insert({ id: 'alice', grade: '大二' })
  await db.from('skill').insert({ id: 's1', user_id: 'alice', name: '能力' })
  await db.from('pair_code').insert({ code: '123456', user_id: 'alice', expires_at: '2099-01-01T00:00:00Z' })
  db.close()

  // 退回改名前的样子：迁移都记为执行过，但用户表还叫 user。
  const SQL = await initSqlJs()
  const raw = new SQL.Database(fs.readFileSync(dbPath))
  raw.exec('ALTER TABLE app_user RENAME TO "user"')
  assert.ok(raw.exec("SELECT sql FROM sqlite_master WHERE name = 'skill'")[0].values[0][0].includes('"user"'))
  fs.writeFileSync(dbPath, Buffer.from(raw.export()))
  raw.close()

  const reopened = await openLocalDb(dbPath)
  assert.equal((await reopened.from('app_user').select('grade').eq('id', 'alice').maybeSingle()).data.grade, '大二')
  // 外键跟着改到了 app_user：删用户时能力和配对码一起删掉，插入不存在的用户会被拒绝。
  assert.equal((await reopened.from('skill').insert({ id: 's2', user_id: 'nobody', name: 'x' })).error.code, '23503')
  await reopened.from('app_user').delete().eq('id', 'alice')
  assert.deepEqual((await reopened.from('skill').select('id')).data, [])
  assert.deepEqual((await reopened.from('pair_code').select('code')).data, [])
})

test('重复迁移是安全的', async () => {
  const dbPath = tempDbPath()
  const first = await openLocalDb(dbPath)
  await first.from('app_user').insert({ id: 'alice' })
  first.close()
  const second = await openLocalDb(dbPath)
  assert.equal((await second.from('app_user').select('*')).data.length, 1)
})

test('按旧列名 start/end/date 建过的本地库：打开时改成 start_time/end_time/block_date，数据保留', async () => {
  const dbPath = tempDbPath()
  const db = await openLocalDb(dbPath)
  await db.from('app_user').insert({ id: 'alice' })
  await db.from('course_block').insert({ id: 'c1', user_id: 'alice', weekday: 0, start_time: '08:00', end_time: '09:40', title: '用户研究', source: 'manual' })
  await db.from('task').insert({ id: 't1', user_id: 'alice', title: '报告', type: 'paper', est_minutes: 30 })
  await db.from('time_block').insert({ id: 'b1', task_id: 't1', block_date: '2026-11-10', start_time: '14:00', end_time: '14:20' })
  db.close()

  // 退回改名前的样子
  const SQL = await initSqlJs()
  const raw = new SQL.Database(fs.readFileSync(dbPath))
  raw.exec(`ALTER TABLE course_block RENAME COLUMN start_time TO "start"; ALTER TABLE course_block RENAME COLUMN end_time TO "end";
    ALTER TABLE time_block RENAME COLUMN block_date TO date; ALTER TABLE time_block RENAME COLUMN start_time TO "start"; ALTER TABLE time_block RENAME COLUMN end_time TO "end";`)
  fs.writeFileSync(dbPath, Buffer.from(raw.export()))
  raw.close()

  const reopened = await openLocalDb(dbPath)
  const course = (await reopened.from('course_block').select('*').eq('id', 'c1').maybeSingle()).data
  assert.equal(course.start_time, '08:00')
  assert.equal(course.end_time, '09:40')
  const block = (await reopened.from('time_block').select('*').eq('id', 'b1').maybeSingle()).data
  assert.deepEqual([block.block_date, block.start_time, block.end_time], ['2026-11-10', '14:00', '14:20'])
  assert.ok(!('start' in course) && !('date' in block))
})
