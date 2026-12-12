import { useEffect, useState } from 'react'
import { UserPlus, X } from 'lucide-react'
import { changeMember, members, message, type Member } from './api'
import { Avatar, Dialog, Spinner } from './ui'

export default function Share({ doc, email, close }: { doc: string; email: string; close: () => void }) {
  const [people, setPeople] = useState<Member[]>()
  const [recipient, setRecipient] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  async function refresh() {
    setError('')
    try {
      setPeople(await members(doc))
    } catch (cause) {
      setPeople(undefined)
      setError(message(cause))
    }
  }
  useEffect(() => {
    void refresh()
  }, [doc])
  async function change(target: { recipient: string } | { editor: string }) {
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await changeMember(doc, target)
      setRecipient('')
      setNotice('recipient' in target ? 'Editor access granted.' : 'Access removed.')
      await refresh()
    } catch (cause) {
      setError(message(cause))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog title="Share document" close={close}>
      <p>Give an existing CoDraft user permission to edit this document.</p>
      <form
        className="invite"
        onSubmit={(e) => {
          e.preventDefault()
          void change({ recipient: recipient.trim() })
        }}
      >
        <input
          type="email"
          aria-label="Editor email"
          maxLength={254}
          required
          value={recipient}
          placeholder="Email address"
          onChange={(e) => setRecipient(e.target.value)}
          disabled={busy}
        />
        <button className="primary" disabled={busy || !people}>
          {busy ? <Spinner /> : <UserPlus />}Add
        </button>
      </form>
      {error && (
        <p role="alert">
          {error}{' '}
          {!people && (
            <button className="outline" onClick={refresh}>
              Retry
            </button>
          )}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <h3>People with access</h3>
      <div className="person">
        <Avatar email={email} />
        <span>{email} (you)</span>
        <small>Owner</small>
      </div>
      {!people && !error && <Spinner />}
      {people?.map((person) => (
        <div key={person.editor_id} className="person">
          <Avatar email={person.email} />
          <span>{person.email}</span>
          <small>Editor</small>
          <button
            className="icon"
            disabled={busy}
            aria-label={'Remove ' + person.email}
            title="Remove access"
            onClick={() => change({ editor: person.editor_id })}
          >
            <X />
          </button>
        </div>
      ))}
    </Dialog>
  )
}
