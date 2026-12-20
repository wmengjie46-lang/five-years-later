// 提醒和宠物的设置。网页设置页和桌宠共用这一份默认值和校验。
export const REMIND_LEADS = [0, 5, 10, 15]
export const PET_SIZES = ['small', 'medium', 'large']

export const DEFAULT_SETTINGS = {
  // 提前几分钟提醒
  remindLead: 5,
  // 免打扰时段（跨午夜）
  quietStart: '23:00',
  quietEnd: '08:00',
  // 上课时间不打扰
  skipDuringClass: true,
  // 每天最多主动提醒几次
  maxReminders: 4,
  petSize: 'medium',
  // 偶尔自言自语
  chatter: true,
  // 晚上一问的时间（SPEC 补充 v1.25 §1.7）
  eveningAt: '21:30',
  // 离开网站时，大J到桌面上（v1.45）。在网页上时桌宠总是藏着
  deskOnLeave: true,
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

const CHECKS = {
  remindLead: (v) => REMIND_LEADS.includes(v),
  quietStart: (v) => typeof v === 'string' && TIME.test(v),
  quietEnd: (v) => typeof v === 'string' && TIME.test(v),
  skipDuringClass: (v) => typeof v === 'boolean',
  maxReminders: (v) => Number.isInteger(v) && v >= 1 && v <= 10,
  petSize: (v) => PET_SIZES.includes(v),
  chatter: (v) => typeof v === 'boolean',
  eveningAt: (v) => typeof v === 'string' && TIME.test(v),
  deskOnLeave: (v) => typeof v === 'boolean',
}

// 把存着的设置读出来：坏掉或缺的字段用默认值。
export function readSettings(raw) {
  let stored = {}
  try {
    stored = raw ? JSON.parse(raw) : {}
  } catch {
    stored = {}
  }
  return Object.fromEntries(
    Object.entries(DEFAULT_SETTINGS).map(([key, fallback]) => [key, CHECKS[key](stored?.[key]) ? stored[key] : fallback]),
  )
}

// 校验一次修改：只认识的字段、每个字段都合法才接受，否则整次修改返回 null。
export function mergeSettings(current, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return null
  const entries = Object.entries(patch)
  if (entries.length === 0) return null
  if (!entries.every(([key, value]) => key in CHECKS && CHECKS[key](value))) return null
  return { ...current, ...patch }
}

// 时间是否落在免打扰时段里（时段可以跨午夜，如 23:00–08:00）。
export function inQuietHours(hhmm, { quietStart, quietEnd }) {
  if (quietStart === quietEnd) return false
  return quietStart < quietEnd ? hhmm >= quietStart && hhmm < quietEnd : hhmm >= quietStart || hhmm < quietEnd
}
