import { useEffect, useRef } from 'react'
import { ChevronDown, LoaderCircle, X } from 'lucide-react'

export function Button({ variant = 'secondary', size = 'normal', loading, disabled, children, className = '', ...props }) {
  return <button type="button" {...props} disabled={disabled || loading} aria-busy={loading}
    className={`button button--${variant} button--${size} ${className}`}>
    {loading && <LoaderCircle className="spinner" size={17} aria-hidden="true" />}{children}
  </button>
}

export function IconButton({ label, children, ...props }) {
  return <Button size="icon" aria-label={label} title={label} {...props}>{children}</Button>
}

export function Select({ children, ...props }) {
  return <span className="select"><select {...props}>{children}</select><ChevronDown size={15} aria-hidden="true" /></span>
}

export function Toggle({ checked, children, onChange }) {
  return <label className="toggle"><input type="checkbox" role="switch" checked={checked} onChange={onChange} />
    <span className="switch-track" />{children}</label>
}

export function Checkbox({ children, ...props }) {
  return <label className="checkbox"><input type="checkbox" {...props} />{children}</label>
}

export function Tabs({ items, value, onChange, label }) {
  return <div className="tabs" role="group" aria-label={label}>
    {items.map(item => <Button key={item.id} variant="ghost" aria-pressed={item.id === value}
      onClick={() => onChange(item.id)}>{item.label}</Button>)}
  </div>
}

export function Dropdown({ label, children }) {
  const ref = useRef(null)
  return <details ref={ref} className="dropdown" onKeyDown={event => {
    if (event.key === 'Escape') {
      ref.current.open = false
      ref.current.querySelector('summary').focus()
    }
  }}>
    <summary className="button button--secondary">{label}<ChevronDown size={15} /></summary>
    <div className="dropdown-options" onClick={event => {
      if (event.target.closest('button')) ref.current.open = false
    }}>{children}</div>
  </details>
}

export function Modal({ title, children, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  function close() {
    ref.current.close()
    onClose()
  }
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={event => { event.preventDefault(); close() }}
    onClick={event => { if (event.target === event.currentTarget) close() }}>
    <section className="modal-body">
      <header><h2>{title}</h2><IconButton label="Close dialog" variant="ghost" onClick={close}><X size={19} /></IconButton></header>
      {children}
    </section>
  </dialog>
}

export function Confirmation({ title, message, action, onConfirm, onClose }) {
  return <Modal title={title} onClose={onClose}><p>{message}</p>
    <div className="modal-actions"><Button onClick={onClose}>Cancel</Button>
      <Button variant="danger" onClick={onConfirm}>{action}</Button></div>
  </Modal>
}

export const Notification = ({ children }) => <div className="notification" role="status">{children}</div>
export const Tooltip = ({ text, children }) => <span className="tooltip" title={text}>{children}</span>
export const LoadingIndicator = () => <span role="status" aria-label="Loading"><LoaderCircle className="spinner" size={21} /></span>
