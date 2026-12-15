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
  const avatar = await fetch(`${base}/api/account/avatar`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ avatarUrl: 'https://lh3.googleusercontent.com/test-profile-photo' }) }).then((res) => res.json())
  assert.equal(avatar.user.avatarUrl, 'https://lh3.googleusercontent.com/test-profile-photo')
  const dashboard = await fetch(`${base}/api/dashboard/summary`, { headers }).then((res) => res.json())
  assert.ok(dashboard.merchant.name)
  const testEmail = `api-test-${Date.now()}@example.com`
  const customer = await fetch(`${base}/api/customers`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'API Test Customer', email: testEmail, segment: 'New' }) }).then((res) => res.json())
  assert.ok(customer.customer.id)
  const profile = await fetch(`${base}/api/business/profile`, { method: 'PUT', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'API Test Business', category: 'Retail', email: testEmail, phone: '+91 98765 43210', address: 'Test address', website: 'https://example.com', taxId: 'TEST-GST-123' }) }).then((res) => res.json())
  assert.equal(profile.profile.name, 'API Test Business')
  const team = await fetch(`${base}/api/team-members`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name: 'API Test Member', email: `team-${Date.now()}@example.com`, role: 'Operations' }) }).then((res) => res.json())
  assert.equal(team.member.role, 'Operations')
  const product = await fetch(`${base}/api/products`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ name: `API Test Product ${Date.now()}`, quantity: 25 }) }).then((res) => res.json())
  assert.equal(product.product.quantity, 25)
  const order = await fetch(`${base}/api/orders`, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify({ customerName: 'API Test Customer', email: testEmail, items: 'Test product', amount: 1299, quantity: 2, status: 'successful', fulfillment: 'Processing' }) }).then((res) => res.json())
  assert.ok(order.order.id)
  const products = await fetch(`${base}/api/products`, { headers }).then((res) => res.json())
  assert.ok(products.products.some((product) => product.name === 'Test product' && product.units_purchased >= 2))
  const dailySummary = await fetch(`${base}/api/dashboard/summary?days=1`, { headers }).then((res) => res.json())
  assert.ok(dailySummary.summary.manualOrders >= 1)
  assert.ok(dailySummary.summary.manualRevenue >= 1299)
  const savedOrders = await fetch(`${base}/api/orders`, { headers }).then((res) => res.json())
  assert.ok(savedOrders.orders.some((record) => record.id === order.order.id))
  const activity = await fetch(`${base}/api/activity`, { headers }).then((res) => res.json())
  assert.ok(activity.activity.some((event) => event.event_type === 'order.created'))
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
