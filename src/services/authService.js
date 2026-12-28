import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../lib/firebase.js'

const key = uid => 'office.activity.' + uid
const week = 7 * 86400000

export async function login() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  await signInWithPopup(auth, provider)
}

export async function logout() {
  if (auth.currentUser) localStorage.removeItem(key(auth.currentUser.uid))
  await signOut(auth)
  location.reload()
}

export function observe(next) {
  let clear = () => {}
  const stop = onAuthStateChanged(auth, user => {
    clear()
    if (!user || user.isAnonymous || !user.emailVerified || !user.email) {
      next({user:null})
      return
    }
    next(null)
    const storage = key(user.uid)
    const expired = () => {
      const idle = Date.now() - Number(localStorage.getItem(storage))
      return !Number.isFinite(idle) || idle < 0 || idle >= week
    }
    const recent = Date.now() - Date.parse(user.metadata.lastSignInTime) < 60000
    if (expired() && !recent) {
      next({error:'انتهت الجلسة. سجّل الدخول مجدداً.'})
      return
    }
    let approved = false
    const touch = () => {
      if (!approved) return
      if (expired()) return lock()
      localStorage.setItem(storage, String(Date.now()))
    }
    function lock() {
      approved = false
      next({error:'انتهت الجلسة. سجّل الدخول مجدداً.'})
      signOut(auth).catch(() => {})
    }
    const timer = setInterval(() => { if (approved && expired()) lock() }, 30000)
    const events = ['pointerdown','keydown','touchstart','focus']
    events.forEach(event => window.addEventListener(event,touch))
    const cancel = onSnapshot(doc(db,'allowedUsers',user.email), {includeMetadataChanges:true}, snap => {
      if (snap.metadata.fromCache) {
        if (!approved) next({error:'يلزم الاتصال للتحقق من الحساب'})
        return
      }
      if (!snap.exists() || snap.data().enabled !== true) {
        approved = false
        next({error:'هذا الحساب غير مصرح له.'})
        return
      }
      approved = true
      localStorage.setItem(storage,String(Date.now()))
      next({user})
    }, () => {
      approved = false
      next({error:'تعذر التحقق من صلاحية الحساب. تحقق من الاتصال وإعدادات الوصول.'})
    })
    clear = () => {
      cancel()
      clearInterval(timer)
      events.forEach(event => window.removeEventListener(event,touch))
    }
  }, () => next({error:'تعذّر التحقق من الحساب'}))
  return () => { stop(); clear() }
}
