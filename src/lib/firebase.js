import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

export const hasFirebaseConfig = Object.values(config).every(Boolean)
export const firebaseApp = hasFirebaseConfig
  ? (getApps().length ? getApp() : initializeApp(config))
  : null
export const auth = firebaseApp ? getAuth(firebaseApp) : null
export const db = firebaseApp ? getFirestore(firebaseApp) : null

const withId = (snapshot) => ({ id: snapshot.id, ...snapshot.data() })
const byCreatedAt = (a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))

export function subscribeProfile(userId, onValue, onError) {
  return onSnapshot(doc(db, 'profiles', userId), (snapshot) => onValue(snapshot.exists() ? withId(snapshot) : null), onError)
}

export async function createProfile(user, { fullName, joinMessage }) {
  await setDoc(doc(db, 'profiles', user.uid), {
    full_name: fullName || 'New teammate',
    email: user.email || '',
    role: 'member',
    approval_status: 'pending',
    join_message: joinMessage || '',
    created_at: new Date().toISOString(),
  })
}

export function subscribeWorkspace(isAdmin, onValue, onError) {
  const state = { tasks: [], projects: [], members: [] }
  let ready = 0
  const publish = (key) => (snapshot) => {
    state[key] = snapshot.docs.map(withId).sort(key === 'members'
      ? (a, b) => (a.full_name || '').localeCompare(b.full_name || '')
      : byCreatedAt)
    ready += 1
    if (ready >= 3) onValue({ ...state })
  }
  const memberQuery = isAdmin
    ? collection(db, 'profiles')
    : query(collection(db, 'profiles'), where('approval_status', '==', 'approved'))
  const unsubscribers = [
    onSnapshot(collection(db, 'tasks'), publish('tasks'), onError),
    onSnapshot(collection(db, 'projects'), publish('projects'), onError),
    onSnapshot(memberQuery, publish('members'), onError),
  ]
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe())
}

export async function updateProfile(userId, payload) {
  return updateDoc(doc(db, 'profiles', userId), payload)
}

export async function createProject(payload) {
  return addDoc(collection(db, 'projects'), { ...payload, created_at: new Date().toISOString() })
}

export async function updateProject(projectId, payload) {
  return updateDoc(doc(db, 'projects', projectId), payload)
}

export async function createTask(payload) {
  return addDoc(collection(db, 'tasks'), {
    ...payload,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
}

export async function updateTask(taskId, payload) {
  return updateDoc(doc(db, 'tasks', taskId), { ...payload, updated_at: new Date().toISOString() })
}

export async function removeTask(taskId) {
  const comments = await getDocs(query(collection(db, 'comments'), where('task_id', '==', taskId)))
  await Promise.all(comments.docs.map((comment) => deleteDoc(comment.ref)))
  return deleteDoc(doc(db, 'tasks', taskId))
}

export function subscribeComments(taskId, onValue, onError) {
  return onSnapshot(query(collection(db, 'comments'), where('task_id', '==', taskId)), (snapshot) => {
    onValue(snapshot.docs.map(withId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))))
  }, onError)
}

export async function addComment(payload) {
  return addDoc(collection(db, 'comments'), { ...payload, created_at: new Date().toISOString() })
}

export function subscribeNotifications(userId, onValue, onError) {
  return onSnapshot(query(collection(db, 'notifications'), where('recipient_id', '==', userId)), (snapshot) => {
    onValue(snapshot.docs.map(withId).sort(byCreatedAt).slice(0, 8))
  }, onError)
}

export async function markNotificationRead(notificationId) {
  return updateDoc(doc(db, 'notifications', notificationId), { read_at: new Date().toISOString() })
}

export async function markNotificationsRead(notifications) {
  await Promise.all(notifications.map((item) => markNotificationRead(item.id)))
}

export async function notifyTaskPerson(recipientId, actorId, taskId, message) {
  if (!recipientId || recipientId === actorId) return
  try {
    await addDoc(collection(db, 'notifications'), {
      recipient_id: recipientId,
      actor_id: actorId,
      task_id: taskId,
      message,
      read_at: null,
      created_at: new Date().toISOString(),
    })
  } catch (error) {
    console.warn('Could not create a workspace notification:', error)
  }
}
