// 可选的图（SPEC 补充 v1.49）：随身物小图和过来人头像现在都还没画。只有放进 public/ 并把 ID 写进下面名单的才去请求，
// 不在名单里的直接用线条图 / 剪影——不然每个都先请求一次再 404，评委打开开发者工具会看到一串红色。
// 放了新图记得把 ID 加进来（tests/unit/asset-lists.test.mjs 会核对名单和文件对得上）。
// 不引用别的模块，Node 测试可以直接读。
export const KEEPSAKE_IMAGE_IDS: ReadonlySet<string> = new Set<string>([])
export const CHARACTER_IMAGE_IDS: ReadonlySet<string> = new Set<string>([])

// 随身物小图（可选）。没有时用线条 SVG。
export const keepsakeImage = (id: string) => (KEEPSAKE_IMAGE_IDS.has(id) ? `/keepsakes/${id}.png` : null)
// 过来人头像（正方形）。没有时显示剪影。
export const characterImage = (id: string) => (CHARACTER_IMAGE_IDS.has(id) ? `/characters/${id}.png` : null)
