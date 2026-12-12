import { useEffect, useRef, type ReactNode } from 'react'
import { LoaderCircle, X } from 'lucide-react'

export function Brand() {
  return (
    <div className="brand">
      <img alt="" src="/mark.svg" width="35" height="35" />
      CoDraft
    </div>
  )
}
export function Spinner() {
  return <LoaderCircle aria-hidden className="spin" />
}

export function Dialog({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const modal = ref.current!
    modal.showModal()
    return () => modal.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (event.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Avatar({ email }: { email: string }) {
  return (
    <span className="avatar" aria-hidden>
      {email.slice(0, 1).toUpperCase()}
    </span>
  )
}
