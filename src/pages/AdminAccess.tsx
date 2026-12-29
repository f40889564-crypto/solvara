import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { claimErrorKey } from '../lib/util'
import { Alert } from '../components/ui'

export default function AdminAccess() {
  const { t } = useI18n()
  const { claimAdmin, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await claimAdmin(code.trim())
    setCode('')
    setBusy(false)
    if (res.ok) return navigate('/admin', { replace: true })
    setError(t(claimErrorKey(res.error), { minutes: Math.max(1, Math.ceil((res.retryAfter ?? 60) / 60)) }))
  }

  if (isAdmin) {
    return (
      <div className="container narrow section">
        <div className="card auth-card">
          <h1>{t('admin.access.title')}</h1>
          <Alert kind="success">{t('admin.access.already')}</Alert>
          <Link to="/admin" className="btn btn-primary">
            {t('nav.admin')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="container narrow section">
      <form className="card auth-card" onSubmit={onSubmit}>
        <h1>{t('admin.access.title')}</h1>
        <p className="muted">{t('admin.access.subtitle')}</p>
        <label>
          {t('admin.access.code')}
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            maxLength={80}
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX"
          />
          <small className="muted">{t('admin.access.codeHint')}</small>
        </label>
        {error && <Alert>{error}</Alert>}
        <button className="btn btn-primary" disabled={busy || code.trim().length === 0}>
          {busy ? t('common.loading') : t('admin.access.submit')}
        </button>
      </form>
    </div>
  )
}
