import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import TransactionRow from '../components/TransactionRow.jsx'
import { DeleteLabel, TrashButton } from '../components/TrashControls.jsx'
import TransactionSheet from '../components/TransactionSheet.jsx'
import ConfirmTypeNameModal from '../components/ConfirmTypeNameModal.jsx'
import {
  watchClient, mutate,
  deleteClient,
  closeClientFile,
  reopenClientFile,
} from '../services/clientService.js'
import {
  addTransaction,
  updateTransaction,
  deleteTransaction,
} from '../services/transactionService.js'
import {
  active, summary, profitRow, validPercent, settlement,
  getMinAllowedDate,
  getMaxAllowedDate,
} from '../utils/calculations.js'
import { change } from '../services/ledger.js'
import { formatCurrency } from '../utils/format.js'
import { OfficeProfit, SettlementDialog } from '../components/OfficeProfit.jsx'
import { generateClientPdf } from '../utils/pdf.js'
import { shareClientPdf } from '../utils/share.js'

export default function ClientDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()

  const [client, setClient] = useState(null)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [sheetMode, setSheetMode] = useState(null) // null | 'add' | transaction object being edited
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [statusBusy, setStatusBusy] = useState(false)

  const [closing,setClosing] = useState(false)
  const [profitsOnly,setProfitsOnly] = useState(false)
  const [params, setParams] = useSearchParams()
  const trash = params.has('trash')
  const [file, setFile] = useState(null)
  useEffect(() => watchClient(id, value => {
    setClient(value)
    setFile(null)
    if (value.status !== 'current') setSheetMode(null)
  }, e => setError(e.message)), [id])
  useEffect(() => {
    setSheetMode(null)
    setShowDeleteModal(false)
    setClosing(false)
    setProfitsOnly(false)
    setError('')
  }, [id])
  const transactions = useMemo(() => active(client || {}), [client])
  const sortedTransactions = transactions.filter(t => !profitsOnly || profitRow(t)).reverse().sort((a,b) => b.date.localeCompare(a.date))
  const maxDate = getMaxAllowedDate()

  function openAddSheet() {
    setActionError('')
    setSheetMode('add')
  }
  function openEditSheet(transaction) {
    setActionError('')
    setSheetMode(transaction)
  }
  function closeSheet() {
    setSheetMode(null)
  }

  function confirmReduction(action, fields) {
    if (editing?.type !== 'payment') return true
    const next = change(client, action, { ...fields, id:editing.id })
    const remaining = summary(next)[client.currency].remaining
    return remaining >= Math.min(0, totals.remaining) ||
      window.confirm('ستتجاوز المسحوبات أرباح المكتب بمقدار ' + formatCurrency(-remaining/100, client.currency) + '. هل تريد المتابعة؟')
  }

  async function handleSaveTransaction(data) {
    if (!confirmReduction('edit',data)) return false
    if (typeof sheetMode === 'string') {
      await addTransaction(id, data)
    } else {
      await updateTransaction(id, sheetMode.id, data)
    }

    setSheetMode(null)
  }

  async function handleDeleteTransaction() {
    if (!confirmReduction('remove',{})) return false
    await deleteTransaction(id, sheetMode.id)

    setSheetMode(null)
  }

  async function handleToggleStatus() {
    setActionError('')
    setStatusBusy(true)
    try {
      await reopenClientFile(id)
  
    } catch (err) {
      setActionError(err.message)
    } finally {
      setStatusBusy(false)
    }
  }

  async function handleShare() {
    setActionError('')
    setSharing(true)
    try {
      if (!file) {
        setFile(await generateClientPdf(transactions, client.currency))
        return
      }
      const result = await shareClientPdf({ blob: file, fileName: client.name + '.pdf' })
      if (result === 'downloaded') setActionError('تم تنزيل الكشف. افتح محادثة العميل وأرفقه من التنزيلات.')
    } catch (err) {
      setActionError(err.message)
    } finally {
      setSharing(false)
    }
  }

  async function handleDeleteClient() {
    await deleteClient(id)
    navigate('/home', { replace: true })
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ledger-bg px-6 text-center text-ledger-payment">
        {error}
      </div>
    )
  }
  if (!client || client.id !== id) {
    return <div className="min-h-screen bg-ledger-bg" />
  }

  const editMinDate = getMinAllowedDate(transactions, sheetMode)
  const open = client.status === 'current'
  const totals = summary(client)[client.currency]
  const valid = validPercent(client.commissionPercent)
  const editing = typeof sheetMode === 'object' ? sheetMode : null
  const withdrawal = sheetMode === 'withdrawal' || editing?.type === 'withdrawal'
  async function restore(t) {
    const advance = t.type === 'withdrawal' && t.minor[client.currency] > totals.remaining
    if (advance && !window.confirm('ستتجاوز الدفعة الأرباح المتبقية. هل تؤكد استعادتها كسحب مقدّم؟')) return
    try { await mutate(id, 'undo', {id:t.id,advanceConfirmed:advance}) }
    catch(e) { setActionError(e.message) }
  }
  const phone = ((client.countryCode ?? '') + (client.phone ?? '').replace(/^0+/, '')).replace(/\D/g,'')
  return (
    <div className="min-h-screen bg-ledger-bg px-4 py-8 pb-28">
      <div className="mb-5 flex items-center gap-3">
        <button type="button" onClick={() => navigate('/home')} aria-label="رجوع" className="text-ledger-muted">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M10 6l6 6-6 6" />
          </svg>
        </button>
        <h1 className="flex-1 truncate text-lg font-semibold text-ledger-text">{client.name}</h1>
        <button
          type="button"
          hidden={!open} disabled={!open} onClick={() => navigate(`/clients/${id}/edit`)}
          aria-label="تعديل بيانات العميل"
          className="text-ledger-muted"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M12 20h9" />
            <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
          </svg>
        </button>
      </div>

      {client.status === 'former' && (
        <div className="mb-4 rounded-xl border border-ledger-border bg-ledger-surface px-4 py-2 text-center text-xs text-ledger-muted">
          هذا الملف مغلق للقراءة فقط
        </div>
      )}

      <OfficeProfit client={client} totals={totals}
        onEdit={() => navigate('/clients/'+id+'/edit')}
        onWithdraw={() => setSheetMode('withdrawal')} />
      {closing && open && <SettlementDialog key={settlement(client).key} client={client}
        onClose={() => setClosing(false)}
        onConfirm={async data => { await closeClientFile(id,data); setClosing(false); setProfitsOnly(false) }} />}
      {client.notes && (
        <div className="mt-3 rounded-2xl border border-ledger-border bg-ledger-surface px-5 py-3">
          <p className="text-xs text-ledger-muted">ملاحظات</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ledger-text">{client.notes}</p>
        </div>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={open ? () => setClosing(true) : handleToggleStatus}
          disabled={statusBusy || (open && !valid)}
          className="flex-1 rounded-xl border border-ledger-border py-2.5 text-xs text-ledger-muted disabled:opacity-50"
        >
          {client.status === 'current' ? 'إغلاق وتسوية' : 'إعادة فتح الملف'}
        </button>
        <button
          type="button"
          onClick={handleShare}
          disabled={sharing}
          className="flex-1 rounded-xl bg-ledger-accent py-2.5 text-xs font-medium text-ledger-bg disabled:opacity-60"
        >
          {sharing ? 'جارٍ التجهيز…' : file ? 'مشاركة أو تنزيل PDF' : 'تجهيز كشف PDF'}
        </button>
      </div>

      {actionError && <p className="mt-3 text-sm text-ledger-payment">{actionError}</p>}

      {file && phone && <a className="block py-3 text-ledger-accent" target="_blank" rel="noreferrer" href={'https://wa.me/'+phone}>فتح محادثة العميل في واتساب</a>}
      <div className="mt-6 flex items-center justify-between text-sm">
        {trash ? <h2>سلة المحذوفات</h2> : <div className="flex gap-3">
          <button aria-pressed={!profitsOnly} className={!profitsOnly ? 'font-bold underline underline-offset-8' : ''} onClick={() => setProfitsOnly(false)}>كل المعاملات</button>
          <button aria-pressed={profitsOnly} className={'text-ledger-accent ' + (profitsOnly ? 'font-bold underline underline-offset-8' : '')} onClick={() => setProfitsOnly(true)}>سحوبات الأرباح</button>
        </div>}
        {trash ? (
          <button type="button" className="py-2 text-ledger-accent" onClick={() => setParams({})}>عرض السجل</button>
        ) : (
          <TrashButton active={false} onClick={() => setParams({trash:'1'})} />
        )}
      </div>
      <div className="mt-3 grid gap-2">
        {trash ? <>
          {!client.transactions.some(t => t.deletedAt) && <p>سلة المحذوفات فارغة</p>}
          {client.transactions.filter(t => t.deletedAt).map(t => <div key={t.id}>
            <TransactionRow transaction={t} legacyCurrency={client.currency} />
            {open && valid && <button className="p-2 text-ledger-accent" onClick={() => restore(t)}>استعادة المعاملة</button>}
          </div>)}
        </> : <>
          {!sortedTransactions.length && <p>لا توجد معاملات بعد</p>}
          {sortedTransactions.map(t => <TransactionRow key={t.id} transaction={t} legacyCurrency={client.currency}
            onClick={open && valid && !t.settlementId ? () => openEditSheet(t) : undefined} />)}
        </>}
      </div>
      {open && valid && !profitsOnly && !trash && (
        <button
          type="button"
          onClick={openAddSheet}
          aria-label="إضافة معاملة"
          className="fixed bottom-6 left-6 flex h-14 w-14 items-center justify-center rounded-full bg-ledger-accent text-2xl font-light text-ledger-bg shadow-lg"
        >
          +
        </button>
      )}

      <button
        type="button"
        hidden={!open || trash} disabled={!open || trash} onClick={() => setShowDeleteModal(true)}
        aria-label="حذف العميل"
        className="mt-10 w-full rounded-xl border border-ledger-payment/30 py-2.5 text-xs text-ledger-payment"
      >
        <DeleteLabel />
      </button>

      {sheetMode && (
        <TransactionSheet currency={client.currency}
          initial={editing} withdrawal={withdrawal} totals={totals}
          minDate={editMinDate}
          maxDate={maxDate}
          onSave={handleSaveTransaction}
          onDelete={editing ? handleDeleteTransaction : undefined}
          onClose={closeSheet}
        />
      )}

      {showDeleteModal && (
        <ConfirmTypeNameModal
          expectedName={client.name}
          title="حذف العميل"
          warning="سيُستبعد رصيد العميل من الخزينة حتى استعادة الملف من سلة المحذوفات."
          onConfirm={handleDeleteClient}
          onClose={() => setShowDeleteModal(false)}
        />
      )}
    </div>
  )
}
