export const currencies = ['USD', 'SYP']

// Store hundredths, and use integer arithmetic when summing amounts.
function safe(n) {
  if (!Number.isSafeInteger(Number(n)) || Math.abs(Number(n)) > 4000000000000000)
    throw Error('المبلغ يتجاوز حدود الحساب')
  return Number(n)
}

function decimal(input, places) {
  const [whole, fraction = ''] = String(input).trim().split('.')
  if (!/^\d*\.?\d+$/.test(String(input).trim()) || fraction.length > places)
    throw Error('تحقق من الرقم وعدد المنازل العشرية (' + places + ')')
  return BigInt(whole + fraction.padEnd(places, '0'))
}

function divide(n, d) {
  return safe((n + d / 2n) / d)
}

export function minorUnits(amount) {
  const value = safe(decimal(amount, 2))
  if (value <= 0) throw Error('أدخل مبلغاً أكبر من صفر')
  return value
}

export function active(client) {
  return (client.transactions || []).filter(t => !t.deletedAt)
}

// Read original decimal rows and already booked two-currency rows without repricing.
export function amounts(t, currency) {
  const value = t.minor ? t.minor[currency] : Math.round(t.amount * 100)
  return { [currency]: safe(value) }
}

export const profitRow = t => ['withdrawal', 'profitReturn'].includes(t.type)
export const incoming = t => ['receipt', 'profitReturn', 'clientDeposit'].includes(t.type)
export const movementNames = {
  receipt:'قبض', payment:'دفع', withdrawal:'دفعة أرباح', profitReturn:'إعادة أرباح',
  clientDeposit:'قبض من العميل', clientRefund:'رد للعميل',
}

export function validPercent(n) {
  return Number.isFinite(n) && n > 0 && n <= 100 && /^\d+(?:\.\d{1,4})?$/.test(String(n))
}

export function summary(client) {
  const { currency } = client
  let receipt = 0, payment = 0, withdrawn = 0, eligible = 0
  for (const t of active(client)) {
    const value = amounts(t, currency)[currency]
    if (incoming(t)) receipt = safe(receipt + value)
    else payment = safe(payment + value)
    if (t.type === 'payment') eligible = safe(eligible + value)
    if (profitRow(t)) withdrawn = safe(withdrawn + (incoming(t) ? -value : value))
  }
  const profit = divide(BigInt(eligible) * decimal(client.commissionPercent || 0, 4), 1000000n)
  const balance = receipt - payment
  return { [currency]: { receipt, payment, profit, balance, eligible, withdrawn, remaining:profit-withdrawn } }
}

// Only public fields reach the statement renderer.
export function statementRows(rows) {
  return rows.filter(t => !t.deletedAt).map(t => ({
    type: incoming(t) ? 'receipt' : 'payment', date:t.date, minor:t.minor, amount:t.amount,
    description:t.settlementId ? 'تسوية تلقائية' : profitRow(t) ? 'دفعة أرباح' : t.description,
  }))
}

export function settlement(client) {
  const s = summary(client)[client.currency]
  const net = safe(s.balance - s.remaining)
  const lines = []
  function line(type, value) {
    if (value) lines.push({type, value:safe(Math.abs(value))})
  }
  if (net < 0) line('clientDeposit', net)
  line(s.remaining > 0 ? 'withdrawal' : 'profitReturn', s.remaining)
  if (net > 0) line('clientRefund', net)
  const minDate = [...active(client).map(t => t.date), ...(client.closures || []).map(c => c.date)].sort().at(-1)
  const key = JSON.stringify([client.currency,client.commissionPercent,s,minDate,client.closures?.length ?? 0])
  return { ...s, net, lines, minDate, key }
}

export function balances(client) {
  const c = client.currency
  return { [c]: safe(client.balances?.[c] ?? Math.round(client.balance * 100)) }
}

export function computeTreasuryTotals(index) {
  const totals = { USD: 0, SYP: 0 }
  for (const client of Object.values(index)) {
    if (client.deletedAt) continue
    for (const c of currencies) totals[c] = safe(totals[c] + (balances(client)[c] ?? 0))
  }
  return { USD: totals.USD / 100, SYP: totals.SYP / 100 }
}

export function getMinAllowedDate(rows, editing) {
  const first = rows.map(t => t.date).filter(Boolean).sort()[0]
  return editing && editing.date === first ? undefined : first
}

export function getMaxAllowedDate() {
  const now = new Date()
  const yyyy = now.getFullYear()
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}


export function validDate(date, rows, editing) {
  const min = getMinAllowedDate(rows, editing)
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
    new Date(date).toISOString().slice(0, 10) === date &&
    date <= getMaxAllowedDate() && (!min || date >= min)
}
