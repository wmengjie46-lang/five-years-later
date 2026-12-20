import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { handleApp } from '../../functions/handler.mjs'
import { openLocalDb } from '../../src/server/local-db.mjs'
import { demoFetch } from '../../src/server/demo-ai.mjs'
import { envFrom, tempDbPath } from '../helpers.mjs'

test('演示内容能通过真实校验，并且标明是演示', async () => {
  const supabase = await openLocalDb(tempDbPath())
  const response = await handleApp({
    request: new Request('http://local.test/functions/v1/app/onboarding', {
      method: 'POST',
      body: JSON.stringify({
        userId: randomUUID(),
        grade: '大三',
        major: '设计',
        isWorking: false,
        goal5y: '设计师',
        painPoints: ['英语'],
      }),
    }),
    supabase,
    env: envFrom(),
    fetchImpl: demoFetch,
  })
  assert.equal(response.status, 200)
  const { data } = await response.json()
  assert.equal(data.skills.length, 5)
  assert.ok(data.skills.every((skill) => skill.description.includes('演示内容')))
  assert.ok(data.letter.includes('演示内容'), '不应退回备用信件')
  assert.ok(data.letter.includes('英语'))
})
