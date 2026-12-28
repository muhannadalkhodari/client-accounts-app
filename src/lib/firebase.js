// طبقة الاتصال بـ Firebase.
// القيم تُقرأ من متغيرات البيئة (ملف .env) ولا تُكتب هنا مباشرة أبداً،
// حتى لا تُرفع مفاتيح المشروع بشكل ثابت داخل الكود على GitHub.
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, memoryLocalCache } from 'firebase/firestore'

const env = import.meta.env ?? { VITE_FIREBASE_API_KEY:'demo-key', VITE_FIREBASE_PROJECT_ID:'demo-office' }
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)

// Keep financial data in memory only for this session.
export const db = initializeFirestore(app, { localCache: memoryLocalCache() })
