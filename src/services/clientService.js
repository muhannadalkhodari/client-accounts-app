import { doc, getDoc, onSnapshot, runTransaction, FieldPath } from 'firebase/firestore'
import { db } from '../lib/firebase.js'
import { indexEntry, change } from './ledger.js'

const index = doc(db, 'settings', 'clientsIndex')
const rates = doc(db, 'settings', 'exchange')
const ref = id => doc(db, 'clients', id)

export const watchIndex = (next, error) =>
  onSnapshot(index, snap => next(snap.data()?.clients ?? {}), error)
export const watchRate = (next, error) =>
  onSnapshot(rates, snap => next(snap.data()?.rate ?? ''), error)

function read(snap) {
  if (!snap.exists() || snap.data().deletedAt) throw Error('هذا الملف غير متاح')
  return { ...snap.data(), id: snap.id }
}

export const getClient = async id => read(await getDoc(ref(id)))
export const watchClient = (id, next, error) => onSnapshot(ref(id), snap => {
  try { next(read(snap)) } catch (e) { error(e) }
}, error)

export function save(tx, id, client) {
  tx.set(ref(id), client)
  tx.set(index, { clients: { [id]: indexEntry(client) } },
    { mergeFields: [new FieldPath('clients', id)] })
}

function requireNetwork() {
  if (globalThis.navigator?.onLine === false) throw Error('يلزم الاتصال بالإنترنت لحفظ التغييرات')
}

export async function createClient(data) {
  requireNetwork()
  const id = crypto.randomUUID()
  const now = Date.now()
  return runTransaction(db, async tx => {
    const client = change({ currency: 'USD', createdAt: now, lastUpdate: now,
      status: 'current', transactions: [] }, 'profile', data)
    save(tx, id, client)
    return { id }
  })
}

export async function mutate(id, action, data) {
  requireNetwork()
  return runTransaction(db, async tx => {
    const snap = await tx.get(ref(id))
    if (!snap.exists()) throw Error('الملف غير موجود')
    save(tx, id, change(snap.data(), action, data))
    if (action === 'add' || action === 'edit')
      tx.set(rates, { rate: String(data.rate) })
  })
}

export const updateClient = (id, data) => mutate(id, 'profile', data)
export const closeClientFile = id => mutate(id, 'close')
export const reopenClientFile = id => mutate(id, 'reopen')
export const deleteClient = id => mutate(id, 'trash')
