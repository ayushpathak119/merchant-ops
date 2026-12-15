import { useEffect, useRef, useState } from 'react'
import {
  AlertCircle, BarChart3, Bell, Boxes, Check, ChevronDown, ChevronRight, CircleHelp,
  ClipboardList, Clock3, Download, FileBarChart, FileText, Filter, LayoutDashboard,
  Menu, Moon, Package, Plus, Search, Settings, ShieldCheck,
  Sparkles, Sun, Truck, UserRound, Users, Wallet, X, ArrowDownRight, ArrowUpRight,
} from 'lucide-react'
import './App.css'
import { approveAction, askAssistant, createCustomer, createOrder, createProduct, createRecoveryAction, enterDemoMode, executeAction, getActivity, getBusinessProfile, getCurrentUser, getCustomers, getDashboardSummary, getOrders, getProducts, getTeamMembers, login, register, updateAccountAvatar, updateBusinessProfile, createTeamMember, type ActivityEvent, type AuthSession, type DashboardSummary, type ManualOrder, type ManualProduct, type TeamMember } from './services/api'
import { exportInventoryCSV, exportOrdersCSV, exportPaymentsCSV } from './utils/export'

type View = 'overview' | 'orders' | 'inventory' | 'customers' | 'payments' | 'ai' | 'tasks' | 'analytics' | 'reports' | 'settings'
type Icon = typeof LayoutDashboard
type OrderRecord = { id: string; customer: string; email: string; items: string; amount: string; payment: string; fulfillment: string; status: string; date: string }
type TaskRecord = { id: string; task: string; priority: 'High' | 'Medium' | 'Low'; assigned: string; status: 'Pending' | 'In progress' | 'Completed'; due: string; notes: string; createdAt: string }

const navGroups = [
  { label: 'Workspace', items: [{ label: 'Overview', icon: LayoutDashboard, view: 'overview' as View }, { label: 'Orders', icon: ClipboardList, view: 'orders' as View }, { label: 'Inventory', icon: Boxes, view: 'inventory' as View }, { label: 'Customers', icon: Users, view: 'customers' as View }, { label: 'Payments', icon: Wallet, view: 'payments' as View }] },
  { label: 'Operations', items: [{ label: 'AI Operations', icon: Sparkles, view: 'ai' as View, badge: '3' }, { label: 'Tasks', icon: ClipboardList, view: 'tasks' as View }, { label: 'Analytics', icon: BarChart3, view: 'analytics' as View }, { label: 'Reports', icon: FileBarChart, view: 'reports' as View }] },
]
const inventory = [
  { product: 'Wireless Keyboard', sku: 'KB-1024', stock: '18 units', velocity: '24/day', status: 'Low stock', action: 'Restock within 24 hours', tone: 'warning' },
  { product: 'AirBeat Pro Earbuds', sku: 'AB-2008', stock: '42 units', velocity: '19/day', status: 'Healthy', action: 'Monitor velocity', tone: 'success' },
  { product: 'VoltCharge 65W', sku: 'VC-6501', stock: '6 units', velocity: '16/day', status: 'Critical', action: 'Create urgent restock', tone: 'danger' },
  { product: 'SmartFit Band 2', sku: 'SF-4410', stock: '86 units', velocity: '8/day', status: 'Healthy', action: 'No action needed', tone: 'success' },
  { product: 'MagSafe Flex Stand', sku: 'MS-1102', stock: '0 units', velocity: '5/day', status: 'Out of stock', action: 'Review supplier lead time', tone: 'danger' },
]
const customers = [
  { name: 'Aarav Shah', initials: 'AS', orders: 18, spend: '₹48,290', last: 'Today, 10:42 AM', status: 'High value', issues: 0 },
  { name: 'Meera Iyer', initials: 'MI', orders: 7, spend: '₹19,650', last: 'Today, 10:18 AM', status: 'Returning', issues: 1 },
  { name: 'Rohan Mehta', initials: 'RM', orders: 3, spend: '₹8,490', last: 'Today, 09:54 AM', status: 'Needs attention', issues: 1 },
  { name: 'Ananya Bose', initials: 'AB', orders: 11, spend: '₹27,340', last: 'Today, 09:21 AM', status: 'Returning', issues: 0 },
  { name: 'Kabir Nair', initials: 'KN', orders: 2, spend: '₹3,280', last: 'Yesterday, 06:44 PM', status: 'New', issues: 0 },
]
const TASKS_STORAGE_KEY = 'merchantops.tasks'
const TASK_ALARM_STORAGE_KEY = 'merchantops.taskAlarmEnabled'
const TASK_ALARM_LAST_STORAGE_KEY = 'merchantops.taskAlarmLast'
const TASK_ALARM_INTERVAL = 24 * 60 * 60 * 1000

function readStoredTasks(): TaskRecord[] {
  try {
    const value = JSON.parse(localStorage.getItem(TASKS_STORAGE_KEY) || '[]')
    return Array.isArray(value) ? value as TaskRecord[] : []
  } catch {
    return []
  }
}

function readStoredAlarmEnabled() {
  try { return localStorage.getItem(TASK_ALARM_STORAGE_KEY) === 'true' } catch { return false }
}

function resizeProfileImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return Promise.reject(new Error('Choose a JPG, PNG, or WEBP image.'))
  if (file.size > 2 * 1024 * 1024) return Promise.reject(new Error('Profile photos must be smaller than 2 MB.'))
  return new Promise((resolve, reject) => {
    const image = new Image()
    const objectUrl = URL.createObjectURL(file)
    image.onload = () => {
      const canvas = document.createElement('canvas')
      const size = 256
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) {
        URL.revokeObjectURL(objectUrl)
        reject(new Error('This browser could not process the image.'))
        return
      }
      const scale = Math.max(size / image.width, size / image.height)
      const width = image.width * scale
      const height = image.height * scale
      context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
      URL.revokeObjectURL(objectUrl)
      resolve(canvas.toDataURL('image/jpeg', 0.86))
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('The selected image could not be read.'))
    }
    image.src = objectUrl
  })
}

function useCurrentTime() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

