import { amounts } from '../utils/calculations.js'
import { formatCurrency } from '../utils/format.js'

export default function TransactionRow({ transaction, legacyCurrency, onClick }) {
  const isReceipt = transaction.type === 'receipt'
  return (
    <button
      type="button"
      disabled={!onClick} onClick={onClick}
      className="flex w-full items-center justify-between rounded-xl border border-ledger-border bg-ledger-surface px-4 py-3 text-right"
    >
      <div className="min-w-0">
        <p className="numerals text-xs text-ledger-muted"><bdi>{transaction.date}</bdi> · {isReceipt ? 'قبض' : 'دفع'}</p>
        <span className="text-xs">{transaction.rate ? 'سعر الدولار ' + transaction.rate : 'السعر غير مسجّل'}</span>
        {transaction.description && (
          <p className="mt-0.5 truncate text-sm text-ledger-text">{transaction.description}</p>
        )}
      </div>
      <p
        className={`numerals shrink-0 text-sm font-semibold ${
          isReceipt ? 'text-ledger-receipt' : 'text-ledger-payment'
        }`}
      >
        {Object.entries(amounts(transaction, legacyCurrency)).map(([c, n]) =>
          <span key={c} className="block" dir="ltr">{formatCurrency(n / 100, c)}</span>)}
      </p>
    </button>
  )
}
