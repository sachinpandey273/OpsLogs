import { Router } from 'express'
import { Incident } from './incident.js'
import { details, statusChange } from './validation.js'
import { HttpError } from './errors.js'

export const incidents = Router()

function found(record) {
  if (!record) throw new HttpError(404, 'Incident not found.')
  return record
}

incidents.param('id', (req, res, next, id) => {
  if (!/^[0-9a-f]{24}$/i.test(id)) throw new HttpError(400, 'Invalid incident ID.')
  next()
})

incidents.get('/', async (req, res) => {
  res.json(await Incident.find().sort({ updatedAt: -1, _id: -1 }).lean())
})

incidents.post('/', async (req, res) => {
  res.status(201).json(await Incident.create(details(req.body)))
})

incidents.get('/:id', async (req, res) => {
  res.json(found(await Incident.findById(req.params.id)))
})

const after = { returnDocument: 'after', runValidators: true }

incidents.patch('/:id', async (req, res) => {
  const data = details(req.body, true)
  res.json(found(await Incident.findByIdAndUpdate(req.params.id, { $set: data }, after)))
})

incidents.patch('/:id/status', async (req, res) => {
  const { expectedStatus, nextStatus, note } = statusChange(req.body)
  const _id = req.params.id
  // The status predicate and both changes are part of one atomic document write.
  const saved = await Incident.findOneAndUpdate(
    { _id, status: expectedStatus },
    { $set: { status: nextStatus }, $push: { history: { status: nextStatus, note, timestamp: new Date() } } },
    after
  )
  if (!saved) {
    found(await Incident.exists({ _id }))
    throw new HttpError(409, 'This incident changed in another tab. Refresh to see its current status.')
  }
  res.json(saved)
})

incidents.delete('/:id', async (req, res) => {
  found(await Incident.findByIdAndDelete(req.params.id))
  res.status(204).end()
})