function timeGreeting(date: Date) {
  const hour = date.getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function ProfilePhoto({ user, className = 'merchant-avatar' }: { user: AuthSession['user']; className?: string }) {
  const initials = user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()
  return <span className={className} title={user.name}>{initials}{user.avatarUrl && <img src={user.avatarUrl} alt={`${user.name}'s profile`} onError={(event) => { event.currentTarget.style.display = 'none' }} />}</span>
}

function LoginPage({ onAuthenticated }: { onAuthenticated: (session: AuthSession) => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const session = mode === 'login' ? await login(email, password) : await register(name, email, password)
      onAuthenticated(session)
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to authenticate.') } finally { setBusy(false) }
  }
  const demo = async () => {
    setError('')
    setBusy(true)
    try { onAuthenticated(await enterDemoMode()) } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Demo mode is unavailable.') } finally { setBusy(false) }
  }
  return <main className="auth-shell"><section className="auth-visual"><div className="auth-brand"><span className="logo-mark"><Boxes size={17} /></span><span>MerchantPay <b>Business</b></span></div><div className="auth-visual-copy"><span className="eyebrow">PAYMENTS, OPERATIONS, GROWTH</span><h1>Everything your business needs to move money forward.</h1><p>Track collections, settlements, orders, and customers from one calm workspace.</p><div className="auth-proof"><span><Check size={14} /> Secure merchant access</span><span><Check size={14} /> Live business insights</span></div></div></section><section className="auth-panel"><div className="auth-card"><div className="auth-card-header"><span className="auth-kicker">WELCOME BACK</span><h2>{mode === 'login' ? 'Sign in to your business' : 'Create your business account'}</h2><p>{mode === 'login' ? 'Use your merchant credentials to continue.' : 'Set up a workspace for your team in a minute.'}</p></div><form onSubmit={submit}>{mode === 'register' && <label>Full name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Rahul Kapoor" required minLength={2} /></label>}<label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@business.com" required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Minimum 8 characters" required minLength={mode === 'register' ? 8 : undefined} /></label>{error && <div className="auth-error" role="alert">{error}</div>}<button className="button primary auth-submit" type="submit" disabled={busy}>{busy ? 'Connecting...' : mode === 'login' ? 'Sign in' : 'Create account'}</button></form><div className="auth-divider"><span>or</span></div><button className="demo-button" onClick={demo} disabled={busy}><Sparkles size={15} /> Enter Demo Mode</button><p className="auth-switch">{mode === 'login' ? 'New to MerchantPay?' : 'Already have an account?'} <button onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError('') }}>{mode === 'login' ? 'Create an account' : 'Sign in'}</button></p></div></section></main>
}

function App() {
  const now = useCurrentTime()
  const [view, setView] = useState<View>('overview')
  const [session, setSession] = useState<AuthSession | null>(() => {
    try { return JSON.parse(localStorage.getItem('merchantpay.session') || 'null') as AuthSession | null } catch { return null }
  })
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('merchantops.theme')
      if (saved === 'dark' || saved === 'light') return saved
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [mobileNav, setMobileNav] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null)
  const [selectedCustomer, setSelectedCustomer] = useState<typeof customers[number] | null>(null)
  const [showTaskModal, setShowTaskModal] = useState(false)
  const [showCustomerModal, setShowCustomerModal] = useState(false)
  const [showOrderModal, setShowOrderModal] = useState(false)
  const [showProductModal, setShowProductModal] = useState(false)
  const [dataRevision, setDataRevision] = useState(0)
  const [toast, setToast] = useState('')
  const [tasks, setTasks] = useState<TaskRecord[]>(readStoredTasks)
  const [taskAlarmEnabled, setTaskAlarmEnabled] = useState(readStoredAlarmEnabled)
  const alarmAudioRef = useRef<AudioContext | null>(null)

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 2600) }
  const navigate = (next: View) => { setView(next); setMobileNav(false) }

  useEffect(() => {
    try { localStorage.setItem('merchantops.theme', theme) } catch {}
    if (theme === 'dark') {
      document.documentElement.classList.add('dark-mode')
    } else {
      document.documentElement.classList.remove('dark-mode')
    }
  }, [theme])

  const toggleTheme = () => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light'
      notify(`Switched to ${next} mode.`)
      return next
    })
  }

  const token = session?.token || ''
  const signIn = (nextSession: AuthSession) => { setSession(nextSession); localStorage.setItem('merchantpay.session', JSON.stringify(nextSession)) }
  const saveProfileName = (name: string) => { if (!session) return; const nextSession = { ...session, user: { ...session.user, name } }; setSession(nextSession); localStorage.setItem('merchantpay.session', JSON.stringify(nextSession)); notify('Your profile name was updated.') }
  const saveProfilePhoto = (avatarUrl: string) => { if (!session) return; const nextSession = { ...session, user: { ...session.user, avatarUrl } }; setSession(nextSession); localStorage.setItem('merchantpay.session', JSON.stringify(nextSession)) }
  const signOut = () => { setSession(null); setSummary(null); localStorage.removeItem('merchantpay.session') }

  const persistTasks = (next: TaskRecord[]) => {
    setTasks(next)
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(next))
  }

  const createTask = (task: Omit<TaskRecord, 'id' | 'createdAt' | 'status'>) => {
    const nextTask: TaskRecord = {
      ...task,
      id: crypto.randomUUID(),
      status: 'Pending',
      createdAt: new Date().toISOString(),
    }
    persistTasks([...tasks, nextTask])
    setShowTaskModal(false)
    notify('Task created and saved.')
  }

  const toggleTaskComplete = (id: string) => {
    persistTasks(tasks.map((task) => task.id === id ? { ...task, status: task.status === 'Completed' ? 'Pending' : 'Completed' } : task))
  }

  const prepareAlarmAudio = () => {
    if (!alarmAudioRef.current) alarmAudioRef.current = new AudioContext()
    if (alarmAudioRef.current.state === 'suspended') void alarmAudioRef.current.resume()
  }

  const playTaskAlarm = () => {
    const context = alarmAudioRef.current
    if (!context || context.state !== 'running') return
    const now = context.currentTime
    for (let index = 0; index < 3; index += 1) {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = now + index * 0.35
      oscillator.frequency.value = index % 2 === 0 ? 880 : 660
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.24)
    }
  }

  const setTaskAlarm = (enabled: boolean) => {
    setTaskAlarmEnabled(enabled)
    localStorage.setItem(TASK_ALARM_STORAGE_KEY, String(enabled))
    if (enabled) {
      prepareAlarmAudio()
      localStorage.setItem(TASK_ALARM_LAST_STORAGE_KEY, String(Date.now()))
      notify('24-hour incomplete-task alarm enabled.')
    } else {
      notify('24-hour incomplete-task alarm disabled.')
    }
  }

  useEffect(() => {
    if (!taskAlarmEnabled) return
    const checkAlarm = () => {
      const hasIncompleteTask = tasks.some((task) => task.status !== 'Completed')
      const lastAlarm = Number(localStorage.getItem(TASK_ALARM_LAST_STORAGE_KEY) || 0)
      if (!hasIncompleteTask || Date.now() - lastAlarm < TASK_ALARM_INTERVAL) return
      playTaskAlarm()
      localStorage.setItem(TASK_ALARM_LAST_STORAGE_KEY, String(Date.now()))
      notify('An incomplete task has been waiting for 24 hours.')
    }
    checkAlarm()
    const timer = window.setInterval(checkAlarm, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [taskAlarmEnabled, tasks])

  useEffect(() => {
    if (!session) return
    let active = true
    getDashboardSummary(session.token, 1)
      .then((dashboard) => {
        if (active && dashboard) setSummary(dashboard.summary)
      })
      .catch(() => { if (active) { signOut(); notify('Your session has expired. Please sign in again.') } })
    return () => { active = false }
  }, [session, dataRevision])

  if (!session) return <LoginPage onAuthenticated={signIn} />

  return <div className="product-shell">
    <aside className={`sidebar ${mobileNav ? 'open' : ''}`}>
      <div className="product-logo"><span className="logo-mark"><Boxes size={16} /></span><span>MerchantPay <b>Business</b></span></div>
      <div className="merchant-switcher"><ProfilePhoto user={session.user} /><span><strong>{session.user.name}</strong><small>{session.user.email}{session.mode === 'demo' ? ' | Demo mode' : ''}</small></span><ChevronDown size={14} /></div>
      {navGroups.map((group) => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map(({ label, icon: NavIcon, view: target, badge }) => <button key={target} className={`nav-link ${view === target ? 'active' : ''}`} onClick={() => navigate(target)}><NavIcon size={17} /><span>{label}</span>{badge && <em>{badge}</em>}</button>)}</div>)}
      <div className="sidebar-bottom"><button className={`nav-link ${view === 'settings' ? 'active' : ''}`} onClick={() => navigate('settings')}><Settings size={17} /><span>Settings</span></button><button className="nav-link" onClick={() => notify('Help center is opening soon.')}><CircleHelp size={17} /><span>Help center</span></button><div className="profile-row"><span className="profile-avatar">{session.user.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span><span><strong>{session.user.name}</strong><small>{session.mode === 'demo' ? 'Demo account' : 'Administrator'}</small></span><button className="logout-button" onClick={signOut} aria-label="Sign out" title="Sign out"><span>Log out</span></button></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <button className="mobile-toggle" onClick={() => setMobileNav(!mobileNav)}><Menu size={20} /></button>
        <div className="top-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && search.trim()) { navigate('orders'); notify(`Searching orders for “${search.trim()}”.`) } }} placeholder="Search orders, customers, products..." /></div>
        <div className="top-actions">
          <span className="settlement-pill"><span /> Live data</span>
          <button className="date-button">{now.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} <ChevronDown size={14} /></button>
          <button className="top-icon" onClick={toggleTheme} aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`} title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}>{theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}</button>
          <button className="top-icon" onClick={() => notify('You have 3 operational alerts.')}><Bell size={18} /><i /></button>
          <button className="top-icon" onClick={() => notify('Help center is opening soon.')}><CircleHelp size={18} /></button>
          <ProfilePhoto user={session.user} className="top-profile" />
        </div>
      </header>
      <div className="content-area">
        {view === 'overview' && <Overview userName={session.user.name} summary={summary} now={now} onNavigate={navigate} onAddOrder={() => setShowOrderModal(true)} onNotify={notify} />}
        {view === 'orders' && <OrdersPage token={token} revision={dataRevision} search={search} onSearch={setSearch} onSelect={setSelectedOrder} onNotify={notify} onAddOrder={() => setShowOrderModal(true)} onAddProduct={() => setShowProductModal(true)} />}
        {view === 'inventory' && <InventoryPage token={token} revision={dataRevision} onCreateTask={() => setShowTaskModal(true)} onAddProduct={() => setShowProductModal(true)} onNotify={notify} />}
        {view === 'customers' && <CustomersPage token={token} revision={dataRevision} onSelect={setSelectedCustomer} onNotify={notify} onAddCustomer={() => setShowCustomerModal(true)} />}
        {view === 'payments' && <PaymentsPage token={token} revision={dataRevision} onNavigate={navigate} onNotify={notify} />}
        {view === 'ai' && <ConnectedAssistant token={token} onNavigate={navigate} onCreateTask={() => setShowTaskModal(true)} onNotify={notify} />}
        {view === 'tasks' && <TasksPage tasks={tasks} onCreate={() => setShowTaskModal(true)} onToggleComplete={toggleTaskComplete} onNotify={notify} />}
        {view === 'analytics' && <AnalyticsPage token={token} />}
        {view === 'reports' && <ReportsPage onNotify={notify} />}
        {view === 'settings' && <SettingsPage token={token} theme={theme} session={session} taskAlarmEnabled={taskAlarmEnabled} onToggleTaskAlarm={setTaskAlarm} onToggleTheme={toggleTheme} onNotify={notify} onSaveName={saveProfileName} onAvatarUpdated={saveProfilePhoto} onSignOut={signOut} />}
        <AppFooter />
      </div>
    </main>
    {selectedOrder && <OrderDrawer order={selectedOrder} onClose={() => setSelectedOrder(null)} onNotify={notify} />}
    {selectedCustomer && <CustomerDrawer customer={selectedCustomer} onClose={() => setSelectedCustomer(null)} />}
    {showTaskModal && <TaskModal onClose={() => setShowTaskModal(false)} onCreate={createTask} />}
    {showCustomerModal && <CustomerModal token={token} onClose={() => setShowCustomerModal(false)} onCreated={() => { setShowCustomerModal(false); setDataRevision((value) => value + 1); notify('Customer added to your workspace.') }} />}
    {showOrderModal && <OrderModal token={token} onClose={() => setShowOrderModal(false)} onCreated={() => { setShowOrderModal(false); setDataRevision((value) => value + 1); notify('Order added to your workspace.') }} />}
    {showProductModal && <ProductModal token={token} onClose={() => setShowProductModal(false)} onCreated={() => { setShowProductModal(false); setDataRevision((value) => value + 1); notify('Product added to your workspace.') }} />}
    {toast && <div className="toast"><Check size={16} /> {toast}</div>}
  </div>
}

function PageHeader({ eyebrow, title, subtitle, action, onAction }: { eyebrow?: string; title: string; subtitle: string; action?: string; onAction?: () => void }) { return <div className="page-header"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1><p>{subtitle}</p></div>{action && <button className="button primary" onClick={onAction}><Plus size={16} /> {action}</button>}</div> }
function Metric({ label, value, change, detail, icon: MetricIcon, tone = 'blue', onClick, selected }: { label: string; value: string; change?: string; detail?: string; icon: Icon; tone?: string; onClick?: () => void; selected?: boolean }) {
  return (
    <div className={`metric ${onClick ? 'interactive-metric' : ''} ${selected ? 'selected' : ''}`} onClick={onClick}>
      <div className={`metric-icon ${tone}`}><MetricIcon size={17} /></div>
      <span>{label}</span>
      <strong>{value}</strong>
      {change && <em className={change.startsWith('-') ? 'negative' : ''}><ArrowUpRight size={13} /> {change}</em>}
      {detail && <small>{detail}</small>}
    </div>
  )
}
function Status({ children, tone = 'neutral' }: { children: string; tone?: string }) { return <span className={`status-badge ${tone}`}>{children}</span> }
function PanelTitle({ title, detail, action, onAction }: { title: string; detail?: string; action?: string; onAction?: () => void }) { return <div className="panel-title"><div><h2>{title}</h2>{detail && <span>{detail}</span>}</div>{action && <button onClick={onAction}>{action} <ChevronRight size={14} /></button>}</div> }

function AppFooter() {
  return (
    <footer className="app-footer">
      <div className="footer-left">
        <span className="system-status-indicator"><i className="pulse-dot" /> System Online · 99.98% SLA</span>
        <span className="footer-divider">|</span>
        <span>Version 1.2.0</span>
        <span className="footer-divider">|</span>
        <span>Encrypted Session (AES-256)</span>
      </div>
      <div className="footer-right">
        <span>MerchantOps AI © 2026. All rights reserved.</span>
      </div>
    </footer>
  )
}

function Overview({ userName, summary, now, onNavigate, onAddOrder, onNotify }: { userName: string; summary: DashboardSummary | null; now: Date; onNavigate: (view: View) => void; onAddOrder: () => void; onNotify: (message: string) => void }) { return <>
  <PageHeader eyebrow={now.toLocaleString([], { dateStyle: 'full', timeStyle: 'short' })} title={`${timeGreeting(now)}, ${userName.split(' ')[0]}`} subtitle="Your live manual order and payment totals." action="Add order" onAction={onAddOrder} />
  <section className="payment-banner"><div className="payment-banner-icon"><Wallet size={19} /></div><div><span>Paid revenue today</span><strong>₹{(summary?.manualRevenue ?? 0).toLocaleString('en-IN')}</strong></div><div className="payment-banner-meta"><span>Source</span><b>Manual paid orders only</b></div><button onClick={() => onNavigate('payments')}>View payments <ChevronRight size={14} /></button></section>
  <section className="metric-grid"><Metric label="Paid revenue today" value={`₹${(summary?.manualRevenue ?? 0).toLocaleString('en-IN')}`} detail="manual paid orders only" icon={Wallet} tone="green" /><Metric label="Manual orders" value={(summary?.manualOrders ?? 0).toLocaleString('en-IN')} detail="orders added manually" icon={ClipboardList} /><Metric label="Customers" value={(summary?.manualCustomers ?? 0).toLocaleString('en-IN')} detail="customers on manual orders" icon={Users} tone="amber" /><Metric label="Average order value" value={`₹${(summary?.manualAverageOrderValue ?? 0).toLocaleString('en-IN')}`} detail="successful manual orders" icon={Wallet} tone="red" /></section>
  <section className="panel" style={{ marginTop: '18px' }}><PanelTitle title="Manual order workspace" detail="No sample orders are shown" action="Add order" onAction={onAddOrder} /><div style={{ padding: '22px', color: 'var(--muted)', fontSize: '12px' }}>{summary?.manualOrders ? `${summary.manualOrders} manual order${summary.manualOrders === 1 ? '' : 's'} have been added. Open Orders to review them.` : 'No manual orders have been added yet. Add an order to begin tracking revenue and product demand.'}</div></section>
  <section className="ai-strip"><div className="ai-strip-icon"><Sparkles size={18} /></div><div><span>Manual tracking</span><strong>Only entered orders count</strong><p>Revenue, payments, customers, and product demand come from orders you add manually.</p></div><button className="button outline" onClick={() => onNotify('Manual order tracking is active.')}>Tracking active</button></section>
</> }
function ConnectedAssistant({ token, onNavigate, onCreateTask, onNotify }: { token: string; onNavigate: (view: View) => void; onCreateTask: () => void; onNotify: (message: string) => void }) {
  const [response, setResponse] = useState<{ summary: string; recommendations: string[] } | null>(null)
  const [working, setWorking] = useState(false)
  const [completed, setCompleted] = useState(false)
  const ask = async () => {
    if (!token || working) return
    setWorking(true)
    try {
      const result = await askAssistant(token, 'Which operational issues need attention today?')
      setResponse(result.response)
    } catch (error) { onNotify(error instanceof Error ? error.message : 'Assistant request failed.') } finally { setWorking(false) }
  }
  const runRecovery = async () => {
    if (!token || working) return
    setWorking(true)
    try {
      const action = await createRecoveryAction(token)
      await approveAction(token, action.id)
      await executeAction(token, action.id)
      setCompleted(true)
      onNotify('Recovery workflow approved and executed in Demo Mode.')
    } catch (error) { onNotify(error instanceof Error ? error.message : 'Action workflow failed.') } finally { setWorking(false) }
  }
  if (!token) return <Assistant onNavigate={onNavigate} onCreateTask={onCreateTask} onNotify={onNotify} />
  return <><PageHeader eyebrow="OPERATIONS / AI ASSISTANT" title="Operations Assistant" subtitle="Ask about your business or request an operational action." /><div className="assistant-layout"><section className="panel assistant-panel"><div className="assistant-header"><span className="assistant-symbol"><Sparkles size={18} /></span><div><strong>Operations Assistant</strong><small>{working ? 'Analyzing your business activity...' : 'Connected to your business activity'}</small></div><Status tone="success">Ready</Status></div><div className="assistant-body">{response ? <div className="assistant-response"><div className="response-label">Backend finding</div><h2>{response.summary}</h2><div className="response-block"><span>Recommendations</span>{response.recommendations.map((recommendation) => <strong key={recommendation}>{recommendation}</strong>)}</div><div className="assistant-actions"><button className="button primary" onClick={runRecovery} disabled={working || completed}>{completed ? 'Workflow executed' : 'Approve & execute'}</button><button className="button outline" onClick={() => onNavigate('orders')}>Review orders</button></div></div> : <div className="assistant-empty"><div className="assistant-empty-icon"><Sparkles size={20} /></div><h2>What would you like to understand?</h2><p>Use the operational context from orders, inventory, payments, and tasks.</p><div className="prompt-grid"><button onClick={ask}>Which orders need attention today?</button><button onClick={() => onNavigate('inventory')}>Which products should I restock?</button><button onClick={() => onNavigate('payments')}>Show today's failed payments.</button><button onClick={onCreateTask}>Create a task for delayed orders.</button></div></div>}</div><div className="assistant-input"><input placeholder="Ask about orders, inventory, payments..." onKeyDown={(event) => { if (event.key === 'Enter') ask() }} /><button className="button primary" onClick={ask} disabled={working}>{working ? 'Working...' : 'Ask assistant'}</button></div></section><aside className="assistant-aside"><div className="aside-label">RECENT ASSISTANT WORK</div><div className="recent-ai"><AiHistory title="Live backend analysis" time="Connected now" /><AiHistory title="Recovery workflow" time={completed ? 'Executed in Demo Mode' : 'Awaiting approval'} /></div><div className="guardrail"><ShieldCheck size={17} /><div><strong>Approval required</strong><p>Actions that change your business data always need your confirmation.</p></div></div></aside></div></>
}
function TrendChart({ values, labels }: { values?: number[]; labels?: string[] } = {}) {
  const chartValues = values || [300000, 250000, 180000, 220000, 160000, 120000, 90000]
  const max = Math.max(...chartValues, 1)
  const path = chartValues.map((value, index) => {
    const x = chartValues.length === 1 ? 320 : (index / (chartValues.length - 1)) * 640
    const y = 180 - (value / max) * 150
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
  const chartLabels = labels || ['Aug 23', 'Aug 30', 'Sep 06', 'Sep 13', 'Sep 20']
  return <div className="trend-chart"><div className="y-labels"><span>₹{Math.round(max / 100000)}L</span><span>₹{Math.round(max / 200000)}L</span><span>₹{Math.round(max / 300000)}L</span><span>₹0</span></div><div className="chart-lines"><i /><i /><i /><i /><svg viewBox="0 0 640 190" preserveAspectRatio="none"><path d={path} fill="none" stroke="#2262a3" strokeWidth="2.5" vectorEffect="non-scaling-stroke" /></svg><div className="chart-x">{chartLabels.map((label) => <span key={label}>{label.slice(5) || label}</span>)}</div></div></div>
}

function OrdersPage({ token, revision, search, onSearch, onSelect, onNotify, onAddOrder, onAddProduct }: { token: string; revision: number; search: string; onSearch: (value: string) => void; onSelect: (order: OrderRecord) => void; onNotify: (message: string) => void; onAddOrder: () => void; onAddProduct: () => void }) {
  const [statusFilter, setStatusFilter] = useState('All')
  const [manualOrders, setManualOrders] = useState<OrderRecord[]>([])
  const [manualProducts, setManualProducts] = useState<ManualProduct[]>([])
  const statusOptions = ['All', 'Processing', 'Shipped', 'Delivered', 'Payment issue']

  useEffect(() => {
    let active = true
    Promise.all([getOrders(token), getProducts(token)]).then(([orderResult, productResult]) => {
      if (!active) return
      setManualOrders(orderResult.orders.map((record) => ({
        id: `#ORD-${record.id.slice(0, 8).toUpperCase()}`,
        customer: record.customer_name,
        email: record.email,
        items: record.items,
        amount: `₹${record.amount.toLocaleString('en-IN')}`,
        payment: record.status === 'successful' ? 'Paid' : 'Failed',
        fulfillment: record.fulfillment,
        status: record.status === 'failed' ? 'Payment issue' : record.fulfillment,
        date: new Date(record.created_at).toLocaleString(),
      })))
      setManualProducts(productResult.products)
    }).catch(() => { if (active) onNotify('Could not load saved orders or products.') })
    return () => { active = false }
  }, [token, revision])

  const filtered = manualOrders.filter((order) => {
    const matchesSearch = `${order.id} ${order.customer} ${order.items} ${order.status} ${order.payment}`.toLowerCase().includes(search.toLowerCase())
    const matchesStatus = statusFilter === 'All' || order.status.toLowerCase() === statusFilter.toLowerCase()
    return matchesSearch && matchesStatus
  })

  const handleExport = () => {
    exportOrdersCSV(filtered)
    onNotify(`Exported ${filtered.length} order${filtered.length === 1 ? '' : 's'} as CSV.`)
  }
  const processing = manualOrders.filter((order) => order.status === 'Processing').length
  const shipped = manualOrders.filter((order) => order.status === 'Shipped').length
  const failed = manualOrders.filter((order) => order.payment === 'Failed').length
  const purchased = manualProducts.filter((product) => product.units_purchased > 0)
  const notPurchased = manualProducts.filter((product) => product.units_purchased === 0)

  return <>
    <PageHeader eyebrow="OPERATIONS / ORDERS" title="Orders" subtitle="Only manually added orders and products are shown." action="Export orders (CSV)" onAction={handleExport} />
    <section className="metric-grid compact">
      <Metric label="Total manual orders" value={manualOrders.length.toLocaleString('en-IN')} icon={ClipboardList} selected={statusFilter === 'All'} onClick={() => setStatusFilter('All')} />
      <Metric label="Processing" value={processing.toLocaleString('en-IN')} icon={Clock3} tone="amber" selected={statusFilter === 'Processing'} onClick={() => setStatusFilter(statusFilter === 'Processing' ? 'All' : 'Processing')} />
      <Metric label="Shipped" value={shipped.toLocaleString('en-IN')} icon={Truck} tone="green" selected={statusFilter === 'Shipped'} onClick={() => setStatusFilter(statusFilter === 'Shipped' ? 'All' : 'Shipped')} />
      <Metric label="Payment issues" value={failed.toLocaleString('en-IN')} icon={AlertCircle} tone="red" selected={statusFilter === 'Payment issue'} onClick={() => setStatusFilter(statusFilter === 'Payment issue' ? 'All' : 'Payment issue')} />
    </section>
    <section className="panel table-panel">
      <div className="table-toolbar">
        <div className="table-search"><Search size={15} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search orders, customers, items..." /></div>
        <div className="filter-pills">
          {statusOptions.map((status) => (
            <button key={status} className={`pill-button ${statusFilter === status ? 'active' : ''}`} onClick={() => setStatusFilter(status)}>{status}</button>
          ))}
        </div>
        <button className="filter-button" onClick={handleExport}><Download size={15} /> Export CSV</button>
        <button className="button outline" style={{ padding: '6px 12px' }} onClick={onAddProduct}><Plus size={14} /> Add product</button>
        <button className="button primary" style={{ marginLeft: 'auto', padding: '6px 12px' }} onClick={onAddOrder}><Plus size={14} /> Add order</button>
      </div>
      <div className="data-table order-table">
        <div className="table-row table-head"><span>Order ID</span><span>Customer</span><span>Items</span><span>Amount</span><span>Payment</span><span>Fulfillment</span><span>Status</span><span /></div>
        {filtered.length ? filtered.map((order) => (
          <button className="table-row table-data" key={order.id} onClick={() => onSelect(order)}>
            <span className="order-id">{order.id}<small>{order.date}</small></span>
            <span>{order.customer}</span>
            <span>{order.items}</span>
            <span className="amount">{order.amount}</span>
            <span><Status tone={order.payment === 'Failed' ? 'danger' : 'success'}>{order.payment}</Status></span>
            <span>{order.fulfillment}</span>
            <span><Status tone={order.status === 'Delayed' || order.status === 'Payment issue' ? 'warning' : order.status === 'Delivered' ? 'success' : 'info'}>{order.status}</Status></span>
            <ChevronRight size={15} />
          </button>
        )) : <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '11px' }}>No orders match search criteria. <button style={{ marginLeft: '10px', background: 'transparent', border: 0, color: 'var(--blue)', fontWeight: 600 }} onClick={() => { onSearch(''); setStatusFilter('All') }}>Reset filters</button></div>}
      </div>
    </section>
    {manualOrders.length > 0 && <div className="overview-grid" style={{ marginTop: '18px' }}>
      <section className="panel"><PanelTitle title="Products purchased" detail={`${purchased.length} product${purchased.length === 1 ? '' : 's'} purchased`} /><div style={{ padding: '14px 18px' }}>{purchased.length ? purchased.map((product) => <div className="detail-line" key={product.id}><span>{product.name}</span><strong>{product.units_purchased} unit{product.units_purchased === 1 ? '' : 's'} · {product.purchase_orders} order{product.purchase_orders === 1 ? '' : 's'}</strong></div>) : <p className="muted">No paid product purchases have been added yet.</p>}</div></section>
      <section className="panel"><PanelTitle title="Products not purchased" detail={`${notPurchased.length} product${notPurchased.length === 1 ? '' : 's'} with no paid orders`} /><div style={{ padding: '14px 18px' }}>{notPurchased.length ? notPurchased.map((product) => <div className="detail-line" key={product.id}><span>{product.name}</span><strong>0 purchases</strong></div>) : <p className="muted">No manually added products are waiting for a purchase.</p>}</div></section>
    </div>}
  </>
}

