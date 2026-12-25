import { connect } from './db.js'
import { app } from './app.js'

const port = Number(process.env.PORT || 5000)
try {
  await connect()
  app.listen(port, '127.0.0.1', error => {
    if (error) {
      console.error('API could not start. Check that PORT is available.')
      process.exit(1)
    }
    console.log(`OpsLog API listening on http://127.0.0.1:${port}`)
  })
} catch {
  console.error('Startup failed. Check MongoDB, MONGODB_URI and PORT in server/.env.')
  process.exit(1)
}
