import { useEffect, useState, useRef } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Ellipsis,
  Files,
  FileText,
  FileUp,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  UsersRound,
  X,
} from 'lucide-react'
import {
  client,
  createDocument,
  deleteDocument,
  list,
  message,
  openDocument,
  pageSize,
  type DocumentRow,
  type Summary,
  type View,
} from './api'
import { ActionMenu, Avatar, Brand, Dialog, Spinner } from './ui'

const navigation = { 'All documents': Files, 'My documents': FileText, 'Shared with me': UsersRound }
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

type Props = {
  user: User
  view: View
  setView: (v: View) => void
  enter: (row: DocumentRow, created?: boolean) => void
}

export default function Workspace({ user, view, setView, enter }: Props) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [rows, setRows] = useState<Summary[]>()
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [upload, setUpload] = useState(false)
  const [deleting, setDeleting] = useState<Summary>()
  const picker = useRef<HTMLInputElement>(null)
  const email = user.email ?? ''
  useEffect(() => {
    let ignore = false
    setLoadError('')
    setRows(undefined)
    const timer = window.setTimeout(
      () => {
        list(user.id, view, page, search.trim())
          .then((data) => {
            if (!ignore) {
              if (page && !data.length) setPage(0)
              else setRows(data)
            }
          })
          .catch((cause) => {
            if (!ignore) setLoadError(message(cause))
          })
      },
      search ? 250 : 0,
    )
    return () => {
      ignore = true
      clearTimeout(timer)
    }
  }, [user.id, view, page, search, refresh])

  async function perform(id: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(id)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy('')
    }
  }
  function create() {
    void perform('new', async () => {
      const { empty, untitled } = await import('./content')
      const row = await createDocument({ title: untitled, content: empty })
      setView('My documents')
      enter(row, true)
    })
  }
  function importDoc(file: File) {
    void perform('import', async () => {
      const { importFile } = await import('./importFile')
      const row = await createDocument(await importFile(file))
      setView('My documents')
      enter(row)
    })
  }
  function cancelDelete() {
    if (!busy) {
      setDeleting(undefined)
      setError('')
    }
  }
  const actions = (
    <div className="actions">
      <button className="primary" disabled={!!busy} onClick={create}>
        {busy === 'new' ? <Spinner /> : <Plus />}New document
      </button>
      <button
        className="outline"
        disabled={!!busy}
        onClick={() => {
          setError('')
          setUpload(true)
        }}
      >
        <Upload />
        Import file
      </button>
    </div>
  )

  return (
    <div className="workspace">
      <aside>
        <Brand />
        <div className="profile">
          <Avatar email={email} />
          <span title={email}>{email}</span>
          <button
            className="icon"
            title="Sign out"
            aria-label="Sign out"
            disabled={!!busy}
            onClick={() =>
              perform('out', async () => {
                const { error } = await client!.auth.signOut({ scope: 'local' })
                if (error) throw error
              })
            }
          >
            {busy === 'out' ? <Spinner /> : <LogOut />}
          </button>
        </div>
        {actions}
        <nav aria-label="Documents">
          <small>Workspace</small>
          {(Object.keys(navigation) as View[]).map((item) => {
            const Icon = navigation[item]
            return (
              <button
                key={item}
                aria-current={view === item ? 'page' : undefined}
                onClick={() => {
                  setPage(0)
                  setSearch('')
                  setError('')
                  setView(item)
                }}
              >
                <Icon />
                {item}
              </button>
            )
          })}
        </nav>
      </aside>
      <main className="library">
        <header>
          <h1>{view}</h1>
          <div className="search">
            <Search />
            <input
              aria-label="Search by title"
              type="search"
              placeholder="Search by title"
              value={search}
              maxLength={120}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
            />
          </div>
          <button
            className="icon"
            title="Refresh documents"
            aria-label="Refresh documents"
            disabled={!!busy}
            onClick={() => {
              setRefresh((v) => v + 1)
              setError('')
            }}
          >
            <RefreshCw />
          </button>
        </header>
        {(loadError || (error && !upload && !deleting)) && (
          <div className="banner" role="alert">
            {loadError || error}
            {loadError ? (
              <button onClick={() => setRefresh((v) => v + 1)}>Retry</button>
            ) : (
              <button className="icon" aria-label="Dismiss" onClick={() => setError('')}>
                <X />
              </button>
            )}
          </div>
        )}
        {!rows && !loadError && (
          <div className="loading" role="status">
            <Spinner />
            Loading documents…
          </div>
        )}
        {rows && !rows.length && (
          <div className="empty">
            <img src="/flight.svg" alt="" />
            <h2>
              {search
                ? 'No matches'
                : view === 'Shared with me'
                  ? 'Nothing shared yet'
                  : 'A blank page awaits'}
            </h2>
            <p>
              {search
                ? 'Try another title or clear your search.'
                : view === 'Shared with me'
                  ? 'Documents others share with you will appear here.'
                  : 'Create a document or import your notes to get started.'}
            </p>
            {search && (
              <button className="outline" onClick={() => setSearch('')}>
                Clear search
              </button>
            )}
          </div>
        )}
        {!!rows?.length && (
          <>
            <div className="columns">
              <span>Document name</span>
              <span>Access</span>
              <span>Last edited</span>
            </div>
            {rows.slice(0, pageSize).map((row) => {
              const mine = row.owner_id === user.id
              const date = new Date(row.updated_at)
              return (
                <div className="document-item" key={row.id}>
                  <button
                    className="doc-row"
                    disabled={!!busy}
                    onClick={() => perform(row.id, async () => enter(await openDocument(row.id)))}
                  >
                    <span className="doc-name">
                      <span className={mine ? 'tile' : 'tile shared'}>
                        <FileText />
                      </span>
                      <strong title={row.title}>{row.title}</strong>
                    </span>
                    <span className="access">
                      {mine ? (
                        'Owner'
                      ) : (
                        <>
                          <UsersRound />
                          Shared with me
                        </>
                      )}
                    </span>
                    <time dateTime={row.updated_at}>
                      {dateFormat.format(date)} <span>{timeFormat.format(date)}</span>
                    </time>
                    {busy === row.id ? <Spinner /> : !mine && <ChevronRight />}
                  </button>
                  {mine && busy !== row.id && (
                    <ActionMenu
                      label={'Actions for ' + row.title}
                      trigger={<Ellipsis />}
                      disabled={!!busy}
                    >
                      <button
                        className="danger"
                        onClick={() => {
                          setError('')
                          setDeleting(row)
                        }}
                      >
                        <Trash2 />
                        Delete
                      </button>
                    </ActionMenu>
                  )}
                </div>
              )
            })}
            {(page > 0 || rows.length > pageSize) && (
              <footer className="pages">
                <button
                  className="icon"
                  aria-label="Previous page"
                  disabled={!page}
                  onClick={() => setPage(page - 1)}
                >
                  <ArrowLeft />
                </button>
                Page {page + 1}
                <button
                  className="icon"
                  aria-label="Next page"
                  disabled={rows.length <= pageSize}
                  onClick={() => setPage(page + 1)}
                >
                  <ArrowRight />
                </button>
              </footer>
            )}
          </>
        )}
      </main>
      {deleting && (
        <Dialog title="Delete document?" close={cancelDelete}>
          <p>
            Permanently delete <strong className="delete-title">{deleting.title}</strong> for everyone
            with access? This cannot be undone.
          </p>
          {error && <p role="alert">{error}</p>}
          <footer>
            <button className="outline" disabled={!!busy} onClick={cancelDelete}>
              Cancel
            </button>
            <button
              className="primary destructive"
              disabled={!!busy}
              onClick={() =>
                perform('delete', async () => {
                  await deleteDocument(deleting)
                  setDeleting(undefined)
                  setRefresh((v) => v + 1)
                })
              }
            >
              {busy ? <Spinner /> : <Trash2 />}Delete permanently
            </button>
          </footer>
        </Dialog>
      )}
      {upload && (
        <Dialog
          title="Import a document"
          close={() => {
            if (!busy) {
              setUpload(false)
              setError('')
            }
          }}
        >
          <p>Import UTF-8 text as a new, editable document.</p>
          <input
            ref={picker}
            type="file"
            hidden
            accept=".txt,.md,.markdown"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) importDoc(file)
              e.target.value = ''
            }}
          />
          <button
            className="drop"
            disabled={!!busy}
            onClick={() => picker.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              if (e.dataTransfer.files.length !== 1) setError('Choose one file at a time.')
              else importDoc(e.dataTransfer.files[0])
            }}
          >
            {busy ? <Spinner /> : <FileUp />}
            <strong>{busy ? 'Importing…' : 'Choose a file or drop it here'}</strong>
            <span>.txt, .md, .markdown · Up to 100 KiB</span>
          </button>
          {error && <p role="alert">{error}</p>}
        </Dialog>
      )}
    </div>
  )
}
