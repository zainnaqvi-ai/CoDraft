import { createRoot } from 'react-dom/client'
import { useEffect, useState, lazy, Suspense, Component, type ReactNode } from 'react'
import { ArrowRight, Eye, EyeOff, WifiOff } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { client, configured, type DocumentRow } from './api'
import { Brand, Spinner } from './ui'
import Workspace from './Workspace'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/source-serif-4'
import '@fontsource-variable/source-serif-4/wght-italic.css'
import './styles.css'

const Editor = lazy(() => import('./Editor'))

function SignIn() {
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  return (
    <main className="login">
      <section className="art">
        <Brand />
        <h1>
          A shared space
          <br />
          for <em>better ideas.</em>
        </h1>
        <img src="/flight.svg" alt="" />
      </section>
      <section className="signin">
        <form
          onSubmit={async (event) => {
            event.preventDefault()
            if (!client || busy) return
            const values = new FormData(event.currentTarget)
            setBusy(true)
            setError('')
            try {
              const { error } = await client.auth.signInWithPassword({
                email: String(values.get('email')).trim(),
                password: String(values.get('password')),
              })
              if (error)
                setError(
                  error.status === 429
                    ? 'Too many attempts. Please wait and try again.'
                    : error.status === 400
                      ? 'Check your email and password and try again.'
                      : 'Unable to sign in. Check your connection or workspace setup.',
                )
            } catch {
              setError('Unable to sign in. Please try again.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <h2>Welcome back</h2>
          <p>Sign in to your CoDraft workspace.</p>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            name="email"
            placeholder="you@example.com"
            autoComplete="email"
            required
            maxLength={254}
          />
          <label htmlFor="password">Password</label>
          <div className="password">
            <input
              id="password"
              name="password"
              type={visible ? 'text' : 'password'}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              maxLength={512}
            />
            <button
              type="button"
              className="icon"
              aria-label={visible ? 'Hide password' : 'Show password'}
              onClick={() => setVisible(!visible)}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!configured || busy}>
            Sign in {busy ? <Spinner /> : <ArrowRight />}
          </button>
          {!configured ? (
            <p role="alert">
              Workspace setup required. Add the Supabase URL and publishable key to .env.local as
              described in README, then restart Vite.
            </p>
          ) : (
            <small>Invite only. Use the account provided by your team.</small>
          )}
        </form>
      </section>
    </main>
  )
}

function Session({ user }: { user: User }) {
  const [doc, setDoc] = useState<DocumentRow>()
  const [view, setView] = useState<import('./api').View>('All documents')
  const [fresh, setFresh] = useState(false)
  function enter(row: DocumentRow, created = false) {
    setFresh(created)
    setDoc(row)
    window.scrollTo(0, 0)
  }
  if (doc)
    return (
      <Suspense fallback={<Loading />}>
        <Editor
          key={doc.id}
          row={doc}
          user={user}
          fresh={fresh}
          back={() => setDoc(undefined)}
          openCopy={(row) => {
            setView('My documents')
            enter(row)
          }}
        />
      </Suspense>
    )
  return <Workspace user={user} view={view} setView={setView} enter={enter} />
}

function Loading() {
  return (
    <div className="loading" role="status">
      <Spinner /> Loading workspace…
    </div>
  )
}

function App() {
  const [user, setUser] = useState<User | null | undefined>(configured ? undefined : null)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const auth = client?.auth.onAuthStateChange((_, session) => setUser(session?.user ?? null))
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      auth?.data.subscription.unsubscribe()
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return (
    <>
      {!online && (
        <div className="offline" role="alert">
          <WifiOff /> Offline · Reconnect to sync changes
        </div>
      )}
      {user === undefined ? <Loading /> : user ? <Session key={user.id} user={user} /> : <SignIn />}
    </>
  )
}

class Boundary extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? (
      <main className="loading">
        Couldn’t display the workspace.
        <button className="outline" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}
createRoot(document.getElementById('root')!).render(
  <Boundary>
    <App />
  </Boundary>,
)
