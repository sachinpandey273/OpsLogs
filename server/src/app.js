import express from 'express'
import { incidents } from './routes.js'
import { handleError } from './errors.js'

export const app = express()
app.disable('x-powered-by')
app.use(express.json({ limit: '16kb' }))
app.use('/api/incidents', incidents)
app.use((req, res) => res.status(404).json({ message: 'Route not found.' }))
app.use(handleError)
