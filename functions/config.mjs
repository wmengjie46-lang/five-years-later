const REQUIRED_AI_VARS = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL_FAST', 'AI_MODEL_STANDARD', 'AI_MODEL_VISION']

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

// env 是 (name) => string | undefined。模块加载时不读取环境变量，也不写死任何厂商的默认值。
export function loadConfig(env) {
  const imageVars = ['IMAGE_BASE_URL', 'IMAGE_API_KEY', 'IMAGE_MODEL']
  return {
    missing: REQUIRED_AI_VARS.filter((name) => !env(name)),
    ai: {
      baseUrl: (env('AI_BASE_URL') || '').replace(/\/+$/, ''),
      apiKey: env('AI_API_KEY') || '',
      models: {
        fast: env('AI_MODEL_FAST') || '',
        standard: env('AI_MODEL_STANDARD') || '',
        vision: env('AI_MODEL_VISION') || '',
      },
      maxRetries: 1,
      timeoutMs: positiveInt(env('AI_TIMEOUT_MS'), 20000),
    },
    limits: {
      perUser: positiveInt(env('AI_DAILY_LIMIT_PER_USER'), 20),
      perIp: positiveInt(env('AI_DAILY_LIMIT_PER_IP'), 60),
      global: positiveInt(env('AI_DAILY_LIMIT_GLOBAL'), 1000),
    },
    // 形象生成不是必填：没配时用户仍可选预设形象。
    image: {
      configured: imageVars.every((name) => Boolean(env(name))),
      baseUrl: (env('IMAGE_BASE_URL') || '').replace(/\/+$/, ''),
      apiKey: env('IMAGE_API_KEY') || '',
      // 基础形象用 IMAGE_MODEL；状态图可以单独配一个更便宜的模型，不配就用同一个。
      model: env('IMAGE_MODEL') || '',
      stateModel: env('IMAGE_MODEL_STATE') || env('IMAGE_MODEL') || '',
      // 火山方舟 Seedream 5.0 Pro / Flash / 4.0 要求总像素不少于 921600，1024x1024 满足。
      size: env('IMAGE_SIZE') || '1024x1024',
      // 默认保留厂商加的“AI生成”角标，满足 AI 生成内容的显式标识要求；只有确认有其他标识方式时才关掉。
      watermark: env('IMAGE_WATERMARK') !== 'false',
      // 基础形象要在 30 秒内看到，留出几秒给读写和传输。
      timeoutMs: positiveInt(env('IMAGE_TIMEOUT_MS'), 25000),
      limits: {
        perUser: positiveInt(env('IMAGE_DAILY_LIMIT_PER_USER'), 10),
        perIp: positiveInt(env('IMAGE_DAILY_LIMIT_PER_IP'), 30),
        global: positiveInt(env('IMAGE_DAILY_LIMIT_GLOBAL'), 200),
      },
    },
    allowedOrigins: (env('ALLOWED_ORIGINS') || '').split(',').map((s) => s.trim()).filter(Boolean),
    debugRoutes: env('ENABLE_DEBUG_ROUTES') === 'true',
  }
}
