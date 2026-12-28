import test from 'node:test'
import assert from 'node:assert/strict'
import { change, indexEntry } from '../src/services/ledger.js'
import { summary, computeTreasuryTotals, convert } from '../src/utils/calculations.js'

const empty = { status:'current', transactions:[], name:'A', phone:'123', currency:'USD', commissionPercent:10, lastUpdate:1 }
const row = { id:'a', amount:'0.10', currency:'USD', rate:'10000', type:'receipt', date:'2026-01-01', description:'' }
const a = change(empty,'add',row,10)
const b = change(a,'add',{...row,id:'b',amount:'0.20',date:'2026-01-02'})
const paid = change(b,'add',{...row,id:'c',amount:'0.30',type:'payment'})
test('exact closure and commission', () => {
  assert.equal(change(paid,'close').status,'former')
  assert.equal(summary(paid).USD.profit,3)
  assert.equal(summary(paid).SYP.profit,30000)
})
test('rate locked per operation, reverse conversion and rounding', () => {
  assert.deepEqual(convert('500','SYP','10000'), {USD:5,SYP:50000})
  assert.deepEqual(convert('1','USD','1.005'), {USD:100,SYP:101})
  const c = change(a,'add',{...row,id:'b',rate:'11000',type:'payment'})
  assert.deepEqual(indexEntry(c).balances,{USD:0,SYP:-10000})
  assert.throws(() => change(c,'close'))
  for (const rate of ['',0,-1,'abc']) assert.throws(() => convert('1','USD',rate))
})
test('editing oldest date and validation', () => {
  assert.equal(change(b,'edit',{...row,description:'ok'}).transactions[0].description,'ok')
  for (const date of ['','2026-02-30','2025-01-01','2999-01-01'])
    assert.throws(() => change(b,'add',{...row,id:'d',date}))
})
test('closed client cannot mutate', () => {
  const c = change(paid,'close')
  for (const action of ['edit','remove','profile','add','trash','undo'])
    assert.throws(() => change(c,action,row))
  assert.equal(change(c,'reopen').status,'current')
})
test('trash and restore reconcile both balances', () => {
  const removed = change(a,'remove',row)
  assert.equal(indexEntry(removed).trashCount,1)
  assert.deepEqual(indexEntry(change(removed,'undo',row)),indexEntry(a))
  const deleted = change(a,'trash')
  assert.deepEqual(computeTreasuryTotals({a:indexEntry(deleted)}),{USD:0,SYP:0})
  assert.deepEqual(computeTreasuryTotals({a:indexEntry(change(deleted,'restore'))}),{USD:0.1,SYP:1000})
})
test('legacy currency remains intact without invented rate', () => {
  const c = {...empty,transactions:[{...row,amount:0.1}]}
  assert.equal(summary(c).USD.balance,10)
  assert.equal(summary(c).SYP.missing,1)
})
test('profile update preserves amounts, currency and timestamp', () => {
  const changed = change(a,'profile',{...empty,name:'new',phone:'789',currency:'SYP'})
  assert.deepEqual(indexEntry(changed),{...indexEntry(a),name:'new',phone:'789'})
})
