import { useState } from 'react'
import { startOver } from '../utils/auth'

// “从头开始”：点一下先问一句，确认后换一个新身份，从序章重新建档。
function StartOver({ label = '从头开始', className = '' }: { label?: string; className?: string }) {
  const [asking, setAsking] = useState(false)

  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={`text-sm text-indigo-700 underline ${className}`}>
        {label}
      </button>
    )
  }

  return (
    <div role="alertdialog" aria-label="确认从头开始" className={`text-sm space-y-2 ${className}`}>
      <p className="text-gray-700">会从序章重新走一遍，生成新的形象。这台设备上不再显示现在的档案、形象和本周进度，也找不回来。</p>
      <div className="flex gap-2 justify-center">
        <button type="button" onClick={startOver} className="btn-primary !py-1.5 !px-4 text-sm">确定，从头开始</button>
        <button type="button" onClick={() => setAsking(false)} className="btn-ghost !py-1.5 !px-4 text-sm">算了</button>
      </div>
    </div>
  )
}

export default StartOver
