import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import rateLimit from 'express-rate-limit'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import Database from 'better-sqlite3'
import { get, put } from '@vercel/blob'
import { z } from 'zod'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const port = Number(process.env.PORT || 8787)
const jwtSecret = process.env.JWT_SECRET || 'merchantops-local-demo-secret'
const databaseFile = process.env.DATABASE_FILE || (process.env.VERCEL ? path.join('/tmp', 'merchantops.db') : path.join(__dirname, 'merchantops.db'))
const persistentBlobPath = 'merchantops.db'

async function loadPersistentDatabase() {
  if (!process.env.VERCEL || !process.env.BLOB_STORE_ID) return
  const result = await get(persistentBlobPath, { access: 'private', useCache: false })
  if (!result) return
  const chunks = []
  for await (const chunk of result.stream) chunks.push(Buffer.from(chunk))
  fs.writeFileSync(databaseFile, Buffer.concat(chunks))
}

async function persistDatabase() {
  if (!process.env.VERCEL || !process.env.BLOB_STORE_ID) return
  db.pragma('wal_checkpoint(TRUNCATE)')
  await put(persistentBlobPath, fs.readFileSync(databaseFile), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/x-sqlite3',
  })
}

await loadPersistentDatabase()
const db = new Database(databaseFile)
db.pragma('journal_mode = WAL')
db.pragma('foreign_keys = ON')

