import { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronIcon, SettingsIcon } from '../components/Icons'

interface LayoutProps {
  children: ReactNode
  simulated?: boolean
  // 用真实数据的页面（档案、设置）不显示“原型”提示
  banner?: boolean
  // 需要更宽的版面
  wide?: boolean
}

// 单独页面的外框（SPEC 补充 v1.33）：不再有导航栏，主界面就是对话；设置、收件箱、周信这类单独页面顶部有一条“回到对话”。
// 主界面（pages/Chat.tsx）不用这个外框。
function PrototypeLayout({ children, simulated = false, banner = true, wide = false }: LayoutProps) {
  return (
    <div className="min-h-screen pb-8">
      <main className={`${wide ? 'max-w-[1400px]' : 'max-w-2xl'} mx-auto px-4 md:px-6 py-6 space-y-4 page-in`}>
        <div className="flex items-center justify-between gap-2">
          <Link to="/chat" className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-indigo-700">
            <ChevronIcon dir="left" className="w-4 h-4" />
            回到对话
          </Link>
          <Link to="/settings" aria-label="设置" className="w-9 h-9 rounded-full glass flex items-center justify-center text-gray-600 hover:text-indigo-700">
            <SettingsIcon className="w-5 h-5" />
          </Link>
        </div>
        {banner && (
          <span className="chip bg-amber-100/80 text-amber-800">
            {simulated ? '原型 · 模拟数据：按你的计划模拟了 7 天，不计入真实统计' : '原型 · 示例数据，还没接后端'}
          </span>
        )}
        {children}
      </main>
    </div>
  )
}

export default PrototypeLayout
