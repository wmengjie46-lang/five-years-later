import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const TEST_ENV = {
  AI_BASE_URL: 'http://ai.test/v1',
  AI_API_KEY: 'fake-test-key',
  AI_MODEL_FAST: 'fast-model',
  AI_MODEL_STANDARD: 'standard-model',
  AI_MODEL_VISION: 'vision-model',
  AI_TIMEOUT_MS: '100',
}

export const envFrom = (values = {}) => (name) => ({ ...TEST_ENV, ...values })[name]

export function tempDbPath() {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fyl-test-')), 'test.db')
}

export const completion = (content) => Response.json({ choices: [{ message: { content } }] })

// 替身上游：replies 里每一项是字符串（模型输出）或函数（自定义响应）；用完后重复最后一项。
export function stubFetch(replies) {
  const stub = async (url, init) => {
    stub.calls.push({ url, init, body: init?.body ? JSON.parse(init.body) : undefined })
    const reply = replies[Math.min(stub.calls.length - 1, replies.length - 1)]
    return typeof reply === 'function' ? reply(url, init) : completion(reply)
  }
  stub.calls = []
  return stub
}

export const SKILLS_JSON = JSON.stringify({
  skills: ['能力一', '能力二', '能力三', '能力四', '能力五'].map((name) => ({ name, description: '说明' })),
})
export const LETTER_JSON = JSON.stringify({ letter: '我当年也这样。今天先花十分钟列个清单。' })
