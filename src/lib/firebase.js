import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  persistentLocalCache,
  persistentMultipleTabManager,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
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
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY
export const appCheck = firebaseApp && appCheckSiteKey
  ? initializeAppCheck(firebaseApp, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    })
  : null
export const auth = firebaseApp ? getAuth(firebaseApp) : null
export const db = firebaseApp
  ? (() => {
      try {
        return initializeFirestore(firebaseApp, {
          localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
        })
      } catch (error) {
        console.warn('Persistent Firestore cache is unavailable; using the default client.', error)
        return getFirestore(firebaseApp)
      }
    })()
  : null

const withId = (snapshot) => ({ id: snapshot.id, ...snapshot.data() })
const byCreatedAt = (a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? ''))

export function subscribeProfile(userId, onValue, onError) {
  return onSnapshot(doc(db, 'profiles', userId), (snapshot) => onValue(snapshot.exists() ? withId(snapshot) : null), onError)
}

export async function getProfile(userId) {
  const snapshot = await getDoc(doc(db, 'profiles', userId))
  return snapshot.exists() ? withId(snapshot) : null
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

export function subscribeMembers(isAdmin, onValue, onError) {
  const membersQuery = isAdmin
    ? collection(db, 'profiles')
    : query(collection(db, 'profiles'), where('approval_status', '==', 'approved'))
  return onSnapshot(membersQuery, (snapshot) => {
    onValue(snapshot.docs.map(withId).sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')))
  }, onError)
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
  await updateDoc(doc(db, 'profiles', userId), payload)
  const action = payload.approval_status === 'approved' ? 'member_approved' : payload.role ? 'member_role_updated' : 'profile_updated'
  await logActivity(action, 'member', userId, payload.full_name || payload.role || 'Member')
}

export async function createProject(payload) {
  const project = await addDoc(collection(db, 'projects'), { ...payload, created_at: new Date().toISOString() })
  await logActivity('project_created', 'project', project.id, payload.name)
  return project
}

export async function updateProject(projectId, payload) {
  await updateDoc(doc(db, 'projects', projectId), payload)
  await logActivity('project_updated', 'project', projectId, payload.name || 'Project', 'Project details or status changed')
}

export async function deleteProjectDocument(projectId) {
  const linkedTasks = await getDocs(query(collection(db, 'tasks'), where('project_id', '==', projectId)))
  for (let offset = 0; offset < linkedTasks.docs.length; offset += 450) {
    const batch = writeBatch(db)
    linkedTasks.docs.slice(offset, offset + 450).forEach((taskSnapshot) => {
      batch.update(taskSnapshot.ref, { project_id: null, updated_at: new Date().toISOString() })
    })
    await batch.commit()
  }
  await deleteDoc(doc(db, 'projects', projectId))
  await logActivity('project_deleted', 'project', projectId, 'Project')
}

export async function createTask(payload) {
  const task = await addDoc(collection(db, 'tasks'), {
    ...payload,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })
  await logActivity('task_created', 'task', task.id, payload.title)
  return task
}

export async function updateTask(taskId, payload) {
  await updateDoc(doc(db, 'tasks', taskId), { ...payload, updated_at: new Date().toISOString() })
  await logActivity('task_updated', 'task', taskId, payload.title || 'Task', payload.status ? `Moved to ${payload.status}` : 'Task details changed')
}

export async function removeTask(taskId) {
  const comments = await getDocs(query(collection(db, 'comments'), where('task_id', '==', taskId)))
  await Promise.all(comments.docs.map((comment) => deleteDoc(comment.ref)))
  await deleteDoc(doc(db, 'tasks', taskId))
  await logActivity('task_deleted', 'task', taskId, 'Task')
}

export function subscribeComments(taskId, onValue, onError) {
  return onSnapshot(query(collection(db, 'comments'), where('task_id', '==', taskId)), (snapshot) => {
    onValue(snapshot.docs.map(withId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))))
  }, onError)
}

export async function addComment(payload) {
  const comment = await addDoc(collection(db, 'comments'), { ...payload, created_at: new Date().toISOString() })
  await logActivity('comment_added', 'task', payload.task_id, 'Task comment')
  return comment.id
}

export function subscribeNotifications(userId, onValue, onError) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    onError?.(new Error('Firebase did not provide a valid signed-in user ID.'))
    return () => {}
  }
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

export async function logActivity(action, entityType, entityId, title, detail = '') {
  const actorId = auth?.currentUser?.uid
  if (!actorId) return
  try {
    await addDoc(collection(db, 'activity'), {
      actor_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      title: String(title || '').slice(0, 180),
      detail: String(detail || '').slice(0, 300),
      created_at: serverTimestamp(),
    })
  } catch (error) {
    console.warn('Could not write activity log:', error)
  }
}

