import { CircleDot, CircleCheck, ScanSearch } from 'lucide-react'

export const statuses = ['Open', 'Investigating', 'Resolved']
export const severities = ['Critical', 'High', 'Medium', 'Low']
export const icons = { Open: CircleDot, Investigating: ScanSearch, Resolved: CircleCheck }
export const fullDate = value => new Date(value).toLocaleString(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
})

export function relative(value, now) {
  const mins = Math.floor((now - new Date(value)) / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (mins < 1440) return `${Math.floor(mins / 60)}h ago`
  if (mins < 10080) return `${Math.floor(mins / 1440)}d ago`
  return new Date(value).toLocaleDateString()
}

export function Badge({ status }) {
  return <span className={'badge ' + status}><i />{status}</span>
}

export function Severity({ value }) {
  return <span className={'severity ' + value}>
    <span aria-hidden="true">{[1, 2, 3, 4].map(n =>
      <i key={n} style={{ height: 2 + n * 3, opacity: n <= 4 - severities.indexOf(value) ? 1 : .22 }} />
    )}</span>{value}
  </span>
}

// One sample per hour, counting entries into this status over the prior three hours.
function Trend({ items, status, now }) {
  const times = items.flatMap(item => item.history
    .filter(entry => entry.status === status).map(entry => Date.parse(entry.timestamp)))
  const samples = Array.from({ length: 25 }, (_, i) => {
    const end = now - (24 - i) * 3600000
    return times.filter(t => t <= end && t > end - 10800000).length
  })
  const max = Math.max(1, ...samples)
  const points = samples.map((n, i) => [i * 6, 50 - n * 40 / max])
  const curve = points.slice(1).reduce((d, [x, y], i) =>
    d + ` C${x - 3} ${points[i][1]} ${x - 3} ${y} ${x} ${y}`, 'M0 ' + points[0][1])
  return <svg className="trend" viewBox="-2 0 154 63" aria-hidden="true">
    <defs>
      <linearGradient id={status} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="currentColor" stopOpacity=".23" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path d={curve + ' V63 H0 Z'} fill={`url(#${status})`} />
    <path d={curve} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="144" cy={points.at(-1)[1]} r="6" fill="currentColor" opacity=".17" />
    <circle cx="144" cy={points.at(-1)[1]} r="3" fill="currentColor" />
  </svg>
}

export function Summary({ items, now, selected, onSelect }) {
  return <div className="summary">
    {statuses.map(status => {
      const Icon = icons[status]
      const count = items.filter(item => item.status === status).length
      return <button key={status} className={'card ' + status} aria-label={`${status} ${count}`} aria-pressed={selected === status}
        title={`Filter by ${status}. Chart: entries into this status per rolling 3 hours over the last day.`}
        onClick={() => onSelect(selected === status ? '' : status)}>
        <span className="card-label"><Icon size={19} />{status}</span>
        <strong>{count}</strong>
        <Trend items={items} status={status} now={now} />
      </button>
    })}
  </div>
}
