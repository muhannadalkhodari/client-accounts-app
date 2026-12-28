import { useState } from 'react'
import { formatCurrency } from '../utils/format.js'
import { getMaxAllowedDate, incoming, movementNames, settlement, validPercent } from '../utils/calculations.js'

function Figures({ rows }) {
  return <dl className="grid gap-2 text-sm">
    {rows.map(([label, amount]) => <div key={label} className="flex flex-wrap justify-between gap-2">
      <dt className="text-ledger-muted">{label}</dt>
      <dd className="numerals font-semibold"><bdi>{amount}</bdi></dd>
    </div>)}
  </dl>
}

export function OfficeProfit({ client, totals:s, onWithdraw, onEdit }) {
  const closed = client.status === 'former'
  const last = client.closures?.at(-1)
  const money = n => formatCurrency(n/100, client.currency)
  const valid = validPercent(client.commissionPercent)
  return <div className="grid gap-3">
    {!closed && <section className="rounded-2xl border border-ledger-border bg-ledger-surface p-4">
      <h2 className="text-sm text-ledger-muted">رصيد الخزينة</h2>
      <strong className="numerals my-2 block text-2xl"><bdi>{money(s.balance)}</bdi></strong>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <span className="text-ledger-receipt">إجمالي القبض <bdi>{money(s.receipt)}</bdi></span>
        <span className="text-ledger-payment">إجمالي الدفع <bdi>{money(s.payment)}</bdi></span>
      </div>
    </section>}
    <section className="min-w-0 rounded-2xl border border-ledger-border bg-ledger-surface px-4 py-2">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h2 className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {closed ? 'أرباح المكتب النهائية' : 'أرباح المكتب'}
          {valid && <bdi className="numerals font-bold text-ledger-accent">{client.commissionPercent}%</bdi>}
        </h2>
        {!closed && valid && <button type="button" disabled={s.balance <= 0} onClick={onWithdraw}
          aria-label="سحب دفعة أرباح" title="سحب دفعة أرباح"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-ledger-text hover:bg-ledger-surface-raised disabled:opacity-40">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 15V3m-5 5 5-5 5 5M4 13v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6" />
          </svg>
          سحب
        </button>}
      </div>
      {!valid ? <div className="mt-3 text-sm">لم تُحدّد نسبة أرباح صالحة لهذا الملف.
        {!closed && <button className="block py-2 font-semibold underline" onClick={onEdit}>تحديد نسبة الأرباح</button>}
      </div> : closed ? <>
        <strong className="numerals mt-2 block text-2xl"><bdi>{money(s.profit)}</bdi></strong>
        <p className="mb-3 text-xs text-ledger-muted">{last ? 'تمت التسوية بالكامل' : 'ملف مغلق سابقاً'}</p>
        <Figures rows={[
          ['المدفوعات الخاضعة للعمولة',money(s.eligible)],
          ...(last ? [['صافي المسحوب قبل التسوية',money(last.withdrawn)],
            [last.remaining < 0 ? 'أرباح أعيدت عند التسوية' : 'أرباح عند التسوية',money(Math.abs(last.remaining))],
            ['تاريخ الإغلاق',last.date]] : []),
        ]} />
      </> : <>
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 pb-1 text-sm">
          <span className="text-ledger-muted">{s.remaining < 0 ? 'مسحوب مقدماً' : s.withdrawn ? 'المتبقي' : 'إجمالي الأرباح'}</span>
          <bdi className={'numerals text-base font-semibold ' + (s.remaining < 0 ? 'text-ledger-payment' : '')}>{money(s.remaining)}</bdi>
        </div>
        {s.withdrawn !== 0 && <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-ledger-border pt-2 text-xs text-ledger-muted">
          <span>الإجمالي <bdi className="numerals">{money(s.profit)}</bdi></span>
          <span>المسحوب <bdi className="numerals">{money(s.withdrawn)}</bdi></span>
        </div>}
        {s.balance <= 0 && <p className="text-xs text-ledger-muted">يتطلب السحب رصيداً موجباً في الخزينة.</p>}
      </>}
    </section>
  </div>
}

export function SettlementDialog({client, onClose, onConfirm}) {
  const plan = settlement(client)
  const money = n => formatCurrency(n/100, client.currency)
  const [date,setDate] = useState(getMaxAllowedDate)
  const [confirmed,setConfirmed] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    if (!confirmed || busy) return
    setBusy(true)
    try { await onConfirm({date, confirmed, key:plan.key}) }
    catch (e) { setError(e.message); setBusy(false); setConfirmed(false) }
  }
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center">
    <form role="dialog" aria-modal="true" aria-label="إغلاق وتسوية" onSubmit={submit}
      className="grid max-h-[95dvh] w-full max-w-md gap-4 overflow-auto rounded-t-3xl bg-ledger-surface p-5 text-ledger-text sm:rounded-3xl">
      <h2 className="font-bold">إغلاق وتسوية · {client.name}</h2>
      <Figures rows={[
        ['رصيد الخزينة',money(plan.balance)],['نسبة الأرباح',client.commissionPercent+'%'],
        ['إجمالي الأرباح',money(plan.profit)],['صافي المسحوب',money(plan.withdrawn)],['الأرباح المتبقية',money(plan.remaining)],
      ]} />
      <div className="rounded-xl bg-ledger-accent/10 p-3 text-center font-bold">
        {plan.net > 0 ? 'المبلغ المستحق للعميل' : plan.net < 0 ? 'المبلغ المستحق للمكتب' : 'لا فرق بين الطرفين'}
        <bdi className="numerals block text-xl">{money(Math.abs(plan.net))}</bdi>
      </div>
      {plan.lines.length ? <div className="grid gap-2 text-sm">
        <h3 className="font-semibold">قيود التسوية التلقائية</h3>
        <Figures rows={plan.lines.map(line=>[movementNames[line.type],(incoming(line)?'+':'−')+money(line.value)])} />
      </div> : <p className="text-sm">سيُغلق الملف دون إضافة قيود.</p>}
      <label>تاريخ التسوية
        <input required type="date" dir="ltr" value={date} min={plan.minDate} max={getMaxAllowedDate()}
          onChange={e=>{setDate(e.target.value); setConfirmed(false)}}
          className="mt-1 w-full rounded-xl border border-ledger-border bg-ledger-surface-raised p-2" />
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} />
        أؤكد أن التسوية المالية مع العميل تمت خارج النظام.
      </label>
      <p className="text-xs text-ledger-muted">سيُصفّر رصيد الخزينة والأرباح المتبقية. تبقى قيود التسوية محفوظة عند إعادة الفتح ولا يمكن تعديلها أو حذفها.</p>
      {error && <p role="alert" className="text-ledger-payment">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy || !confirmed} className="flex-1 rounded-xl bg-ledger-accent p-3 font-semibold text-ledger-bg disabled:opacity-40">تأكيد الإغلاق والتسوية</button>
        <button type="button" disabled={busy} onClick={onClose} className="rounded-xl border border-ledger-border px-4">إلغاء</button>
      </div>
    </form>
  </div>
}
