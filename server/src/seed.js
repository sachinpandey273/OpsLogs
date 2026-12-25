import mongoose from 'mongoose'
import { connect } from './db.js'
import { seed } from './examples.js'

try {
  await connect()
  console.log(`Added ${await seed()} synthetic incidents.`)
} catch {
  console.error('Seed failed. Check MongoDB and use the opslog development database outside production.')
  process.exitCode = 1
} finally {
  await mongoose.disconnect()
}
