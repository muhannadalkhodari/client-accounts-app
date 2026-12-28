import { formatCurrency } from '../utils/format.js'
import { validDate, minorUnits } from '../utils/calculations.js'
import { useState } from 'react'
import SegmentedTabs from './SegmentedTabs.jsx'
import { DeleteLabel } from './TrashControls.jsx'

const TYPE_OPTIONS = [
  { value: 'payment', label: 'دفع' },
  { value: 'receipt', label: 'قبض' },
]

export default function TransactionSheet({
  initial, currency, withdrawal = false, totals,
  minDate,
  maxDate,
  onSave,
  onDelete,
  onClose,
}) {
  const isEdit = Boolean(initial)
  const [type, setType] = useState(initial?.type ?? (withdrawal ? 'withdrawal' : 'payment'))
  const [amount, setAmount] = useState(initial?.minor ? initial.minor[currency] / 100 : initial?.amount ?? '')
  const [rate, setRate] = useState(initial?.rate ?? '')
  const [date, setDate] = useState(initial?.date ?? maxDate)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const money = n => formatCurrency(n/100,currency)
  const previous = withdrawal ? initial?.minor?.[currency] ?? 0 : 0
  let units = 0
  try { units = minorUnits(amount) } catch { /* checked on submit */ }
  const available = withdrawal ? Math.max(0, totals.balance + previous) : 0
  const after = withdrawal ? totals.remaining + previous - units : 0
  const advance = withdrawal && after < 0 && units > previous

  async function handleSave() {
    setError('')
    if (!validDate(date, [])) return setError('اختر تاريخاً صحيحاً لا يتجاوز اليوم')
    if (minDate && date < minDate) {
      setError(`لا يمكن أن يكون التاريخ أقدم من ${minDate}`)
      return
    }
    if (date > maxDate) {
      setError('لا يمكن أن يكون التاريخ في المستقبل')
      return
    }
    if (!units) return setError('أدخل مبلغاً موجباً بمنزلتين عشريتين على الأكثر')
    if (withdrawal && units > previous && units > available) return setError('المبلغ أكبر من رصيد الخزينة المتاح')
    if (advance && !window.confirm('ستصبح الأرباح المسحوبة مقدماً ' + money(-after) + '. هل تؤكد السحب؟')) return
    setBusy(true)
    try {
      const saved = await onSave({ type, advanceConfirmed:advance, amount, rate, currency, date, description: description.trim() })
      if (saved === false) setBusy(false)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    try {
      if (await onDelete() === false) setBusy(false)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50" onClick={busy ? undefined : onClose}>
      <div
        className="max-h-[95dvh] overflow-y-auto w-full max-w-md rounded-t-3xl border-t border-ledger-border bg-ledger-surface px-5 pb-8 pt-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-ledger-border" />
        <h2 className="mb-4 text-base font-semibold text-ledger-text">
          {withdrawal ? (isEdit ? 'تعديل دفعة أرباح' : 'سحب دفعة أرباح') : (isEdit ? 'تعديل معاملة' : 'إضافة معاملة')}
        </h2>

        <div className="flex flex-col gap-4">
          {withdrawal ? <div className="grid gap-2 rounded-xl bg-ledger-accent/10 p-3 text-sm">
            <p>إجمالي الأرباح · <bdi>{money(totals.profit)}</bdi></p>
            <p>صافي المسحوب · <bdi>{money(totals.withdrawn)}</bdi></p>
            <p>المتبقي حالياً · <bdi>{money(totals.remaining)}</bdi></p>
            <p>المتاح من الخزينة · <bdi>{money(available)}</bdi></p>
            <strong className={after < 0 ? 'text-ledger-payment' : 'text-ledger-accent'}>
              المتبقي بعد الحفظ · <bdi>{money(after)}</bdi>
            </strong>
            {advance && <span>يتضمن السحب دفعة مقدّمة من الأرباح.</span>}
          </div> : <SegmentedTabs options={TYPE_OPTIONS} value={type} onChange={setType} />}

          <div>
            <label className="mb-1.5 block text-sm text-ledger-muted">المبلغ ({currency})</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="numerals w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5 text-sm text-ledger-text focus:outline-none focus:ring-1 focus:ring-ledger-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-ledger-muted">التاريخ</label>
            <input
              type="date" lang="en"
              dir="ltr"
              value={date}
              min={minDate || undefined}
              max={maxDate}
              onChange={(e) => setDate(e.target.value)}
              className="numerals w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5 text-sm text-ledger-text focus:outline-none focus:ring-1 focus:ring-ledger-accent"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm text-ledger-muted">{withdrawal ? 'ملاحظة داخلية (اختياري)' : 'وصف (اختياري)'}</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5 text-sm text-ledger-text focus:outline-none focus:ring-1 focus:ring-ledger-accent"
            />
          </div>

          <label className="text-sm">سعر صرف الدولار بالليرة السورية (اختياري)
            <input dir="ltr" inputMode="decimal" type="number" step="any" min="0"
              value={rate} onChange={e => setRate(e.target.value)}
              className="numerals mt-1 w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5" />
          </label>
          <small className="text-ledger-muted">ملاحظة داخلية فقط، لا تؤثر على الرصيد ولا تظهر في كشف الحساب.</small>

          {error && <p className="text-sm text-ledger-payment">{error}</p>}

          <button
            type="button"
            disabled={busy}
            onClick={handleSave}
            className="rounded-xl bg-ledger-accent py-3 text-sm font-medium text-ledger-bg disabled:opacity-60"
          >
            {busy ? 'جارٍ الحفظ…' : 'حفظ'}
          </button>

          {isEdit && (
            <button
              type="button"
              disabled={busy}
              onClick={handleDelete}
              aria-label="حذف المعاملة"
              className="rounded-xl border border-ledger-payment/40 py-3 text-sm font-medium text-ledger-payment disabled:opacity-60"
            >
              <DeleteLabel />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
