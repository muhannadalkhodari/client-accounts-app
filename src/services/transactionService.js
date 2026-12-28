import { mutate } from './clientService.js'

export const addTransaction = (id, fields) => mutate(id, 'add', { ...fields, id: crypto.randomUUID() })
export const updateTransaction = (id, key, fields) => mutate(id, 'edit', { ...fields, id: key })
export const deleteTransaction = (id, key) => mutate(id, 'remove', { id: key })
