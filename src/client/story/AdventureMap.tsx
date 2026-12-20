import { useMemo } from 'react'
import { usePetHost } from '../pet/host'
import { demoAdventures, offerAdventure } from '../prototype/adventure'
import { usePrototype } from '../prototype/store'
import type { AdventureLog } from '../prototype/types'
import { keepsakePaths } from './KeepsakeIcon'

// 我们的地图（SPEC 补充 v1.39）：手绘风格的小地图，不是真实地理。每去过一个地方，按顺序落在下一个位置上，
// 一条虚线把去过的地方连起来。超过 12 个就从头再绕一圈（点叠在一起，列表里都在）。
const SPOTS: [number, number][] = [
  [118, 70], [196, 52], [252, 96], [226, 160], [150, 176], [74, 150],
  [46, 86], [96, 30], [282, 40], [292, 150], [196, 206], [36, 200],
]

const short = (day: string) => `${Number(day.slice(5, 7))}/${Number(day.slice(8))}`

function MapArt({ logs }: { logs: AdventureLog[] }) {
  const points = logs.map((_, index) => SPOTS[index % SPOTS.length])
  return (
    <svg viewBox="0 0 320 230" className="w-full h-auto rounded-2xl" role="img" aria-label={`我们的地图，去过 ${logs.length} 个地方`}>
      <defs>
        <linearGradient id="map-paper" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff8f3" />
          <stop offset="1" stopColor="#fbeef3" />
        </linearGradient>
      </defs>
      <rect width="320" height="230" fill="url(#map-paper)" />
      {/* 河 */}
      <path d="M-10 120 C 60 100, 90 140, 160 128 S 260 96, 330 112" stroke="#cfe3f3" strokeWidth="16" fill="none" strokeLinecap="round" />
      <path d="M-10 120 C 60 100, 90 140, 160 128 S 260 96, 330 112" stroke="#e6f1fa" strokeWidth="6" fill="none" strokeLinecap="round" />
      {/* 路 */}
      <path d="M20 20 L 300 210 M 300 20 L 40 220 M 160 0 L 160 230" stroke="#ffffff" strokeWidth="7" fill="none" strokeLinecap="round" />
      <path d="M20 20 L 300 210 M 300 20 L 40 220 M 160 0 L 160 230" stroke="#f0dfe6" strokeWidth="1" strokeDasharray="4 5" fill="none" />
      {/* 公园和樱花 */}
      <ellipse cx="62" cy="182" rx="40" ry="22" fill="#e3f0dc" />
      <ellipse cx="262" cy="62" rx="34" ry="20" fill="#e3f0dc" />
      {[[50, 178], [70, 188], [84, 174], [252, 58], [272, 66]].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="5" fill="#f6c3d8" />
      ))}
      {/* 学校 */}
      <g transform="translate(140 94)">
        <rect width="40" height="26" rx="4" fill="#ffffff" stroke="#c9b3d6" />
        <path d="M-3 2 L20 -10 L43 2" fill="none" stroke="#c9b3d6" strokeWidth="1.5" strokeLinejoin="round" />
        <text x="20" y="18" textAnchor="middle" fontSize="9" fill="#8b7398">学校</text>
      </g>
      {/* 走过的路 */}
      {points.length > 1 && (
        <polyline points={[[160, 107], ...points].map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="#e66a9c" strokeWidth="1.6" strokeDasharray="3 4" strokeLinecap="round" opacity="0.7" />
      )}
      {logs.map((log, index) => {
        const [x, y] = points[index]
        const latest = index === logs.length - 1
        return (
          <g key={log.id}>
            <title>{`${short(log.day)} · ${log.title}${log.note ? ` · “${log.note}”` : ''}`}</title>
            {latest && <circle cx={x} cy={y} r="17" fill="#f6c3d8" opacity="0.5" className="animate-pulse" />}
            <circle cx={x} cy={y} r="12.5" fill="#ffffff" stroke={log.isSimulated ? '#d6c4a0' : '#7c6cc4'} strokeWidth="1.6" strokeDasharray={log.isSimulated ? '3 2' : undefined} />
            <svg x={x - 8} y={y - 8} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#5b4fa8" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              {keepsakePaths(log.icon)}
            </svg>
          </g>
        )
      })}
    </svg>
  )
}

// 出去走走的一块：地图 + 最近去过的 + 【抽一张小冒险】。想做标签和成长线弹窗里都用
function AdventureMap({ draw = true }: { draw?: boolean }) {
  const { state, update } = usePrototype()
  const { openChat } = usePetHost()
  const logs = useMemo(() => [...state.adventures].sort((a, b) => a.day.localeCompare(b.day) || a.at.localeCompare(b.at)), [state.adventures])
  const recent = logs.slice(-3).reverse()

  return (
    <section className="card p-4 space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-bold text-gray-800">我们的地图</h2>
        <span className="text-xs text-gray-600">去过 {logs.filter(log => !log.isSimulated).length} 个地方</span>
      </div>
      <MapArt logs={logs} />
      {recent.length > 0 ? (
        <ul className="space-y-1">
          {recent.map(log => (
            <li key={log.id} className="flex items-baseline gap-2 text-xs text-gray-700 min-w-0">
              <span className="text-gray-500 shrink-0">{short(log.day)}</span>
              <span className="truncate">{log.title}{log.note ? ` · “${log.note}”` : ''}</span>
              {log.isSimulated && <span className="chip bg-amber-100/80 text-amber-800 shrink-0">模拟</span>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-gray-600">还没去过哪里。周末 TA 会抽一张小冒险卡约你出去走走。</p>
      )}
      {draw && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button
            type="button"
            onClick={() => {
              update(prev => offerAdventure(prev, { lead: '抽了一张：' }))
              openChat()
            }}
            className="btn-primary !py-1.5 !px-3 text-sm"
          >
            抽一张小冒险
          </button>
          {logs.length < 3 && (
            <button type="button" onClick={() => update(prev => demoAdventures(prev))} className="text-xs text-gray-500 underline">
              演示：补三个去过的地方
            </button>
          )}
        </div>
      )}
    </section>
  )
}

export default AdventureMap
