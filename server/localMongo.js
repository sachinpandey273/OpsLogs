import { MongoMemoryServer } from 'mongodb-memory-server-core'

// Test runs omit dbPath, so each gets a fresh temporary directory and port.
export function localMongo(instance = {}) {
  return MongoMemoryServer.create({
    binary: { version: '8.0.12' },
    instance: { ...instance, ip: '127.0.0.1' }
  })
}
