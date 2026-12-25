import mongoose from 'mongoose'

export const statuses = ['Open', 'Investigating', 'Resolved']
export const severities = ['Low', 'Medium', 'High', 'Critical']
export const lengths = { title: [5, 100], service: [2, 50], description: [10, 1000] }

const historyEntry = new mongoose.Schema({
  status: { type: String, enum: statuses, required: true },
  note: { type: String, trim: true, maxlength: 500, default: '' },
  timestamp: { type: Date, required: true, default: Date.now }
}, { _id: false })

function field([minlength, maxlength]) {
  return { type: String, required: true, trim: true, minlength, maxlength }
}

const schema = new mongoose.Schema({
  title: field(lengths.title),
  service: field(lengths.service),
  description: field(lengths.description),
  severity: { type: String, required: true, enum: severities },
  status: { type: String, required: true, enum: statuses, default: 'Open' },
  history: { type: [historyEntry], default: () => [{ status: 'Open', note: 'Incident reported.' }] }
}, { timestamps: true, versionKey: false })

export const Incident = mongoose.model('Incident', schema)
