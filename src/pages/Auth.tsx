import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { claimErrorKey, errorKey } from '../lib/util'
import { Alert, PasswordInput } from '../components/ui'
import type { AccountType } from '../lib/types'

export function Login() {
  const { t } = useI18n()
  const { signIn, claimAdmin, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const adminMode = params.get('admin') === '1'
  const from = (location.state as { from?: string } | null)?.from ?? '/dashboard'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [claimFailed, setClaimFailed] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (user && !claiming && !claimFailed) navigate(from, { replace: true })
  }, [user, claiming, claimFailed, from, navigate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const withCode = adminMode && code.trim().length > 0
    if (withCode) setClaiming(true)
    const res = await signIn(email.trim(), password)
    if (res.error) {
      setBusy(false)
      setClaiming(false)
      setError(t(errorKey(res.error)))
      return
    }
    if (withCode) {
      const c = await claimAdmin(code.trim())
      setCode('')
      setBusy(false)
      setClaiming(false)
      if (c.ok) {
        navigate('/admin', { replace: true })
        return
      }
      setClaimFailed(t(claimErrorKey(c.error), { minutes: Math.max(1, Math.ceil((c.retryAfter ?? 60) / 60)) }))
      return
    }
    setBusy(false)
  }

  return (
    <div className="container narrow section">
      <div className="card auth-card">
        <h1>{adminMode ? t('admin.access.loginTitle') : t('auth.loginTitle')}</h1>
        {adminMode && <Alert kind="info">{t('admin.access.loginHint')}</Alert>}
        <form onSubmit={onSubmit} className="stack">
          <label>
            {t('auth.email')}
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            {t('auth.password')}
            <PasswordInput autoComplete="current-password" minLength={1} value={password} onChange={setPassword} />
          </label>
          {adminMode && (
            <label>
              {t('admin.access.code')}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                maxLength={80}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX"
              />
              <small className="muted">{t('admin.access.codeHint')}</small>
            </label>
          )}
          {error && <Alert>{error}</Alert>}
          {claimFailed && (
            <>
              <Alert kind="warn">
                {t('admin.access.partialLogin')} {claimFailed}
              </Alert>
              <button type="button" className="btn btn-ghost" onClick={() => navigate(from, { replace: true })}>
                {t('admin.access.continueUser')}
              </button>
            </>
          )}
          <button className="btn btn-primary" disabled={busy || !!claimFailed}>
            {busy ? t('common.loading') : adminMode ? t('admin.access.loginButton') : t('auth.loginButton')}
          </button>
        </form>
        <p className="center-text small">
          <Link to="/forgot-password">{t('auth.forgotLink')}</Link>
        </p>
        <p className="muted center-text">
          {t('auth.noAccount')} <Link to="/signup">{t('nav.signup')}</Link>
        </p>
        <p className="center-text small">
          {adminMode ? (
            <Link to="/login">{t('admin.access.backToUser')}</Link>
          ) : (
            <Link to="/login?admin=1">{t('admin.access.link')}</Link>
          )}
        </p>
      </div>
    </div>
  )
}

