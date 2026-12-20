import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations')
const LEGACY_TABLES = ['user', 'avatar', 'skill', 'course_block', 'inbox_item', 'task', 'time_block', 'action_log', 'evidence', 'weekly_review']
// 用户表原来叫 user，是 Postgres 保留字，Qoder Sites 的授权声明不接受，2026-11-11 改名为 app_user（SPEC 补充 v1.13）。
const RENAMED = { user: 'app_user' }
const newName = (table) => RENAMED[table] ?? table
// 列名也不用关键字：平台不接受带引号的列名，而 end 不带引号是语法错误（SPEC 补充 v1.16）。
const RENAMED_COLUMNS = {
  course_block: { start: 'start_time', end: 'end_time' },
  time_block: { date: 'block_date', start: 'start_time', end: 'end_time' },
}
const newColumn = (table, column) => RENAMED_COLUMNS[table]?.[column] ?? column

const scalar = (db, sql, params = []) => db.exec(sql, params)[0]?.values[0]?.[0]
const columnsOf = (db, table) => (db.exec(`PRAGMA table_info("${table}")`)[0]?.values ?? []).map((row) => row[1])
const quoted = (columns) => columns.map((c) => `"${c}"`).join(', ')

// 把旧版（没有外键级联的）本地库重建成新结构，保留所有同名列的数据。
function rebuildLegacyTables(db, initSql) {
  db.exec('PRAGMA foreign_keys = OFF; PRAGMA legacy_alter_table = ON;')
  db.exec('BEGIN')
  try {
    const present = LEGACY_TABLES.filter((t) => scalar(db, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [t]))
    for (const table of present) db.exec(`ALTER TABLE "${table}" RENAME TO "_legacy_${table}"`)
    db.exec(initSql)
    for (const table of present) {
      const next = new Set(columnsOf(db, newName(table)))
      const shared = columnsOf(db, `_legacy_${table}`).filter((c) => next.has(newColumn(table, c)))
      db.exec(`INSERT INTO "${newName(table)}" (${quoted(shared.map((c) => newColumn(table, c)))}) SELECT ${quoted(shared)} FROM "_legacy_${table}"`)
      db.exec(`DROP TABLE "_legacy_${table}"`)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  } finally {
    db.exec('PRAGMA legacy_alter_table = OFF; PRAGMA foreign_keys = ON;')
  }
}

// 返回本次是否有改动。dbPath 只用来在重建旧库前做备份。
export function applyMigrations(db, dbPath) {
  const files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()
  const hasTracking = Boolean(scalar(db, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'"))
  const isLegacy = !hasTracking && Boolean(scalar(db, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'user'"))
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY)')

  let changed = !hasTracking
  // 按旧表名建过的本地库：直接改名。SQLite 会同时更新其他表里指向它的外键。线上从没建过旧名，不需要这一步。
  if (hasTracking) {
    for (const [from, to] of Object.entries(RENAMED)) {
      const exists = (name) => Boolean(scalar(db, "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", [name]))
      if (exists(from) && !exists(to)) {
        db.exec(`ALTER TABLE "${from}" RENAME TO "${to}"`)
        changed = true
      }
    }
    for (const [table, columns] of Object.entries(RENAMED_COLUMNS)) {
      const present = new Set(columnsOf(db, table))
      for (const [from, to] of Object.entries(columns)) {
        if (present.has(from) && !present.has(to)) {
          db.exec(`ALTER TABLE "${table}" RENAME COLUMN "${from}" TO "${to}"`)
          changed = true
        }
      }
    }
  }
  for (const file of files) {
    if (scalar(db, 'SELECT 1 FROM schema_migrations WHERE version = ?', [file])) continue
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8')
    if (isLegacy && file === files[0]) {
      if (dbPath && fs.existsSync(dbPath)) fs.copyFileSync(dbPath, `${dbPath}.legacy-backup`)
      rebuildLegacyTables(db, sql)
    } else {
      db.exec(sql)
    }
    db.run('INSERT INTO schema_migrations (version) VALUES (?)', [file])
    changed = true
  }
  return changed
}
