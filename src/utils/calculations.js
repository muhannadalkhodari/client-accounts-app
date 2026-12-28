export const currencies = ['USD', 'SYP']

// Store hundredths, and use integer arithmetic throughout conversion and summation.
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

export function convert(amount, currency, rate) {
  const units = decimal(amount, 2)
  const price = decimal(rate, 6)
  if (!units || !price || !currencies.includes(currency)) throw Error('أدخل المبلغ وسعر الصرف بقيم موجبة')
  const other = currency === 'USD' ? divide(units * price, 1000000n) : divide(units * 1000000n, price)
  if (!other) throw Error('المقابل أقل من أصغر وحدة نقدية')
  return { [currency]: safe(units), [currency === 'USD' ? 'SYP' : 'USD']: other }
}

export function active(client) {
  return (client.transactions || []).filter(t => !t.deletedAt)
}

export function amounts(t, currency) {
  return t.minor || { [currency]: safe(Math.round(t.amount * 100)) }
}

export function summary(client) {
  const result = {}
  for (const currency of currencies) {
    let receipt = 0, payment = 0, missing = 0
    for (const t of active(client)) {
      const value = amounts(t, client.currency)[currency]
      if (value == null) missing++
      else if (t.type === 'receipt') receipt = safe(receipt + value)
      else if (t.type === 'payment') payment = safe(payment + value)
    }
    const profit = divide(BigInt(payment) * decimal(client.commissionPercent || 0, 4), 1000000n)
    result[currency] = { receipt, payment, profit, balance: receipt - payment, missing }
  }
  return result
}

export function balances(client) {
  return client.balances ?? { [client.currency]: Math.round(client.balance * 100) }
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
