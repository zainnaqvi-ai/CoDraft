import { useCallback, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState, type Editor as Tiptap } from '@tiptap/react'
import type { User } from '@supabase/supabase-js'
import {
  ArrowLeft,
  Bold,
  Check,
  ChevronDown,
  CloudAlert,
  CloudUpload,
  Download,
  FileText,
  Italic,
  List,
  ListOrdered,
  Printer,
  Redo2,
  Underline,
  Undo2,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { createDocument, message, type DocumentRow } from './api'
import { extensions, untitled } from './content'
import { useSave } from './useSave'
import { ActionMenu, Dialog, Spinner } from './ui'
import { downloadMarkdown, printDocument } from './export'
import Share from './Share'

function Toolbar({ editor }: { editor: Tiptap }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      level: e.getAttributes('heading').level ?? 0,
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      bullets: e.isActive('bulletList'),
      ordered: e.isActive('orderedList'),
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  })
  function tool(name: string, Icon: LucideIcon, run: () => void, active?: boolean, disabled = false) {
    return (
      <button
        type="button"
        className="icon"
        onMouseDown={(e) => e.preventDefault()}
        title={name}
        aria-label={name}
        aria-pressed={active}
        disabled={disabled}
        onClick={run}
      >
        <Icon />
      </button>
    )
  }
  const chain = () => editor.chain().focus()
  return (
    <div className="toolbar" role="group" aria-label="Formatting">
      {tool('Undo', Undo2, () => chain().undo().run(), undefined, !state.undo)}
      {tool('Redo', Redo2, () => chain().redo().run(), undefined, !state.redo)}
      <i />
      <div className="style-select">
        <select
          aria-label="Paragraph style"
          value={state.level}
          onChange={(e) => {
            const level = Number(e.target.value) as 1 | 2 | 3
            if (level) chain().setHeading({ level }).run()
            else chain().setParagraph().run()
          }}
        >
          <option value={0}>Normal text</option>
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              Heading {n}
            </option>
          ))}
        </select>
        <ChevronDown />
      </div>
      <i />
      {tool('Bold', Bold, () => chain().toggleBold().run(), state.bold)}
      {tool('Italic', Italic, () => chain().toggleItalic().run(), state.italic)}
      {tool('Underline', Underline, () => chain().toggleUnderline().run(), state.underline)}
      <i />
      {tool('Bulleted list', List, () => chain().toggleBulletList().run(), state.bullets)}
      {tool('Numbered list', ListOrdered, () => chain().toggleOrderedList().run(), state.ordered)}
    </div>
  )
}

type Props = {
  row: DocumentRow
  user: User
  fresh: boolean
  back: () => void
  openCopy: (row: DocumentRow) => void
}

