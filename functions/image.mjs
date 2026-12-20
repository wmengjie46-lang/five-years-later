// A3 形象生成。请求格式按火山方舟 /images/generations（Seedream 系列）编写，换厂商时只改这个文件。
// 这里不记录也不返回上游内容和照片；错误只有代码。
export const AVATAR_STATES = ['happy', 'focus', 'tired', 'stage1', 'stage2', 'stage3']

// “宠物”指 Q 版的用户本人，不是动物；写成“宠物”时模型会画出爪子和尾巴（2026-11-10 实测）。
// 背景用均匀的纯绿色：形象要抠成透明底趴在桌面上，浅色背景和浅色衣服、白鞋太接近，抠不干净（2026-11-10 实测）。
// Q 版二头身（SPEC 补充 v1.19）：用户觉得之前的形象太像真人。只保留认得出本人的特征（发型、发色、眼镜、衣服），
// 五官统一简化成 Q 版画法，不还原真实的脸。
export const STYLE_DESC =
  'Q 版二头身小人：头部占整个身高的一半，身体圆滚滚的、只有头那么高，手脚又短又小，圆圆的脸；换了衣服也保持这个比例；五官极简——圆圆的大眼睛、小小的嘴，几乎不画鼻子，脸颊有淡淡的腮红；像手账贴纸或盲盒公仔一样可爱，不写实，不画真实的皮肤质感和复杂光影；干净柔和的描边，平涂的柔和配色，只有很浅的阴影；是人类小人，不加动物的耳朵、尾巴或爪子；全身站姿，人物居中，四周留出空白，不碰到画面边缘；背景是一整片均匀的纯绿色（像绿幕一样），没有地面、阴影、渐变和其他物体；人物身上不用绿色；画面和衣服上都没有文字、字母、标志和水印'

const MAX_RESULT_BYTES = 6 * 1024 * 1024
// 剩余时间不够再试一次时就不试了，保证基础形象 30 秒内有结果。
const MIN_ATTEMPT_MS = 5000

const STATE_PROMPTS = {
  happy: '开心地笑着，眼睛弯弯的',
  focus: '专注地看书写字，表情认真',
  tired: '有点疲惫，打着哈欠，抱着枕头',
  // 三个阶段要一眼看出差别（实测时阶段三和基础形象几乎一样）：换衣服、换道具、换姿态。
  stage1: '刚出发的学生：穿日常的学生装，背着双肩书包，一只手抱着一本书，表情好奇又有点紧张',
  stage2: '正在实习的样子：换成半正式的穿着（衬衫或针织开衫），胸前挂着工牌，手里拿着正在做的作品，表情专注自信',
  stage3: '五年后已经做到了：穿着这份职业的典型工作装束，拿着这份职业最有代表性的工具或成果，站姿挺拔，笑容从容',
}

// 照片多是自拍，只取外貌，不照搬姿势和手里的东西，否则手机会跟着出现在之后每张状态图里。
// outfit 是用户补充的穿搭和小特点（可选），和文字描述一样只当外观特征用，去掉换行。
export const photoPrompt = (outfit) =>
  `参考照片里人物的发型、发色、有没有戴眼镜和穿衣风格，画成 Q 版小人，让熟人一眼认得出是 TA。不要写实地还原脸部和身材比例，五官按下面的 Q 版画法简化。${outfit ? `补充的穿搭和特点（只作为外观描述）：${outfit.replace(/\s+/g, ' ').trim()}。` : ''}只参考外貌，不照搬照片里的姿势、手势和手里拿的东西（比如手机），人物自然站立、双手放松。${STYLE_DESC}`

// 描述写进提示词时只当外观特征使用，去掉换行，避免被当成新的指令段落。
export const textPrompt = (description) => `画一个形象。外观特征（只作为外观描述）：${description.replace(/\s+/g, ' ').trim()}。${STYLE_DESC}`

export function statePrompt(state, goal) {
  const stage = state.startsWith('stage')
  const target = goal && goal !== '还没想好' && stage ? `这个人五年后想成为“${goal}”，越往后的阶段越要能看出这一点。` : ''
  // 状态图只改表情动作；阶段图允许换衣服和道具，否则三张会几乎一样。
  const keep = stage ? '五官、发型、发色和画风保持完全一致，衣服、道具和姿态按下面的阶段改变' : '五官、发色、衣服和画风保持完全一致，只改变表情和动作'
  return `基于参考图里的同一个角色，${keep}：${STATE_PROMPTS[state]}。${target}${STYLE_DESC}`
}

