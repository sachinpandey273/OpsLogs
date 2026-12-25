import { HttpError } from './errors.js'
import { lengths, severities, statuses } from './incident.js'

function checkKeys(body, allowed) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || !Object.keys(body).length) {
    throw new HttpError(400, 'Provide a non-empty JSON object.')
  }
  if (Object.keys(body).some(key => !allowed.includes(key))) {
    throw new HttpError(400, 'Only these fields can be submitted: ' + allowed.join(', ') + '.')
  }
}

function trim(value) {
  return typeof value === 'string' ? value.trim() : ''
}

export function details(body, partial = false) {
  const allowed = [...Object.keys(lengths), 'severity']
  checkKeys(body, allowed)
  const data = {}
  const fields = {}
  for (const key of allowed) {
    if (partial && !Object.hasOwn(body, key)) continue
    const value = trim(body[key])
    if (key === 'severity') {
      if (!severities.includes(value)) fields[key] = 'Choose a valid severity.'
    } else {
      const [min, max] = lengths[key]
      if (value.length < min || value.length > max) fields[key] = `Use ${min}–${max} characters.`
    }
    data[key] = value
  }
  if (Object.keys(fields).length) throw new HttpError(400, 'Check the highlighted fields.', fields)
  return data
}

const transitions = { Open: 'Investigating', Investigating: 'Resolved', Resolved: 'Investigating' }

export function statusChange(body) {
  checkKeys(body, ['expectedStatus', 'nextStatus', 'note'])
  const { expectedStatus, nextStatus } = body
  if (!statuses.includes(expectedStatus) || transitions[expectedStatus] !== nextStatus) {
    throw new HttpError(400, 'Invalid status change.')
  }
  const note = trim(body.note)
  const required = expectedStatus !== 'Open'
  if ((body.note !== undefined && typeof body.note !== 'string') ||
      (required && note.length < 5) || note.length > 500) {
    const message = required ? 'Enter a note of 5–500 characters.' : 'Use a text note of up to 500 characters.'
    throw new HttpError(400, message, { note: message })
  }
  return { expectedStatus, nextStatus, note: note || 'Investigation started.' }
}
