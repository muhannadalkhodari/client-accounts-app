import { amounts } from '../utils/calculations.js'
import { formatCurrency } from '../utils/format.js'

export default function TransactionRow({ transaction, legacyCurrency, onClick }) {
  const isReceipt = transaction.type === 'receipt'
  return (
    <button
      type="button"
      disabled={!onClick} onClick={onClick}
      className="flex w-full min-w-0 max-w-full items-center gap-3 rounded-xl border border-ledger-border bg-ledger-surface px-4 py-3 text-right"
    >
      <div className="min-w-0 flex-1 wrap-anywhere">
        <p className="numerals text-xs text-ledger-muted"><bdi>{transaction.date}</bdi> · {isReceipt ? 'قبض' : 'دفع'}</p>
        {transaction.rate && <span className="text-xs text-ledger-muted">سعر الصرف · {transaction.rate}</span>}
        {transaction.description && (
          <p className="mt-0.5 whitespace-pre-wrap text-sm text-ledger-text">{transaction.description}</p>
        )}
      </div>
      <p
        className={`numerals max-w-[50%] shrink-0 wrap-anywhere text-left text-sm font-semibold ${
          isReceipt ? 'text-ledger-receipt' : 'text-ledger-payment'
        }`}
      >
        {Object.entries(amounts(transaction, legacyCurrency)).map(([c, n]) =>
          <span key={c} className="block" dir="ltr">{formatCurrency(n / 100, c)}</span>)}
      </p>
    </button>
  )
}
