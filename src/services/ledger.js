import { active, minorUnits, summary, validDate } from '../utils/calculations.js'

export function indexEntry(client) {
  const { name, phone, currency, status, lastUpdate, deletedAt = null } = client
  const { balance } = summary(client)[currency]
  return {
    name, phone, currency, status, lastUpdate, deletedAt,
    balances: { [currency]: balance },
    trashCount: client.transactions.filter(t => t.deletedAt).length,
  }
}

export function change(client, action, data = {}, now = Date.now()) {
  if (client.deletedAt && action !== 'restore') throw Error('استعد الملف من سلة المحذوفات أولاً')
  if (action === 'restore') return { ...client, deletedAt: null }
  if (action === 'reopen') return { ...client, status: 'current' }
  if (client.status !== 'current') throw Error('أعد فتح الملف قبل التعديل')
  if (action === 'trash') return { ...client, deletedAt: now }
  if (action === 'close') {
    if (Object.values(summary(client)).some(s => s.balance !== 0))
      throw Error('يجب تصفير رصيد العميل قبل الإغلاق')
    return { ...client, status: 'former' }
  }
  if (action === 'profile') {
    const { name, phone, countryCode, commissionPercent, notes } = data
    if (!name || !phone || !Number.isFinite(commissionPercent) || commissionPercent < 0 || commissionPercent > 100)
      throw Error('تحقق من بيانات العميل والعمولة')
    return { ...client, name, phone, countryCode, commissionPercent, notes }
  }
  const transactions = [...client.transactions]
  const pos = transactions.findIndex(t => t.id === data.id)
  const old = transactions[pos]
  if (action !== 'add' && !old) throw Error('المعاملة غير موجودة')
  if (action === 'undo') {
    transactions[pos] = { ...old, deletedAt: null }
  } else if (action === 'remove') {
    transactions[pos] = { ...old, deletedAt: now }
  } else {
    if (old?.deletedAt || !['edit','add'].includes(action) || (action === 'add' && old))
      throw Error('تغيرت المعاملة، أعد فتح الملف')
    const { id, type, date, amount, description, rate } = data
    if (!['receipt','payment'].includes(type) || !validDate(date, active(client), old))
      throw Error('تحقق من نوع المعاملة وتاريخها')
    const currency = client.currency
    const minor = { [currency]: minorUnits(amount) }
    const note = String(rate ?? '').trim()
    if (note && (!Number.isFinite(Number(note)) || Number(note) <= 0))
      throw Error('أدخل سعر صرف موجباً أو اترك الحقل فارغاً')
    const row = { id, type, date, currency, minor, description, createdAt: old?.createdAt ?? now }
    if (note) row.rate = note
    if (old) transactions[pos] = row
    else transactions.push(row)
  }
  return { ...client, transactions, lastUpdate: action === 'add' ? now : client.lastUpdate }
}
