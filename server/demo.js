import { createServer as createHttpServer } from 'node:http'
import { once } from 'node:events'
import { mkdir, writeFile, access } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import express from 'express'
import mongoose from 'mongoose'
import { localMongo } from './localMongo.js'
import { seed } from './src/examples.js'
import { app } from './src/app.js'

const dbPath = '.data/demo'
const marker = '.data/seeded'
let mongo, web
// Reserve the API port before opening the persistent database. A second demo
// must exit before trying to use the same MongoDB data directory.
const api = createHttpServer((req, res) => {
  if (!web) {
    res.writeHead(503, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ message: 'Demo is starting.' }))
  }
  app(req, res)
})

async function shutdown() {
  await web?.close()
  await mongoose.disconnect()
  await mongo?.stop({ doCleanup: false })
  api.close()
}

try {
  api.listen(5000, '127.0.0.1')
  await once(api, 'listening')
  await mkdir(dbPath, { recursive: true })
  mongo = await localMongo({ dbPath, dbName: 'opslog_demo' })
  await mongoose.connect(mongo.getUri('opslog_demo'))
  const seeded = await access(marker).then(() => true, () => false)
  if (!seeded) {
    await seed()
    await writeFile(marker, 'Demo initialized')
  }
  if (existsSync('client/demo-dist/index.html')) {
    // The downloadable Windows demo includes a compiled UI. It can run
    // with only the server dependencies and no platform-specific bundler.
    const site = express()
    site.use(express.static('client/demo-dist'))
    site.use(app)
    web = site.listen(5173, '127.0.0.1')
    await once(web, 'listening')
    console.log('Open http://127.0.0.1:5173 in your browser. Press Ctrl+C to stop.')
  } else {
    const { createServer } = await import('vite')
    web = await createServer({ root: 'client' })
    await web.listen()
    web.printUrls()
  }
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, shutdown)
} catch {
  console.error('Demo failed. Check MongoDB binary access, local storage and ports 5000 and 5173.')
  await shutdown()
  process.exitCode = 1
}
