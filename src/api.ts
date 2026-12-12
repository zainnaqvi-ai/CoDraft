import { createClient } from '@supabase/supabase-js'
import type { Draft } from './content'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const configured =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url) &&
  /^sb_publishable_[\w-]+$/.test(key) &&
  !key.includes('YOUR_KEY')

// Keep the two reviewer sessions independent even in separate tabs of one browser.
const tabKey =
  sessionStorage.getItem('codraft.tab') ?? crypto.getRandomValues(new Uint32Array(4)).join('-')
sessionStorage.setItem('codraft.tab', tabKey)
export const client = configured
  ? createClient(url, key, {
      auth: { storage: sessionStorage, storageKey: 'codraft.' + tabKey, detectSessionInUrl: false },
      db: { timeout: 15000 },
    })
  : null

export type Summary = {
  id: string
  owner_id: string
  title: string
  updated_at: string
  revision: number
}
export type DocumentRow = Summary & Draft
export type Member = { editor_id: string; email: string }
export type View = 'All documents' | 'My documents' | 'Shared with me'
export const pageSize = 20

export class Conflict extends Error {
  constructor() {
    super('A newer version exists or access changed. Save a copy to keep your edits.')
  }
}

export function message(error: unknown) {
  if (!navigator.onLine) return 'You’re offline. Reconnect and try again.'
  if (error instanceof Error && !('code' in error) && !(error instanceof TypeError)) return error.message
  const code = (error as { code?: string })?.code
  if (code === '22001') return 'Document too large. Shorten it to save (512 KiB).'
  if (code === '22023' || code === '23514') return 'Check your title and document formatting.'
  if (code === '54000') return 'A document can have up to 20 editors.'
  if (code === '42501' || code === 'PGRST301' || code === 'PGRST303')
    return 'Access denied. Check your session and permissions.'
  return 'Couldn’t reach your workspace. Check your connection and try again.'
}

export async function list(user: string, view: View, page: number, search: string) {
  let query = client!
    .from('documents')
    .select('id,owner_id,title,updated_at,revision')
    .order('updated_at', { ascending: false })
    .order('id')
  if (view === 'My documents') query = query.eq('owner_id', user)
  if (view === 'Shared with me') query = query.neq('owner_id', user)
  if (search) query = query.ilike('title', '%' + search.replace(/[\\%_]/g, '\\$&') + '%')
  const { data, error } = await query.range(page * pageSize, (page + 1) * pageSize)
  if (error) throw error
  return data as Summary[]
}

export async function deleteDocument({ id, revision }: Summary) {
  const { data, error } = await client!
    .from('documents')
    .delete()
    .eq('id', id)
    .eq('revision', revision)
    .select('id')
    .maybeSingle()
  if (error?.code === '42501')
    throw Error('Deletion is unavailable. Check owner permissions and migration 002.')
  if (error) throw error
  if (!data)
    throw Error(
      'The document changed or is no longer available. Close this dialog and refresh the list.',
    )
}

export async function openDocument(id: string) {
  const { data, error } = await client!.from('documents').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  if (!data) throw Error('This document is no longer available. Refresh your list.')
  const { validated } = await import('./content')
  return { ...data, ...validated(data as Draft) } as DocumentRow
}

export async function createDocument(draft: Draft) {
  const { validated } = await import('./content')
  const { data, error } = await client!.from('documents').insert(validated(draft)).select('*').single()
  if (error) throw error
  return data as DocumentRow
}

export async function saveDocument(id: string, revision: number, draft: Draft) {
  const { validated } = await import('./content')
  const { data, error } = await client!
    .from('documents')
    .update(validated(draft))
    .eq('id', id)
    .eq('revision', revision)
    .select('revision')
    .maybeSingle()
  if (error) throw error
  if (!data) throw new Conflict()
  return data.revision as number
}

export async function members(doc: string) {
  const { data, error } = await client!.rpc('list_editors', { doc })
  if (error) throw error
  return data as Member[]
}

export async function changeMember(doc: string, target: { recipient: string } | { editor: string }) {
  const fn = 'recipient' in target ? 'share_document' : 'revoke_editor'
  const { error } = await client!.rpc(fn, { doc, ...target })
  if (error?.code === '22023') throw Error('Enter another confirmed CoDraft account’s email.')
  if (error) throw error
}