function InventoryPage({ token, revision, onCreateTask, onAddProduct, onNotify }: { token: string; revision: number; onCreateTask: () => void; onAddProduct: () => void; onNotify: (message: string) => void }) {
  const [products, setProducts] = useState<ManualProduct[]>([])
  const [search, setSearch] = useState('')
  useEffect(() => {
    let active = true
    getProducts(token).then(({ products: records }) => { if (active) setProducts(records) }).catch(() => { if (active) onNotify('Could not load saved inventory.') })
    return () => { active = false }
  }, [token, revision])

  const filtered = products.filter((product) => `${product.name}`.toLowerCase().includes(search.toLowerCase()))
  const totalQuantity = products.reduce((total, product) => total + product.quantity, 0)
  const purchasedUnits = products.reduce((total, product) => total + product.units_purchased, 0)
  const outOfStock = products.filter((product) => product.quantity === 0).length

  const handleExport = () => {
    exportInventoryCSV(filtered.map((product) => ({
      product: product.name,
      sku: product.id.slice(0, 8).toUpperCase(),
      stock: `${product.quantity} units`,
      velocity: `${product.units_purchased} sold`,
      status: product.quantity === 0 ? 'Out of stock' : product.quantity < 10 ? 'Low stock' : 'Healthy',
      action: product.quantity === 0 ? 'Add stock' : product.quantity < 10 ? 'Restock soon' : 'No action needed',
      tone: product.quantity === 0 ? 'danger' : product.quantity < 10 ? 'warning' : 'success',
    })))
    onNotify(`Exported ${filtered.length} inventory product${filtered.length === 1 ? '' : 's'} as CSV.`)
  }

  return <>
    <PageHeader eyebrow="OPERATIONS / INVENTORY" title="Inventory" subtitle="Track products and quantities entered in your workspace." action="Export inventory" onAction={handleExport} />
    <section className="metric-grid compact">
      <Metric label="Total products" value={products.length.toLocaleString('en-IN')} detail="Saved manual products" icon={Package} />
      <Metric label="Total quantity" value={totalQuantity.toLocaleString('en-IN')} detail="Units currently on hand" icon={Boxes} tone="blue" />
      <Metric label="Purchased units" value={purchasedUnits.toLocaleString('en-IN')} detail="From paid manual orders" icon={Truck} tone="green" />
      <Metric label="Out of stock" value={outOfStock.toLocaleString('en-IN')} detail="Products with zero quantity" icon={AlertCircle} tone="red" />
    </section>
    <section className="panel table-panel">
      <div className="table-toolbar">
        <div className="table-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search inventory products..." /></div>
        <button className="filter-button" onClick={handleExport}><Download size={15} /> Export CSV</button>
        <button className="button outline" style={{ marginLeft: 'auto', padding: '6px 12px' }} onClick={onCreateTask}><Plus size={14} /> Create task</button>
        <button className="button primary" style={{ padding: '6px 12px' }} onClick={onAddProduct}><Plus size={14} /> Add product</button>
      </div>
      <div className="data-table inventory-table">
        <div className="table-row table-head"><span>Product</span><span>Quantity on hand</span><span>Purchased units</span><span>Paid orders</span><span>Stock status</span><span>Added</span></div>
        {filtered.length ? filtered.map((product) => (
          <div className="table-row table-data" key={product.id}>
            <span className="product-name"><span className="product-icon"><Package size={15} /></span>{product.name}</span>
            <span><strong>{product.quantity.toLocaleString('en-IN')}</strong> units</span>
            <span>{product.units_purchased.toLocaleString('en-IN')}</span>
            <span>{product.purchase_orders.toLocaleString('en-IN')}</span>
            <span><Status tone={product.quantity === 0 ? 'danger' : product.quantity < 10 ? 'warning' : 'success'}>{product.quantity === 0 ? 'Out of stock' : product.quantity < 10 ? 'Low stock' : 'In stock'}</Status></span>
            <span>{new Date(product.created_at).toLocaleDateString()}</span>
          </div>
        )) : <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '11px' }}>{products.length ? 'No inventory products match your search.' : 'No products added yet. Add a product and its starting quantity.'}</div>}
      </div>
    </section>
  </>
}

