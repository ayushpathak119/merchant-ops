/**
 * Data export utility for MerchantOps AI.
 * Exports tabular data as CSV for orders, payments, and inventory.
 */

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const sanitize = (value: string | number) => {
    const stringValue = String(value ?? '').replace(/"/g, '""')
    return `"${stringValue}"`
  }

  const csvContent = [
    headers.map(sanitize).join(','),
    ...rows.map((row) => row.map(sanitize).join(',')),
  ].join('\r\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.setAttribute('href', url)
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function exportOrdersCSV(orders: Array<{ id: string; customer: string; items: string; amount: string; payment: string; fulfillment: string; status: string; date: string }>) {
  const timestamp = new Date().toISOString().split('T')[0]
  const headers = ['Order ID', 'Customer Name', 'Items', 'Amount', 'Payment Status', 'Fulfillment Status', 'Order Status', 'Date']
  const rows = orders.map((o) => [o.id, o.customer, o.items, o.amount, o.payment, o.fulfillment, o.status, o.date])
  downloadCSV(`merchantops-orders-${timestamp}.csv`, headers, rows)
}

export function exportPaymentsCSV(orders: Array<{ id: string; customer: string; amount: string; payment: string; date: string }>) {
  const timestamp = new Date().toISOString().split('T')[0]
  const headers = ['Transaction ID', 'Customer', 'Amount', 'Method', 'Payment Status', 'Date']
  const rows = orders.map((o, idx) => [
    `TXN-${48291 - idx}`,
    o.customer,
    o.amount,
    idx % 2 ? 'UPI' : 'Card ···· 4821',
    o.payment,
    o.date,
  ])
  downloadCSV(`merchantops-transactions-${timestamp}.csv`, headers, rows)
}

export function exportInventoryCSV(inventory: Array<{ product: string; sku: string; stock: string; velocity: string; status: string; action: string }>) {
  const timestamp = new Date().toISOString().split('T')[0]
  const headers = ['Product Name', 'SKU', 'Current Stock', 'Sales Velocity', 'Stock Status', 'Recommended Action']
  const rows = inventory.map((item) => [item.product, item.sku, item.stock, item.velocity, item.status, item.action])
  downloadCSV(`merchantops-inventory-${timestamp}.csv`, headers, rows)
}
