import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import { Alert, PasswordInput, Spinner } from '../components/ui'

export function ForgotPassword() {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setBusy(false)
    // The same answer is shown whether or not the email exists, so nobody can probe which emails are registered.
    if (err && !/not found|no user/i.test(err.message)) return setError(t(errorKey(err.message)))
    setSent(true)
  }

  return (
    <div className="container narrow section">
      <div className="card auth-card">
        <h1>{t('auth.forgotTitle')}</h1>
        {sent ? (
          <>
            <Alert kind="success">{t('auth.forgotSent')}</Alert>
            <Link to="/login" className="btn btn-primary">
              {t('auth.loginButton')}
            </Link>
          </>
        ) : (
          <form onSubmit={onSubmit} className="stack">
            <p className="muted">{t('auth.forgotText')}</p>
            <label>
              {t('auth.email')}
              <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {error && <Alert>{error}</Alert>}
            <button className="btn btn-primary" disabled={busy}>
              {busy ? t('common.loading') : t('auth.sendLink')}
            </button>
            <p className="center-text small">
              <Link to="/login">{t('auth.backToLogin')}</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

export function ResetPassword() {
  const { t } = useI18n()
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 6) return setError(t('errors.weakPassword'))
    if (password !== confirm) return setError(t('auth.passwordMismatch'))
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) return setError(t(errorKey(err.message)))
    navigate('/radar', { replace: true })
  }

  if (loading) return <Spinner />

  if (!user) {
    return (
      <div className="container narrow section">
        <div className="card auth-card">
          <h1>{t('auth.resetTitle')}</h1>
          <Alert kind="warn">{t('auth.resetInvalid')}</Alert>
          <Link to="/forgot-password" className="btn btn-primary">
            {t('auth.sendLink')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="container narrow section">
      <form className="card auth-card stack" onSubmit={onSubmit}>
        <h1>{t('auth.resetTitle')}</h1>
        <label>
          {t('auth.newPassword')}
          <PasswordInput autoComplete="new-password" value={password} onChange={setPassword} />
          <small className="muted">{t('auth.passwordHint')}</small>
        </label>
        <label>
          {t('auth.confirmPassword')}
          <PasswordInput autoComplete="new-password" value={confirm} onChange={setConfirm} />
        </label>
        {error && <Alert>{error}</Alert>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t('common.loading') : t('auth.resetButton')}
        </button>
      </form>
    </div>
  )
}