export default function Editor({ row, user, fresh, back, openCopy }: Props) {
  const owner = row.owner_id === user.id
  const [sharing, setSharing] = useState(false)
  const [discard, setDiscard] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copyError, setCopyError] = useState('')
  const title = useRef<HTMLInputElement>(null)
  const [printTitle, setPrintTitle] = useState(row.title)
  const current = useRef<Tiptap | null>(null)
  const snapshot = useCallback(
    () => ({ title: title.current!.value, content: current.current!.getJSON() }),
    [],
  )
  const save = useSave(row, snapshot)
  const [words, setWords] = useState(0)
  function count(editor: Tiptap) {
    setWords(editor.getText().match(/\S+/g)?.length ?? 0)
  }
  const editor = useEditor({
    immediatelyRender: false,
    extensions,
    content: row.content,
    enableContentCheck: true,
    editorProps: {
      attributes: {
        'aria-label': 'Document body',
        role: 'textbox',
        'aria-multiline': 'true',
        spellcheck: 'true',
      },
    },
    onCreate: ({ editor }) => count(editor),
    onUpdate: ({ editor }) => {
      save.markChanged()
      count(editor)
    },
    shouldRerenderOnTransaction: false,
  })
  current.current = editor
  if (!editor)
    return (
      <div className="loading">
        <Spinner />
        Opening document…
      </div>
    )

  async function leave() {
    setBusy(true)
    if (await save.flush()) back()
    else {
      setBusy(false)
      setDiscard(true)
    }
  }
  async function copy() {
    setBusy(true)
    try {
      const draft = snapshot()
      openCopy(
        await createDocument({ ...draft, title: 'Copy of ' + (draft.title || untitled).slice(0, 112) }),
      )
    } catch (cause) {
      setCopyError(message(cause))
      setBusy(false)
    }
  }

  return (
    <main className="editor">
      <div className="sticky">
        <header className="topbar">
          <button className="back" aria-label="Back to documents" disabled={busy} onClick={leave}>
            <ArrowLeft />
            <img alt="" width="29" height="29" src="/mark.svg" />
            <span>Documents</span>
          </button>
          <button
            className="save"
            disabled={
              busy || save.status === 'Saved' || save.status === 'Saving' || save.status === 'Conflict'
            }
            aria-label="Save now"
            title="Save now (Ctrl or ⌘ + S)"
            onClick={save.flush}
          >
            {save.status === 'Saving' ? (
              <Spinner />
            ) : save.error ? (
              <CloudAlert />
            ) : save.status === 'Saved' ? (
              <Check />
            ) : (
              <CloudUpload />
            )}
            <span role="status">{save.status}</span>
          </button>
          <ActionMenu
            label="Export"
            disabled={busy}
            trigger={
              <>
                <Download />
                <span>Export</span>
                <ChevronDown />
              </>
            }
          >
            <button onClick={() => downloadMarkdown(snapshot())}>
              <FileText />
              Markdown (.md)
            </button>
            <button onClick={() => printDocument(printTitle)}>
              <Printer />
              Print / Save as PDF
            </button>
          </ActionMenu>
          {owner ? (
            <button className="primary" disabled={busy} onClick={() => setSharing(true)}>
              <UsersRound />
              Share
            </button>
          ) : (
            <span className="badge">
              <UsersRound />
              Editor
            </span>
          )}
        </header>
        <div inert={busy}>
          <Toolbar editor={editor} />
        </div>
        {save.error && (
          <div role="alert" className="banner">
            {copyError || save.error}
            {save.status !== 'Conflict' && (
              <button
                disabled={busy}
                onClick={() => {
                  setCopyError('')
                  void save.flush()
                }}
              >
                Retry
              </button>
            )}
            <button disabled={busy} onClick={copy}>
              Save a copy
            </button>
          </div>
        )}
      </div>
      <article
        className="paper"
        inert={busy}
        onClick={(e) => {
          if (e.target === e.currentTarget) editor.commands.focus('end')
        }}
      >
        <h1 className="print-title">{printTitle}</h1>
        <input
          className="title"
          ref={title}
          aria-label="Document title"
          maxLength={120}
          defaultValue={row.title}
          placeholder={untitled}
          autoFocus={fresh}
          onFocus={(e) => {
            if (e.target.value === untitled) e.target.select()
          }}
          onChange={(e) => {
            setPrintTitle(e.target.value.trim() || untitled)
            save.markChanged()
          }}
          onBlur={(e) => {
            e.target.value = e.target.value.trim() || untitled
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              editor.commands.focus('start')
            }
          }}
        />
        <div className="writing">
          {editor.isEmpty && <span className="hint">Start writing…</span>}
          <EditorContent editor={editor} />
        </div>
      </article>
      <footer className="word-count">
        {words} {words === 1 ? 'word' : 'words'}
      </footer>
      {sharing && <Share doc={row.id} email={user.email!} close={() => setSharing(false)} />}
      {discard && (
        <Dialog title="Unsaved changes" close={() => setDiscard(false)}>
          <p>Your latest edits haven’t been saved. Stay here to retry or save a copy.</p>
          <footer>
            <button className="outline" onClick={back}>
              Discard edits
            </button>
            <button className="primary" onClick={() => setDiscard(false)}>
              Keep editing
            </button>
          </footer>
        </Dialog>
      )}
    </main>
  )
}
