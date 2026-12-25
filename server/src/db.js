import mongoose from 'mongoose'
import dotenv from 'dotenv'

dotenv.config({ quiet: true })

export async function connect() {
  if (!process.env.MONGODB_URI) throw new Error('Missing database configuration')
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
}
