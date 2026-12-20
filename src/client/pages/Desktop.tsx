import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import PrototypeLayout from '../prototype/Layout'
import { useProfile } from '../prototype/useProfile'
import { apiUrl } from '../utils/api'

function useSecondsLeft(expiresAt: string | null) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!expiresAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [expiresAt])
  return expiresAt ? Math.max(0, Math.round((Date.parse(expiresAt) - now) / 1000)) : 0
}

// 桌面版的安装说明和配对。配对码把这个浏览器里的账号带到桌宠上。
function Desktop() {
  const { userId, status } = useProfile()
  const [pair, setPair] = useState<{ code: string; expiresAt: string } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const secondsLeft = useSecondsLeft(pair?.expiresAt ?? null)
  const expired = pair !== null && secondsLeft === 0

  const createCode = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(apiUrl('/pair'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      if (response.status === 429) throw new Error('今天生成的次数太多了，明天再试。')
      if (!response.ok) throw new Error('没生成出来，稍后再试一次。')
      setPair((await response.json()).data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '没生成出来，稍后再试一次。')
    } finally {
      setLoading(false)
    }
  }

  return (
    <PrototypeLayout banner={false}>
      <h1 className="text-xl font-bold text-gray-800">桌面版</h1>

      <section className="card p-5 space-y-2 text-sm text-gray-700">
        <p className="text-gray-800 font-medium">它能做什么</p>
        <ul className="space-y-1 list-disc pl-5">
          <li>未来的你趴在桌面右下角，压在所有窗口上面，但不挡你点下面的东西</li>
          <li>到点前冒出来叫你，点“开始”就弹出启动包；上课和免打扰时段不打扰</li>
          <li>点它或按 ⌥⇧F 聊天，和网页里是同一套</li>
          <li>你在网页上时它自己藏起来；切走或关掉网页，它就出来（对话页顶部【放到桌面】里可以关）</li>
        </ul>
        <p className="text-xs text-gray-500">目前只有 Mac 版。提醒时间、免打扰在 <Link to="/settings" className="underline">设置</Link> 里改。</p>
      </section>

      <section className="card p-5 space-y-2 text-sm text-gray-700">
        <p className="text-gray-800 font-medium">第 1 步：安装</p>
        <p>桌面版还没有打包成安装包。现在需要从源码启动（要先装好 Node.js）：</p>
        <pre className="bg-gray-900 text-gray-100 rounded-lg p-3 text-xs overflow-x-auto">cd desktop{'\n'}npm install{'\n'}npm start</pre>
        <p className="text-xs text-gray-500">启动后右下角会出现宠物，屏幕顶部菜单栏会出现它的图标。</p>
      </section>

      <section className="card p-5 space-y-3 text-sm text-gray-700">
        <p className="text-gray-800 font-medium">第 2 步：配对</p>
        {status === 'missing' ? (
          <p>
            先 <Link to="/onboarding" className="text-indigo-700 underline">建档</Link>，才能把你的形象带到桌面上。
          </p>
        ) : pair && !expired ? (
          <div className="text-center space-y-2">
            <p>点桌面上的宠物，输入这 6 位数字：</p>
            <p className="text-4xl font-mono font-bold tracking-[0.3em] text-indigo-700" aria-live="polite">{pair.code}</p>
            <p className="text-xs text-gray-500">
              {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')} 后失效，只能用一次。别发给别人，拿到它就能用你的账号。
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {expired && <p className="text-amber-700">配对码过期了，再生成一个。</p>}
            <button
              onClick={createCode}
              disabled={loading || status !== 'ready'}
              className="px-5 py-2.5 fill-pink text-white rounded-lg font-medium disabled:opacity-50"
            >
              {loading ? '生成中…' : '生成配对码'}
            </button>
          </div>
        )}
        {error && <p className="text-red-600">{error}</p>}
      </section>
    </PrototypeLayout>
  )
}

export default Desktop