export function Signup() {
  const { t, lang } = useI18n()
  const { signUp, claimAdmin, user } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [accountType, setAccountType] = useState<AccountType | ''>('')
  const [agree, setAgree] = useState(false)
  const [wantAdmin, setWantAdmin] = useState(false)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [claimFailed, setClaimFailed] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [confirmSent, setConfirmSent] = useState(false)

  useEffect(() => {
    if (user && !claiming && !claimFailed) navigate('/dashboard', { replace: true })
  }, [user, claiming, claimFailed, navigate])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 6) {
      setError(t('errors.weakPassword'))
      return
    }
    if (!accountType) {
      setError(t('auth.accountTypeRequired'))
      return
    }
    const uname = username.trim().toLowerCase()
    if (uname && !/^[a-z0-9_]{3,24}$/.test(uname)) {
      setError(t('auth.usernameRule'))
      return
    }
    const withCode = wantAdmin && code.trim().length > 0
    setBusy(true)
    if (withCode) setClaiming(true)
    const res = await signUp({ email: email.trim(), password, username: uname, fullName, language: lang, accountType })
    if (res.error) {
      setBusy(false)
      setClaiming(false)
      setError(t(errorKey(res.error)))
      return
    }
    if (res.needsConfirmation) {
      // No session yet, so the code cannot be checked now (and is never kept).
      setBusy(false)
      setClaiming(false)
      setCode('')
      setConfirmSent(true)
      return
    }
    if (withCode) {
      const c = await claimAdmin(code.trim())
      setCode('')
      setBusy(false)
      setClaiming(false)
      if (c.ok) {
        navigate('/admin', { replace: true })
        return
      }
      setClaimFailed(t(claimErrorKey(c.error), { minutes: Math.max(1, Math.ceil((c.retryAfter ?? 60) / 60)) }))
      return
    }
    setBusy(false)
  }

  if (confirmSent) {
    return (
      <div className="container narrow section">
        <div className="card auth-card">
          <h1>{t('auth.checkEmailTitle')}</h1>
          <Alert kind="success">{t('auth.checkEmailText', { email })}</Alert>
          {wantAdmin && <Alert kind="info">{t('admin.access.afterConfirm')}</Alert>}
          <Link to={wantAdmin ? '/login?admin=1' : '/login'} className="btn btn-primary">
            {wantAdmin ? t('admin.access.loginButton') : t('auth.loginButton')}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="container narrow section">
      <div className="card auth-card">
        <h1>{t('auth.signupTitle')}</h1>
        <form onSubmit={onSubmit} className="stack">
          <label>
            {t('auth.fullName')}
            <input type="text" maxLength={80} autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <fieldset className="role-fieldset">
            <legend>{t('auth.accountTypeTitle')}</legend>
            <small className="muted">{t('auth.accountTypeHint')}</small>
            <div className="role-choice-grid">
            {(['buyer', 'developer', 'organization'] as const).map((type) => (
              <label key={type} className={`role-choice ${accountType === type ? 'selected' : ''}`}>
                <input type="radio" name="accountType" value={type} checked={accountType === type} onChange={() => setAccountType(type)} required />
                <span className={`role-icon role-icon-${type}`} aria-hidden="true">
                  {type === 'buyer' ? '🧾' : type === 'developer' ? '💻' : '🏢'}
                </span>
                <span className="role-copy">
                  <strong>{t(`auth.accountType.${type}.title`)}</strong>
                  <small className="muted">{t(`auth.accountType.${type}.text`)}</small>
                </span>
              </label>
            ))}
            </div>
          </fieldset>
          <label>
            {t('auth.username')}
            <input
              type="text"
              maxLength={24}
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Sollvara_user"
            />
            <small className="muted">{t('auth.usernameHint')}</small>
          </label>
          <label>
            {t('auth.email')}
            <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <small className="muted">{t('auth.emailPrivate')}</small>
          </label>
          <label>
            {t('auth.password')}
            <PasswordInput autoComplete="new-password" value={password} onChange={setPassword} />
            <small className="muted">{t('auth.passwordHint')}</small>
          </label>
          <label className="check">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
            <span>{t('auth.agree')}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={wantAdmin} onChange={(e) => setWantAdmin(e.target.checked)} />
            <span>{t('admin.access.toggle')}</span>
          </label>
          {wantAdmin && (
            <label>
              {t('admin.access.code')}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                maxLength={80}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="XXXXXX-XXXXXX-XXXXXX-XXXXXX"
              />
              <small className="muted">{t('admin.access.codeHint')}</small>
            </label>
          )}
          {error && <Alert>{error}</Alert>}
          {claimFailed && (
            <>
              <Alert kind="warn">
                {t('admin.access.partialSignup')} {claimFailed}
              </Alert>
              <button type="button" className="btn btn-ghost" onClick={() => navigate('/profile', { replace: true })}>
                {t('admin.access.continueUser')}
              </button>
            </>
          )}
          <button className="btn btn-primary" disabled={busy || !agree || !!claimFailed}>
            {busy ? t('common.loading') : t('auth.signupButton')}
          </button>
        </form>
        <p className="muted center-text">
          {t('auth.haveAccount')} <Link to="/login">{t('nav.login')}</Link>
        </p>
      </div>
    </div>
  )
}
