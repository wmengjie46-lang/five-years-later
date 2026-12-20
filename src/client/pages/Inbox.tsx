import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { hasCrisisSignal, CRISIS_RESOURCES } from '../../../functions/safety.mjs'
import CrisisNotice from '../components/CrisisNotice'
import PrototypeLayout from '../prototype/Layout'
import { SAMPLE_HABIT, SAMPLE_MESSAGE, SampleTask, TYPE_LABELS } from '../prototype/sample'
import { defaultTasks, usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'

function Inbox() {
  const navigate = useNavigate()
  const { state, update } = usePrototype()
  const { profile } = useProfile()
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)
  const [draft, setDraft] = useState<SampleTask[] | null>(null)
  const [openQuote, setOpenQuote] = useState<string | null>(null)
  const [crisis, setCrisis] = useState(false)
  // 已经收进过任务时，默认显示汇总；点“再粘贴一段”或“重新粘贴”才回到输入框。
  const [pasting, setPasting] = useState(false)

  const skillName = (index: number) => (index >= 0 ? profile?.skills[index]?.name : undefined)

  const parse = () => {
    // 收件箱是自由文本输入，按 SPEC 补充 v1.4 第 5 条接入危机检测。
    if (hasCrisisSignal(text)) {
      setCrisis(true)
      return
    }
    setLoading(true)
    window.setTimeout(() => {
      setDraft(defaultTasks())
      setLoading(false)
    }, 1200)
  }

  const edit = (id: string, patch: Partial<SampleTask>) =>
    setDraft(prev => prev && prev.map(task => (task.id === id ? { ...task, ...patch } : task)))

  if (crisis) {
    return (
      <CrisisNotice
        resources={CRISIS_RESOURCES}
        backLabel="返回收件箱"
        onBack={() => {
          setCrisis(false)
          setText('')
        }}
      />
    )
  }

  if (state.tasks && !draft && !pasting) {
    return (
      <PrototypeLayout>
        <div className="card p-6 space-y-3">
          <h2 className="text-xl font-bold text-gray-800">已收进 {state.tasks.length} 件事</h2>
          <ul className="text-gray-700 text-sm space-y-1">
            {state.tasks.map(task => <li key={task.id}>· {task.title}</li>)}
          </ul>
          <Link to="/week" className="block text-center py-3 fill-pink text-white rounded-lg font-medium">
            看本周安排
          </Link>
          <div className="flex justify-center gap-6 text-sm">
            <button onClick={() => setDraft(state.tasks)} className="text-indigo-700 underline">重新编辑</button>
            <button onClick={() => setPasting(true)} className="text-indigo-700 underline">再粘贴一段</button>
          </div>
        </div>
      </PrototypeLayout>
    )
  }

  return (
    <PrototypeLayout>
      {!draft && (
        <div className="card p-6 space-y-4">
          <div>
            <h2 className="text-xl font-bold text-gray-800">杂物收件箱</h2>
            <p className="text-sm text-gray-600 mt-1">把群消息、通知、邮件直接贴进来，或者写一句“我想学英语”。</p>
          </div>
          <textarea
            value={text}
            onChange={event => setText(event.target.value)}
            rows={7}
            maxLength={2000}
            placeholder="粘贴到这里"
            className="w-full px-4 py-2 border border-white/70 rounded-lg focus:border-indigo-600 focus:outline-none resize-none text-sm"
          />
          <div className="flex flex-wrap gap-2 text-sm">
            <button onClick={() => setText(SAMPLE_MESSAGE)} className="px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded-full">
              用示例群消息
            </button>
            <button onClick={() => setText(`${SAMPLE_MESSAGE}\n\n${SAMPLE_HABIT}`)} className="px-3 py-1.5 border border-indigo-300 text-indigo-700 rounded-full">
              再加一句“{SAMPLE_HABIT}”
            </button>
            <button disabled title="原型阶段不可用" className="px-3 py-1.5 border border-gray-200 text-gray-400 rounded-full">
              上传截图（未接入）
            </button>
          </div>
          <p className="text-xs text-gray-500">原型里不管粘贴什么，都显示同一组示例结果。</p>
          <button
            onClick={parse}
            disabled={!text.trim() || loading}
            className="w-full py-3 fill-pink text-white rounded-lg font-medium disabled:opacity-50"
          >
            {loading ? '正在整理...' : '整理成任务'}
          </button>
        </div>
      )}

      {draft && (
        <>
          <div className="card p-5">
            <h2 className="text-xl font-bold text-gray-800">找到 {draft.length} 件事</h2>
            <p className="text-sm text-gray-600 mt-1">截止日期不确定的标了“待确认”，没有替你编。可以改，也可以删。</p>
          </div>
          {draft.map(task => {
            const skill = skillName(task.skillIndex)
            return (
              <div key={task.id} className="card p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium text-gray-800">{task.title}</p>
                  <button
                    onClick={() => setDraft(prev => prev && prev.filter(item => item.id !== task.id))}
                    className="text-xs text-gray-400 shrink-0"
                  >
                    删除
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-full">{TYPE_LABELS[task.type]}</span>
                  {task.isHabit && <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-full">习惯，每周自动生成</span>}
                  {skill && <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full">练：{skill}</span>}
                  <span className="px-2 py-0.5 bg-gray-100 text-gray-700 rounded-full">约 {task.estMinutes} 分钟</span>
                </div>
                {!task.isHabit && (
                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    截止
                    <input
                      value={task.deadline ?? ''}
                      onChange={event => edit(task.id, { deadline: event.target.value || null, deadlineConfirmed: Boolean(event.target.value) })}
                      placeholder="未知"
                      className="w-32 px-2 py-1 border border-gray-200 rounded"
                    />
                    {!task.deadlineConfirmed && (
                      <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-800 rounded-full">待确认</span>
                    )}
                  </label>
                )}
                <button onClick={() => setOpenQuote(openQuote === task.id ? null : task.id)} className="text-xs text-indigo-700 underline">
                  {openQuote === task.id ? '收起原文' : '原文出处'}
                </button>
                {openQuote === task.id && (
                  <blockquote className="text-sm text-gray-600 bg-gray-50 border-l-4 border-gray-300 pl-3 py-1">{task.quote}</blockquote>
                )}
              </div>
            )
          })}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => {
                setDraft(null)
                setPasting(true)
              }}
              className="py-3 border border-white/70 bg-white/45 backdrop-blur-md text-gray-700 rounded-lg font-medium"
            >
              重新粘贴
            </button>
            <button
              onClick={() => {
                update({ tasks: draft })
                setPasting(false)
                navigate('/week')
              }}
              disabled={draft.length === 0}
              className="py-3 fill-pink text-white rounded-lg font-medium disabled:opacity-50"
            >
              确认，排进本周
            </button>
          </div>
        </>
      )}
    </PrototypeLayout>
  )
}

export default Inbox
