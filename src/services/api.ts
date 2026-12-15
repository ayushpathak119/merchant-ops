const API_BASE = import.meta.env.VITE_API_URL || '/api'

async function request<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...options.headers },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error || 'The service is temporarily unavailable.')
  return body as T
}

export type User = { id: string; name: string; email: string; avatarUrl?: string }
export type AuthSession = { token: string; user: User; mode?: string }
export type ActionResponse = { id: string; status: string }
export type DashboardSummary = { revenue: number; orders: number; customers: number; averageOrderValue: number; manualOrders: number; manualRevenue: number; manualAverageOrderValue: number; manualCustomers: number; change: number }
export type ManualCustomer = { id: string; name: string; email: string; segment: string; created_at: string }
export type ManualOrder = { id: string; customer_name: string; email: string; items: string; amount: number; quantity: number; status: 'successful' | 'failed'; fulfillment: 'Processing' | 'Shipped' | 'Delivered'; created_at: string }
export type ManualProduct = { id: string; name: string; quantity: number; created_at: string; units_purchased: number; purchase_orders: number }
export type BusinessProfile = { id: string; name: string; category: string; email: string; phone: string; address: string; website: string; tax_id: string; created_at?: string }
export type BusinessProfileInput = { name: string; category: string; email: string; phone: string; address: string; website: string; taxId: string }
export type TeamMember = { id: string; name: string; email: string; role: 'Owner' | 'Administrator' | 'Operations' | 'Inventory' | 'Finance' | 'Viewer'; created_at: string }
export type ActivityEvent = { id: string; event_type: string; description: string; status: string; related_action_id: string | null; metadata: Record<string, unknown>; created_at: string }
export type AiResponse = { intent: string; summary: string; insights: Array<{ title: string; detail: string; type: string }>; recommendations: string[]; proposed_actions: Array<{ name: string; reason: string; expected_effect: string; requires_approval: boolean }>; requires_approval: boolean; demo_mode: boolean }

export function enterDemoMode() {
  return request<AuthSession>('/demo/enter', { method: 'POST', body: '{}' })
}

export function login(email: string, password: string) {
  return request<AuthSession>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) })
}

export function register(name: string, email: string, password: string) {
  return request<AuthSession>('/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) })
}

export function getCurrentUser(token: string) {
  return request<{ user: User }>('/auth/me', {}, token)
}

export function updateAccountAvatar(token: string, avatarUrl: string) {
  return request<{ user: User }>('/account/avatar', { method: 'PUT', body: JSON.stringify({ avatarUrl }) }, token)
}

export function createRecoveryAction(token: string) {
  return request<ActionResponse>('/actions', {
    method: 'POST',
    body: JSON.stringify({ name: 'Create promotional campaign draft', reason: 'Re-engage 42 customers who have not purchased recently.', expectedEffect: 'Increase repeat visits and recover weekly revenue.', payload: { targetCount: 42, simulated: true } }),
  }, token)
}

export function getDashboardSummary(token: string, days = 30) {
  return request<{ summary: DashboardSummary }>(`/dashboard/summary?days=${days}`, {}, token)
}

export function getCustomers(token: string) {
  return request<{ customers: ManualCustomer[] }>('/customers', {}, token)
}

export function createCustomer(token: string, customer: { name: string; email: string; segment: string }) {
  return request<{ customer: ManualCustomer }>('/customers', { method: 'POST', body: JSON.stringify(customer) }, token)
}

export function getOrders(token: string) {
  return request<{ orders: ManualOrder[] }>('/orders', {}, token)
}

export function getProducts(token: string) {
  return request<{ products: ManualProduct[] }>('/products', {}, token)
}

export function createProduct(token: string, name: string, quantity: number) {
  return request<{ product: ManualProduct }>('/products', { method: 'POST', body: JSON.stringify({ name, quantity }) }, token)
}

export function getBusinessProfile(token: string) {
  return request<{ profile: BusinessProfile }>('/business/profile', {}, token)
}

export function updateBusinessProfile(token: string, profile: BusinessProfileInput) {
  return request<{ profile: BusinessProfile }>('/business/profile', { method: 'PUT', body: JSON.stringify(profile) }, token)
}

export function getTeamMembers(token: string) {
  return request<{ members: TeamMember[] }>('/team-members', {}, token)
}

export function createTeamMember(token: string, member: { name: string; email: string; role: TeamMember['role'] }) {
  return request<{ member: TeamMember }>('/team-members', { method: 'POST', body: JSON.stringify(member) }, token)
}

export function createOrder(token: string, order: { customerName: string; email: string; items: string; amount: number; quantity: number; status: 'successful' | 'failed'; fulfillment: 'Processing' | 'Shipped' | 'Delivered' }) {
  return request<{ order: ManualOrder }>('/orders', { method: 'POST', body: JSON.stringify(order) }, token)
}

export function getActivity(token: string) {
  return request<{ activity: ActivityEvent[] }>('/activity', {}, token)
}

export function askAssistant(token: string, message: string) {
  return request<{ conversationId: string; response: AiResponse }>('/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ message }),
  }, token)
}

export function approveAction(token: string, actionId: string) {
  return request<ActionResponse>(`/actions/${actionId}/approve`, { method: 'POST' }, token)
}

export function executeAction(token: string, actionId: string) {
  return request<ActionResponse>(`/actions/${actionId}/execute`, { method: 'POST' }, token)
}
