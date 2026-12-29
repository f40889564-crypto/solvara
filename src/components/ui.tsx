import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { errorKey, initials } from '../lib/util'
import type { ReportTarget } from '../lib/types'

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n()
  return (
    <div className="spinner-wrap" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">{label ?? t('common.loading')}</span>
    </div>
  )
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'info' | 'success' | 'warn'; children: ReactNode }) {
  return (
    <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}

export function Avatar({ name, username, size = 36 }: { name?: string | null; username?: string; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden="true">
      {initials(name, username ?? '')}
    </span>
  )
}

export function Badge({ tone = 'blue', children }: { tone?: 'blue' | 'green' | 'amber' | 'red' | 'gray'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function PasswordInput({
  value,
  onChange,
  autoComplete,
  minLength = 6,
}: {
  value: string
  onChange: (v: string) => void
  autoComplete: string
  minLength?: number
}) {
  const { t } = useI18n()
  const [show, setShow] = useState(false)
  return (
    <span className="pw-wrap">
      <input
        type={show ? 'text' : 'password'}
        required
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="pw-toggle"
        aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
        aria-pressed={show}
        onClick={() => setShow((v) => !v)}
      >
        {show ? '🙈' : '👁️'}
      </button>
    </span>
  )
}

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  )
}

export function PageHead({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}

export function ReportButton({ targetType, targetId }: { targetType: ReportTarget; targetId: string }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('spam')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  if (!user) {
    return (
      <Link className="link-btn" to="/login">
        {t('report.button')}
      </Link>
    )
  }

  async function submit() {
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.from('reports').insert({
      reporter_id: user!.id,
      target_type: targetType,
      target_id: targetId,
      reason,
      details: details.trim() || null,
    })
    setBusy(false)
    if (error) {
      setMsg({ kind: 'error', text: t(errorKey(error.message)) })
      return
    }
    setMsg({ kind: 'success', text: t('report.sent') })
    setOpen(false)
    setDetails('')
  }

  return (
    <span className="report-wrap">
      <button type="button" className="link-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {t('report.button')}
      </button>
      {msg && !open && <span className={msg.kind === 'error' ? 'text-error' : 'text-ok'}> {msg.text}</span>}
      {open && (
        <div className="card report-form">
          <label>
            {t('report.reason')}
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {['spam', 'abuse', 'misinformation', 'unsafe', 'privacy', 'other'].map((r) => (
                <option key={r} value={r}>
                  {t(`report.reasons.${r}`)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('report.details')}
            <textarea value={details} maxLength={1000} rows={3} onChange={(e) => setDetails(e.target.value)} />
          </label>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={submit}>
              {t('report.send')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </div>
      )}
    </span>
  )
}