function CustomersPage({ token, revision, onSelect, onNotify, onAddCustomer }: { token: string; revision: number; onSelect: (customer: typeof customers[number]) => void; onNotify: (message: string) => void; onAddCustomer: () => void }) {
  const [manualCustomers, setManualCustomers] = useState<Array<typeof customers[number]>>([])
  useEffect(() => {
    let active = true
    getCustomers(token).then(({ customers: records }) => {
      if (!active) return
      setManualCustomers(records.map((record) => ({
        name: record.name,
        initials: record.name.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase(),
        orders: 0,
        spend: '₹0',
        last: new Date(record.created_at).toLocaleString(),
        status: record.segment,
        issues: 0,
      })))
    }).catch(() => { if (active) onNotify('Could not load saved customers.') })
    return () => { active = false }
  }, [token, revision])

  const allCustomers = [...manualCustomers, ...customers]
  return <>
    <PageHeader eyebrow="RELATIONSHIPS / CUSTOMERS" title="Customers" subtitle="Understand your best customers and follow up when it matters." action="Export customers" />
    <section className="metric-grid compact"><Metric label="Total customers" value="6,842" change="6.8%" icon={Users} /><Metric label="Returning" value="38%" detail="+4.2% this month" icon={ArrowUpRight} tone="green" /><Metric label="High value" value="284" detail="₹42.6L lifetime spend" icon={UserRound} tone="blue" /><Metric label="Support issues" value="18" detail="4 unresolved" icon={AlertCircle} tone="amber" /></section>
    <section className="panel table-panel">
      <div className="table-toolbar"><div className="table-search"><Search size={15} /><input placeholder="Search customers" /></div><button className="filter-button"><Filter size={15} /> Segment <ChevronDown size={13} /></button><button className="button primary" style={{ marginLeft: 'auto', padding: '6px 12px' }} onClick={onAddCustomer}><Plus size={14} /> Add customer</button></div>
      <div className="data-table customer-table">
        <div className="table-row table-head"><span>Customer</span><span>Orders</span><span>Total spend</span><span>Last order</span><span>Status</span><span>Support</span><span /></div>
        {allCustomers.map((customer) => <button className="table-row table-data" key={customer.name} onClick={() => onSelect(customer)}><span className="customer-name"><span className="customer-initials">{customer.initials}</span>{customer.name}</span><span>{customer.orders}</span><span className="amount">{customer.spend}</span><span>{customer.last}</span><span><Status tone={customer.status === 'Needs attention' ? 'warning' : customer.status === 'High value' ? 'info' : 'success'}>{customer.status}</Status></span><span>{customer.issues ? <Status tone="danger">{`${customer.issues} issue`}</Status> : '—'}</span><ChevronRight size={15} /></button>)}
      </div>
    </section>
  </>
}

