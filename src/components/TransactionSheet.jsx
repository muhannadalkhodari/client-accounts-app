import { convert, validDate } from '../utils/calculations.js'
import { formatCurrency } from '../utils/format.js'
import { useState } from 'react'
import SegmentedTabs from './SegmentedTabs.jsx'

const TYPE_OPTIONS = [
  { value: 'receipt', label: 'قبض' },
  { value: 'payment', label: 'دفع' },
]

export default function TransactionSheet({
  initial, defaultRate, legacyCurrency,
  minDate,
  maxDate,
  onSave,
  onDelete,
  onClose,
}) {
  const isEdit = Boolean(initial)
  const [type, setType] = useState(initial?.type ?? 'receipt')
  const [currency, setCurrency] = useState(initial?.currency ?? legacyCurrency)
  const [amount, setAmount] = useState(initial?.minor ? initial.minor[currency] / 100 : initial?.amount ?? '')
  const [rate, setRate] = useState(initial ? initial.rate ?? '' : defaultRate)
  const other = currency === 'USD' ? 'SYP' : 'USD'
  let preview, problem
  try { preview = convert(amount, currency, rate) } catch (e) { problem = e.message }
  const [date, setDate] = useState(initial?.date ?? maxDate)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSave() {
    setError('')
    if (!preview) return setError(problem)
    if (!validDate(date, [])) return setError('اختر تاريخاً صحيحاً لا يتجاوز اليوم')
    if (minDate && date < minDate) {
      setError(`لا يمكن أن يكون التاريخ أقدم من ${minDate}`)
      return
    }
    if (date > maxDate) {
      setError('لا يمكن أن يكون التاريخ في المستقبل')
      return
    }
    setBusy(true)
    try {
      await onSave({ type, amount, rate, currency, date, description: description.trim() })
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    try {
      await onDelete()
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
          {isEdit ? 'تعديل معاملة' : 'إضافة معاملة'}
        </h2>

        <div className="flex flex-col gap-4">
          <SegmentedTabs options={TYPE_OPTIONS} value={type} onChange={setType} />

          <SegmentedTabs options={[{value:'USD',label:'دولار'},{value:'SYP',label:'ليرة سورية'}]}
            value={currency} onChange={v => { if (v !== currency) { setCurrency(v); setAmount('') } }} />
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

          <label className="text-sm">سعر الدولار بالليرة السورية
            <input dir="ltr" inputMode="decimal" type="number" step="0.000001" min="0"
              value={rate} onChange={e => setRate(e.target.value)}
              className="numerals mt-1 w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5" />
          </label>
          {!initial && defaultRate && <small>اقتُرح آخر سعر مسجّل. تحقق منه قبل الحفظ.</small>}
          {initial && !initial.rate && <small>أدخل سعر يوم العملية التاريخي لإكمال بياناتها.</small>}
          <strong className="text-ledger-accent">المقابل {preview ? formatCurrency(preview[other] / 100, other) : '—'}</strong>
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
            <label className="mb-1.5 block text-sm text-ledger-muted">وصف (اختياري)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-ledger-border bg-ledger-surface-raised px-4 py-2.5 text-sm text-ledger-text focus:outline-none focus:ring-1 focus:ring-ledger-accent"
            />
          </div>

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
              className="rounded-xl border border-ledger-payment/40 py-3 text-sm font-medium text-ledger-payment disabled:opacity-60"
            >
              نقل المعاملة إلى السلة
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
