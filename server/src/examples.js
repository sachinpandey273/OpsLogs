import mongoose from 'mongoose'
import { Incident } from './incident.js'

// Minutes since report, investigation and resolution, newest activity first.
// Stable IDs allow repeated seeds to leave edited examples untouched.
const examples = [
  ['Elevated 5xx errors on payment gateway', 'payment-api', 'Critical', 'Card authorizations are failing for customers across two regions.', 4],
  ['High latency on user authentication', 'auth-service', 'High', 'Sign-ins take over three seconds after the latest rollout.', 128, 12],
  ['Database connection pool exhausted', 'postgres-primary', 'High', 'Worker connections reached the pool limit during a traffic spike.', 210, 135, 28, 'Fixed a connection leak in the worker and recycled the pool.'],
  ['Delayed delivery of outbound emails', 'email-worker', 'Medium', 'Password reset messages are arriving more than ten minutes late.', 46],
  ['Spike in cache miss rate', 'redis-cache', 'Medium', 'Cache hit rate dropped below 70% after the catalog refresh.', 392, 65],
  ['Storage utilization above 85%', 'object-storage', 'Low', 'Temporary exports are accumulating in the staging bucket.', 643, 532, 121, 'Applied the retention rule to expired temporary exports.'],
  ['Intermittent DNS lookup failures', 'edge-dns', 'High', 'The edge resolver intermittently times out for internal domains.', 145],
  ['Search index out of sync', 'search-api', 'Medium', 'New product listings are missing from the search results.', 320, 188, 165, 'Replayed the missed indexing jobs and compared item counts.'],
  ['Webhook retries increasing', 'event-router', 'Low', 'Partner endpoints are receiving duplicate delivery attempts.', 525, 202],
  ['Failed image uploads', 'media-api', 'High', 'Multipart uploads above ten megabytes fail on the final chunk.', 705, 660, 305, 'Restored the previous upload size limit at the ingress.'],
  ['Metrics ingestion lag', 'telemetry', 'Medium', 'Metrics from the west region are delayed by fifteen minutes.', 359],
  ['Scheduled exports timing out', 'report-worker', 'Low', 'Several large monthly exports exceeded the scheduler timeout.', 1035, 807, 409, 'Batched report queries and reran the affected exports.'],
  ['Stale inventory data', 'catalog-sync', 'Medium', 'Inventory updates are queued behind a failed bulk import.', 956, 880, 624, 'Removed the failed import and replayed the inventory queue.'],
  ['CPU saturation on worker nodes', 'job-runner', 'High', 'CPU usage has remained above 90% for several minutes.', 1235, 1210, 717, 'Capped parallel workers and scaled the job pool.'],
  ['Unexpected log volume', 'log-collector', 'Low', 'Debug logs are filling the daily ingestion quota.', 911],
  ['Unavailable invoice downloads', 'billing-api', 'Critical', 'Customers cannot download PDF copies of their invoices.', 1420, 1140, 933, 'Restored read access to generated invoices.'],
  ['Intermittent session expiry', 'auth-service', 'High', 'Sessions end early when switching between application nodes.', 1375, 1350, 1250, 'Corrected clock skew and verified session lifetimes.'],
  ['Missing dashboard events', 'telemetry', 'Medium', 'Dashboard events are missing for one availability zone.', 1571, 1510, 1435, 'Restarted the stalled collector and replayed its buffer.']
]

export async function seed() {
  if (!['opslog', 'opslog_demo'].includes(mongoose.connection.name) || process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed outside development.')
  }
  const now = Date.now()
  const at = minutes => new Date(now - minutes * 60000)
  let inserted = 0
  for (const [i, row] of examples.entries()) {
    const [title, service, severity, description, start, investigation, resolution, fix] = row
    const history = [{ status: 'Open', note: 'Incident reported.', timestamp: at(start) }]
    if (investigation) history.push({ status: 'Investigating', note: 'Investigation started.', timestamp: at(investigation) })
    if (resolution) history.push({ status: 'Resolved', note: fix, timestamp: at(resolution) })
    const last = history.at(-1)
    const _id = '65abcdef00000000' + (1058 - i).toString(16).padStart(8, '0')
    const sample = new Incident({ _id, title, service, severity, description, history,
      status: last.status, createdAt: at(start), updatedAt: last.timestamp })
    await sample.validate()
    const result = await Incident.updateOne({ _id }, { $setOnInsert: sample.toObject() },
      { upsert: true, timestamps: false })
    inserted += result.upsertedCount
  }
  return inserted
}
