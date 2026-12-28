function TrashIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M5 6l1 14a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1l1-14M10 10v7m4-7v7" />
    </svg>
  )
}

export function DeleteLabel() {
  return <span className="inline-flex items-center gap-1.5 align-middle"><TrashIcon />حذف</span>
}

export function TrashButton({ active, onClick }) {
  return (
    <button
      type="button"
      aria-label="سلة المحذوفات"
      aria-pressed={active}
      title={active ? 'إغلاق سلة المحذوفات' : 'سلة المحذوفات'}
      onClick={onClick}
      className={`flex h-9 w-9 items-center justify-center rounded-full border ${active
        ? 'border-ledger-accent bg-ledger-accent text-ledger-bg'
        : 'border-ledger-border bg-ledger-surface text-ledger-muted hover:text-ledger-text'}`}
    >
      <TrashIcon />
    </button>
  )
}
