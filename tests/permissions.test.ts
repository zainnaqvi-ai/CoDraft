import { beforeAll, afterAll, expect, it } from 'vitest'
import { database, run, a, b } from './database'

let db: Awaited<ReturnType<typeof database>>
let id: unknown
const blank = { type: 'doc', content: [{ type: 'paragraph' }] }
beforeAll(async () => {
  db = await database()
  const [row] = await run(
    db,
    a,
    "insert into documents(title, content) values('Private',$1) returning *",
    [blank],
  )
  id = row.id
  expect(row.owner_id).toBe(a)
})
afterAll(async () => {
  await db?.close()
})

it('keeps documents private, including direct ID access', async () => {
  await expect(run(db, '', 'select * from documents')).rejects.toThrow(/permission denied/)
  expect(await run(db, b, 'select * from documents where id=$1', [id])).toEqual([])
  expect(await run(db, b, "update documents set title='Other' returning id")).toEqual([])
  await expect(
    run(db, b, 'insert into documents(title,content,owner_id) values ($1,$2,$3)', ['New', blank, a]),
  ).rejects.toThrow()
  await expect(run(db, b, 'insert into document_editors values ($1,$2)', [id, b])).rejects.toThrow()
  await expect(run(db, '', 'select * from list_editors($1)', [id])).rejects.toThrow(/permission denied/)
  await expect(run(db, b, 'select * from auth.users')).rejects.toThrow(/permission denied/)
  expect(await run(db, b, 'delete from documents where id=$1 returning id', [id])).toEqual([])
  await expect(run(db, '', 'delete from documents where id=$1', [id])).rejects.toThrow(
    /permission denied/,
  )
})

it('denies direct collaborator deletes and cascades only the owner’s chosen document', async () => {
  const [doc] = await run(
    db,
    a,
    "insert into documents(title,content) values('Temporary',$1) returning id",
    [blank],
  )
  await run(db, a, 'select share_document($1,$2)', [doc.id, 'sam@example.test'])
  const membership = () =>
    run(db, b, 'select document_id from document_editors where document_id=$1', [doc.id])
  const remove = 'delete from documents where id=$1 returning id'
  expect(await run(db, b, remove, [doc.id])).toEqual([])
  expect(await run(db, b, 'select id from documents where id=$1', [doc.id])).toEqual([doc])
  expect(await membership()).toEqual([{ document_id: doc.id }])
  expect(await run(db, a, remove, [doc.id])).toEqual([doc])
  expect(await membership()).toEqual([])
  expect(await run(db, a, 'select id from documents where id=$1', [id])).toEqual([{ id }])
})

it('accepts combined formatting and rejects malformed mark order', async () => {
  const marks = ['bold', 'italic', 'underline'].map((type) => ({ type }))
  const content = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Test', marks }] }],
  }
  const sql = "insert into documents(title,content) values('Combined',$1) returning content"
  expect(await run(db, a, sql, [content])).toEqual([{ content }])
  await expect(
    run(db, a, sql, [
      {
        ...content,
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Test', marks: marks.toReversed() }] },
        ],
      },
    ]),
  ).rejects.toThrow()
})

it('rejects invalid titles, markup and oversized documents', async () => {
  for (const [title, content] of [
    [' ', blank],
    ['x'.repeat(121), blank],
    ['Bad', { type: 'doc', content: [{ type: 'script' }] }],
    [
      'Bad',
      {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link' }] }] },
        ],
      },
    ],
    [
      'Too big',
      {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a'.repeat(524288) }] }],
      },
    ],
  ])
    await expect(
      run(db, a, 'insert into documents(title,content) values($1,$2)', [title, content]),
    ).rejects.toThrow()
})

it('permits shared edits, guards revisions and metadata, and applies revocation', async () => {
  const share = 'select share_document($1,$2)'
  await expect(run(db, a, share, [id, 'alex@example.test'])).rejects.toThrow()
  await run(db, a, share, [id, 'SAM@example.test'])
  expect(await run(db, a, 'select * from list_editors($1)', [id])).toEqual([
    { editor_id: b, email: 'sam@example.test' },
  ])
  expect(await run(db, b, 'select * from list_editors($1)', [id])).toEqual([])
  expect(await run(db, b, 'select title from documents')).toEqual([{ title: 'Private' }])
  const update = "update documents set title='Edited' where id=$1 and revision=1 returning revision"
  expect(await run(db, b, update, [id])).toEqual([{ revision: 2 }])
  expect(await run(db, a, update, [id])).toEqual([])
  for (const user of [a, b]) {
    await expect(run(db, user, 'update documents set owner_id=$1', [b])).rejects.toThrow(
      /permission denied/,
    )
    await expect(run(db, user, 'update documents set revision=1')).rejects.toThrow(/permission denied/)
  }
  await expect(run(db, b, share, [id, 'alex@example.test'])).rejects.toThrow()
  await expect(run(db, b, 'select revoke_editor($1,$2)', [id, b])).rejects.toThrow()
  await run(db, a, 'select revoke_editor($1,$2)', [id, b])
  expect(await run(db, b, 'select * from documents')).toEqual([])
  expect(await run(db, b, "update documents set title='No' returning id")).toEqual([])
  expect(await run(db, a, 'select title from documents where id=$1', [id])).toEqual([
    { title: 'Edited' },
  ])
})
