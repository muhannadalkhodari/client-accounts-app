import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { generateClientPdf } from '../src/utils/pdf.js'

const font = await readFile('public/fonts/Amiri-Regular.ttf')
globalThis.fetch = async path => {
  assert.equal(path, '/fonts/Amiri-Regular.ttf')
  return new Response(font)
}
const rows = Array.from({length:45}, (_,i) => ({
  type: i%2 ? 'payment' : 'receipt', date: '2026-01-01',
  description: 'دفعة تجريبية رقم ' + i,
  get rate() { throw Error('Private rate accessed by export') }, minor: {USD:1234, SYP:12340000},
}))
rows.push({type:'receipt',date:'2025-01-01',description:'دفعة سابقة',amount:3})
rows.push({type:'withdrawal',date:'2026-01-02',amount:3,
  get description() { throw Error('Private withdrawal note accessed by export') }})
rows.push({type:'clientRefund',settlementId:'settlement',date:'2026-01-02',amount:3})
const blob = await generateClientPdf(rows,'USD')
const doc = await PDFDocument.load(await blob.arrayBuffer())
assert.equal(doc.getPageCount(),2)
console.log('PASS: Arabic statement generated and reloaded', blob.size, 'bytes')
