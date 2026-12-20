// 本地开发用的 SQLite 数据库，对外提供和线上 Supabase 客户端相同的调用方式，
// 这样 functions/ 里的业务代码本地和线上是同一份。只实现业务用到的那部分接口。
import fs from 'node:fs'
import initSqlJs from 'sql.js'
import { applyMigrations } from './migrate.mjs'

const IDENTIFIER = /^[a-z_][a-z0-9_]*$/

function ident(name) {
  if (!IDENTIFIER.test(name)) throw new Error('invalid_identifier')
  return `"${name}"`
}

function toSqlValue(value) {
  if (value === undefined) return null
  if (typeof value === 'boolean') return value ? 1 : 0
  return value
}

function toError(error) {
  const message = String(error?.message ?? error)
  let code = 'SQLITE_ERROR'
  if (message.includes('UNIQUE constraint')) code = '23505'
  if (message.includes('FOREIGN KEY constraint')) code = '23503'
  return { code, message }
}

class Query {
  constructor(store, table) {
    this.store = store
    this.table = table
    this.action = 'select'
    this.columns = '*'
    this.filters = []
    this.rowLimit = null
    this.single = false
  }

  select(columns = '*') {
    this.columns = columns
    return this
  }

  insert(rows) {
    this.action = 'insert'
    this.rows = Array.isArray(rows) ? rows : [rows]
    return this
  }

  upsert(rows, { onConflict } = {}) {
    this.action = 'upsert'
    this.rows = Array.isArray(rows) ? rows : [rows]
    this.conflict = onConflict.split(',').map((c) => c.trim())
    return this
  }

  update(values) {
    this.action = 'update'
    this.values = values
    return this
  }

  delete() {
    this.action = 'delete'
    return this
  }

  eq(column, value) {
    this.filters.push({ sql: `${ident(column)} = ?`, params: [toSqlValue(value)] })
    return this
  }

  in(column, values) {
    this.filters.push({ sql: `${ident(column)} IN (${values.map(() => '?').join(', ')})`, params: values.map(toSqlValue) })
    return this
  }

  limit(count) {
    this.rowLimit = Number(count)
    return this
  }

  maybeSingle() {
    this.single = true
    return this
  }

  whereClause() {
    if (this.filters.length === 0) return { sql: '', params: [] }
    return {
      sql: ` WHERE ${this.filters.map((f) => f.sql).join(' AND ')}`,
      params: this.filters.flatMap((f) => f.params),
    }
  }

  runSelect() {
    const where = this.whereClause()
    const columns = this.columns === '*' ? '*' : this.columns.split(',').map((c) => ident(c.trim())).join(', ')
    const limit = this.rowLimit === null ? '' : ` LIMIT ${this.rowLimit}`
    const statement = this.store.db.prepare(`SELECT ${columns} FROM ${ident(this.table)}${where.sql}${limit}`)
    try {
      statement.bind(where.params)
      const rows = []
      while (statement.step()) rows.push(statement.getAsObject())
      return this.single ? (rows[0] ?? null) : rows
    } finally {
      statement.free()
    }
  }

  runWrite() {
    const { db } = this.store
    db.exec('BEGIN')
    try {
      if (this.action === 'delete') {
        const where = this.whereClause()
        db.run(`DELETE FROM ${ident(this.table)}${where.sql}`, where.params)
      } else if (this.action === 'update') {
        const where = this.whereClause()
        const columns = Object.keys(this.values)
        const assignments = columns.map((c) => `${ident(c)} = ?`).join(', ')
        db.run(`UPDATE ${ident(this.table)} SET ${assignments}${where.sql}`, [...columns.map((c) => toSqlValue(this.values[c])), ...where.params])
      } else {
        for (const row of this.rows) {
          const columns = Object.keys(row)
          let sql = `INSERT INTO ${ident(this.table)} (${columns.map(ident).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
          if (this.action === 'upsert') {
            const updates = columns.filter((c) => !this.conflict.includes(c)).map((c) => `${ident(c)} = excluded.${ident(c)}`)
            sql += ` ON CONFLICT (${this.conflict.map(ident).join(', ')}) DO UPDATE SET ${updates.join(', ')}`
          }
          db.run(sql, columns.map((c) => toSqlValue(row[c])))
        }
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    this.store.persist()
    return null
  }

  then(resolve, reject) {
    let result
    try {
      result = { data: this.action === 'select' ? this.runSelect() : this.runWrite(), error: null }
    } catch (error) {
      result = { data: null, error: toError(error) }
    }
    return Promise.resolve(result).then(resolve, reject)
  }
}

export async function openLocalDb(dbPath, { migrate = true } = {}) {
  const SQL = await initSqlJs()
  const db = fs.existsSync(dbPath) ? new SQL.Database(fs.readFileSync(dbPath)) : new SQL.Database()
  db.exec('PRAGMA foreign_keys = ON')

  const store = {
    db,
    persist() {
      fs.writeFileSync(dbPath, Buffer.from(db.export()))
    },
  }

  if (migrate && applyMigrations(db, dbPath)) store.persist()

  return {
    from: (table) => new Query(store, table),
    close: () => db.close(),
  }
}
