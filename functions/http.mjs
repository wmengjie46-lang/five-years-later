export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function readJsonBody(request, maxBytes) {
  // 先看声明的长度，超大请求不必读进内存；声明可以造假，所以读完再核对一次。
  if (Number(request.headers.get('content-length') || 0) > maxBytes) return { tooLarge: true }
  const text = await request.text()
  if (new TextEncoder().encode(text).length > maxBytes) return { tooLarge: true }
  try {
    const body = JSON.parse(text)
    return body && typeof body === 'object' && !Array.isArray(body) ? { body } : { invalid: true }
  } catch {
    return { invalid: true }
  }
}
