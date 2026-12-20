import { CSSProperties } from 'react'
import { OPENING_LIST, IntroReceipt as Mode } from './intros'

interface IntroReceiptProps {
  mode: Mode
  // 这一镜的时长：逐行打印按它分摊
  durationMs: number
  // 第三幕右边那张：你选过的日子
  chosenLines: string[]
  // fade：最后亮着的那句话
  highlight?: string
  // 清单上被划掉的行（第三幕的旧清单上画横线）
  struck?: string[]
}

const lineDelay = (index: number, count: number, total: number) => ({ animationDelay: `${Math.round((index * total * 0.7) / Math.max(1, count))}ms` }) as CSSProperties

// 一张小票（58mm 小票的样子）。v1.30 先只做开场动画要用的几种动作；完整的小票组件是 v1.26 延后的 D。
function Paper({ title, lines, sign, print, durationMs, struck = [], className = '', style }: { title: string; lines: string[]; sign?: string; print?: boolean; durationMs: number; struck?: string[]; className?: string; style?: CSSProperties }) {
  return (
    <div className={`intro-receipt ${className}`} style={style}>
      <p className="text-center tracking-[0.5em] font-bold">{title}</p>
      <p className="text-center text-gray-400 select-none" aria-hidden="true">- - - - - - - - - - - -</p>
      <ul className="space-y-0.5">
        {lines.map((line, index) => (
          <li key={index} className={`${print ? 'receipt-line' : ''} ${struck.includes(line) ? 'line-through text-gray-400' : ''}`} style={print ? lineDelay(index, lines.length, durationMs) : undefined}>
            {line}
          </li>
        ))}
      </ul>
      {sign && <p className={`text-right pt-1 ${print ? 'receipt-line' : ''}`} style={print ? lineDelay(lines.length, lines.length, durationMs) : undefined}>{sign}</p>}
    </div>
  )
}

const FALLBACK_CHOSEN = ['（还没有选过的日子）']

function IntroReceipt({ mode, durationMs, chosenLines, highlight, struck = [] }: IntroReceiptProps) {
  const chosen = chosenLines.length ? chosenLines : FALLBACK_CHOSEN
  switch (mode) {
    case 'print':
      return <Paper title="清单" lines={OPENING_LIST} sign="—— 未来的你" print durationMs={durationMs} />
    case 'stow':
      return <Paper title="清单" lines={OPENING_LIST} sign="—— 未来的你" durationMs={durationMs} className="receipt-stow" />
    case 'fade':
      // 清单上的字一行行变淡，只剩你写过的那句话亮着
      return (
        <div className="intro-receipt">
          <p className="text-center tracking-[0.5em] font-bold receipt-dim" style={lineDelay(0, 1, 0)}>清单</p>
          <ul className="space-y-0.5 pt-2">
            {OPENING_LIST.map((line, index) => (
              <li key={index} className="receipt-dim" style={lineDelay(index, OPENING_LIST.length, durationMs * 0.6)}>{line}</li>
            ))}
          </ul>
          {highlight && <p className="receipt-glow font-story text-base pt-2 text-center">{highlight}</p>}
        </div>
      )
    case 'split':
      return (
        <div className="flex gap-3 items-start">
          <Paper title="清单" lines={OPENING_LIST} struck={struck} durationMs={durationMs} className="opacity-80" />
          <Paper title="你选过的日子" lines={chosen} sign="—— 是你写的" print durationMs={durationMs} />
        </div>
      )
    case 'fold':
      // 旧清单折好，夹进新小票里
      return (
        <div className="relative">
          <Paper title="你选过的日子" lines={chosen} sign="—— 是你写的" durationMs={durationMs} />
          <Paper title="清单" lines={OPENING_LIST} struck={struck} durationMs={durationMs} className="receipt-fold absolute left-1/2 top-6" />
        </div>
      )
  }
}

export default IntroReceipt
