import { FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { CRISIS_RESOURCES, hasCrisisSignal } from '../../../functions/safety.mjs'
import { MAX_TODO_LENGTH, POINTS } from '../../../functions/rewards.mjs'
import { TODAY } from '../prototype/sample'
import { usePrototype } from '../prototype/store'
import type { Todo } from '../prototype/types'
import CrisisNotice from './CrisisNotice'

const newId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
const clean = (text: string) => text.replace(/[\r\n\t<>]+/g, ' ').trim().slice(0, MAX_TODO_LENGTH)

// 待办（SPEC 补充 v1.28）：自己写下要做的事 → 点“开始” → 点“完成”，完成了 +10 光点，可以去“我”页换礼券。
// compact：对话页左栏里的小版本，只显示还没做完的和今天做完的。
function TodoList({ compact = false }: { compact?: boolean }) {
  const { state, update } = usePrototype()
  const [draft, setDraft] = useState('')
  const [crisis, setCrisis] = useState(false)
  const [earned, setEarned] = useState<string | null>(null)

  const add = (event: FormEvent) => {
    event.preventDefault()
    if (hasCrisisSignal(draft)) {
      setDraft('')
      setCrisis(true)
      return
    }
    const title = clean(draft)
    if (!title) return
    const todo: Todo = { id: newId(), title, status: 'todo', createdAt: new Date().toISOString(), doneDay: null }
    update(prev => ({ todos: [...prev.todos, todo] }))
    setDraft('')
  }

  const setStatus = (id: string, status: Todo['status']) => {
    update(prev => ({ todos: prev.todos.map(todo => (todo.id === id ? { ...todo, status, doneDay: status === 'done' ? todo.doneDay ?? TODAY : todo.doneDay } : todo)) }))
    if (status === 'done') {
      setEarned(id)
      window.setTimeout(() => setEarned(current => (current === id ? null : current)), 1600)
    }
  }

  const remove = (id: string) => update(prev => ({ todos: prev.todos.filter(todo => todo.id !== id) }))

  const open = state.todos.filter(todo => todo.status !== 'done')
  const done = state.todos.filter(todo => todo.status === 'done' && (!compact || todo.doneDay === TODAY))
  const list = [...open, ...done]

  if (crisis) return <CrisisNotice resources={CRISIS_RESOURCES} onBack={() => setCrisis(false)} backLabel="回到待办" />

  return (
    <div className="space-y-2">
      <form onSubmit={add} className="flex gap-2">
        <input value={draft} maxLength={MAX_TODO_LENGTH} onChange={event => setDraft(event.target.value)} placeholder="写一件要做的事" className="flex-1 min-w-0 px-3 py-1.5 rounded-xl border border-white/80 bg-white/80 text-sm" />
        <button type="submit" disabled={!draft.trim()} className="px-3 py-1.5 rounded-xl fill-pink text-white text-sm disabled:opacity-50 shrink-0">加上</button>
      </form>
      {list.length === 0 ? (
        <p className="text-sm text-gray-500">还没有待办。做完一件给 {POINTS.todo} 光点，可以换礼券。</p>
      ) : (
        <ul className="space-y-1.5">
          {list.map(todo => (
            <li key={todo.id} className={`relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${todo.status === 'doing' ? 'bg-indigo-50 border border-indigo-200' : 'bg-white/60'}`}>
              <span className={`flex-1 min-w-0 ${todo.status === 'done' ? 'text-gray-400 line-through' : 'text-gray-800'}`}>{todo.title}</span>
              {todo.status === 'todo' && (
                <button type="button" onClick={() => setStatus(todo.id, 'doing')} className="shrink-0 px-2.5 py-0.5 rounded-full text-xs bg-white border border-indigo-200 text-indigo-700">开始</button>
              )}
              {todo.status === 'doing' && (
                <>
                  <span className="text-[11px] text-indigo-600 shrink-0">进行中</span>
                  <button type="button" onClick={() => setStatus(todo.id, 'done')} className="shrink-0 px-2.5 py-0.5 rounded-full text-xs fill-pink text-white">完成</button>
                </>
              )}
              {todo.status === 'done' && (
                <button type="button" onClick={() => setStatus(todo.id, 'todo')} className="shrink-0 text-[11px] text-gray-400 underline">还没做完</button>
              )}
              {!compact && (
                <button type="button" onClick={() => remove(todo.id)} aria-label={`删除“${todo.title}”`} className="shrink-0 text-gray-400 hover:text-gray-700">×</button>
              )}
              {earned === todo.id && <span className="absolute right-2 -top-3 text-xs font-bold text-blush-700 check-pop">+{POINTS.todo} 光点</span>}
            </li>
          ))}
        </ul>
      )}
      {compact && state.todos.some(todo => todo.status === 'done') && (
        <Link to="/me" className="block text-xs text-indigo-700 underline">攒的光点去换礼券</Link>
      )}
    </div>
  )
}

export default TodoList