function PaymentsPage({ token, revision, onNavigate, onNotify }: { token: string; revision: number; onNavigate: (view: View) => void; onNotify: (message: string) => void }) {
  const [manualOrders, setManualOrders] = useState<Array<{ id: string; customer: string; amount: string; payment: string; date: string }>>([])
  useEffect(() => {
    let active = true
    getOrders(token).then(({ orders }) => {
      if (!active) return
      setManualOrders(orders.map((record) => ({
        id: `TXN-${record.id.slice(0, 8).toUpperCase()}`,
        customer: record.customer_name,
        amount: `₹${record.amount.toLocaleString('en-IN')}`,
        payment: record.status === 'successful' ? 'Paid' : 'Failed',
        date: new Date(record.created_at).toLocaleString(),
      })))
    }).catch(() => { if (active) onNotify('Could not load manual payments.') })
    return () => { active = false }
  }, [token, revision])

  const paidOrders = manualOrders.filter((order) => order.payment === 'Paid')
  const failedOrders = manualOrders.filter((order) => order.payment === 'Failed')
  const paidRevenue = paidOrders.reduce((total, order) => total + Number(order.amount.replace(/[₹,]/g, '')), 0)
  const averagePayment = paidOrders.length ? paidRevenue / paidOrders.length : 0
  const handleExport = () => {
    exportPaymentsCSV(paidOrders)
    onNotify(`Exported ${paidOrders.length} paid transaction${paidOrders.length === 1 ? '' : 's'} to CSV.`)
  }

  return <>
    <PageHeader eyebrow="FINANCE / PAYMENTS" title="Payments" subtitle="Only manually entered paid orders are shown." action="Export paid transactions" onAction={handleExport} />
    <section className="metric-grid compact">
      <Metric label="Paid revenue" value={`₹${paidRevenue.toLocaleString('en-IN')}`} icon={Wallet} tone="green" />
      <Metric label="Paid orders" value={paidOrders.length.toLocaleString('en-IN')} icon={Check} tone="blue" />
      <Metric label="Failed manual payments" value={failedOrders.length.toLocaleString('en-IN')} icon={AlertCircle} tone="red" />
      <Metric label="Average paid order" value={`₹${Math.round(averagePayment).toLocaleString('en-IN')}`} icon={ArrowDownRight} tone="amber" />
    </section>
    {failedOrders.length > 0 && <div className="payment-alert"><span><AlertCircle size={18} /></span><div><strong>{failedOrders.length} failed manual payment{failedOrders.length === 1 ? '' : 's'}</strong><p>Failed orders are counted but excluded from paid revenue.</p></div><button className="button outline" onClick={() => onNavigate('orders')}>Review orders</button></div>}
    <section className="panel table-panel">
      <div className="table-toolbar">
        <div><h2>Paid transactions</h2><span>Showing manually entered successful payments only</span></div>
        <button className="filter-button" onClick={handleExport}><Download size={15} /> Export CSV</button>
      </div>
      <div className="data-table payment-table">
        <div className="table-row table-head"><span>Transaction ID</span><span>Customer</span><span>Amount</span><span>Method</span><span>Status</span><span>Date</span></div>
        {paidOrders.map((order) => (
          <div className="table-row table-data" key={order.id}>
            <span className="order-id">{order.id}</span>
            <span>{order.customer}</span>
            <span className="amount">{order.amount}</span>
            <span>Manual entry</span>
            <span><Status tone="success">Paid</Status></span>
            <span>{order.date}</span>
          </div>
        ))}
        {!paidOrders.length && <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '11px' }}>No paid manual orders yet.</div>}
      </div>
    </section>
  </>
}

