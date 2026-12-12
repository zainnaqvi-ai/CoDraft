// Opt-in smoke test for an assessment project. Uses only ordinary reviewer accounts.
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = process.env
assert.match(url, /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/)
assert.match(key, /^sb_publishable_[\w-]+$/)

function data({ data, error }) {
  if (error) throw new Error(error.code + ' ' + error.message)
  return data
}
async function login(account) {
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const email = process.env['REVIEW_' + account + '_EMAIL']
  const password = process.env['REVIEW_' + account + '_PASSWORD']
  assert(email && password, 'Missing reviewer account ' + account)
  const { user } = data(await db.auth.signInWithPassword({ email, password }))
  return { db, user }
}
const owner = await login('A')
let editor
let id
let shared = false
try {
  editor = await login('B')
  assert.notEqual(owner.user.id, editor.user.id)
  const a = owner.db,
    b = editor.db
  // The primary key cannot be null. Check DELETE grants before creating the fixture.
  const preflight = await a.from('documents').delete().is('id', null).select('id')
  if (preflight.error?.code === '42501') throw Error('Apply 002_owner_delete.sql before this test.')
  assert.deepEqual(data(preflight), [])
  const content = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hosted verification' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Format check',
            marks: [{ type: 'bold' }, { type: 'italic' }, { type: 'underline' }],
          },
        ],
      },
    ],
  }
  const title = 'CoDraft smoke test ' + new Date().toISOString()
  const created = data(await a.from('documents').insert({ title, content }).select('*').single())
  id = created.id
  assert.equal(created.owner_id, owner.user.id)
  const read = async (db) => data(await db.from('documents').select('*').eq('id', id).maybeSingle())
  assert.equal(await read(b), null, 'Private document visible to B')
  assert.deepEqual(
    data(await b.from('documents').update({ title: 'Unexpected' }).eq('id', id).select('id')),
    [],
  )
  data(await a.rpc('share_document', { doc: id, recipient: editor.user.email }))
  shared = true
  assert.deepEqual((await read(b)).content, content)
  assert.equal(data(await a.rpc('list_editors', { doc: id }))[0].editor_id, editor.user.id)
  assert.equal(
    (await b.from('documents').update({ owner_id: editor.user.id }).eq('id', id)).error?.code,
    '42501',
  )
  assert.equal((await b.rpc('revoke_editor', { doc: id, editor: editor.user.id })).error?.code, '42501')
  const remove = async (db) => data(await db.from('documents').delete().eq('id', id).select('id'))
  assert.deepEqual(await remove(b), [], 'Collaborator deleted the shared document')
  assert.equal((await read(a)).id, id)
  content.content[1].content[0].text = 'Edited by B'
  const saved = data(
    await b
      .from('documents')
      .update({ content })
      .eq('id', id)
      .eq('revision', 1)
      .select('revision')
      .single(),
  )
  assert.equal(saved.revision, 2)
  assert.deepEqual((await read(a)).content, content)
  assert.deepEqual(
    data(
      await a.from('documents').update({ title: 'Stale' }).eq('id', id).eq('revision', 1).select('id'),
    ),
    [],
  )
  data(await a.rpc('revoke_editor', { doc: id, editor: editor.user.id }))
  shared = false
  assert.equal(await read(b), null, 'B still has access')
  data(await a.rpc('share_document', { doc: id, recipient: editor.user.email }))
  shared = true
  const memberships = async () =>
    data(await b.from('document_editors').select('document_id').eq('document_id', id))
  assert.deepEqual(await memberships(), [{ document_id: id }])
  assert.deepEqual(await remove(a), [{ id }])
  shared = false
  assert.equal(await read(a), null)
  assert.equal(await read(b), null)
  assert.deepEqual(await memberships(), [])
  console.log(
    'PASS — private access, sharing, edits, metadata, revisions, revoke, owner-only deletion and cascade',
  )
} finally {
  if (shared) data(await owner.db.rpc('revoke_editor', { doc: id, editor: editor.user.id }))
  await owner.db.auth.signOut({ scope: 'local' })
  await editor?.db.auth.signOut({ scope: 'local' })
}
