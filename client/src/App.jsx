import { useEffect, useRef, useState } from 'react'
import { ArrowDown, Boxes, ChevronDown, ChevronRight, CircleAlert, CircleCheck,
  History, LayoutDashboard, ListFilter, Moon, Plus, RefreshCw, Search, Sun, X } from 'lucide-react'
import { request } from './api.js'
import { Summary, Severity, Badge, statuses, severities, relative, fullDate } from './display.jsx'
import IncidentDialog from './IncidentDialog.jsx'

function Filter({ label, choices, value, set }) {
  return <label className="filter">
    <select aria-label={label} value={value} onChange={e => set(e.target.value)}>
      <option value="">All {label.toLowerCase() === 'status' ? 'statuses' : 'severities'}</option>
      {choices.map(choice => <option key={choice}>{choice}</option>)}
    </select>
    <ChevronDown size={15} />
  </label>
}

function IncidentTable({ items, open, now }) {
  return <div className="table-wrap"><table>
    <thead><tr><th>Incident</th><th>Service</th><th>Severity</th><th>Status</th>
      <th aria-sort="descending">Updated <ArrowDown size={13} /></th><th aria-label="View" /></tr></thead>
    <tbody>{items.map(item => <tr key={item._id} onClick={() => open(item)}>
      <td><button className="title-link">{item.title}</button></td>
      <td><span className="service"><Boxes size={15} />{item.service}</span></td>
      <td><Severity value={item.severity} /></td>
      <td><Badge status={item.status} /></td>
      <td><time title={fullDate(item.updatedAt)}>{relative(item.updatedAt, now)}</time></td>
      <td><ChevronRight size={16} /></td>
    </tr>)}</tbody>
  </table></div>
}

function Activity({ items, open }) {
  const events = items.flatMap(item => item.history.map((entry, index) => ({ item, entry, index })))
    .sort((a, b) => Date.parse(b.entry.timestamp) - Date.parse(a.entry.timestamp))
  return <div className="activity">{events.map(({ item, entry, index }) =>
    <button key={item._id + '-' + index} onClick={() => open(item)}>
      <Badge status={entry.status} />
      <span><b>{item.title}</b><span className="event-note">{entry.note}</span></span>
      <time>{fullDate(entry.timestamp)}</time><ChevronRight size={16} />
    </button>)}</div>
}

export default function App() {
  const [items, setItems] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const [status, setStatus] = useState('')
  const [severity, setSeverity] = useState('')
  const [search, setSearch] = useState('')
  const [now, setNow] = useState(Date.now)
  const [light, setLight] = useState(() => localStorage.getItem('theme') === 'light')
  const [activity, setActivity] = useState(false)
  const input = useRef()
  const generation = useRef(0)

  async function refresh() {
    const id = ++generation.current
    setLoading(true)
    try {
      const records = await request()
      if (id !== generation.current) return
      setItems(records)
      setNow(Date.now())
      setError('')
    } catch (err) {
      if (id === generation.current) setError(err.message)
    } finally {
      if (id === generation.current) setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
    const timer = setInterval(() => setNow(Date.now()), 30000)
    function shortcut(e) {
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !document.querySelector('dialog[open]') &&
          document.activeElement !== input.current && input.current) {
        e.preventDefault()
        input.current.focus()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => {
      clearInterval(timer)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3600)
    return () => clearTimeout(timer)
  }, [notice])

  function clear() {
    setStatus('')
    setSeverity('')
    setSearch('')
  }
  function open(item) {
    setNotice('')
    setDialog({ item })
  }
  function saved(record, message, stayOpen) {
    setItems(old => {
      const rest = (old || []).filter(i => i._id !== (record?._id || dialog.item?._id))
      return record ? [record, ...rest] : rest
    })
    if (!dialog.item) {
      clear()
      setActivity(false)
    }
    setDialog(stayOpen ? { item: record } : null)
    setNotice(message)
    refresh()
  }

  const query = search.trim().toLowerCase()
  const filtered = items?.filter(item => (!status || item.status === status) &&
    (!severity || item.severity === severity) &&
    [item.title, item.service].some(value => value.toLowerCase().includes(query)))
  const hasFilters = !!(search || status || severity)
  const report = <button className="primary" onClick={() => open(null)}><Plus size={19} />Report incident</button>
  const refreshButton = <button className="icon refresh" onClick={refresh} disabled={loading}
    aria-label="Refresh incidents" title="Refresh incidents"><RefreshCw size={16} className={loading ? 'spin' : ''} /></button>

  return <div className={'shell' + (light ? ' light' : '')}>
    <header><div className="container bar">
      <div className="brand"><img src="/logo.svg" width="32" alt="" />OpsLog</div>
      <nav>
        <button aria-pressed={!activity} onClick={() => setActivity(false)}><LayoutDashboard />Dashboard</button>
        <button aria-pressed={activity} onClick={() => setActivity(true)}><History />Activity</button>
      </nav>
      <div className="tools">
        <span className={error ? 'offline' : ''}><i />{error ? 'Disconnected' : loading ? 'Syncing' : 'Connected'}</span>
        <button className="icon" aria-label={light ? 'Use dark theme' : 'Use light theme'}
          onClick={() => { localStorage.setItem('theme', light ? 'dark' : 'light'); setLight(!light) }}>
          {light ? <Moon /> : <Sun />}
        </button>
      </div>
    </div></header>
    <main className="container">
      <div className="heading">
        <h1>{activity ? 'Activity log' : 'Incident overview'}</h1>
        {activity ? refreshButton : report}
      </div>
      {error && <div className="error" role="alert"><CircleAlert size={18} />{error} {items && 'Showing the last loaded data.'}
        <button onClick={refresh} disabled={loading}>Retry</button></div>}
      {!items && loading && <div className="empty" role="status">Loading incidents…</div>}
      {items && (activity ?
        items.length ? <Activity items={items} open={open} /> : <div className="empty">No activity yet.</div>
        : <>
          <Summary items={items} now={now} selected={status} onSelect={setStatus} />
          <section aria-label="Incident list">
            <div className="toolbar">
              <h2>{hasFilters ? 'Results' : 'All incidents'} <span className="count">{filtered.length}</span></h2>
              <label className="search">
                <Search size={17} /><input ref={input} aria-label="Search incidents"
                  placeholder="Search title or service…" value={search} onChange={e => setSearch(e.target.value)} />
                {search ? <button className="icon" aria-label="Clear search" onClick={() => setSearch('')}><X size={16} /></button> : <kbd>/</kbd>}
              </label>
              <Filter label="Status" choices={statuses} value={status} set={setStatus} />
              <Filter label="Severity" choices={severities} value={severity} set={setSeverity} />
              {refreshButton}
            </div>
            {hasFilters && <div className="filter-summary"><ListFilter size={15} />
              Showing {filtered.length} of {items.length} incidents
              <button onClick={clear}>Clear filters</button></div>}
            {filtered.length ? <IncidentTable items={filtered} now={now} open={open} /> :
              <div className="empty"><Search size={28} />
                <h2>{items.length ? 'No incidents match your filters' : 'No incidents yet'}</h2>
                {items.length ? 'Try another title, service or filter.' : 'Report an incident to start tracking it here.'}
              </div>}
          </section>
        </>)}
    </main>
    {dialog && <IncidentDialog key={dialog.item?._id || 'new'} item={dialog.item} onSave={saved}
      onClose={() => setDialog(null)} onRefresh={refresh} />}
    {notice && !dialog && <div className="notice" role="status"><CircleCheck size={19} />{notice}</div>}
  </div>
}