function Assistant({ onNavigate, onCreateTask, onNotify }: { onNavigate: (view: View) => void; onCreateTask: () => void; onNotify: (message: string) => void }) { const [response, setResponse] = useState(false); return <><PageHeader eyebrow="OPERATIONS / AI ASSISTANT" title="Operations Assistant" subtitle="Ask about your business or request an operational action." /><div className="assistant-layout"><section className="panel assistant-panel"><div className="assistant-header"><span className="assistant-symbol"><Sparkles size={18} /></span><div><strong>Operations Assistant</strong><small>Connected to your business activity</small></div><Status tone="success">Ready</Status></div><div className="assistant-body">{response ? <div className="assistant-response"><div className="response-label">Finding</div><h2>12 delayed orders</h2><p>Orders placed between September 17 and 19 are beyond their expected delivery window.</p><div className="response-block"><span>Impact</span><strong>Estimated customer impact: High</strong></div><div className="response-block"><span>Recommended action</span><strong>Prioritize 8 orders with the longest delay.</strong></div><div className="assistant-actions"><button className="button primary" onClick={() => onNavigate('orders')}>Review orders</button><button className="button outline" onClick={onCreateTask}>Create tasks</button></div></div> : <div className="assistant-empty"><div className="assistant-empty-icon"><Sparkles size={20} /></div><h2>What would you like to understand?</h2><p>Use the operational context from orders, inventory, payments, and tasks.</p><div className="prompt-grid"><button onClick={() => setResponse(true)}>Which orders need attention today?</button><button onClick={() => onNavigate('inventory')}>Which products should I restock?</button><button onClick={() => onNavigate('payments')}>Show today's failed payments.</button><button onClick={() => onCreateTask()}>Create a task for delayed orders.</button></div></div>}</div><div className="assistant-input"><input placeholder="Ask about orders, inventory, payments..." /><button className="button primary" onClick={() => { setResponse(true); onNotify('Assistant analyzed your operations.') }}>Ask assistant</button></div></section><aside className="assistant-aside"><div className="aside-label">RECENT ASSISTANT WORK</div><div className="recent-ai"><AiHistory title="Delayed order review" time="Today, 10:20 AM" /><AiHistory title="Restock recommendation" time="Yesterday, 4:42 PM" /><AiHistory title="Payment summary" time="Yesterday, 11:08 AM" /></div><div className="guardrail"><ShieldCheck size={17} /><div><strong>Approval required</strong><p>Actions that change your business data always need your confirmation.</p></div></div></aside></div></> }
function AiHistory({ title, time }: { title: string; time: string }) { return <div className="ai-history"><span><Sparkles size={14} /></span><div><strong>{title}</strong><small>{time}</small></div><ChevronRight size={14} /></div> }

function TasksPage({ tasks, onCreate, onToggleComplete, onNotify }: { tasks: TaskRecord[]; onCreate: () => void; onToggleComplete: (id: string) => void; onNotify: (message: string) => void }) {
  const [filter, setFilter] = useState<'All' | 'Pending' | 'Completed'>('All')
  const [search, setSearch] = useState('')
  const filtered = tasks.filter((task) => (filter === 'All' || (filter === 'Completed' ? task.status === 'Completed' : task.status !== 'Completed')) && `${task.task} ${task.assigned}`.toLowerCase().includes(search.toLowerCase()))
  const pending = tasks.filter((task) => task.status !== 'Completed').length
  return <><PageHeader eyebrow="OPERATIONS / TASKS" title="Tasks" subtitle="Keep the team focused on the work that moves the business forward." action="Create task" onAction={onCreate} /><div className="task-tabs"><button className={filter === 'All' ? 'selected' : ''} onClick={() => setFilter('All')}>All tasks <b>{tasks.length}</b></button><button className={filter === 'Pending' ? 'selected' : ''} onClick={() => setFilter('Pending')}>Pending <b>{pending}</b></button><button className={filter === 'Completed' ? 'selected' : ''} onClick={() => setFilter('Completed')}>Completed <b>{tasks.length - pending}</b></button></div><section className="panel table-panel"><div className="table-toolbar"><div className="table-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search tasks" /></div></div><div className="data-table task-table"><div className="table-row table-head"><span>Task</span><span>Priority</span><span>Assigned to</span><span>Status</span><span>Due</span><span>Action</span></div>{filtered.length ? filtered.map((task) => <div className="table-row table-data" key={task.id}><span className="task-name"><button className={`task-check ${task.status === 'Completed' ? 'done' : ''}`} onClick={() => onToggleComplete(task.id)} aria-label={task.status === 'Completed' ? 'Mark task pending' : 'Mark task completed'}>{task.status === 'Completed' && <Check size={11} />}</button>{task.task}</span><span><Status tone={task.priority === 'High' ? 'danger' : task.priority === 'Medium' ? 'warning' : 'neutral'}>{task.priority}</Status></span><span>{task.assigned}</span><span><Status tone={task.status === 'Completed' ? 'success' : task.status === 'In progress' ? 'info' : 'neutral'}>{task.status}</Status></span><span>{task.due}</span><button className="row-action" onClick={() => onNotify(task.notes || 'No task notes.')}>Notes <ChevronRight size={13} /></button></div>) : <div style={{ padding: '32px', textAlign: 'center', color: 'var(--muted)', fontSize: '11px' }}>No tasks match this view.</div>}</div></section></> }
function AnalyticsPage({ token }: { token: string }) {
  const [days, setDays] = useState(30)
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [orders, setOrders] = useState<ManualOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([getDashboardSummary(token, days), getOrders(token)])
      .then(([dashboard, orderResult]) => { if (active) { setSummary(dashboard.summary); setOrders(orderResult.orders); setError('') } })
      .catch((requestError) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load analytics.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, days])
  const since = Date.now() - days * 86400000
  const periodOrders = orders.filter((order) => new Date(order.created_at).getTime() >= since)
  const successfulOrders = periodOrders.filter((order) => order.status === 'successful')
  const paymentSuccess = periodOrders.length ? (successfulOrders.length / periodOrders.length) * 100 : 0
  const revenueByDate = successfulOrders.reduce<Record<string, number>>((result, order) => {
    const date = order.created_at.slice(0, 10)
    result[date] = (result[date] || 0) + order.amount
    return result
  }, {})
  const trendDates = Object.keys(revenueByDate).sort()
  const trendValues = trendDates.map((date) => revenueByDate[date])
  const productTotals = successfulOrders.reduce<Record<string, number>>((result, order) => {
    const product = order.items.trim() || 'Unspecified'
    result[product] = (result[product] || 0) + order.amount
    return result
  }, {})
  const products = Object.entries(productTotals).sort((a, b) => b[1] - a[1]).slice(0, 5)
  const maxProductRevenue = products[0]?.[1] || 1
  const totalProductRevenue = products.reduce((total, [, revenue]) => total + revenue, 0)
  return <><PageHeader eyebrow="INSIGHTS / ANALYTICS" title="Analytics" subtitle="Metrics calculated from the manual orders saved in your workspace." /><div className="periods">{[7, 30, 90].map((period) => <button key={period} className={days === period ? 'selected' : ''} onClick={() => setDays(period)}>{period} days</button>)}</div>{error && <div className="auth-error" role="alert">{error}</div>}<section className="metric-grid compact"><Metric label="Paid revenue" value={`₹${(summary?.manualRevenue ?? 0).toLocaleString('en-IN')}`} detail={loading ? 'Loading...' : `Last ${days} days`} icon={Wallet} tone="green" /><Metric label="Manual orders" value={(summary?.manualOrders ?? 0).toLocaleString('en-IN')} detail={loading ? 'Loading...' : `Last ${days} days`} icon={ClipboardList} /><Metric label="Average order value" value={`₹${(summary?.manualAverageOrderValue ?? 0).toLocaleString('en-IN')}`} detail="Successful manual orders" icon={ArrowUpRight} tone="blue" /><Metric label="Payment success" value={`${paymentSuccess.toFixed(1)}%`} detail={`${successfulOrders.length} paid / ${periodOrders.length} orders`} icon={Check} tone="green" /></section><div className="overview-grid"><section className="panel chart-panel"><PanelTitle title="Paid revenue trend" detail={`${days} day trend`} /><div className="chart-legend"><strong>₹${(summary?.manualRevenue ?? 0).toLocaleString('en-IN')}</strong><span>Manual paid orders</span></div>{trendValues.length ? <TrendChart values={trendValues} labels={trendDates} /> : <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px' }}>No paid manual orders in this period.</div>}</section><section className="panel"><PanelTitle title="Paid revenue by product" detail="From successful manual orders" />{products.length ? products.map(([label, revenue], index) => <CategoryBar key={label} label={label} value={`${totalProductRevenue ? ((revenue / totalProductRevenue) * 100).toFixed(1) : '0.0'}%`} width={`${(revenue / maxProductRevenue) * 100}%`} tone={['blue', 'green', 'amber', 'purple', 'red'][index]} />) : <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--muted)', fontSize: '12px' }}>No paid product revenue in this period.</div>}</section></div></> }
function CategoryBar({ label, value, width, tone }: { label: string; value: string; width: string; tone: string }) { return <div className="category-bar"><div><span>{label}</span><b>{value}</b></div><i className={tone} style={{ width }} /></div> }
function ReportsPage({ onNotify }: { onNotify: (message: string) => void }) {
  const handleDownload = (title: string) => {
    if (title.includes('Inventory')) {
      exportInventoryCSV(inventory)
    } else if (title.includes('Payment')) {
      exportPaymentsCSV([])
    } else {
      exportOrdersCSV([])
    }
    onNotify(`${title} downloaded as CSV successfully.`)
  }

  return <>
    <PageHeader eyebrow="KNOWLEDGE / REPORTS" title="Reports" subtitle="Decision-ready summaries for your daily operations." />
    <div className="report-grid">
      {[
        ['Daily Operations Report', 'Revenue, orders, fulfillment, and pending issues', 'Today'],
        ['Inventory Report', 'Stock health, velocity, and restock recommendations', 'Sep 20, 2026'],
        ['Payment Report', 'Success rate, failures, and refunds', 'Sep 20, 2026'],
        ['Customer Report', 'Retention, high-value customers, and support issues', 'Sep 18, 2026'],
      ].map(([title, description, date]) => (
        <div className="report-card" key={title}>
          <span className="report-card-icon"><FileText size={18} /></span>
          <h2>{title}</h2>
          <p>{description}</p>
          <small>Last generated {date}</small>
          <div>
            <button onClick={() => onNotify(`${title} opened.`)}>View</button>
            <button onClick={() => handleDownload(title)}><Download size={14} /> Download CSV</button>
            <button onClick={() => onNotify(`${title} schedule updated.`)}>Schedule</button>
          </div>
        </div>
      ))}
    </div>
  </>
}

