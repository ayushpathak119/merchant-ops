import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'

const server = spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit', shell: false })
const base = 'http://127.0.0.1:8787'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

try {
  await wait(2500)
  const health = await fetch(`${base}/api/health`)
  assert.equal(health.status, 200)
  const demo = await fetch(`${base}/api/demo/enter`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then((res) => res.json())
  assert.ok(demo.token)
  const headers = { authorization: `Bearer ${demo.token}` }
  const dashboard = await fetch(`${base}/api/dashboard/summary`, { headers }).then((res) => res.json())
  assert.equal(dashboard.merchant.name, 'Sharma Electronics')
  const action = await fetch(`${base}/api/actions`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Test approval', reason: 'Verify workflow', expectedEffect: 'Verify execution', payload: { test: true } }) }).then((res) => res.json())
  const blocked = await fetch(`${base}/api/actions/${action.id}/execute`, { method: 'POST', headers }).then((res) => res.json())
  assert.match(blocked.error, /approved/i)
  await fetch(`${base}/api/actions/${action.id}/approve`, { method: 'POST', headers })
  const executed = await fetch(`${base}/api/actions/${action.id}/execute`, { method: 'POST', headers }).then((res) => res.json())
  assert.equal(executed.status, 'executed')
  console.log('API smoke test passed')
} finally {
  server.kill()
}
