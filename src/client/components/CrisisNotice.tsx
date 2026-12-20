export interface CrisisResource {
  name: string
  contact: string
  note: string
}

interface CrisisNoticeProps {
  resources: CrisisResource[]
  onBack: () => void
  backLabel: string
}

// 危机提示：跳出“未来的你”的角色，文案不使用宠物口吻。用户填写的那段文字没有被保存。
function CrisisNotice({ resources, onBack, backLabel }: CrisisNoticeProps) {
  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-2xl mx-auto card p-6 space-y-6">
        <h2 className="text-2xl font-bold text-gray-800">先停一下，你的安全更重要</h2>
        <p className="text-gray-700 leading-relaxed">
          你刚才写的内容让我们有些担心。这个应用不是心理咨询，这件事值得由真正能帮到你的人来陪你。
          如果你正在经历很难的时刻，请联系下面的渠道，或者告诉一个你信任的人。
        </p>
        <ul className="space-y-3">
          {resources.map(resource => (
            <li key={resource.name} className="border border-white/70 bg-white/45 rounded-lg p-4">
              <p className="font-medium text-gray-800">{resource.name}</p>
              {resource.contact && (
                <a href={`tel:${resource.contact}`} className="text-2xl font-bold text-indigo-600">
                  {resource.contact}
                </a>
              )}
              <p className="text-sm text-gray-600">{resource.note}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-gray-500">你刚才写的那段文字没有被保存。</p>
        <button
          onClick={onBack}
          className="w-full py-3 border border-white/70 bg-white/45 backdrop-blur-md text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors"
        >
          {backLabel}
        </button>
      </div>
    </div>
  )
}

export default CrisisNotice
