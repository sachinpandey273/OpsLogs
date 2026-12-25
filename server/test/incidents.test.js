import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import request from 'supertest'
import { localMongo } from '../localMongo.js'
import { app } from '../src/app.js'
import { Incident } from '../src/incident.js'
import { seed } from '../src/examples.js'

let mongo
before(async () => {
  mongo = await localMongo()
  await mongoose.connect(mongo.getUri('opslog_test'))
})
after(async () => {
  await mongoose.disconnect()
  await mongo?.stop()
})

const api = request(app)
const base = '/api/incidents'
const input = { title: 'Checkout API returning 502', service: 'checkout-api',
  severity: 'High', description: 'Customers cannot finish card payments.' }
const create = async () => (await api.post(base).send(input).expect(201)).body
const read = id => Incident.findById(id).lean()
const start = { expectedStatus: 'Open', nextStatus: 'Investigating' }
const resolve = { expectedStatus: 'Investigating', nextStatus: 'Resolved' }
const reopen = { expectedStatus: 'Resolved', nextStatus: 'Investigating' }
const change = (id, body) => api.patch(base + '/' + id + '/status').send(body)

test('creates trimmed details and one server-owned Open event, returns the same document', async () => {
  const { body } = await api.post(base).send({ ...input, service: ' checkout-api ' }).expect(201)
  assert.equal(body.service, input.service)
  assert.equal(body.status, 'Open')
  assert.deepEqual(body.history.map(e => e.status), ['Open'])
  for (const t of [body.history[0].timestamp, body.createdAt, body.updatedAt]) assert.ok(Date.parse(t))
  const result = await api.get(base + '/' + body._id).expect(200)
  assert.deepEqual(result.body, body)
  assert.deepEqual((await api.get(base).expect(200)).body[0], body)
})

test('partial edits preserve history and move the updated record to the top', async () => {
  const incident = await create()
  await create()
  const { body } = await api.patch(base + '/' + incident._id).send({ severity: 'Low', title: '  Changed title  ' }).expect(200)
  assert.equal(body.title, 'Changed title')
  assert.equal(body.severity, 'Low')
  assert.equal(body.service, incident.service)
  assert.deepEqual(body.history, incident.history)
  assert.deepEqual((await api.get(base)).body[0], body)
})

test('rejects missing, malformed, invalid and protected fields without changing data', async () => {
  const item = await create()
  const before = await read(item._id)
  const count = await Incident.countDocuments()
  for (const key of Object.keys(input)) {
    await api.post(base).send({ ...input, [key]: undefined }).expect(400)
  }
  for (const invalid of [{ title: '    abcd' }, { title: 'a'.repeat(101) }, { service: 23 },
    { service: 's'.repeat(51) }, { service: ' a ' }, { description: null }, { description: 'brief' },
    { description: 'z'.repeat(1001) }, { severity: 'urgent' }, { severity: ['Low'] },
    { status: 'Resolved' }, { history: [] }, { createdAt: 'yesterday' }, { updatedAt: new Date() },
    { _id: item._id }, { $set: { status: 'Resolved' } }]) {
    await api.post(base).send({ ...input, ...invalid }).expect(400)
    await api.patch(base + '/' + item._id).send(invalid).expect(400)
  }
  await api.patch(base + '/' + item._id).send({}).expect(400)
  await api.post(base).type('json').send('{').expect(400)
  assert.deepEqual(await read(item._id), before)
  assert.equal(await Incident.countDocuments(), count)
})

test('invalid IDs return 400 and absent records return 404 on every record endpoint', async () => {
  for (const [id, code] of [['bad-id', 400], [new mongoose.Types.ObjectId(), 404]]) {
    const path = base + '/' + id
    await api.get(path).expect(code)
    await api.patch(path).send({ severity: 'Low' }).expect(code)
    await change(id, start).expect(code)
    await api.delete(path).expect(code)
  }
})

test('illegal transitions are rejected before the stale status check', async () => {
  const { _id } = await create()
  const before = await read(_id)
  for (const body of [{ ...start, nextStatus: 'Resolved' }, { ...resolve, nextStatus: 'Open' },
    { ...start, history: [] }, { ...start, note: 100 }, { nextStatus: 'Investigating' },
    { ...start, expectedStatus: { $ne: 'Resolved' } }]) await change(_id, body).expect(400)
  await change(_id, { ...resolve, note: 'Already solved' }).expect(409)
  assert.deepEqual(await read(_id), before)
})

test('resolution and reopening require meaningful notes, preserve the fix and append once', async () => {
  const { _id } = await create()
  await change(_id, start).expect(200)
  const fix = 'Rolled back the checkout release.'
  for (const [action, note] of [[resolve, fix], [reopen, 'The error returned.']]) {
    const prior = await read(_id)
    for (const invalid of [undefined, ' ', '  abcd ', 'a'.repeat(501), null, {}]) {
      await change(_id, { ...action, note: invalid }).expect(400)
      assert.deepEqual(await read(_id), prior)
    }
    const { body } = await change(_id, { ...action, note: ' ' + note + ' ' }).expect(200)
    assert.equal(body.status, action.nextStatus)
    const stored = await read(_id)
    assert.equal(stored.status, action.nextStatus)
    assert.deepEqual(stored.history.slice(0, -1), prior.history)
    assert.equal(stored.history.at(-1).note, note)
  }
  const { history } = await read(_id)
  assert.deepEqual(history.map(h => h.status), ['Open', 'Investigating', 'Resolved', 'Investigating'])
  assert.equal(history[2].note, fix)
})

test('two simultaneous status requests create only one event', async () => {
  const { _id } = await create()
  const results = await Promise.all([change(_id, start), change(_id, start)])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
  const stored = await read(_id)
  assert.equal(stored.status, 'Investigating')
  assert.deepEqual(stored.history.map(h => h.status), ['Open', 'Investigating'])
})

test('deletes one record with an empty response', async () => {
  const { _id } = await create()
  const result = await api.delete(base + '/' + _id).expect(204)
  assert.equal(result.text, '')
  assert.equal(await read(_id), null)
})

test('seed refuses to touch the test database', async () => {
  await assert.rejects(seed(), /Refusing/)
})
