// 线条图标，统一 24×24、1.8 粗细，颜色跟随文字颜色。不引入图标库，只画用得到的几个。
import { ReactNode } from 'react'

function Icon({ children, className = 'w-5 h-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  )
}

type P = { className?: string }

export const CalendarIcon = ({ className }: P) => (
  <Icon className={className}>
    <rect x="3.5" y="5" width="17" height="15" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
  </Icon>
)
export const UserIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20c1.2-3.6 4-5.5 7-5.5s5.8 1.9 7 5.5" />
  </Icon>
)
export const SettingsIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 3.5v2.2M12 18.3v2.2M20.5 12h-2.2M5.7 12H3.5M18 6l-1.6 1.6M7.6 16.4 6 18M18 18l-1.6-1.6M7.6 7.6 6 6" />
  </Icon>
)
export const ImageIcon = ({ className }: P) => (
  <Icon className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m20.5 16-4.5-4.5-8 8" />
  </Icon>
)
export const SmileIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9 9.8h.01M15 9.8h.01" />
  </Icon>
)
export const MicIcon = ({ className }: P) => (
  <Icon className={className}>
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" />
  </Icon>
)
export const SendIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M4 12 20 4l-4.5 16-3.5-6.5L4 12Z" />
    <path d="m12 13.5 3.5-3.5" />
  </Icon>
)
export const SproutIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M12 20v-8" />
    <path d="M12 12c0-3.5-2.5-6-6.5-6 0 3.5 2.5 6 6.5 6Z" />
    <path d="M12 10c0-3 2.2-5 5.8-5 0 3-2.2 5-5.8 5Z" />
  </Icon>
)
export const RefreshIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M19.5 8A8 8 0 0 0 5 7.5M4.5 16A8 8 0 0 0 19 16.5" />
    <path d="M19.5 3.5V8H15M4.5 20.5V16H9" />
  </Icon>
)
export const ChevronIcon = ({ className, dir = 'right' }: P & { dir?: 'left' | 'right' }) => (
  <Icon className={className}>
    <path d={dir === 'right' ? 'm9.5 6 6 6-6 6' : 'm14.5 6-6 6 6 6'} />
  </Icon>
)
export const PinIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M12 20.5s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10Z" />
    <circle cx="12" cy="10.5" r="2" />
  </Icon>
)
export const ClockIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
)
export const ChatIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M4.5 6.5a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3H11l-4.5 3.5V16h0a3 3 0 0 1-2-2.8z" />
    <path d="M9 9.5h6M9 12.5h3.5" />
  </Icon>
)
export const PeopleIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="9" cy="9" r="3" />
    <circle cx="16.5" cy="10" r="2.4" />
    <path d="M3.5 19c.9-3 3-4.6 5.5-4.6s4.6 1.6 5.5 4.6M14.5 15.2c.6-.3 1.3-.4 2-.4 2 0 3.5 1.3 4.2 3.7" />
  </Icon>
)
export const LockIcon = ({ className }: P) => (
  <Icon className={className}>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </Icon>
)
export const CheckIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
)
// 日子：一本翻开的小本子
export const BookIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M4 5.5c2.6-.8 5.3-.6 8 1v13c-2.7-1.6-5.4-1.8-8-1z" />
    <path d="M20 5.5c-2.6-.8-5.3-.6-8 1v13c2.7-1.6 5.4-1.8 8-1z" />
  </Icon>
)
// 世界：一颗小星球
export const GlobeIcon = ({ className }: P) => (
  <Icon className={className}>
    <circle cx="12" cy="12" r="8" />
    <path d="M4 12h16M12 4c2.3 2.2 3.4 4.9 3.4 8s-1.1 5.8-3.4 8c-2.3-2.2-3.4-4.9-3.4-8S9.7 6.2 12 4z" />
  </Icon>
)
export const HeartIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M12 19.5s-7-4.3-7-9.4A3.9 3.9 0 0 1 12 8a3.9 3.9 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z" />
  </Icon>
)
export const ShirtIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M9 4.5 4.5 7l1.8 3.6 1.7-.8V19.5h8V9.8l1.7.8L19.5 7 15 4.5c-.4 1.2-1.6 2-3 2s-2.6-.8-3-2z" />
  </Icon>
)
export const CloseIcon = ({ className }: P) => (
  <Icon className={className}>
    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </Icon>
)
