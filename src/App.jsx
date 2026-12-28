import { useEffect, useState } from 'react'
import { Routes, Route, Navigate } from 'react-router-dom'
import LoginPage from './pages/LoginPage.jsx'
import HomePage from './pages/HomePage.jsx'
import AddEditClientPage from './pages/AddEditClientPage.jsx'
import ClientDetailPage from './pages/ClientDetailPage.jsx'
import UpdateToast from './components/UpdateToast.jsx'
import { observe, logout } from './services/authService.js'

export default function App() {
  const [session,setSession] = useState(null)
  const [offline,setOffline] = useState(!navigator.onLine)
  const [error,setError] = useState('')
  useEffect(() => observe(setSession), [])
  useEffect(() => {
    function refresh() { setOffline(!navigator.onLine) }
    window.addEventListener('online',refresh)
    window.addEventListener('offline',refresh)
    return () => {
      window.removeEventListener('online',refresh)
      window.removeEventListener('offline',refresh)
    }
  }, [])
  if (!session) return <p>جارٍ التحقق…</p>
  if (!session.user) return <LoginPage message={session.error} />
  return <div key={session.user.uid}>
    <div className="flex items-center justify-between gap-2 border-b border-ledger-border p-3 text-xs">
      <bdi>{session.user.email}</bdi>
      <button onClick={() => logout().catch(() => setError('تعذّر تسجيل الخروج'))}>تسجيل الخروج</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {offline && <p role="status">الاتصال مقطوع. البيانات المعروضة قديمة. يلزم الاتصال للحفظ.</p>}
    <Routes>
      <Route path="/home" element={<HomePage />} />
      <Route path="/clients/new" element={<AddEditClientPage key="new" />} />
      <Route path="/clients/:id/edit" element={<AddEditClientPage key="edit" />} />
      <Route path="/clients/:id" element={<ClientDetailPage />} />
      <Route path="*" element={<Navigate to="/home" replace />} />
    </Routes>
    <UpdateToast />
  </div>
}
