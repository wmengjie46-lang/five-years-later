import { useEffect } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { bare, withSlash } from './utils/paths'
import ChangeDirection from './pages/ChangeDirection'
import Inbox from './pages/Inbox'
import StarterPack from './pages/StarterPack'
import WeeklyReview from './pages/WeeklyReview'
import { PrototypeProvider } from './prototype/store'
import { WebPetShell } from './pet/WebPet'
import Chat from './pages/Chat'
import World from './pages/World'
import LightCursor from './components/LightCursor'
import Settings from './pages/Settings'
import Desktop from './pages/Desktop'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'
import StoryMode from './pages/StoryMode'
import DayLoop from './prototype/DayLoop'
import StoryLoop from './story/StoryLoop'
import { useState } from 'react'
import { useWebPresence } from './pet/presence'
import { getOrCreateUserId } from './utils/auth'
import { MusicAutostart, MusicToggle } from './music/useMusic'

// 旧页面地址（本周、日子、我）跳到对话主界面的对应标签，网址里的其他参数（如 edit=1、day=…）带上（SPEC 补充 v1.33 §4）
function ToTab({ tab }: { tab: string }) {
  const { search } = useLocation()
  const query = new URLSearchParams(search)
  query.set('tab', tab)
  return <Navigate to={`/chat?${query.toString()}`} replace />
}

// 建档之前（首页、建档、选形象）和故事模式里不问“今天是你选的吗”，也不放开场动画
function WebLoops() {
  const { pathname } = useLocation()
  const active = !['/', '/onboarding', '/avatar', '/story'].includes(bare(pathname))
  return (
    <>
      <DayLoop active={active} />
      <StoryLoop active={active} />
    </>
  )
}

// 地址栏换成带斜杠的（v1.50）：线上 /chat 刷新会 404，/chat/ 不会
function TrailingSlash() {
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const target = withSlash(location.pathname)
    if (target !== location.pathname) navigate({ pathname: target, search: location.search, hash: location.hash }, { replace: true, state: location.state })
  }, [location, navigate])
  return null
}

// 告诉桌宠“网页在”：网页开着时桌宠藏起来（SPEC 补充 v1.45）
function WebPresence() {
  const [userId] = useState(getOrCreateUserId)
  useWebPresence(userId)
  return null
}

// 背景音乐开关（SPEC 补充 v1.54）：左下角，开场动画上面也看得见；对话页放在顶部一条里，这里不放
function MusicCorner() {
  const { pathname } = useLocation()
  if (bare(pathname) === '/chat') return null
  return (
    <MusicToggle
      className="fixed left-4 z-[70] w-10 h-10 rounded-full flex items-center justify-center backdrop-blur bg-white/55 text-gray-600 shadow-sm hover:bg-white/80 hover:text-indigo-700"
      style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1rem)' }}
    />
  )
}

function App() {
  return (
    <BrowserRouter>
      <PrototypeProvider>
      {/* 宠物趴在建档之后的每一页的角落，点它打开聊天框 */}
      <WebPetShell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/onboarding" element={<Onboarding />} />
        {/* 不再让用户传照片或自己生成形象，统一用大J（SPEC 补充 v1.34） */}
        <Route path="/avatar" element={<Navigate to="/chat" replace />} />
        {/* “我”拆成了衣柜标签和成长线（SPEC 补充 v1.33） */}
        <Route path="/me" element={<ToTab tab="ward" />} />
        <Route path="/profile" element={<ToTab tab="ward" />} />
        <Route path="/direction" element={<ChangeDirection />} />
        {/* 以下是可点击原型：示例数据，还没接后端 */}
        <Route path="/chat" element={<Chat />} />
        <Route path="/today" element={<Navigate to="/chat" replace />} />
        <Route path="/days" element={<ToTab tab="diary" />} />
        <Route path="/story" element={<StoryMode />} />
        <Route path="/world" element={<World />} />
        <Route path="/social" element={<Navigate to="/world?tab=circles" replace />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/desktop" element={<Desktop />} />
        <Route path="/inbox" element={<Inbox />} />
        <Route path="/week" element={<ToTab tab="week" />} />
        <Route path="/pack/:blockId" element={<StarterPack />} />
        <Route path="/review" element={<WeeklyReview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </WebPetShell>
      <WebLoops />
      <TrailingSlash />
      <WebPresence />
      <MusicAutostart />
      <MusicCorner />
      {/* 光点光标：只在网页里，桌面版不挂（SPEC 补充 v1.24） */}
      <LightCursor />
      </PrototypeProvider>
    </BrowserRouter>
  )
}

export default App