export function subscribeActivity(onValue, onError) {
  return onSnapshot(query(collection(db, 'activity'), orderBy('created_at', 'desc'), limit(100)), (snapshot) => {
    onValue(snapshot.docs.map(withId))
  }, onError)
}

export async function notifyTaskPerson(recipientId, actorId, taskId, message, metadata = {}) {
  if (!recipientId || recipientId === actorId) return
  try {
    await addDoc(collection(db, 'notifications'), {
      recipient_id: recipientId,
      actor_id: actorId,
      task_id: taskId,
      message,
      read_at: null,
      created_at: new Date().toISOString(),
      ...(metadata.comment_id ? { comment_id: metadata.comment_id } : {}),
    })
  } catch (error) {
    console.warn('Could not create a workspace notification:', error)
  }
}

const generalChannelRef = () => doc(db, 'channels', 'general')
const channelMessagesRef = (channelId) => collection(db, 'channels', channelId, 'messages')

export async function ensureGeneralChannel(adminId) {
  if (!adminId) throw new Error('You must be signed in as an admin to create the team channel.')
  await runTransaction(db, async (transaction) => {
    const channelSnapshot = await transaction.get(generalChannelRef())
    if (!channelSnapshot.exists()) {
      transaction.set(generalChannelRef(), {
        name: 'general',
        type: 'general',
        members: [],
        project_id: null,
        created_by: adminId,
        created_at: serverTimestamp(),
        last_message: '',
        last_message_at: null,
        last_message_by: '',
      })
    }
  })
}

export function subscribeGeneralChannel(onValue, onError) {
  return onSnapshot(generalChannelRef(), (snapshot) => {
    onValue(snapshot.exists() ? withId(snapshot) : null)
  }, onError)
}

export function subscribeChatMessages(channelId, onValue, onError) {
  const messagesQuery = query(channelMessagesRef(channelId), orderBy('created_at', 'desc'), limit(50))
  return onSnapshot(messagesQuery, (snapshot) => {
    onValue({
      messages: snapshot.docs.map(withId).reverse(),
      cursor: snapshot.docs.at(-1) ?? null,
      hasMore: snapshot.size === 50,
    })
  }, onError)
}

export async function loadOlderChatMessages(channelId, cursor) {
  if (!cursor) return { messages: [], cursor: null, hasMore: false }
  const olderQuery = query(channelMessagesRef(channelId), orderBy('created_at', 'desc'), startAfter(cursor), limit(50))
  const snapshot = await getDocs(olderQuery)
  return {
    messages: snapshot.docs.map(withId).reverse(),
    cursor: snapshot.docs.at(-1) ?? null,
    hasMore: snapshot.size === 50,
  }
}

export async function sendChatMessage(channelId, authorId, body) {
  const cleanBody = body.trim()
  if (!authorId || !cleanBody || cleanBody.length > 2000) {
    throw new Error('A message must contain between 1 and 2000 characters.')
  }
  const batch = writeBatch(db)
  const messageRef = doc(channelMessagesRef(channelId))
  batch.set(messageRef, {
    author_id: authorId,
    body: cleanBody,
    created_at: serverTimestamp(),
  })
  batch.update(doc(db, 'channels', channelId), {
    last_message: cleanBody.slice(0, 120),
    last_message_at: serverTimestamp(),
    last_message_by: authorId,
  })
  await batch.commit()
  return messageRef.id
}

export async function deleteChatMessage(channelId, messageId) {
  return deleteDoc(doc(db, 'channels', channelId, 'messages', messageId))
}

export async function markChatChannelRead(channelId, userId) {
  if (!userId) return
  return setDoc(doc(db, 'channels', channelId, 'reads', userId), {
    last_read_at: serverTimestamp(),
  })
}

export function subscribeChatUnread(userId, onValue, onError) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    onError?.(new Error('Firebase did not provide a valid signed-in user ID.'))
    return () => {}
  }
  let channel = null
  let lastReadAt = null
  let channelReady = false
  let readReady = false
  const publish = () => {
    if (!channelReady || !readReady) return
    const latestAt = timestampMillis(channel?.last_message_at)
    const readAt = timestampMillis(lastReadAt)
    onValue(Boolean(channel && latestAt && channel.last_message_by !== userId && (!readAt || latestAt > readAt)))
  }
  const stopChannel = onSnapshot(generalChannelRef(), (snapshot) => {
    channel = snapshot.exists() ? snapshot.data() : null
    channelReady = true
    publish()
  }, onError)
  const stopRead = onSnapshot(doc(db, 'channels', 'general', 'reads', userId), (snapshot) => {
    lastReadAt = snapshot.exists() ? snapshot.data().last_read_at : null
    readReady = true
    publish()
  }, onError)
  return () => { stopChannel(); stopRead() }
}

function timestampMillis(value) {
  if (!value) return null
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? null : parsed
}
