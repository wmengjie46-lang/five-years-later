import { ReactNode, useState } from 'react'
import { Link } from 'react-router-dom'
import { PET_SIZES, REMIND_LEADS } from '../../../functions/settings.mjs'
import EraseData from '../components/EraseData'
import ProfileSection from '../components/ProfileSection'
import StartOver from '../components/StartOver'
import { setMusicWanted, useMusicWanted } from '../music/useMusic'
import { PetSettings, useSettings } from '../pet/settings'
import PrototypeLayout from '../prototype/Layout'
import { usePrototype } from '../prototype/store'
import { useProfile } from '../prototype/useProfile'
import { useFeishuCourses } from '../prototype/useFeishuCourses'
import { WEEK_DAYS } from '../prototype/sample'

const SIZE_LABELS: Record<string, string> = { small: '小', medium: '中', large: '大' }

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    // 手机上放不下时，控件换到下一行，标题不会被挤成竖排。
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 border-b border-gray-100 last:border-0">
      <div className="min-w-[8rem] flex-1">
        <p className="text-gray-800">{label}</p>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </div>
      <div className="shrink-0 max-w-full">{children}</div>
    </div>
  )
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors ${checked ? 'bg-indigo-600' : 'bg-gray-300'}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}

function Choice<T extends string | number>({ value, options, label, onChange }: { value: T; options: { value: T; label: string }[]; label: string; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 bg-gray-100 rounded-lg p-1">
      {options.map(option => (
        <button
          key={String(option.value)}
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`px-3 py-1 rounded-md text-sm ${value === option.value ? 'bg-white shadow text-indigo-700 font-medium' : 'text-gray-600'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

// 提醒和宠物的设置。存在后端，桌宠几分钟内会读到新设置。
function Settings() {
  const { userId, status: profileStatus } = useProfile()
  const { settings, status, save } = useSettings(profileStatus === 'ready' ? userId : null)
  const [saving, setSaving] = useState(false)
  const { state: prototype, update: updatePrototype, reset: resetPrototype } = usePrototype()
  const music = useMusicWanted()
  const feishu = useFeishuCourses(WEEK_DAYS[0])
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const change = async (patch: Partial<PetSettings>) => {
    setSaving(true)
    setError('')
    const ok = await save(patch).catch(() => false)
    setSaving(false)
    if (!ok) setError('没保存上，稍后再试一次。')
  }

  if (profileStatus === 'missing') {
    return (
      <PrototypeLayout banner={false}>
        <div className="card p-6 text-center space-y-3">
          <p className="text-gray-700">先建档，才有可以设置的宠物。</p>
          <Link to="/onboarding" className="inline-block px-6 py-2 fill-pink text-white rounded-lg">开始建档</Link>
        </div>
      </PrototypeLayout>
    )
  }

  return (
    <PrototypeLayout banner={false}>
      <div className="flex items-baseline justify-between">
        <h1 className="text-xl font-bold text-gray-800">设置</h1>
        <p className="text-xs text-gray-500" role="status">{saving ? '保存中…' : error || (status === 'ready' ? '改动会自动保存' : '')}</p>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section className="card px-5 py-2">
        <h2 className="text-sm font-medium text-gray-500 pt-3">每天</h2>
        <Row label="晚上一问" hint="TA 问你：今天是你选的吗？">
          <input
            type="time"
            aria-label="晚上一问的时间"
            value={settings.eveningAt}
            onChange={event => event.target.value && change({ eveningAt: event.target.value })}
            className="border border-gray-200 rounded px-1.5 py-1 text-sm"
          />
        </Row>
      </section>

      <section className="card px-5 py-2">
        <h2 className="text-sm font-medium text-gray-500 pt-3">提醒（桌面版）</h2>
        <Row label="提前提醒" hint="到点前多久冒出来叫你">
          <Choice
            label="提前提醒"
            value={settings.remindLead}
            options={REMIND_LEADS.map(minutes => ({ value: minutes, label: minutes === 0 ? '准点' : `${minutes} 分钟` }))}
            onChange={remindLead => change({ remindLead })}
          />
        </Row>
        <Row label="上课时不打扰" hint="按你的课表">
          <Toggle label="上课时不打扰" checked={settings.skipDuringClass} onChange={skipDuringClass => change({ skipDuringClass })} />
        </Row>
        <Row label="免打扰时段" hint="这段时间只安静趴着">
          <div className="flex items-center gap-1 text-sm">
            <input
              type="time"
              aria-label="免打扰开始"
              value={settings.quietStart}
              onChange={event => event.target.value && change({ quietStart: event.target.value })}
              className="border border-gray-200 rounded px-1.5 py-1"
            />
            <span className="text-gray-400">到</span>
            <input
              type="time"
              aria-label="免打扰结束"
              value={settings.quietEnd}
              onChange={event => event.target.value && change({ quietEnd: event.target.value })}
              className="border border-gray-200 rounded px-1.5 py-1"
            />
          </div>
        </Row>
        <Row label="每天最多提醒" hint="超过就不再主动叫你">
          <div className="flex items-center gap-2">
            <button
              aria-label="少一次"
              disabled={settings.maxReminders <= 1}
              onClick={() => change({ maxReminders: settings.maxReminders - 1 })}
              className="w-8 h-8 rounded-full border border-gray-300 disabled:opacity-40"
            >
              −
            </button>
            <span className="w-10 text-center text-gray-800">{settings.maxReminders} 次</span>
            <button
              aria-label="多一次"
              disabled={settings.maxReminders >= 10}
              onClick={() => change({ maxReminders: settings.maxReminders + 1 })}
              className="w-8 h-8 rounded-full border border-gray-300 disabled:opacity-40"
            >
              +
            </button>
          </div>
        </Row>
      </section>

      <section className="card px-5 py-2">
        <h2 className="text-sm font-medium text-gray-500 pt-3">宠物</h2>
        <Row label="大小">
          <Choice
            label="宠物大小"
            value={settings.petSize}
            options={(PET_SIZES as PetSettings['petSize'][]).map(size => ({ value: size, label: SIZE_LABELS[size] }))}
            onChange={petSize => change({ petSize })}
          />
        </Row>
        <Row label="偶尔自言自语" hint="关掉后只在提醒和你点它时说话">
          <Toggle label="偶尔自言自语" checked={settings.chatter} onChange={chatter => change({ chatter })} />
        </Row>
        <Row label="用 emoji 回应" hint="TA 偶尔在你的消息上贴一个 emoji，只表示“收到了”；你也可以给 TA 的消息贴一个。只存在这台设备上">
          <Toggle label="用 emoji 回应" checked={prototype.emojiOn} onChange={emojiOn => updatePrototype({ emojiOn })} />
        </Row>
        <Row label="背景音乐" hint="轻柔的和弦和音乐盒声，网页现场合成。点页面以后才开始放；左下角或对话页顶部的音符也能开关。只存在这台设备上">
          <Toggle label="背景音乐" checked={music} onChange={setMusicWanted} />
        </Row>
        <Row label="衣服、动作和光点" hint="在对话主界面右边的“衣柜”里">
          <Link to="/chat?tab=ward" className="text-sm text-indigo-700 underline">去看看</Link>
        </Row>
        <Row label="开场" hint="再看一遍故事简介和序章">
          <Link to="/?replay=1" className="text-sm text-indigo-700 underline">重看</Link>
        </Row>
      </section>

      {/* 飞书课表（SPEC 补充 v1.31）：接上没有；没接上时给出自己的用户 ID，部署时配成课表的主人 */}
      <section className="card px-5 py-2">
        <h2 className="text-sm font-medium text-gray-500 pt-3">课表</h2>
        {/* 自己的课表（v1.32）：手填或导入 .ics，只存在这台设备上 */}
        <Row
          label="我的课表"
          hint={prototype.myCourses ? `${prototype.myCourses.length} 节课，只存在这台设备上` : '还在用示例课表。可以一节节填，或导入 .ics'}
        >
          <Link to="/chat?tab=week&edit=1" className="text-sm text-indigo-700 underline">{prototype.myCourses ? '编辑' : '填课表'}</Link>
        </Row>
        <Row
          label="飞书「课表」日历"
          hint={feishu.status === 'off' ? '没接上（只给作者本人用）' : feishu.status === 'error' ? '接上了，但这次没读到' : feishu.status === 'loading' ? '正在检查…' : '已接上，本周页的课从飞书读'}
        >
          <Link to="/chat?tab=week" className="text-sm text-indigo-700 underline">看本周</Link>
        </Row>
        <Row label="你的用户 ID" hint="课表只给这个 ID 看。部署时请 Qoder 把它配成 FEISHU_OWNER_USER_ID">
          <span className="flex items-center gap-2">
            <code className="text-xs text-gray-600 select-all break-all">{userId ?? '（还没有）'}</code>
            {userId && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(userId).then(() => setCopied(true), () => setCopied(false))
                }}
                className="text-sm text-indigo-700 underline shrink-0"
              >
                {copied ? '已复制' : '复制'}
              </button>
            )}
          </span>
        </Row>
      </section>

      <section className="card p-5 space-y-2">
        <h2 className="text-sm font-medium text-gray-500">桌面版</h2>
        <p className="text-sm text-gray-700">让未来的你趴在电脑桌面上，到点主动来找你。</p>
        <Link to="/desktop" className="inline-block px-4 py-2 fill-pink text-white rounded-lg text-sm font-medium">安装和配对</Link>
      </section>

      {/* 档案（原来在“我”页，SPEC 补充 v1.33 挪到这里） */}
      <ProfileSection />

      <section className="card p-5 space-y-2">
        <h2 className="text-sm font-medium text-gray-500">原型进度</h2>
        <p className="text-sm text-gray-700">清空聊天、本周、日子记录、想做清单、章节、光点、装扮、随身物。建档和课表不受影响。</p>
        <button
          type="button"
          onClick={() => {
            if (window.confirm('清空原型里的进度（聊天、本周、日子记录、想做清单、章节、光点、装扮、随身物）？你的建档和课表不受影响。')) resetPrototype()
          }}
          className="text-sm text-gray-600 underline"
        >
          重置原型
        </button>
      </section>

      <section className="card p-5 space-y-2 text-center">
        <h2 className="text-sm font-medium text-gray-500 text-left">从头开始</h2>
        <p className="text-sm text-gray-700 text-left">换一个新的你，从序章重新走一遍建档。</p>
        <StartOver />
      </section>

      <section className="card p-5 space-y-2">
        <h2 className="text-sm font-medium text-gray-500">删除我的全部数据</h2>
        <p className="text-sm text-gray-700">“从头开始”只是换一个新的你，旧档案还留在服务器上。这里会把服务器和这台设备上的都删掉。</p>
        <EraseData userId={userId} />
      </section>
    </PrototypeLayout>
  )
}

export default Settings
