// 第一封信的备用内容（AI 写不出来时用）。前端也要用它判断这封信是不是 AI 写的，
// 好决定显不显示“AI 生成”的标识（SPEC 补充 v1.48），所以单独放在这里，不带任何服务端依赖。
export const FALLBACK_LETTER = `你好，我是未来的你。

我知道你现在面临一些挑战，但没关系，这些都是成长的一部分。你已经在思考未来了，这本身就是很好的开始。

今天试试做这件小事：花 10 分钟，写下你最想解决的一个问题，以及第一步可以做什么。

我在这头等你。`

export const isAiLetter = (letter) => typeof letter === 'string' && letter.trim() !== '' && letter.trim() !== FALLBACK_LETTER.trim()