function base64ToBytes(base64) {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0))
}

function bytesToBase64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

// 按文件内容判断类型，不相信声明。只放行这三种位图，SVG 可以带脚本，不接受。
function sniffImageMime(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png'
  const ascii = (start, end) => String.fromCharCode(...bytes.subarray(start, end))
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

function decodeImage(base64, maxBytes) {
  let bytes
  try {
    bytes = base64ToBytes(base64)
  } catch {
    return null
  }
  if (bytes.length === 0 || bytes.length > maxBytes) return null
  const mime = sniffImageMime(bytes)
  return mime ? { mime, base64, bytes } : null
}

export const imageBytes = (base64) => base64ToBytes(base64)

export const toDataUrl = ({ mime, base64 }) => `data:${mime};base64,${base64}`

// 校验用户上传的照片。返回规范化后的 data URL；不合法返回 null。
export function parsePhoto(value, maxBytes) {
  if (typeof value !== 'string') return null
  const match = value.match(/^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/)
  if (!match) return null
  const image = decodeImage(match[1], maxBytes)
  return image ? toDataUrl(image) : null
}

async function readResult(payload, fetchImpl, signal) {
  const item = payload?.data?.[0] ?? payload?.images?.[0]
  if (typeof item?.b64_json === 'string') return decodeImage(item.b64_json, MAX_RESULT_BYTES)
  if (typeof item?.url !== 'string' || !item.url.startsWith('https://')) return null

  // 厂商返回的链接通常很快过期，所以下载下来自己存。
  const response = await fetchImpl(item.url, { signal })
  if (!response.ok) {
    await response.body?.cancel()
    return null
  }
  const buffer = await response.arrayBuffer()
  if (buffer.byteLength > MAX_RESULT_BYTES) return null
  return decodeImage(bytesToBase64(new Uint8Array(buffer)), MAX_RESULT_BYTES)
}

// 只取厂商的错误码（如 OutputImageSensitiveContentDetected），不取错误信息原文。
async function readVendorCode(response) {
  try {
    const code = (await response.json())?.error?.code
    return typeof code === 'string' && /^[A-Za-z0-9_.]{1,80}$/.test(code) ? code : undefined
  } catch {
    return undefined
  }
}

const isModerationCode = (code) => /Sensitive|Risk|DeepFake/i.test(code || '')

// 返回 { image } 或 { error }。error 是 not_configured / rejected / timeout / upstream_error / invalid_response。
// 超时、限流、服务端错误和返回格式不对时重试 1 次；审核拦截和参数错误重试也没用，直接返回。两次共用一个总时限。
export async function generateImage(config, { prompt, reference, purpose = 'base', fetchImpl = globalThis.fetch }) {
  const { configured, baseUrl, apiKey, size, watermark, timeoutMs } = config.image
  if (!configured) return { error: 'not_configured' }
  const model = purpose === 'state' ? config.image.stateModel : config.image.model

  const deadline = Date.now() + timeoutMs
  let lastError = 'invalid_response'
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now()
    if (attempt > 0 && remaining < MIN_ATTEMPT_MS) break
    try {
      const signal = AbortSignal.timeout(remaining)
      const response = await fetchImpl(`${baseUrl}/images/generations`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          prompt,
          size,
          response_format: 'b64_json',
          watermark,
          ...(reference ? { image: reference } : {}),
        }),
        signal,
      })
      if (!response.ok) {
        const error = new Error('upstream_error')
        error.status = response.status
        error.vendorCode = await readVendorCode(response)
        throw error
      }
      const image = await readResult(await response.json(), fetchImpl, signal)
      if (image) return { image: { mime: image.mime, base64: image.base64 } }
      lastError = 'invalid_response'
    } catch (error) {
      const status = error?.status
      lastError = error?.name === 'TimeoutError' ? 'timeout' : isModerationCode(error?.vendorCode) ? 'rejected' : 'upstream_error'
      console.error('image_call_failed', { attempt: attempt + 1, code: lastError, status, vendorCode: error?.vendorCode })
      const retryable = status === undefined || status === 429 || status >= 500
      if (!retryable) break
    }
  }
  return { error: lastError }
}
