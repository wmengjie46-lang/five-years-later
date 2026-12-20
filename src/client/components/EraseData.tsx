import { useState } from 'react'
import { isDemo } from '../story/demoAccount'
import { apiUrl } from '../utils/api'
import { clearThisDevice } from '../utils/auth'

type Phase = 'idle' | 'asking' | 'erasing' | 'failed'

// 删除我的全部数据（SPEC「隐私、安全与边界」、补充 v1.48）：先删服务器上的档案、设置、配对码和额度记录，
// 成功后再清掉这台设备上存的一切，回到首页。服务器删失败时不动本机，免得 ID 丢了再也删不掉。
function EraseData({ userId }: { userId: string | null }) {
  const [phase, setPhase] = useState<Phase>('idle')

  if (isDemo()) {
    return <p className="text-sm text-gray-500">现在是演示账号。先在对话页顶部点【演示账号 · 退出】，再来删自己的数据。</p>
  }

  const erase = async () => {
    setPhase('erasing')
    try {
      if (userId) {
        const response = await fetch(apiUrl('/erase'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId }),
        })
        if (!response.ok) throw new Error(`erase ${response.status}`)
      }
    } catch {
      setPhase('failed')
      return
    }
    clearThisDevice()
    window.location.assign('/')
  }

  if (phase === 'idle') {
    return (
      <button type="button" onClick={() => setPhase('asking')} className="text-sm text-red-600 underline">
        删除我的全部数据
      </button>
    )
  }

  return (
    <div role="alertdialog" aria-label="确认删除全部数据" className="text-sm space-y-2">
      <p className="text-gray-700">
        会删掉服务器上你的档案、第一封信、生活画像、设置和桌宠配对，以及这台设备上的聊天、本周、日子记录、课表和装扮。删了就找不回来。
      </p>
      {phase === 'failed' && <p className="text-red-600">这次没删成，网络或服务器出了问题。什么都没动，可以再试一次。</p>}
      <div className="flex gap-2">
        <button type="button" disabled={phase === 'erasing'} onClick={erase} className="px-4 py-1.5 rounded-full bg-red-600 text-white text-sm disabled:opacity-60">
          {phase === 'erasing' ? '正在删除…' : '确定，全部删除'}
        </button>
        <button type="button" disabled={phase === 'erasing'} onClick={() => setPhase('idle')} className="btn-ghost !py-1.5 !px-4 text-sm">算了</button>
      </div>
    </div>
  )
}

export default EraseData