function SettingsPage({ token, theme, session, taskAlarmEnabled, onToggleTaskAlarm, onToggleTheme, onNotify, onSaveName, onAvatarUpdated, onSignOut }: { token: string; theme: 'light' | 'dark'; session: AuthSession; taskAlarmEnabled: boolean; onToggleTaskAlarm: (enabled: boolean) => void; onToggleTheme: () => void; onNotify: (message: string) => void; onSaveName: (name: string) => void; onAvatarUpdated: (avatarUrl: string) => void; onSignOut: () => void }) {
  type SettingsSection = 'profile' | 'team' | 'roles' | 'notifications' | 'integrations' | 'ai' | 'billing'
  const [activeSection, setActiveSection] = useState<SettingsSection>('profile')
  const [name, setName] = useState(session.user.name)
  const [avatarUrl, setAvatarUrl] = useState(session.user.avatarUrl || '')
  const [googlePhotoUrl, setGooglePhotoUrl] = useState('')
  const [photoBusy, setPhotoBusy] = useState(false)
  const [activity, setActivity] = useState<ActivityEvent[]>([])
  const [profileDraft, setProfileDraft] = useState({ name: '', category: 'Retail', email: '', phone: '', address: '', website: '', taxId: '' })
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [memberName, setMemberName] = useState('')
  const [memberEmail, setMemberEmail] = useState('')
  const [memberRole, setMemberRole] = useState<TeamMember['role']>('Operations')
  const [saving, setSaving] = useState(false)
  const [emailDigest, setEmailDigest] = useState(() => localStorage.getItem('merchantops.emailDigest') === 'true')
  const [weeklySummary, setWeeklySummary] = useState(() => localStorage.getItem('merchantops.weeklySummary') !== 'false')
  const [approvalRequired, setApprovalRequired] = useState(() => localStorage.getItem('merchantops.approvalRequired') !== 'false')
  const [dailyBriefing, setDailyBriefing] = useState(() => localStorage.getItem('merchantops.dailyBriefing') !== 'false')

  useEffect(() => {
    let active = true
    Promise.all([getActivity(token), getBusinessProfile(token), getTeamMembers(token), getCurrentUser(token)])
      .then(([activityResult, profileResult, teamResult, currentUserResult]) => {
        if (!active) return
        setActivity(activityResult.activity)
        setProfileDraft({
          name: profileResult.profile.name,
          category: profileResult.profile.category,
          email: profileResult.profile.email,
          phone: profileResult.profile.phone,
          address: profileResult.profile.address,
          website: profileResult.profile.website,
          taxId: profileResult.profile.tax_id,
        })
        setTeamMembers(teamResult.members)
        setAvatarUrl(currentUserResult.user.avatarUrl || '')
        onAvatarUpdated(currentUserResult.user.avatarUrl || '')
      })
      .catch(() => { if (active) onNotify('Could not load all workspace settings.') })
    return () => { active = false }
  }, [token])

  const saveAvatar = async (nextAvatarUrl: string) => {
    setPhotoBusy(true)
    try {
      const result = await updateAccountAvatar(token, nextAvatarUrl)
      setAvatarUrl(result.user.avatarUrl || '')
      onAvatarUpdated(result.user.avatarUrl || '')
      onNotify(nextAvatarUrl ? 'Profile photo updated.' : 'Profile photo removed.')
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not update profile photo.')
    } finally {
      setPhotoBusy(false)
    }
  }

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      await saveAvatar(await resizeProfileImage(file))
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not read profile photo.')
    }
    event.target.value = ''
  }

  const useGooglePhoto = () => {
    try {
      const url = new URL(googlePhotoUrl.trim())
      if (url.protocol !== 'https:') throw new Error()
      void saveAvatar(url.toString())
    } catch {
      onNotify('Enter a valid HTTPS Google profile photo URL.')
    }
  }

  const saveBusinessProfile = async () => {
    if (!profileDraft.name.trim() || !profileDraft.email.trim()) {
      onNotify('Business name and email are required.')
      return
    }
    setSaving(true)
    try {
      await updateBusinessProfile(token, profileDraft)
      onNotify('Business profile saved.')
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not save business profile.')
    } finally {
      setSaving(false)
    }
  }

  const addTeamMember = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      const result = await createTeamMember(token, { name: memberName, email: memberEmail, role: memberRole })
      setTeamMembers((members) => [result.member, ...members])
      setMemberName('')
      setMemberEmail('')
      onNotify(`${result.member.name} was assigned the ${result.member.role} role.`)
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Could not add team member.')
    } finally {
      setSaving(false)
    }
  }

  const savePreference = (key: string, value: boolean, setter: (value: boolean) => void) => {
    setter(value)
    localStorage.setItem(key, String(value))
    onNotify('Preference saved.')
  }

  const navItems: Array<{ id: SettingsSection; label: string }> = [
    { id: 'profile', label: 'Business profile' },
    { id: 'team', label: 'Team members' },
    { id: 'roles', label: 'Roles & permissions' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'integrations', label: 'Integrations' },
    { id: 'ai', label: 'AI preferences' },
    { id: 'billing', label: 'Billing' },
  ]

  const teamForm = <form onSubmit={addTeamMember}>
    <div className="overview-grid">
      <label>Person's name<input value={memberName} onChange={(event) => setMemberName(event.target.value)} required minLength={2} /></label>
      <label>Email address<input type="email" value={memberEmail} onChange={(event) => setMemberEmail(event.target.value)} required /></label>
    </div>
    <label>Role<select value={memberRole} onChange={(event) => setMemberRole(event.target.value as TeamMember['role'])}><option>Administrator</option><option>Operations</option><option>Inventory</option><option>Finance</option><option>Viewer</option></select></label>
    <button className="button primary" type="submit" disabled={saving}>{saving ? 'Saving...' : 'Assign role'}</button>
  </form>

  return <>
    <PageHeader eyebrow="WORKSPACE / SETTINGS" title="Settings" subtitle="Manage your business profile, team access, and workspace preferences." />
    <div className="settings-layout">
      <nav className="settings-nav">{navItems.map((item) => <button key={item.id} className={activeSection === item.id ? 'selected' : ''} onClick={() => setActiveSection(item.id)}>{item.label}</button>)}</nav>
      <section className="panel settings-form">
        {activeSection === 'profile' && <>
          <h2>Account and business profile</h2>
          <p>Keep the details used for orders, invoices, and workspace activity up to date.</p>
          <div className="profile-photo-editor">
            <ProfilePhoto user={{ ...session.user, avatarUrl }} className="profile-photo-preview" />
            <div>
              <strong>Profile photo</strong>
              <p>Upload a JPG, PNG, or WEBP image. It is resized to 256 × 256 and saved with your account.</p>
              <label className="button outline profile-upload-button">
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoUpload} disabled={photoBusy} />
                {photoBusy ? 'Saving...' : 'Upload profile photo'}
              </label>
              {avatarUrl && <button type="button" className="button outline" onClick={() => void saveAvatar('')} disabled={photoBusy}>Remove photo</button>}
            </div>
          </div>
          <label>Google profile photo URL<input type="url" value={googlePhotoUrl} onChange={(event) => setGooglePhotoUrl(event.target.value)} placeholder="https://lh3.googleusercontent.com/..." /></label>
          <p className="muted">Paste the photo URL from your Google account. Automatic import requires Google sign-in/OAuth.</p>
          <button type="button" className="button outline" onClick={useGooglePhoto} disabled={photoBusy || !googlePhotoUrl.trim()}>Use Google photo</button>
          <label>Your name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} /></label>
          <label>Email address<input value={session.user.email} readOnly /></label>
          <button className="button primary" onClick={() => { const cleanName = name.trim(); if (cleanName.length < 2) { onNotify('Enter a name with at least 2 characters.'); return } setName(cleanName); onSaveName(cleanName) }}>Save account name</button>
          <button className="button outline" style={{ marginLeft: '10px' }} onClick={onSignOut}>Log out</button>
          <h2 style={{ marginTop: '28px' }}>Business details</h2>
          <label>Business name<input value={profileDraft.name} onChange={(event) => setProfileDraft({ ...profileDraft, name: event.target.value })} required /></label>
          <label>Business category<select value={profileDraft.category} onChange={(event) => setProfileDraft({ ...profileDraft, category: event.target.value })}><option>Retail</option><option>Electronics</option><option>Consumer Goods</option><option>Services</option><option>Other</option></select></label>
          <label>Business email<input type="email" value={profileDraft.email} onChange={(event) => setProfileDraft({ ...profileDraft, email: event.target.value })} required /></label>
          <label>Phone number<input value={profileDraft.phone} onChange={(event) => setProfileDraft({ ...profileDraft, phone: event.target.value })} placeholder="+91 98765 43210" /></label>
          <label>Business address<textarea value={profileDraft.address} onChange={(event) => setProfileDraft({ ...profileDraft, address: event.target.value })} placeholder="Street, city, state, postal code" /></label>
          <label>Website<input value={profileDraft.website} onChange={(event) => setProfileDraft({ ...profileDraft, website: event.target.value })} placeholder="https://yourbusiness.com" /></label>
          <label>Tax / GST ID<input value={profileDraft.taxId} onChange={(event) => setProfileDraft({ ...profileDraft, taxId: event.target.value })} /></label>
          <button className="button primary" onClick={saveBusinessProfile} disabled={saving}>{saving ? 'Saving...' : 'Save business profile'}</button>
          <h2 style={{ marginTop: '28px' }}>Appearance and reminders</h2>
          <label>Theme preference<div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}><button type="button" className={`button ${theme === 'light' ? 'primary' : 'outline'}`} onClick={() => { if (theme !== 'light') onToggleTheme() }}><Sun size={15} /> Light Theme</button><button type="button" className={`button ${theme === 'dark' ? 'primary' : 'outline'}`} onClick={() => { if (theme !== 'dark') onToggleTheme() }}><Moon size={15} /> Dark Theme</button></div></label>
          <label>Incomplete-task alarm<div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '8px' }}><input type="checkbox" checked={taskAlarmEnabled} onChange={(event) => onToggleTaskAlarm(event.target.checked)} /><span>Play a sound every 24 hours while any task is incomplete.</span></div></label>
          <h2 style={{ marginTop: '28px' }}>Recent workspace activity</h2>
          <div className="activity-list">{activity.length ? activity.slice(0, 8).map((event) => <div className="activity-row" key={event.id}><span><strong>{event.description}</strong><small>{new Date(event.created_at).toLocaleString()}</small></span><Status tone={event.status === 'completed' ? 'success' : 'info'}>{event.status}</Status></div>) : <p>No workspace activity yet.</p>}</div>
        </>}
        {activeSection === 'team' && <>
          <h2>Team members</h2><p>Add people and assign their workspace role.</p>{teamForm}<h2 style={{ marginTop: '28px' }}>Assigned people</h2><div className="activity-list">{teamMembers.length ? teamMembers.map((member) => <div className="activity-row" key={member.id}><span><strong>{member.name}</strong><small>{member.email}</small></span><Status tone="info">{member.role}</Status></div>) : <p>No team members have been added yet.</p>}</div>
        </>}
        {activeSection === 'roles' && <>
          <h2>Roles and permissions</h2><p>Assign a role to each person. Permissions are shown for each role.</p>{teamForm}<h2 style={{ marginTop: '28px' }}>Permission overview</h2><div className="activity-list">{[
            ['Owner', 'Full workspace, billing, and team access'],
            ['Administrator', 'Manage profile, team, inventory, and operations'],
            ['Operations', 'Create orders, tasks, and operational reports'],
            ['Inventory', 'Manage products and stock quantities'],
            ['Finance', 'View payments and export financial reports'],
            ['Viewer', 'Read-only access to workspace information'],
          ].map(([role, permission]) => <div className="activity-row" key={role}><span><strong>{role}</strong><small>{permission}</small></span><Status tone="success">Configured</Status></div>)}</div>
        </>}
        {activeSection === 'notifications' && <>
          <h2>Notification preferences</h2><p>Choose which workspace updates should be delivered.</p>
          <label><div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><input type="checkbox" checked={emailDigest} onChange={(event) => savePreference('merchantops.emailDigest', event.target.checked, setEmailDigest)} /><span>Daily email digest</span></div></label>
          <label><div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><input type="checkbox" checked={weeklySummary} onChange={(event) => savePreference('merchantops.weeklySummary', event.target.checked, setWeeklySummary)} /><span>Weekly business summary</span></div></label>
          <label><div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><input type="checkbox" checked={taskAlarmEnabled} onChange={(event) => onToggleTaskAlarm(event.target.checked)} /><span>24-hour incomplete-task alarm</span></div></label>
        </>}
        {activeSection === 'integrations' && <>
          <h2>Integrations</h2><p>Connect the tools used by your business.</p>
          <label>Payment provider<select defaultValue="Manual entry"><option>Manual entry</option><option>Razorpay</option><option>Stripe</option><option>PayPal</option></select></label>
          <label>Inventory sync<select defaultValue="Manual"><option>Manual</option><option>CSV import</option><option>Shopify</option><option>WooCommerce</option></select></label>
          <button className="button primary" onClick={() => onNotify('Integration preferences saved.')}>Save integrations</button>
        </>}
        {activeSection === 'ai' && <>
          <h2>AI preferences</h2><p>Control how operational assistant actions are handled.</p>
          <label><div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><input type="checkbox" checked={approvalRequired} onChange={(event) => savePreference('merchantops.approvalRequired', event.target.checked, setApprovalRequired)} /><span>Require approval before AI actions execute</span></div></label>
          <label><div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}><input type="checkbox" checked={dailyBriefing} onChange={(event) => savePreference('merchantops.dailyBriefing', event.target.checked, setDailyBriefing)} /><span>Include daily operational briefing</span></div></label>
          <label>Assistant response style<select defaultValue="Concise"><option>Concise</option><option>Detailed</option><option>Action focused</option></select></label>
          <button className="button primary" onClick={() => onNotify('AI preferences saved.')}>Save AI preferences</button>
        </>}
        {activeSection === 'billing' && <>
          <h2>Billing details</h2><p>Review your plan and invoice information.</p>
          <label>Current plan<input value="MerchantOps Business" readOnly /></label>
          <label>Billing email<input type="email" defaultValue={profileDraft.email || session.user.email} /></label>
          <label>Invoice format<select defaultValue="Detailed"><option>Detailed</option><option>Summary</option></select></label>
          <button className="button primary" onClick={() => onNotify('Billing details saved.')}>Save billing details</button>
        </>}
      </section>
    </div>
  </>
}

