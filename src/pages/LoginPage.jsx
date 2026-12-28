import { useState } from 'react'
import { login } from '../services/authService.js'
import OfficeIllustration from '../components/OfficeIllustration.jsx'

export default function LoginPage({message}) {
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  async function submit() {
    setBusy(true)
    setError('')
    try { await login() }
    catch (e) { setError('تعذر الدخول عبر Google. تحقق من الاتصال والسماح بالنوافذ المنبثقة. ' + e.code) }
    finally { setBusy(false) }
  }
  return <main className="mx-auto grid min-h-screen max-w-sm content-center gap-5 p-6 text-center">
    <OfficeIllustration />
    <h1 className="text-xl font-semibold">حسابات مكتب التعهدات</h1>
    <p className="text-sm">الدخول متاح لحسابات Google المعتمدة فقط</p>
    <button className="rounded-xl bg-ledger-accent p-3 text-ledger-bg" disabled={busy} onClick={submit}>
      {busy ? 'جارٍ التحقق…' : 'تسجيل الدخول باستخدام Google'}
    </button>
    <p role="alert">{error || message}</p>
  </main>
}
