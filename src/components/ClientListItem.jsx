import { balances } from '../utils/calculations.js'
import { formatCurrency, formatRelativeTime } from '../utils/format.js'

export default function ClientListItem({ client, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center justify-between rounded-2xl border border-ledger-border bg-ledger-surface px-4 py-3 text-right transition-colors active:bg-ledger-surface-raised"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium text-ledger-text">{client.name}</p>
          {client.status === 'former' && (
            <span className="shrink-0 rounded-md border border-ledger-border px-1.5 py-0.5 text-[11px] text-ledger-muted">
              ملف مغلق
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-ledger-muted">{formatRelativeTime(client.lastUpdate)}</p>
      </div>
      <div className="numerals text-sm font-semibold">
        {Object.entries(balances(client)).map(([c,n]) => <p key={c} dir="ltr"
          className={n < 0 ? 'text-ledger-payment' : 'text-ledger-receipt'}>{formatCurrency(n/100,c)}</p>)}
      </div>
    </button>
  )
}
