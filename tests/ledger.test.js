import test from 'node:test'
import assert from 'node:assert/strict'
import { change, indexEntry } from '../src/services/ledger.js'
import { summary, computeTreasuryTotals } from '../src/utils/calculations.js'

const empty = { status:'current', transactions:[], name:'A', phone:'123', currency:'USD', commissionPercent:10, lastUpdate:1 }
const row = { id:'a', amount:'0.10', currency:'USD', rate:'10000', type:'receipt', date:'2026-01-01', description:'' }
const a = change(empty,'add',row,10)
const b = change(a,'add',{...row,id:'b',amount:'0.20',date:'2026-01-02'})
const paid = change(b,'add',{...row,id:'c',amount:'0.30',type:'payment'})
test('exact closure and commission', () => {
  assert.equal(change(paid,'close').status,'former')
  assert.equal(summary(paid).USD.profit,3)
})
test('rate is optional and invisible to the ledger', () => {
  const clean = change(empty,'add',{...row,rate:undefined})
  assert.equal('rate' in clean.transactions[0],false)
  const noted = change(clean,'edit',{...row,rate:'15300.50'})
  assert.equal(noted.transactions[0].rate,'15300.50')
  assert.deepEqual(summary(clean),summary(noted))
  assert.equal('rate' in change(noted,'edit',{...row,rate:''}).transactions[0],false)
  const c = change(a,'add',{...row,id:'b',rate:'11000',type:'payment'})
  assert.equal(change(c,'close').status,'former')
})
test('existing dual rows and index use the booked client currency only', () => {
  const client={...empty,currency:'SYP',transactions:[{...row,minor:{USD:10,SYP:100000}}]}
  assert.deepEqual(indexEntry(client).balances,{SYP:100000})
  assert.deepEqual(computeTreasuryTotals({a:{currency:'SYP',balances:{USD:10,SYP:100000}},b:{currency:'USD',balance:2}}),{USD:2,SYP:1000})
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
test('trash and restore reconcile the balance', () => {
  const removed = change(a,'remove',row)
  assert.equal(indexEntry(removed).trashCount,1)
  assert.deepEqual(indexEntry(change(removed,'undo',row)),indexEntry(a))
  const deleted = change(a,'trash')
  assert.deepEqual(computeTreasuryTotals({a:indexEntry(deleted)}),{USD:0,SYP:0})
  assert.deepEqual(computeTreasuryTotals({a:indexEntry(change(deleted,'restore'))}),{USD:0.1,SYP:0})
})
test('legacy currency remains intact without invented rate', () => {
  const c = {...empty,transactions:[{...row,amount:0.1}]}
  assert.equal(summary(c).USD.balance,10)
  assert.equal(summary(c).SYP,undefined)
})
test('profile update preserves amounts, currency and timestamp', () => {
  const changed = change(a,'profile',{...empty,name:'new',phone:'789',currency:'SYP'})
  assert.deepEqual(indexEntry(changed),{...indexEntry(a),name:'new',phone:'789'})
})
