import app from '../server/index.mjs'

export default function handler(req, res) {
  const requestedPath = req.query.path
  if (requestedPath) {
    const path = Array.isArray(requestedPath) ? requestedPath.join('/') : requestedPath
    req.url = `/api/${path}`
  }
  return app(req, res)
}
