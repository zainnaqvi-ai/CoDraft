import type { Page } from '@playwright/test'
import { database, run, a, b } from './database'

// Playwright-only transport. Auth tokens and HTTP are simulated. All data operations
// run against the real migration as authenticated users in the same PGlite instance.
export async function transport(page: Page, db: Awaited<ReturnType<typeof database>>) {
  const control = { fail: false, delay: 0, writes: 0, deletes: 0 }
  await page.route('https://codraft-test.supabase.co/**', async (route) => {
    const req = route.request()
    const { pathname, searchParams: q } = new URL(req.url())
    const body = req.postData() ? req.postDataJSON() : {}
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status })
    if (pathname === '/auth/v1/token') {
      const id = body.email === 'alex@example.test' ? a : b
      const payload = Buffer.from(
        JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 }),
      ).toString('base64url')
      return reply({
        access_token: 'e30.' + payload + '.YWJj',
        refresh_token: 'fixture',
        expires_in: 3600,
        token_type: 'bearer',
        user: { id, email: body.email, aud: 'authenticated', role: 'authenticated' },
      })
    }
    if (pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
    const token = req.headers().authorization.split('.')[1]
    const user = JSON.parse(Buffer.from(token, 'base64url').toString()).sub
    const query = (sql: string, args?: unknown[]) => run(db, user, sql, args)
    const id = q.get('id')?.slice(3)
    try {
      if (pathname.endsWith('/rpc/list_editors'))
        return reply(await query('select * from list_editors($1)', [body.doc]))
      if (pathname.endsWith('/rpc/share_document')) {
        await query('select share_document($1,$2)', [body.doc, body.recipient])
        return route.fulfill({ status: 204 })
      }
      if (pathname.endsWith('/rpc/revoke_editor')) {
        await query('select revoke_editor($1,$2)', [body.doc, body.editor])
        return route.fulfill({ status: 204 })
      }
      if (req.method() === 'POST') {
        const [row] = await query('insert into documents(title,content) values($1,$2) returning *', [
          body.title,
          body.content,
        ])
        return reply(row, 201)
      }
      if (req.method() === 'DELETE') {
        control.deletes++
        if (control.fail) return reply({ message: 'Simulated failure', code: 'TEST' }, 400)
        return reply(
          await query('delete from documents where id=$1 and revision=$2 returning id', [
            id,
            q.get('revision')?.slice(3),
          ]),
        )
      }
      if (req.method() === 'PATCH') {
        control.writes++
        if (control.fail) return reply({ message: 'Simulated failure', code: 'TEST' }, 400)
        if (control.delay) await new Promise((resolve) => setTimeout(resolve, control.delay))
        return reply(
          await query(
            'update documents set title=$1,content=$2 where id=$3 and revision=$4 returning revision',
            [body.title, body.content, id, q.get('revision')?.slice(3)],
          ),
        )
      }
      if (id) return reply(await query('select * from documents where id=$1', [id]))
      const owner = q.get('owner_id')
      const filter = owner?.startsWith('neq.')
        ? 'owner_id <> $1'
        : owner
          ? 'owner_id = $1'
          : '$1::uuid is not null'
      return reply(
        await query(
          'select id,owner_id,title,updated_at,revision from documents where ' +
            filter +
            ' and title ilike $2 order by updated_at desc,id limit $3 offset $4',
          [
            owner?.split('.')[1] ?? user,
            q.get('title')?.slice(6) ?? '%',
            q.get('limit'),
            q.get('offset'),
          ],
        ),
      )
    } catch (error) {
      console.error(error)
      return reply({ message: String(error) }, 400)
    }
  })
  return control
}
