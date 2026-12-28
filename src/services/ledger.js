import { active, minorUnits, summary, validDate, settlement, validPercent } from '../utils/calculations.js'

export function indexEntry(client) {
  const { name, phone, currency, status, lastUpdate, deletedAt = null } = client
  const { balance, profit } = summary(client)[currency]
  return {
    name, phone, currency, status, lastUpdate, deletedAt,
    ...(status === 'former' && { finalProfit: validPercent(client.commissionPercent) ? profit : null }),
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
  if (action !== 'profile' && !validPercent(client.commissionPercent))
    throw Error('حدّد نسبة أرباح المكتب في بيانات العميل أولاً')
  if (action === 'close') {
    const plan = settlement(client)
    if (data.confirmed !== true || data.key !== plan.key) throw Error('راجع التسوية وأكّد إتمامها خارج النظام')
    if (!validDate(data.date, []) || data.date < plan.minDate) throw Error('تاريخ التسوية غير صالح')
    const settlementId = crypto.randomUUID()
    const { currency, commissionPercent } = client
    const entries = plan.lines.map(({type, value}) => ({
      id:crypto.randomUUID(), settlementId, description:'تسوية تلقائية', date:data.date,
      type, currency, minor:{[currency]:value}, createdAt:now,
    }))
    const closure = { id:settlementId, date:data.date, confirmedAt:now, commissionPercent,
      profit:plan.profit, withdrawn:plan.withdrawn, remaining:plan.remaining, net:plan.net }
    const closed = { ...client, status:'former', transactions:[...client.transactions,...entries],
      closures:[...(client.closures || []),closure] }
    const result = summary(closed)[currency]
    if (result.balance || result.remaining) throw Error('تعذر تصفير الحساب')
    return closed
  }
  if (action === 'profile') {
    const { name, phone, countryCode, commissionPercent, notes } = data
    if (!name || !phone || !validPercent(commissionPercent))
      throw Error('تحقق من بيانات العميل والعمولة')
    return { ...client, name, phone, countryCode, commissionPercent, notes }
  }
  const transactions = [...client.transactions]
  const pos = transactions.findIndex(t => t.id === data.id)
  const old = transactions[pos]
  if (action !== 'add' && !old) throw Error('المعاملة غير موجودة')
  if (old?.settlementId) throw Error('لا يمكن تغيير التسوية التلقائية')
  if (action === 'undo') {
    if (!old.deletedAt) throw Error('المعاملة ليست محذوفة')
    if (old.type === 'withdrawal') checkWithdrawal(client, old.minor[client.currency], 0, data)
    transactions[pos] = { ...old, deletedAt: null }
  } else if (action === 'remove') {
    transactions[pos] = { ...old, deletedAt: now }
  } else {
    if (old?.deletedAt || !['edit','add'].includes(action) || (action === 'add' && old))
      throw Error('تغيرت المعاملة، أعد فتح الملف')
    const { id, type, date, amount, description, rate } = data
    if (!['receipt','payment','withdrawal'].includes(type) || !validDate(date, active(client), old))
      throw Error('تحقق من نوع المعاملة وتاريخها')
    const currency = client.currency
    const minor = { [currency]: minorUnits(amount) }
    if (old && (old.type === 'withdrawal') !== (type === 'withdrawal')) throw Error('لا يمكن تحويل دفعة أرباح إلى معاملة عادية أو العكس')
    if (type === 'withdrawal') checkWithdrawal(client, minor[currency], old?.minor[currency] ?? 0, data)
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

function checkWithdrawal(client, amount, previous, data) {
  const s = summary(client)[client.currency]
  if (amount <= previous) return
  if (amount - previous > s.balance) throw Error('قيمة السحب تتجاوز رصيد الخزينة')
  if (amount - previous > s.remaining && !data.advanceConfirmed)
    throw Error('يلزم تأكيد سحب أرباح مقدماً')
}
