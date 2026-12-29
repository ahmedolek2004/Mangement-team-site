import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { collection, doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore'

const projectId = 'demo-planb-rules-test'
let testEnv

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId,
    firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
  })
})

afterAll(async () => {
  await testEnv?.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const firestore = context.firestore()
    await setDoc(doc(firestore, 'profiles/admin'), profile('admin', 'approved'))
    await setDoc(doc(firestore, 'profiles/member'), profile('member', 'approved'))
    await setDoc(doc(firestore, 'profiles/pending'), profile('member', 'pending'))
    await setDoc(doc(firestore, 'channels/general'), {
      name: 'general',
      type: 'general',
      members: [],
      project_id: null,
      created_by: 'admin',
      created_at: new Date(),
      last_message: '',
      last_message_at: null,
      last_message_by: '',
    })
  })
})

describe('Firestore access rules', () => {
  it('blocks anonymous and pending users from the team channel', async () => {
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), 'channels/general')))
    await assertFails(getDoc(doc(testEnv.authenticatedContext('pending').firestore(), 'channels/general')))
  })

  it('lets every approved member read the implicit general channel', async () => {
    const memberDb = testEnv.authenticatedContext('member').firestore()
    await assertSucceeds(getDoc(doc(memberDb, 'channels/general')))
  })

  it('allows an approved member to send a message only as themselves in an atomic channel update', async () => {
    const memberDb = testEnv.authenticatedContext('member').firestore()
    const batch = writeBatch(memberDb)
    batch.set(doc(collection(memberDb, 'channels/general/messages')), {
      author_id: 'member',
      body: 'Hello team',
      created_at: serverTimestamp(),
    })
    batch.update(doc(memberDb, 'channels/general'), {
      last_message: 'Hello team',
      last_message_at: serverTimestamp(),
      last_message_by: 'member',
    })
    await assertSucceeds(batch.commit())
  })

  it('rejects forged authors and messages without channel metadata update', async () => {
    const memberDb = testEnv.authenticatedContext('member').firestore()
    const forged = writeBatch(memberDb)
    forged.set(doc(collection(memberDb, 'channels/general/messages')), {
      author_id: 'admin',
      body: 'Forged',
      created_at: serverTimestamp(),
    })
    forged.update(doc(memberDb, 'channels/general'), {
      last_message: 'Forged',
      last_message_at: serverTimestamp(),
      last_message_by: 'member',
    })
    await assertFails(forged.commit())

    const incomplete = writeBatch(memberDb)
    incomplete.set(doc(collection(memberDb, 'channels/general/messages')), {
      author_id: 'member',
      body: 'No metadata write',
      created_at: serverTimestamp(),
    })
    await assertFails(incomplete.commit())
  })
})

function profile(role, approval_status) {
  return {
    full_name: role === 'admin' ? 'Admin' : 'Member',
    email: `${role}@example.test`,
    role,
    approval_status,
    join_message: '',
    created_at: new Date().toISOString(),
  }
}
