import { useState, useEffect } from 'react'
import { getClient } from '../services/clientService.js'
import { summary, validPercent, balances } from '../utils/calculations.js'
import { formatCurrency, formatRelativeTime } from '../utils/format.js'

export default function ClientListItem({ client, onClick }) {
  const closed = client.status === 'former'
  const [legacy,setLegacy] = useState()
  useEffect(() => {
    if (!closed || client.finalProfit !== undefined) return
    let current = true
    getClient(client.id).then(c => {
      if (current) setLegacy(validPercent(c.commissionPercent) ? summary(c)[c.currency].profit : null)
    }).catch(() => { if (current) setLegacy(null) })
    return () => { current = false }
  },[closed,client.id,client.finalProfit])
  const finalProfit = client.finalProfit === undefined ? legacy : client.finalProfit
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
        {closed ? <div className="text-ledger-accent">
          <p className="text-xs">الأرباح النهائية</p>
          <bdi>{finalProfit == null ? '—' : formatCurrency(finalProfit/100, client.currency)}</bdi>
        </div> : Object.entries(balances(client)).map(([c,n]) => <p key={c} dir="ltr"
          className={n < 0 ? 'text-ledger-payment' : 'text-ledger-receipt'}>{formatCurrency(n/100,c)}</p>)}
      </div>
    </button>
  )
}
