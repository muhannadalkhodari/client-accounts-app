import { settlement } from '../src/utils/calculations.js'
import assert from 'node:assert/strict'
import { connectFirestoreEmulator, doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../src/lib/firebase.js'
import { createClient, updateClient, mutate } from '../src/services/clientService.js'
import { addTransaction } from '../src/services/transactionService.js'

assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080')
const email = 'tester@example.test'
const token = { sub:'tester', email, email_verified:true, firebase:{sign_in_provider:'google.com'} }
connectFirestoreEmulator(db,'127.0.0.1',8080,{mockUserToken:token})
const index = doc(db,'settings','clientsIndex')
await assert.rejects(getDoc(index), {code:'permission-denied'})
await assert.rejects(setDoc(doc(db,'allowedUsers',email),{enabled:true}), {code:'permission-denied'})
const response = await fetch('http://127.0.0.1:8080/v1/projects/demo-office/databases/(default)/documents/allowedUsers/'+email,{
  method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},
  body:JSON.stringify({fields:{enabled:{booleanValue:true}}})
})
assert.ok(response.ok, await response.text())
const data = {name:'One',phone:'123',countryCode:'+963',commissionPercent:10,notes:''}
const a = await createClient(data)
const b = await createClient({...data,name:'Two'})
await addTransaction(a.id,{amount:1,currency:'USD',rate:'10000',date:'2026-01-01',description:'',type:'receipt'})
await updateClient(a.id,{...data,name:'Updated',phone:'999'})
const result = (await getDoc(index)).data()
assert.deepEqual(Object.keys(result),['clients'])
assert.equal(result.clients[b.id].name,'Two')
assert.equal(result.clients[a.id].name,'Updated')
assert.equal(result.clients[a.id].phone,'999')
assert.deepEqual(result.clients[a.id].balances,{USD:100})
assert.equal((await getDoc(doc(db,'settings','exchange'))).exists(),false)
assert.equal((await getDoc(doc(db,'clients',a.id))).data().transactions[0].rate,'10000')
await mutate(a.id,'trash')
await mutate(a.id,'restore')
assert.equal((await getDoc(index)).data().clients[a.id].deletedAt,null)
await addTransaction(b.id,{type:'receipt',amount:120,date:'2026-01-01',description:''})
await addTransaction(b.id,{type:'payment',amount:100,date:'2026-01-01',description:''})
await addTransaction(b.id,{type:'withdrawal',amount:5,date:'2026-01-01',description:'private'})
const before = (await getDoc(doc(db,'clients',b.id))).data()
await mutate(b.id,'close',{date:'2026-01-02',confirmed:true,key:settlement(before).key})
await assert.rejects(setDoc(doc(db,'clients',b.id), {name:'invalid'}, {merge:true}), {code:'permission-denied'})
const finalIndex = (await getDoc(index)).data().clients[b.id]
assert.equal(finalIndex.finalProfit,1000)
assert.equal(finalIndex.balances.USD,0)
await mutate(b.id,'reopen')
assert.equal((await getDoc(doc(db,'clients',b.id))).data().transactions.filter(t=>t.settlementId).length,2)
await assert.rejects(setDoc(doc(db,'allowedUsers',email),{enabled:false}),{code:'permission-denied'})
console.log('PASS: Firestore access, nested index, rate and restore')
process.exit(0)
