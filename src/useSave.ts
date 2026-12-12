import { useCallback, useEffect, useRef, useState } from 'react'
import { Conflict, message, saveDocument, type DocumentRow } from './api'
import type { Draft } from './content'

type Status = 'Saved' | 'Unsaved' | 'Saving' | 'Save failed' | 'Conflict'

export function useSave(row: DocumentRow, snapshot: () => Draft) {
  const [status, setStatus] = useState<Status>('Saved')
  const [error, setError] = useState('')
  const revision = useRef(row.revision)
  const changed = useRef(0)
  const saved = useRef(0)
  const timer = useRef<number>(0)
  const running = useRef<Promise<boolean> | null>(null)
  const conflict = useRef(false)

  // One writer per mounted document. A send can only acknowledge its own snapshot.
  const flush = useCallback((): Promise<boolean> => {
    clearTimeout(timer.current)
    if (running.current) return running.current
    if (conflict.current) return Promise.resolve(false)
    async function drain() {
      try {
        while (saved.current !== changed.current) {
          const version = changed.current
          setError('')
          setStatus('Saving')
          if (!navigator.onLine) throw Error()
          revision.current = await saveDocument(row.id, revision.current, snapshot())
          saved.current = version
        }
        setStatus('Saved')
        return true
      } catch (cause) {
        conflict.current = cause instanceof Conflict
        setStatus(conflict.current ? 'Conflict' : 'Save failed')
        setError(message(cause))
        return false
      }
    }
    running.current = drain().finally(() => {
      running.current = null
    })
    return running.current
  }, [row.id, snapshot])

  const markChanged = useCallback(() => {
    changed.current++
    if (conflict.current) return
    setStatus('Unsaved')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 850)
  }, [flush])

  useEffect(() => {
    function warn(e: BeforeUnloadEvent) {
      if (changed.current !== saved.current) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    function saveKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void flush()
      }
    }
    function hide() {
      if (document.hidden) void flush()
    }
    window.addEventListener('beforeunload', warn)
    window.addEventListener('keydown', saveKey)
    window.addEventListener('online', flush)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer.current)
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('keydown', saveKey)
      window.removeEventListener('online', flush)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [flush])
  return { markChanged, flush, status, error }
}
