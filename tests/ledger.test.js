import test from 'node:test'
import assert from 'node:assert/strict'
import { change, indexEntry } from '../src/services/ledger.js'
import { summary, computeTreasuryTotals, settlement, statementRows } from '../src/utils/calculations.js'

const consent = c => ({date:'2026-02-01',confirmed:true,key:settlement(c).key})
const close = c => change(c,'close',consent(c))
const empty = { status:'current', transactions:[], name:'A', phone:'123', currency:'USD', commissionPercent:10, lastUpdate:1 }
const row = { id:'a', amount:'0.10', currency:'USD', rate:'10000', type:'receipt', date:'2026-01-01', description:'' }
const a = change(empty,'add',row,10)
const b = change(a,'add',{...row,id:'b',amount:'0.20',date:'2026-01-02'})
const paid = change(b,'add',{...row,id:'c',amount:'0.30',type:'payment'})
test('exact closure and commission', () => {
  assert.equal(close(paid).status,'former')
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
  assert.equal(close(c).status,'former')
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
  const c = close(paid)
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

const post = (c,type,amount,extra={}) => change(c,'add',{...row,id:String(c.transactions.length),type,amount,...extra})
const funded = post(empty,'receipt',50000)
const paidOut = post(funded,'payment',40000)
const partial = post(paidOut,'withdrawal',1000,{description:'private'})
test('profit draws are not billed again; client statement contains no internal notes',()=>{
  const s = summary(partial).USD
  assert.deepEqual(s,{receipt:5000000,payment:4100000,eligible:4000000,balance:900000,profit:400000,withdrawn:100000,remaining:300000})
  const statement = statementRows(close(partial).transactions)
  assert.equal(statement[2].description,'دفعة أرباح')
  assert.equal(statement[2].type,'payment')
  assert.equal(JSON.stringify(statement).includes('private'),false)
  assert.ok(statement.every(t=>!('rate' in t)))
  assert.equal(summary({...empty,transactions:statement}).USD.balance,0)
})
test('advance requires explicit consent and cannot exceed available cash',()=>{
  assert.throws(()=>post(funded,'withdrawal',100))
  const advanced = post(funded,'withdrawal',50000,{advanceConfirmed:true})
  assert.equal(summary(advanced).USD.remaining,-5000000)
  assert.throws(()=>post(advanced,'withdrawal',1,{advanceConfirmed:true}))
  assert.equal(summary(post(advanced,'payment',1000)).USD.balance,-100000)
})
test('withdrawal edit, delete, restore, commission recalculation',()=>{
  const edited=change(partial,'edit',{...row,id:'2',type:'withdrawal',amount:2500})
  assert.equal(summary(edited).USD.remaining,150000)
  assert.throws(()=>change(edited,'edit',{...row,id:'2',type:'withdrawal',amount:10001,advanceConfirmed:true}))
  const removed=change(edited,'remove',{id:'2'})
  assert.equal(summary(removed).USD.withdrawn,0)
  assert.throws(()=>change(post(removed,'payment',9999),'undo',{id:'2'}))
  assert.deepEqual(summary(change(removed,'undo',{id:'2'})),summary(edited))
  const revised=change(edited,'profile',{...empty,commissionPercent:5})
  assert.equal(summary(revised).USD.remaining,-50000)
  for(const n of [0,null,-1,101,NaN]) assert.throws(()=>change(empty,'profile',{...empty,commissionPercent:n}))
})
test('reject unconfirmed, stale or incorrectly dated settlements',()=>{
  assert.throws(()=>change(partial,'close'))
  assert.throws(()=>change(partial,'close',{...consent(partial),confirmed:false}))
  assert.throws(()=>change(partial,'close',{...consent(partial),date:'2025-01-01'}))
  assert.throws(()=>change(partial,'close',consent(paidOut)))
  assert.throws(()=>change(partial,'close',{...consent(partial),date:'2999-01-01'}))
})
test('all eight agreed scenarios settle to zero without generating profit',()=>{
  for (const [cash,remaining,net] of [[5000,3000,2000],[3000,3000,0],[1000,3000,-2000],[0,3000,-3000],[-2000,3000,-5000],[2000,-1000,3000],[-2000,-1000,-1000],[0,0,0]]) {
    const drawn = 4000-remaining
    const c = post(post(post(empty,'receipt',40000+cash+drawn),'withdrawal',drawn,{advanceConfirmed:true}),'payment',40000)
    assert.equal(settlement(c).net,net*100)
    const result = close(c), s=summary(result).USD
    assert.deepEqual([s.balance,s.remaining,s.profit,indexEntry(result).finalProfit],[0,0,400000,400000])
    const entries = result.transactions.filter(t=>t.settlementId)
    assert.equal(entries.length,Number(!!net)+Number(!!remaining))
    assert.ok(entries.every(t=>t.description==='تسوية تلقائية' && t.minor.USD>0))
    assert.equal(summary({...empty,transactions:statementRows(result.transactions)}).USD.balance,0)
  }
})
test('reopening keeps all automatic entries locked and subsequent closing is incremental',()=>{
  const closed=close(partial), reopened=change(closed,'reopen')
  for(const t of closed.transactions.filter(t=>t.settlementId))
    for(const action of ['edit','remove','undo']) assert.throws(()=>change(reopened,action,{...row,id:t.id}))
  const next=post(post(reopened,'receipt',10000,{date:'2026-02-01'}),'payment',5000,{date:'2026-02-01'})
  assert.equal(summary(next).USD.remaining,50000)
  const again=close(next)
  assert.equal(again.closures.length,2)
  assert.equal(again.closures[1].profit,450000)
  assert.deepEqual(again.transactions.slice(0,closed.transactions.length),closed.transactions)
  assert.equal(close(change(again,'reopen')).transactions.length,again.transactions.length)
})

test('settlement matrix: currencies, fractional commissions, signed balances and advances',()=>{
  let cases=0
  for (const currency of ['USD','SYP']) for (const commissionPercent of [0.0001,2.75,10,100])
    for (const receipt of [1,123.45,10000]) for (const expense of [0.01,1,125,12000])
      for (const fraction of [0,0.5,1]) {
        let c=post({...empty,currency,commissionPercent},'receipt',receipt)
        if (fraction) c=post(c,'withdrawal',(receipt*fraction).toFixed(2),{advanceConfirmed:true})
        c=post(c,'payment',expense)
        const s=summary(c)[currency], plan=settlement(c)
        assert.equal(plan.net,Math.round(receipt*100)-Math.round(expense*100)-s.profit)
        const result=close(c)
        const final=summary(result)[currency]
        assert.equal(final.remaining,0)
        assert.equal(final.balance,0)
        assert.equal(final.profit,s.profit)
        assert.equal(summary({...c,transactions:statementRows(result.transactions)})[currency].balance,0)
        cases++
      }
  assert.equal(cases,288)
})