function OrderDrawer({ order, onClose, onNotify }: { order: OrderRecord; onClose: () => void; onNotify: (message: string) => void }) { return <div className="drawer-backdrop" onClick={onClose}><aside className="drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-header"><div><span className="eyebrow">ORDER DETAILS</span><h2>{order.id}</h2></div><button onClick={onClose}><X size={19} /></button></div><div className="drawer-status"><Status tone={order.payment === 'Failed' ? 'danger' : 'success'}>{order.payment}</Status><span>Placed {order.date}</span></div><section className="drawer-section"><h3>Customer</h3><div className="drawer-person"><span className="customer-initials">{order.customer.split(' ').map((part) => part[0]).join('')}</span><div><strong>{order.customer}</strong><small>{order.email}</small></div></div></section><section className="drawer-section"><h3>Order summary</h3><div className="detail-line"><span>{order.items}</span><strong>{order.amount}</strong></div><div className="detail-line"><span>Payment</span><Status tone={order.payment === 'Failed' ? 'danger' : 'success'}>{order.payment}</Status></div><div className="detail-line"><span>Fulfillment</span><span>{order.fulfillment}</span></div></section><section className="drawer-section"><h3>Order timeline</h3><Timeline title="Order placed" detail={order.date} done /><Timeline title="Payment recorded" detail={order.payment === 'Paid' ? order.date : 'Payment not successful'} done={order.payment === 'Paid'} /><Timeline title="Fulfillment" detail={order.fulfillment} done={order.fulfillment === 'Delivered'} /><Timeline title="Out for delivery" detail={order.fulfillment === 'Shipped' ? 'In progress' : 'Upcoming'} done={order.fulfillment === 'Shipped' || order.fulfillment === 'Delivered'} /></section><section className="drawer-recommendation"><span><Sparkles size={15} /> Manual order</span><strong>Order entered in your workspace</strong><p>This record is based only on the order details you added manually.</p><button className="button primary" onClick={() => onNotify('Manual order details confirmed.')}>Confirm details</button></section></aside></div> }
function Timeline({ title, detail, done }: { title: string; detail: string; done: boolean }) { return <div className="timeline-row"><span className={done ? 'timeline-dot done' : 'timeline-dot'}>{done && <Check size={10} />}</span><div><strong>{title}</strong><small>{detail}</small></div></div> }
function CustomerDrawer({ customer, onClose }: { customer: typeof customers[number]; onClose: () => void }) { return <div className="drawer-backdrop" onClick={onClose}><aside className="drawer" onClick={(event) => event.stopPropagation()}><div className="drawer-header"><div><span className="eyebrow">CUSTOMER PROFILE</span><h2>{customer.name}</h2></div><button onClick={onClose}><X size={19} /></button></div><div className="customer-hero"><span className="customer-initials large">{customer.initials}</span><div><strong>{customer.status}</strong><small>customer@example.com</small></div></div><div className="customer-stats"><div><b>{customer.orders}</b><span>Orders</span></div><div><b>{customer.spend}</b><span>Total spend</span></div><div><b>{customer.issues}</b><span>Issues</span></div></div><section className="drawer-section"><h3>Recent activity</h3><Timeline title="Order placed" detail="Today, 10:42 AM · #ORD-48291" done /><Timeline title="Support conversation" detail="Yesterday · Payment question" done /><Timeline title="First purchase" detail="March 14, 2025" done /></section></aside></div> }

function CustomerModal({ token, onClose, onCreated }: { token: string; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [segment, setSegment] = useState('New')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try { await createCustomer(token, { name, email, segment }); onCreated() }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to add customer.') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">MANUAL ENTRY</span><h2>Add customer</h2></div><button onClick={onClose}><X size={18} /></button></div><form onSubmit={submit}><label>Customer name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} /></label><label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Segment<select value={segment} onChange={(event) => setSegment(event.target.value)}><option>New</option><option>Returning</option><option>High-Value</option><option>At-Risk</option><option>Inactive</option></select></label>{error && <div className="auth-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={busy}><Check size={15} /> {busy ? 'Saving...' : 'Add customer'}</button></div></form></div></div>
}

function OrderModal({ token, onClose, onCreated }: { token: string; onClose: () => void; onCreated: () => void }) {
  const [customerName, setCustomerName] = useState('')
  const [email, setEmail] = useState('')
  const [items, setItems] = useState('')
  const [amount, setAmount] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [status, setStatus] = useState<'successful' | 'failed'>('successful')
  const [fulfillment, setFulfillment] = useState<'Processing' | 'Shipped' | 'Delivered'>('Processing')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try {
      await createOrder(token, { customerName, email, items, amount: Number(amount), quantity: Number(quantity), status, fulfillment })
      onCreated()
    } catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to add order.') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">MANUAL ENTRY</span><h2>Add order</h2></div><button onClick={onClose}><X size={18} /></button></div><form onSubmit={submit}><label>Customer name<input value={customerName} onChange={(event) => setCustomerName(event.target.value)} required minLength={2} /></label><label>Customer email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Product purchased<input value={items} onChange={(event) => setItems(event.target.value)} required minLength={2} /></label><label>Number of products purchased<input type="number" min="1" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></label><label>Order value / amount paid (₹)<input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} required /></label><label>Payment status<select value={status} onChange={(event) => setStatus(event.target.value as 'successful' | 'failed')}><option value="successful">Paid</option><option value="failed">Failed</option></select></label><label>Fulfillment<select value={fulfillment} onChange={(event) => setFulfillment(event.target.value as 'Processing' | 'Shipped' | 'Delivered')}><option>Processing</option><option>Shipped</option><option>Delivered</option></select></label>{error && <div className="auth-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={busy}><Check size={15} /> {busy ? 'Saving...' : 'Add order'}</button></div></form></div></div>
}

function ProductModal({ token, onClose, onCreated }: { token: string; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('0')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true); setError('')
    try { await createProduct(token, name, Number(quantity)); onCreated() }
    catch (requestError) { setError(requestError instanceof Error ? requestError.message : 'Unable to add product.') }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">PRODUCT TRACKING</span><h2>Add product</h2></div><button onClick={onClose}><X size={18} /></button></div><form onSubmit={submit}><label>Product name<input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} /></label><label>Quantity on hand<input type="number" min="0" step="1" value={quantity} onChange={(event) => setQuantity(event.target.value)} required /></label><p className="muted">The quantity is saved as the starting stock. Paid manual orders are shown separately as purchased units.</p>{error && <div className="auth-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button outline" onClick={onClose}>Cancel</button><button className="button primary" type="submit" disabled={busy}><Check size={15} /> {busy ? 'Saving...' : 'Add product'}</button></div></form></div></div>
}

function TaskModal({ onClose, onCreate }: { onClose: () => void; onCreate: (task: Omit<TaskRecord, 'id' | 'createdAt' | 'status'>) => void }) {
  const [task, setTask] = useState('')
  const [assigned, setAssigned] = useState('Operations')
  const [priority, setPriority] = useState<'High' | 'Medium' | 'Low'>('High')
  const [notes, setNotes] = useState('')
  const [due, setDue] = useState('Today')
  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    onCreate({ task: task.trim(), assigned, priority, notes: notes.trim(), due })
  }
  return <div className="modal-backdrop" onClick={onClose}><div className="modal" onClick={(event) => event.stopPropagation()}><div className="modal-header"><div><span className="eyebrow">NEW TASK</span><h2>Create operational task</h2></div><button onClick={onClose}><X size={18} /></button></div><form onSubmit={submit}><label>Task title<input value={task} onChange={(event) => setTask(event.target.value)} required minLength={2} /></label><label>Assign to<select value={assigned} onChange={(event) => setAssigned(event.target.value)}><option>Operations</option><option>Inventory</option><option>Finance</option><option>Rahul Kapoor</option></select></label><label>Priority<select value={priority} onChange={(event) => setPriority(event.target.value as 'High' | 'Medium' | 'Low')}><option>High</option><option>Medium</option><option>Low</option></select></label><label>Due<select value={due} onChange={(event) => setDue(event.target.value)}><option>Today</option><option>Tomorrow</option><option>This week</option></select></label><label>Notes<textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label><div className="modal-actions"><button type="button" className="button outline" onClick={onClose}>Cancel</button><button className="button primary" type="submit"><Check size={15} /> Create task</button></div></form></div></div>
}

export default App
