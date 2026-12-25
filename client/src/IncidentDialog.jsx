import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Check, Pencil, Trash2, X } from 'lucide-react'
import { request } from './api.js'
import { Badge, Severity, fullDate, icons, severities } from './display.jsx'

const transitions = {
  Open: { action: 'Start investigating', next: 'Investigating' },
  Investigating: { action: 'Resolve incident', next: 'Resolved', label: 'Resolution note' },
  Resolved: { action: 'Reopen incident', next: 'Investigating', label: 'Reason for reopening' }
}

const limits = { title: [5, 100], service: [2, 50], description: [10, 1000], note: [5, 500] }

function validate(data) {
  const errors = {}
  for (const [key, value] of Object.entries(data)) {
    if (key === 'severity') {
      if (!severities.includes(value)) errors[key] = 'Choose a severity.'
    } else {
      const [min, max] = limits[key]
      if (value.length < min || value.length > max) errors[key] = `Use ${min}–${max} characters.`
    }
  }
  return errors
}

function Field({ name, label, value, error }) {
  const props = { name, id: name, defaultValue: value, required: true,
    'aria-invalid': !!error, 'aria-describedby': error ? name + '-error' : undefined }
  return <div className="field">
    <label htmlFor={name}>{label}</label>
    {name === 'severity' ? <select {...props}>
      <option value="">Select severity</option>
      {severities.map(level => <option key={level}>{level}</option>)}
    </select> : name === 'description' || name === 'note' ?
      <textarea {...props} rows={4} /> : <input {...props} />}
    {error && <small id={name + '-error'}>{error}</small>}
  </div>
}

function Details({ item }) {
  return <>
    <div className="tags"><Badge status={item.status} /><Severity value={item.severity} /></div>
    <h2>{item.title}</h2>
    <div className="meta">{item.service} · Reported {fullDate(item.createdAt)}</div>
    <p>{item.description}</p>
    <h3>Status history</h3>
    <ol className="timeline">{item.history.map((entry, index) => {
      const Icon = icons[entry.status]
      const reopened = item.history[index - 1]?.status === 'Resolved'
      return <li key={index} className={entry.status}>
        <Icon size={18} /><b>{reopened ? 'Reopened · Investigating' : entry.status}</b>
        <time>{fullDate(entry.timestamp)}</time><p>{entry.note}</p>
      </li>
    })}</ol>
  </>
}

export default function IncidentDialog({ item, onClose, onSave, onRefresh }) {
  const dialog = useRef()
  const [page, setPage] = useState(item ? 'view' : 'new')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [success, setSuccess] = useState('')
  const transition = transitions[item?.status]
  const path = item ? '/' + item._id : ''
  const headings = { new: 'Report incident', edit: 'Edit incident', view: 'Incident details',
    status: transition?.action, delete: 'Delete incident?' }

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  function go(nextPage) {
    setError(null)
    setSuccess('')
    setPage(nextPage)
  }

  async function reload() {
    setBusy(true)
    try {
      const current = await request(path)
      go('view')
      onSave(current, '', true)
    } catch (err) {
      setError(err)
      onRefresh()
    } finally { setBusy(false) }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    if (page === 'view' && transition.label) return go('status')
    const form = new FormData(event.currentTarget)
    const data = Object.fromEntries([...form].map(([key, value]) => [key, value.trim()]))
    const fields = validate(data)
    if (Object.keys(fields).length) {
      setError({ fields })
      event.currentTarget.elements.namedItem(Object.keys(fields)[0]).focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      if (page === 'delete') {
        await request(path, 'DELETE')
        onSave(null, 'Incident deleted.')
      } else if (page === 'new') {
        onSave(await request('', 'POST', data), 'Incident reported.')
      } else {
        const editing = page === 'edit'
        const saved = editing ? await request(path, 'PATCH', data) :
          await request(path + '/status', 'PATCH', {
            expectedStatus: item.status, nextStatus: transition.next, ...data
          })
        go('view')
        setSuccess(editing ? 'Changes saved.' : 'Status updated.')
        onSave(saved, '', true)
      }
    } catch (err) {
      setError(err)
    } finally { setBusy(false) }
  }

  function field(name, label) {
    return <Field name={name} label={label} value={item?.[name] || ''} error={error?.fields?.[name]} />
  }

  return <dialog ref={dialog} aria-labelledby="dialog-heading" onCancel={e => {
    e.preventDefault()
    if (!busy) onClose()
  }}>
    <div className="modal-head"><h2 id="dialog-heading">{headings[page]}</h2>
      <button className="icon" disabled={busy} aria-label="Close" onClick={onClose}><X size={20} /></button>
    </div>
    <form key={page} onSubmit={submit} noValidate>
      <div className="content">
        {page === 'view' && <Details item={item} />}
        {page === 'delete' && <p>This will permanently delete <b>{item.title}</b> and its entire history.</p>}
        {page === 'status' && <><p>{item.title}</p>{field('note', transition.label + ' (5–500 characters)')}</>}
        {(page === 'new' || page === 'edit') && <>
          {field('title', 'Title')}
          <div className="pair">{field('service', 'Service')}{field('severity', 'Severity')}</div>
          {field('description', 'Description')}
        </>}
      </div>
      {error?.message && <div className="error" role="alert">{error.message}
        {(error.status === 409 || error.status === 404) &&
          <button type="button" disabled={busy} onClick={error.status === 409 ? reload : () => { onRefresh(); onClose() }}>Refresh</button>}
      </div>}
      {success && <div role="status" className="success"><Check size={16} />{success}</div>}
      <footer>
        {page === 'view' ? <>
          <button type="button" disabled={busy} className="icon danger" title="Delete incident"
            aria-label="Delete incident" onClick={() => go('delete')}><Trash2 size={18} /></button>
          <button type="button" className="secondary" disabled={busy} onClick={() => go('edit')}><Pencil size={15} />Edit</button>
        </> : <button type="button" className="secondary" disabled={busy} onClick={() => item ? go('view') : onClose()}>Cancel</button>}
        <button className={page === 'delete' ? 'destructive' : 'primary'} disabled={busy || error?.status === 409}>
          {busy ? 'Saving…' : page === 'view' ? <>{transition.action}<ArrowRight size={16} /></> :
            page === 'edit' ? 'Save changes' : page === 'delete' ? 'Delete incident' : headings[page]}
        </button>
      </footer>
    </form>
  </dialog>
}