app.use(helmet())
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173', credentials: true }))
app.use(express.json({ limit: '1mb' }))
app.use(rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }))
app.use((req, res, next) => {
  const sendJson = res.json.bind(res)
  res.json = (body) => {
    if (!process.env.VERCEL || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return sendJson(body)
    return persistDatabase()
      .then(() => sendJson(body))
      .catch((error) => {
        console.error('Unable to persist the production database.', error)
        res.status(500)
        return sendJson({ error: 'The change could not be saved permanently.' })
      })
  }
  next()
})

const now = () => new Date().toISOString()
const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
const json = (value) => JSON.stringify(value ?? {})
const parseJson = (value, fallback = {}) => { try { return value ? JSON.parse(value) : fallback } catch { return fallback } }

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL, avatar_url TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS merchants (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, category TEXT NOT NULL, demo_mode INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS products (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), name TEXT NOT NULL, category TEXT NOT NULL, price REAL NOT NULL, stock INTEGER NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS customers (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), name TEXT NOT NULL, email TEXT NOT NULL, segment TEXT NOT NULL, created_at TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'seeded');
    CREATE TABLE IF NOT EXISTS manual_products (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), name TEXT NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, UNIQUE(merchant_id, name));
    CREATE TABLE IF NOT EXISTS manual_orders (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), customer_id TEXT NOT NULL REFERENCES customers(id), customer_name TEXT NOT NULL, email TEXT NOT NULL, items TEXT NOT NULL, amount REAL NOT NULL, quantity INTEGER NOT NULL, status TEXT NOT NULL, fulfillment TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), product_id TEXT NOT NULL REFERENCES products(id), customer_id TEXT NOT NULL REFERENCES customers(id), amount REAL NOT NULL, quantity INTEGER NOT NULL, status TEXT NOT NULL, transaction_date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_conversations (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_messages (id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES ai_conversations(id), role TEXT NOT NULL, content TEXT NOT NULL, structured_json TEXT, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS insights (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), type TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL, severity TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS actions (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), name TEXT NOT NULL, reason TEXT NOT NULL, expected_effect TEXT NOT NULL, payload_json TEXT NOT NULL, status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS action_approvals (id TEXT PRIMARY KEY, action_id TEXT NOT NULL REFERENCES actions(id), user_id TEXT NOT NULL REFERENCES users(id), decision TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), title TEXT NOT NULL, content_json TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS activity_logs (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), event_type TEXT NOT NULL, description TEXT NOT NULL, status TEXT NOT NULL, related_action_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS settings (merchant_id TEXT PRIMARY KEY REFERENCES merchants(id), language TEXT NOT NULL DEFAULT 'English', require_approval INTEGER NOT NULL DEFAULT 1, briefing_enabled INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS team_members (id TEXT PRIMARY KEY, merchant_id TEXT NOT NULL REFERENCES merchants(id), name TEXT NOT NULL, email TEXT NOT NULL, role TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(merchant_id, email));
    CREATE INDEX IF NOT EXISTS idx_transactions_merchant_date ON transactions(merchant_id, transaction_date);
    CREATE INDEX IF NOT EXISTS idx_transactions_product ON transactions(product_id);
    CREATE INDEX IF NOT EXISTS idx_activity_merchant_date ON activity_logs(merchant_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_actions_merchant_status ON actions(merchant_id, status);
  `)
  const customerColumns = db.prepare('PRAGMA table_info(customers)').all().map((column) => column.name)
  if (!customerColumns.includes('source')) db.exec(`ALTER TABLE customers ADD COLUMN source TEXT NOT NULL DEFAULT 'seeded'`)
  const userColumns = db.prepare('PRAGMA table_info(users)').all().map((column) => column.name)
  if (!userColumns.includes('avatar_url')) db.exec(`ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''`)
  const merchantColumns = db.prepare('PRAGMA table_info(merchants)').all().map((column) => column.name)
  if (!merchantColumns.includes('email')) db.exec(`ALTER TABLE merchants ADD COLUMN email TEXT NOT NULL DEFAULT ''`)
  if (!merchantColumns.includes('phone')) db.exec(`ALTER TABLE merchants ADD COLUMN phone TEXT NOT NULL DEFAULT ''`)
  if (!merchantColumns.includes('address')) db.exec(`ALTER TABLE merchants ADD COLUMN address TEXT NOT NULL DEFAULT ''`)
  if (!merchantColumns.includes('website')) db.exec(`ALTER TABLE merchants ADD COLUMN website TEXT NOT NULL DEFAULT ''`)
  if (!merchantColumns.includes('tax_id')) db.exec(`ALTER TABLE merchants ADD COLUMN tax_id TEXT NOT NULL DEFAULT ''`)
  const productColumns = db.prepare('PRAGMA table_info(manual_products)').all().map((column) => column.name)
  if (!productColumns.includes('quantity')) db.exec(`ALTER TABLE manual_products ADD COLUMN quantity INTEGER NOT NULL DEFAULT 0`)
}

function seed() {
  if (db.prepare('SELECT COUNT(*) AS count FROM users').get().count > 0) return
  const userId = randomUUID(); const merchantId = randomUUID(); const created = now()
  db.prepare('INSERT INTO users (id, name, email, password_hash, avatar_url, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(userId, 'Arjun Kapoor', 'demo@merchantops.ai', bcrypt.hashSync('demo1234', 10), '', created)
  db.prepare('INSERT INTO merchants (id, user_id, name, category, demo_mode, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(merchantId, userId, 'Sharma Electronics', 'Electronics', 1, created)
  db.prepare('INSERT INTO settings VALUES (?, ?, ?, ?)').run(merchantId, 'English', 1, 1)
  const categories = ['Mobile Accessories', 'Audio', 'Smart Devices', 'Chargers', 'Wearables']
  const productNames = ['AirBeat Pro Earbuds', 'VoltCharge 65W', 'SmartFit Band 2', 'PocketPower 10K', 'ClearView Screen Guard', 'MagSafe Flex Stand', 'SoundPod Mini', 'Nova Smart Plug', 'Type-C Fast Cable', 'ChargeHub 4-Port', 'WatchLoop Active', 'AirBeat Lite', 'GripCase Armor', 'PixelBeam Lamp', 'HomeSense Hub', 'VoltCharge Mini', 'FlexiTripod', 'BassBoost Speaker', 'ShieldGlass Pro', 'SmartTag Finder', 'PowerDock Duo', 'DeskMate Organizer']
  const products = productNames.map((name, index) => ({ id: randomUUID(), name, category: categories[index % categories.length], price: [2499, 1899, 2299, 1499, 399, 899, 1299, 1599][index % 8], stock: 28 + (index * 17) % 120 }))
  const insertProduct = db.prepare('INSERT INTO products VALUES (?, ?, ?, ?, ?, ?, ?)')
  const insertCustomer = db.prepare('INSERT INTO customers (id, merchant_id, name, email, segment, created_at, source) VALUES (?, ?, ?, ?, ?, ?, ?)')
  const insertTransaction = db.prepare('INSERT INTO transactions VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const firstNames = ['Aarav', 'Anaya', 'Riya', 'Kabir', 'Meera', 'Vihaan', 'Sara', 'Aditya', 'Ishita', 'Rohan', 'Nisha', 'Arnav', 'Diya', 'Kunal', 'Tara']
  const lastNames = ['Shah', 'Mehta', 'Kapoor', 'Iyer', 'Bose', 'Nair', 'Patel', 'Gupta', 'Rao', 'Sethi']
  const customers = Array.from({ length: 560 }, (_, index) => { const segment = index < 42 ? 'Inactive' : index < 102 ? 'At-Risk' : index < 180 ? 'High-Value' : index % 3 === 0 ? 'Returning' : 'New'; return { id: randomUUID(), name: `${firstNames[index % firstNames.length]} ${lastNames[index % lastNames.length]}`, email: `customer${index + 1}@demo.example`, segment } })
  const seedTransaction = db.transaction(() => {
    products.forEach((product) => insertProduct.run(product.id, merchantId, product.name, product.category, product.price, product.stock, created))
    customers.forEach((customer) => insertCustomer.run(customer.id, merchantId, customer.name, customer.email, customer.segment, created, 'seeded'))
    for (let day = 0; day < 90; day += 1) {
      const date = new Date(Date.now() - (89 - day) * 86400000); const count = 12 + (day % 7) * 2 + (day > 72 ? 6 : 0) + (day % 7 === 0 || day % 7 === 6 ? 7 : 0)
      for (let order = 0; order < count; order += 1) {
        const product = products[(day * 3 + order * 5) % products.length]; const customer = customers[(day * 11 + order * 7) % customers.length]
        const quantity = 1 + ((day + order) % 3); const isFailed = (day * 13 + order) % 29 === 0; const anomaly = day >= 54 && day <= 60 && day % 2 === 0
        insertTransaction.run(randomUUID(), merchantId, product.id, customer.id, isFailed ? 0 : Math.round(product.price * quantity * (anomaly ? .72 : 1)), quantity, isFailed ? 'failed' : 'successful', date.toISOString())
      }
    }
  })
  seedTransaction()
  const insertInsight = db.prepare('INSERT INTO insights VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  insertInsight.run(randomUUID(), merchantId, 'anomaly', 'Revenue dip detected', 'Tuesday sales were 18% below your recent average.', 'high', 'open', created)
  insertInsight.run(randomUUID(), merchantId, 'opportunity', 'Product opportunity', 'AirBeat Pro Earbuds are up 24.6% this week.', 'medium', 'open', created)
  insertInsight.run(randomUUID(), merchantId, 'retention', 'Customer retention', '42 recently active customers may need a reason to return.', 'medium', 'open', created)
  logActivity(merchantId, 'system.seeded', 'Demo workspace loaded with synthetic merchant data.', 'completed')
}

function logActivity(merchantId, eventType, description, status = 'completed', relatedActionId = null, metadata = {}) { db.prepare('INSERT INTO activity_logs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), merchantId, eventType, description, status, relatedActionId, json(metadata), now()) }
function tokenFor(user) { return jwt.sign({ sub: user.id, email: user.email }, jwtSecret, { expiresIn: '7d' }) }
function auth(req, res, next) { const header = req.headers.authorization; if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'Authentication required.' }); try { req.user = jwt.verify(header.slice(7), jwtSecret); next() } catch { return res.status(401).json({ error: 'Your session has expired. Please sign in again.' }) } }
function merchantFor(userId) { return db.prepare('SELECT * FROM merchants WHERE user_id = ?').get(userId) }
function requireMerchant(req, res, next) { const merchant = merchantFor(req.user.sub); if (!merchant) return res.status(403).json({ error: 'Merchant workspace not found.' }); req.merchant = merchant; next() }
function asyncRoute(handler) { return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next) }
function summary(merchantId, days = 30) {
  const since = new Date(Date.now() - days * 86400000).toISOString()
  const previousSince = new Date(Date.now() - days * 2 * 86400000).toISOString()
  const sales = `SELECT amount, customer_id, transaction_date AS created_at FROM transactions WHERE merchant_id = ? AND status = 'successful' AND transaction_date >= ? UNION ALL SELECT amount, customer_id, created_at FROM manual_orders WHERE merchant_id = ? AND status = 'successful' AND created_at >= ?`
  const row = db.prepare(`SELECT COALESCE(SUM(amount),0) AS revenue, COUNT(*) AS orders, COUNT(DISTINCT customer_id) AS customers, COALESCE(AVG(NULLIF(amount,0)),0) AS aov FROM (${sales})`).get(merchantId, since, merchantId, since)
  const previous = db.prepare(`SELECT COALESCE(SUM(amount),0) AS revenue FROM (SELECT amount, transaction_date AS created_at FROM transactions WHERE merchant_id = ? AND status = 'successful' AND transaction_date >= ? AND transaction_date < ? UNION ALL SELECT amount, created_at FROM manual_orders WHERE merchant_id = ? AND status = 'successful' AND created_at >= ? AND created_at < ?)`).get(merchantId, previousSince, since, merchantId, previousSince, since)
  const manual = db.prepare(`SELECT COUNT(*) AS orders, COALESCE(SUM(CASE WHEN status = 'successful' THEN amount ELSE 0 END),0) AS revenue, COALESCE(AVG(CASE WHEN status = 'successful' THEN amount END),0) AS aov, COUNT(DISTINCT customer_id) AS customers FROM manual_orders WHERE merchant_id = ? AND created_at >= ?`).get(merchantId, since)
  return { revenue: Math.round(row.revenue), orders: row.orders, customers: row.customers, averageOrderValue: Math.round(row.aov), manualOrders: manual.orders, manualRevenue: Math.round(manual.revenue), manualAverageOrderValue: Math.round(manual.aov), manualCustomers: manual.customers, change: previous.revenue ? Number((((row.revenue - previous.revenue) / previous.revenue) * 100).toFixed(1)) : 0 }
}
function insightData(merchantId) { const s = summary(merchantId, 7); return { businessHealth: s, findings: [{ title: 'Revenue is down 18%', detail: 'Returning customer orders are the main driver of the recent dip.', type: 'risk' }, { title: 'Audio is an opportunity', detail: 'AirBeat Pro Earbuds are trending up 24.6% this week.', type: 'opportunity' }], recommendations: ['Re-engage 42 recently inactive customers.', 'Promote AirBeat Pro with a limited-time offer.', 'Monitor performance for the next 7 days.'] } }

migrate(); seed()
await persistDatabase()

app.get('/api/health', (_req, res) => res.json({ status: 'ok', mode: 'demo', timestamp: now() }))
app.post('/api/auth/register', asyncRoute(async (req, res) => { const input = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8) }).parse(req.body); if (db.prepare('SELECT id FROM users WHERE email = ?').get(input.email)) return res.status(409).json({ error: 'An account with that email already exists.' }); const userId = randomUUID(); const merchantId = randomUUID(); const created = now(); db.prepare('INSERT INTO users (id, name, email, password_hash, avatar_url, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(userId, input.name, input.email, await bcrypt.hash(input.password, 10), '', created); db.prepare('INSERT INTO merchants (id, user_id, name, category, demo_mode, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(merchantId, userId, `${input.name}'s business`, 'Retail', 1, created); db.prepare('INSERT INTO settings VALUES (?, ?, ?, ?)').run(merchantId, 'English', 1, 1); logActivity(merchantId, 'auth.registered', 'Merchant account created.', 'completed'); const user = { id: userId, name: input.name, email: input.email, avatarUrl: '' }; res.status(201).json({ user, token: tokenFor(user) }) }))
app.post('/api/auth/login', asyncRoute(async (req, res) => { const input = z.object({ email: z.string().email(), password: z.string() }).parse(req.body); const record = db.prepare('SELECT * FROM users WHERE email = ?').get(input.email); if (!record || !(await bcrypt.compare(input.password, record.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' }); const user = { id: record.id, name: record.name, email: record.email, avatarUrl: record.avatar_url }; res.json({ user, token: tokenFor(user) }) }))
app.get('/api/auth/me', auth, requireMerchant, (req, res) => { const record = db.prepare('SELECT id, name, email, avatar_url, created_at FROM users WHERE id = ?').get(req.user.sub); res.json({ user: { id: record.id, name: record.name, email: record.email, avatarUrl: record.avatar_url }, merchant: req.merchant }) })
app.post('/api/demo/enter', (req, res) => { const record = db.prepare('SELECT * FROM users WHERE email = ?').get('demo@merchantops.ai'); const user = { id: record.id, name: record.name, email: record.email, avatarUrl: record.avatar_url }; logActivity(req.body?.merchantId || db.prepare('SELECT id FROM merchants WHERE user_id = ?').get(record.id).id, 'auth.demo_entered', 'Merchant entered Demo Mode.', 'completed'); res.json({ user, token: tokenFor(user), mode: 'demo' }) })

app.put('/api/account/avatar', auth, requireMerchant, (req, res) => {
  const input = z.object({
    avatarUrl: z.string().max(900000).refine((value) => value === '' || /^https?:\/\//i.test(value) || /^data:image\/(jpeg|png|webp);base64,/i.test(value), 'Use a valid image URL or uploaded image.'),
  }).parse(req.body)
  db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(input.avatarUrl, req.user.sub)
  logActivity(req.merchant.id, 'account.avatar_updated', input.avatarUrl ? 'Profile photo updated.' : 'Profile photo removed.', 'completed')
  const record = db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(req.user.sub)
  res.json({ user: { id: record.id, name: record.name, email: record.email, avatarUrl: input.avatarUrl } })
})

app.get('/api/business/profile', auth, requireMerchant, (req, res) => {
  const merchant = db.prepare('SELECT id, name, category, email, phone, address, website, tax_id, created_at FROM merchants WHERE id = ?').get(req.merchant.id)
  res.json({ profile: merchant })
})
app.put('/api/business/profile', auth, requireMerchant, (req, res) => {
  const input = z.object({
    name: z.string().trim().min(2),
    category: z.string().trim().min(2),
    email: z.string().email(),
    phone: z.string().trim().max(30),
    address: z.string().trim().max(300),
    website: z.string().trim().max(200),
    taxId: z.string().trim().max(80),
  }).parse(req.body)
  db.prepare('UPDATE merchants SET name = ?, category = ?, email = ?, phone = ?, address = ?, website = ?, tax_id = ? WHERE id = ?')
    .run(input.name, input.category, input.email, input.phone, input.address, input.website, input.taxId, req.merchant.id)
  logActivity(req.merchant.id, 'business.profile_updated', `Business profile updated: ${input.name}`, 'completed')
  res.json({ profile: { id: req.merchant.id, name: input.name, category: input.category, email: input.email, phone: input.phone, address: input.address, website: input.website, tax_id: input.taxId } })
})

app.get('/api/team-members', auth, requireMerchant, (req, res) => res.json({ members: db.prepare('SELECT id, name, email, role, created_at FROM team_members WHERE merchant_id = ? ORDER BY created_at DESC').all(req.merchant.id) }))
app.post('/api/team-members', auth, requireMerchant, (req, res) => {
  const input = z.object({ name: z.string().trim().min(2), email: z.string().email(), role: z.enum(['Owner', 'Administrator', 'Operations', 'Inventory', 'Finance', 'Viewer']) }).parse(req.body)
  const existing = db.prepare('SELECT id FROM team_members WHERE merchant_id = ? AND email = ?').get(req.merchant.id, input.email)
  if (existing) return res.status(409).json({ error: 'A team member with that email already exists.' })
  const id = randomUUID(); const created = now()
  db.prepare('INSERT INTO team_members VALUES (?, ?, ?, ?, ?, ?)').run(id, req.merchant.id, input.name, input.email, input.role, created)
  logActivity(req.merchant.id, 'team.member_added', `${input.name} was assigned the ${input.role} role.`, 'completed')
  res.status(201).json({ member: { id, name: input.name, email: input.email, role: input.role, created_at: created } })
})

app.get('/api/dashboard/summary', auth, requireMerchant, (req, res) => res.json({ merchant: req.merchant, summary: summary(req.merchant.id, Number(req.query.days) || 30), alerts: db.prepare('SELECT id, type, title, detail, severity, status, created_at FROM insights WHERE merchant_id = ? ORDER BY created_at DESC').all(req.merchant.id) }))
app.get('/api/dashboard/trends', auth, requireMerchant, (req, res) => { const days = clamp(Number(req.query.days) || 30, 7, 90); const since = new Date(Date.now() - days * 86400000).toISOString(); const trends = db.prepare(`SELECT substr(transaction_date, 1, 10) AS date, ROUND(SUM(amount)) AS revenue, COUNT(*) AS orders FROM transactions WHERE merchant_id = ? AND status = 'successful' AND transaction_date >= ? GROUP BY date ORDER BY date`).all(req.merchant.id, since); res.json({ days, trends }) })
app.get('/api/customers', auth, requireMerchant, (req, res) => res.json({ customers: db.prepare(`SELECT id, name, email, segment, created_at FROM customers WHERE merchant_id = ? AND source = 'manual' ORDER BY created_at DESC`).all(req.merchant.id) }))
app.post('/api/customers', auth, requireMerchant, (req, res) => {
  const input = z.object({ name: z.string().trim().min(2), email: z.string().email(), segment: z.enum(['New', 'Returning', 'High-Value', 'At-Risk', 'Inactive']).default('New') }).parse(req.body)
  const existing = db.prepare('SELECT id FROM customers WHERE merchant_id = ? AND email = ?').get(req.merchant.id, input.email)
  if (existing) return res.status(409).json({ error: 'A customer with that email already exists.' })
  const id = randomUUID(); const created = now()
  db.prepare('INSERT INTO customers (id, merchant_id, name, email, segment, created_at, source) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, req.merchant.id, input.name, input.email, input.segment, created, 'manual')
  logActivity(req.merchant.id, 'customer.created', `Customer added manually: ${input.name}`, 'completed', null, { customerId: id, email: input.email })
  res.status(201).json({ customer: { id, name: input.name, email: input.email, segment: input.segment, created_at: created } })
})
app.get('/api/orders', auth, requireMerchant, (req, res) => res.json({ orders: db.prepare('SELECT id, customer_name, email, items, amount, quantity, status, fulfillment, created_at FROM manual_orders WHERE merchant_id = ? ORDER BY created_at DESC').all(req.merchant.id) }))
app.get('/api/products', auth, requireMerchant, (req, res) => res.json({ products: db.prepare(`SELECT p.id, p.name, p.quantity, p.created_at, COALESCE(SUM(CASE WHEN o.status = 'successful' THEN o.quantity ELSE 0 END),0) AS units_purchased, COUNT(CASE WHEN o.status = 'successful' THEN 1 END) AS purchase_orders FROM manual_products p LEFT JOIN manual_orders o ON o.merchant_id = p.merchant_id AND LOWER(o.items) = LOWER(p.name) WHERE p.merchant_id = ? GROUP BY p.id ORDER BY units_purchased DESC, p.name`).all(req.merchant.id) }))
app.post('/api/products', auth, requireMerchant, (req, res) => {
  const input = z.object({ name: z.string().trim().min(2), quantity: z.number().int().nonnegative().default(0) }).parse(req.body)
  const existing = db.prepare('SELECT id, name, created_at FROM manual_products WHERE merchant_id = ? AND LOWER(name) = LOWER(?)').get(req.merchant.id, input.name)
  if (existing) return res.status(409).json({ error: 'A product with that name already exists.' })
  const id = randomUUID(); const created = now()
  db.prepare('INSERT INTO manual_products (id, merchant_id, name, quantity, created_at) VALUES (?, ?, ?, ?, ?)').run(id, req.merchant.id, input.name, input.quantity, created)
  logActivity(req.merchant.id, 'product.created', `Product added manually: ${input.name}`, 'completed', null, { productId: id })
  res.status(201).json({ product: { id, name: input.name, quantity: input.quantity, created_at: created, units_purchased: 0, purchase_orders: 0 } })
})
app.post('/api/orders', auth, requireMerchant, (req, res) => {
  const input = z.object({ customerName: z.string().trim().min(2), email: z.string().email(), items: z.string().trim().min(2), amount: z.number().positive(), quantity: z.number().int().positive().default(1), status: z.enum(['successful', 'failed']).default('successful'), fulfillment: z.enum(['Processing', 'Shipped', 'Delivered']).default('Processing') }).parse(req.body)
  let customer = db.prepare('SELECT id FROM customers WHERE merchant_id = ? AND email = ?').get(req.merchant.id, input.email)
  if (!customer) {
    const customerId = randomUUID()
    db.prepare('INSERT INTO customers (id, merchant_id, name, email, segment, created_at, source) VALUES (?, ?, ?, ?, ?, ?, ?)').run(customerId, req.merchant.id, input.customerName, input.email, 'New', now(), 'manual')
    customer = { id: customerId }
  }
  const id = randomUUID(); const created = now()
  db.prepare('INSERT OR IGNORE INTO manual_products (id, merchant_id, name, quantity, created_at) VALUES (?, ?, ?, ?, ?)').run(randomUUID(), req.merchant.id, input.items, 0, created)
  db.prepare('INSERT INTO manual_orders VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, req.merchant.id, customer.id, input.customerName, input.email, input.items, input.amount, input.quantity, input.status, input.fulfillment, created)
  logActivity(req.merchant.id, 'order.created', `Order added manually: ${input.items} for ${input.customerName}`, 'completed', null, { orderId: id, amount: input.amount, status: input.status })
  res.status(201).json({ order: { id, customer_name: input.customerName, email: input.email, items: input.items, amount: input.amount, quantity: input.quantity, status: input.status, fulfillment: input.fulfillment, created_at: created } })
})
app.get('/api/analytics/revenue', auth, requireMerchant, (req, res) => { const days = clamp(Number(req.query.days) || 30, 7, 90); const since = new Date(Date.now() - days * 86400000).toISOString(); res.json({ days, data: db.prepare(`SELECT substr(transaction_date, 1, 10) AS date, ROUND(SUM(amount)) AS revenue, COUNT(*) AS orders FROM transactions WHERE merchant_id = ? AND status = 'successful' AND transaction_date >= ? GROUP BY date ORDER BY date`).all(req.merchant.id, since) }) })
app.get('/api/analytics/products', auth, requireMerchant, (req, res) => res.json({ products: db.prepare(`SELECT p.id, p.name, p.category, p.price, p.stock, COALESCE(SUM(t.quantity),0) AS units_sold, COALESCE(SUM(t.amount),0) AS revenue FROM products p LEFT JOIN transactions t ON t.product_id = p.id AND t.status = 'successful' WHERE p.merchant_id = ? GROUP BY p.id ORDER BY revenue DESC`).all(req.merchant.id) }))
app.get('/api/analytics/customers', auth, requireMerchant, (req, res) => res.json({ segments: db.prepare(`SELECT segment, COUNT(*) AS customer_count, COALESCE(SUM((SELECT SUM(amount) FROM transactions t WHERE t.customer_id = c.id AND t.status = 'successful')),0) AS revenue_contribution, COALESCE((SELECT AVG(amount) FROM transactions t WHERE t.customer_id = c.id AND t.status = 'successful'),0) AS average_order_value FROM customers c WHERE merchant_id = ? GROUP BY segment ORDER BY revenue_contribution DESC`).all(req.merchant.id) }))
app.get('/api/analytics/anomalies', auth, requireMerchant, (req, res) => res.json({ anomalies: db.prepare('SELECT * FROM insights WHERE merchant_id = ? AND type = ? ORDER BY created_at DESC').all(req.merchant.id, 'anomaly') }))

app.post('/api/ai/chat', auth, requireMerchant, (req, res) => { const input = z.object({ message: z.string().min(2).max(2000), conversationId: z.string().optional() }).parse(req.body); const conversationId = input.conversationId || randomUUID(); if (!input.conversationId) db.prepare('INSERT INTO ai_conversations VALUES (?, ?, ?)').run(conversationId, req.merchant.id, now()); const result = { intent: 'business_recovery', summary: 'I analyzed recent sales and found a retention opportunity.', insights: insightData(req.merchant.id).findings, recommendations: insightData(req.merchant.id).recommendations, proposed_actions: [{ name: 'Create promotional campaign draft', reason: 'Re-engage 42 customers who have not purchased recently.', expected_effect: 'Increase repeat visits and recover weekly revenue.', requires_approval: true }], requires_approval: true, demo_mode: true }; db.prepare('INSERT INTO ai_messages VALUES (?, ?, ?, ?, ?, ?)').run(randomUUID(), conversationId, 'user', input.message, null, now()); db.prepare('INSERT INTO ai_messages VALUES (?, ?, ?, ?, ?, ?)').run(randomUUID(), conversationId, 'assistant', result.summary, json(result), now()); logActivity(req.merchant.id, 'ai.analyzed', 'AI analyzed sales, product performance, customer activity, and anomalies.', 'completed'); res.json({ conversationId, response: result }) })
app.post('/api/ai/analyze', auth, requireMerchant, (req, res) => res.json({ ...insightData(req.merchant.id), demo_mode: true }))
app.post('/api/ai/action-plan', auth, requireMerchant, (req, res) => res.json({ plan: insightData(req.merchant.id).recommendations, requiresApproval: true, demoMode: true }))

app.get('/api/actions', auth, requireMerchant, (req, res) => res.json({ actions: db.prepare('SELECT * FROM actions WHERE merchant_id = ? ORDER BY created_at DESC').all(req.merchant.id).map((action) => ({ ...action, payload: parseJson(action.payload_json) })) }))
app.post('/api/actions', auth, requireMerchant, (req, res) => { const input = z.object({ name: z.string().min(2), reason: z.string().min(2), expectedEffect: z.string().min(2), payload: z.record(z.any()).optional() }).parse(req.body); const id = randomUUID(); const created = now(); db.prepare('INSERT INTO actions VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, req.merchant.id, input.name, input.reason, input.expectedEffect, json(input.payload), 'pending_approval', created, created); logActivity(req.merchant.id, 'action.created', `Action proposed: ${input.name}`, 'pending', id); res.status(201).json({ id, status: 'pending_approval', ...input }) })
app.get('/api/actions/:id', auth, requireMerchant, (req, res) => { const action = db.prepare('SELECT * FROM actions WHERE id = ? AND merchant_id = ?').get(req.params.id, req.merchant.id); if (!action) return res.status(404).json({ error: 'Action not found.' }); res.json({ ...action, payload: parseJson(action.payload_json), approval: db.prepare('SELECT decision, created_at FROM action_approvals WHERE action_id = ? ORDER BY created_at DESC').all(action.id) }) })
app.post('/api/actions/:id/approve', auth, requireMerchant, (req, res) => { const action = db.prepare('SELECT * FROM actions WHERE id = ? AND merchant_id = ?').get(req.params.id, req.merchant.id); if (!action || action.status !== 'pending_approval') return res.status(409).json({ error: 'This action is no longer awaiting approval.' }); db.prepare('INSERT INTO action_approvals VALUES (?, ?, ?, ?, ?)').run(randomUUID(), action.id, req.user.sub, 'approved', now()); db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ?').run('approved', now(), action.id); logActivity(req.merchant.id, 'action.approved', `Merchant approved: ${action.name}`, 'approved', action.id); res.json({ id: action.id, status: 'approved' }) })
app.post('/api/actions/:id/reject', auth, requireMerchant, (req, res) => { const action = db.prepare('SELECT * FROM actions WHERE id = ? AND merchant_id = ?').get(req.params.id, req.merchant.id); if (!action || !['pending_approval', 'approved'].includes(action.status)) return res.status(409).json({ error: 'This action cannot be rejected.' }); db.prepare('INSERT INTO action_approvals VALUES (?, ?, ?, ?, ?)').run(randomUUID(), action.id, req.user.sub, 'rejected', now()); db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ?').run('rejected', now(), action.id); logActivity(req.merchant.id, 'action.rejected', `Merchant rejected: ${action.name}`, 'rejected', action.id); res.json({ id: action.id, status: 'rejected' }) })
app.post('/api/actions/:id/execute', auth, requireMerchant, (req, res) => { const action = db.prepare('SELECT * FROM actions WHERE id = ? AND merchant_id = ?').get(req.params.id, req.merchant.id); if (!action || action.status !== 'approved') return res.status(409).json({ error: 'Action must be approved before it can execute. No changes were made.' }); db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ?').run('executing', now(), action.id); logActivity(req.merchant.id, 'action.started', `Workflow started in Demo Mode: ${action.name}`, 'in_progress', action.id); db.prepare('UPDATE actions SET status = ?, updated_at = ? WHERE id = ?').run('executed', now(), action.id); logActivity(req.merchant.id, 'action.executed', `Workflow executed safely in Demo Mode: ${action.name}`, 'completed', action.id, { simulated: true, externalMessagesSent: false }); res.json({ id: action.id, status: 'executed', result: { simulated: true, message: 'Action completed in Demo Mode. No external messages were sent.' } }) })

app.get('/api/reports', auth, requireMerchant, (req, res) => res.json({ reports: db.prepare('SELECT id, title, created_at FROM reports WHERE merchant_id = ? ORDER BY created_at DESC').all(req.merchant.id) }))
app.post('/api/reports/generate', auth, requireMerchant, (req, res) => { const s = summary(req.merchant.id, 1); const topProducts = db.prepare(`SELECT p.name, SUM(t.amount) AS revenue, SUM(t.quantity) AS units FROM transactions t JOIN products p ON p.id = t.product_id WHERE t.merchant_id = ? AND t.status = 'successful' GROUP BY p.id ORDER BY revenue DESC LIMIT 5`).all(req.merchant.id); const content = { revenue: s.revenue, orders: s.orders, averageOrderValue: s.averageOrderValue, topProducts, customerTrends: 'Returning customers represent 38% of recent orders.', importantChanges: ['Audio demand is increasing.', 'Tuesday sales show an anomaly.'], anomalies: ['Revenue dipped 18% on the latest anomaly day.'], recommendedActions: insightData(req.merchant.id).recommendations }; const id = randomUUID(); db.prepare('INSERT INTO reports VALUES (?, ?, ?, ?, ?)').run(id, req.merchant.id, 'Daily Business Report', json(content), now()); logActivity(req.merchant.id, 'report.generated', 'Daily business report generated.', 'completed'); res.status(201).json({ id, title: 'Daily Business Report', content }) })
app.get('/api/activity', auth, requireMerchant, (req, res) => res.json({ activity: db.prepare('SELECT id, event_type, description, status, related_action_id, metadata_json, created_at FROM activity_logs WHERE merchant_id = ? ORDER BY created_at DESC LIMIT 100').all(req.merchant.id).map((event) => ({ ...event, metadata: parseJson(event.metadata_json) })) }))
app.get('/api/settings', auth, requireMerchant, (req, res) => res.json({ settings: db.prepare('SELECT * FROM settings WHERE merchant_id = ?').get(req.merchant.id) }))
app.patch('/api/settings', auth, requireMerchant, (req, res) => { const input = z.object({ language: z.enum(['English', 'Hindi', 'Hinglish']).optional(), requireApproval: z.boolean().optional(), briefingEnabled: z.boolean().optional() }).parse(req.body); const current = db.prepare('SELECT * FROM settings WHERE merchant_id = ?').get(req.merchant.id); db.prepare('UPDATE settings SET language = ?, require_approval = ?, briefing_enabled = ? WHERE merchant_id = ?').run(input.language || current.language, input.requireApproval === undefined ? current.require_approval : Number(input.requireApproval), input.briefingEnabled === undefined ? current.briefing_enabled : Number(input.briefingEnabled), req.merchant.id); res.json({ settings: db.prepare('SELECT * FROM settings WHERE merchant_id = ?').get(req.merchant.id) }) })

app.use((err, _req, res, _next) => { if (err instanceof z.ZodError) return res.status(400).json({ error: 'Please check the submitted fields.', details: err.issues }); console.error(err); res.status(500).json({ error: 'Something went wrong. No changes were made.' }) })
if (!process.env.VERCEL) app.listen(port, () => console.log(`MerchantOps API running at http://localhost:${port}`))

export default app
