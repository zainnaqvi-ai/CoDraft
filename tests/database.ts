import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

export const a = '10000000-0000-4000-8000-000000000001'
export const b = '10000000-0000-4000-8000-000000000002'

export async function database() {
  const db = new PGlite()
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    grant usage on schema auth to authenticated;
    create function auth.uid() returns uuid language sql stable as
      $$select current_setting('request.jwt.claim.sub',true)::uuid$$;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz, deleted_at timestamptz);
    insert into auth.users values ('${a}','alex@example.test',now(),null), ('${b}','sam@example.test',now(),null);
    grant all on schema public to postgres;
    alter default privileges in schema public grant all on tables to anon, authenticated;
  `)
  await db.exec(readFileSync('supabase/migrations/001_codraft.sql', 'utf8'))
  await db.exec(readFileSync('supabase/migrations/002_owner_delete.sql', 'utf8'))
  return db
}

export function run(db: PGlite, user: string, sql: string, args: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.exec(user ? 'set local role authenticated' : 'set local role anon')
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user])
    return (await tx.query<Record<string, unknown>>(sql, args)).rows
  })
}
