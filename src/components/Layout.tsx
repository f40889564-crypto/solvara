import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useI18n, LANGS } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { setDocumentSeo } from '../lib/seo'
import { Alert, Avatar, Spinner } from './ui'

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Sollvara">
      <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#60a5fa" />
            <stop offset="1" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#lg)" />
        <path d="M44 21C39 14 20 15 20 24c0 10 24 6 24 17 0 10-19 11-25 3" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>Sollvara</span>
    </Link>
  )
}

export function Layout() {
  const { t, lang, setLang } = useI18n()
  const { user, profile, isStaff, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [unread, setUnread] = useState(0)

  useEffect(() => {
    const path = location.pathname
    const route = path === '/'
      ? { title: 'Sollvara — Muammodan imkoniyatgacha', description: 'Real muammolarni toping, AI bilan tahlil qiling, jamoa tuzing, yechimni sinang va isbotlangan natijani ishga tushiring.' }
      : path === '/radar' || path.startsWith('/radar/')
        ? { title: 'Real muammolar radari — Sollvara', description: 'Jamiyatdagi real muammolarni ko‘ring, ovoz bering, izoh qoldiring va yechim uchun jamoa toping.' }
        : path === '/connect'
          ? { title: 'Hamkorlar va jamoalar — Sollvara', description: 'Loyiha uchun kerakli ko‘nikma va odamlarni toping yoki mavjud jamoaga qo‘shiling.' }
          : path === '/projects' || path.startsWith('/projects/')
            ? { title: 'Loyihalar — Sollvara', description: 'Muammoga bog‘langan yechim loyihalarini ko‘ring, jamoa tuzing va vazifalarni birga bajaring.' }
            : path === '/organizations' || path.startsWith('/organizations/')
              ? { title: 'Tashkilotlar — Sollvara', description: 'Tashkilotlarni ko‘ring, loyihalarga qo‘shiling va jamiyat muammolarini birga hal qiling.' }
              : path === '/launch' || path.startsWith('/launch/')
                ? { title: 'Ishga tushirilgan yechimlar — Sollvara', description: 'Tekshiruvdan o‘tgan dalillar bilan ishga tushirilgan real yechimlarni ko‘ring.' }
                : path === '/u/' || path.startsWith('/u/')
                  ? { title: 'Foydalanuvchi profili — Sollvara', description: 'Sollvara foydalanuvchisining ochiq profili, muammolari va ishga tushirilgan loyihalari.' }
                  : { title: 'Sollvara — Muammodan imkoniyatgacha', description: 'Real muammolarni toping, AI bilan tahlil qiling, jamoa tuzing, yechimni sinang va isbotlangan natijani ishga tushiring.' }
    const noindex = ['/login', '/signup', '/forgot-password', '/reset-password', '/dashboard', '/chat', '/payments', '/profile', '/notifications', '/admin', '/admin-access', '/radar-new', '/projects-new'].some((p) => path === p || path.startsWith(`${p}/`))
    setDocumentSeo({ ...route, path, noindex })
  }, [location.pathname])

  useEffect(() => {
    setMenuOpen(false)
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && menuOpen) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  useEffect(() => {
    if (!user) {
      setUnread(0)
      return
    }
    let active = true
    void Promise.all([
      supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null),
      supabase
        .from('payment_notifications')
        .select('id', { count: 'exact', head: true })
        .is('read_at', null),
    ]).then(([base, payments]) => {
      if (active) setUnread((base.count ?? 0) + (payments.count ?? 0))
    })
    const channel = supabase
      .channel(`notifications-count:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => {
          if (active) setUnread((c) => c + 1)
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        () => {
          if (active) {
            supabase
              .from('notifications')
              .select('id', { count: 'exact', head: true })
              .is('read_at', null)
              .then(({ count }) => {
                if (active) setUnread(count ?? 0)
              })
          }
        },
      )
    void channel.subscribe()
    const paymentChannel = supabase
      .channel(`payment-notifications-count:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'payment_notifications', filter: `user_id=eq.${user.id}` },
        () => {
          if (active) setUnread((c) => c + 1)
        },
      )
    void paymentChannel.subscribe()
    return () => {
      active = false
      void supabase.removeChannel(channel)
      void supabase.removeChannel(paymentChannel)
    }
  }, [user])

  async function onLang(code: (typeof LANGS)[number]['code']) {
    setLang(code)
    if (user && profile && profile.language !== code) {
      await supabase.from('profiles').update({ language: code }).eq('id', user.id)
    }
  }

  const links = [
    ...(user ? [{ to: '/dashboard', label: t('nav.dashboard') }] : []),
    ...(user ? [{ to: '/chat', label: t('nav.chat') }] : []),
    ...(user ? [{ to: '/payments', label: t('nav.payments') }] : []),
    { to: '/radar', label: t('nav.radar') },
    { to: '/connect', label: t('nav.connect') },
    { to: '/projects', label: t('nav.projects') },
    { to: '/organizations', label: t('nav.organizations') },
    { to: '/launch', label: t('nav.launch') },
  ]

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">
        {t('common.skip')}
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Logo />
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="primary-nav"
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className="sr-only">{t('nav.menu')}</span>
            <span aria-hidden="true">☰</span>
          </button>
          <nav id="primary-nav" className={`primary-nav ${menuOpen ? 'open' : ''}`} aria-label={t('nav.main')}>
            {links.map((l) => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                {l.label}
              </NavLink>
            ))}
            <div className="nav-right">
              <div className="lang-switch" role="group" aria-label={t('nav.language')}>
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    className={l.code === lang ? 'active' : ''}
                    aria-pressed={l.code === lang}
                    onClick={() => void onLang(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              {user ? (
                <>
                  <Link to="/notifications" className="icon-link" aria-label={t('nav.notifications')}>
                    🔔{unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
                  </Link>
                  {isStaff && (
                    <Link to="/admin" className="btn btn-ghost btn-sm">
                      {t('nav.admin')}
                    </Link>
                  )}
                  <Link to="/profile" className="user-chip">
                    <Avatar name={profile?.full_name} username={profile?.username} size={28} />
                    <span>{profile?.username ?? t('nav.profile')}</span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      await signOut()
                      navigate('/')
                    }}
                  >
                    {t('nav.logout')}
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn-ghost btn-sm">
                    {t('nav.login')}
                  </Link>
                  <Link to="/signup" className="btn btn-primary btn-sm">
                    {t('nav.signup')}
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </header>
      <main id="main" className="site-main">
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container footer-inner">
          <div>
            <strong>Sollvara</strong>
            <p className="muted">{t('brand.tagline')}</p>
          </div>
          <p className="muted small">{t('footer.safety')}</p>
        </div>
      </footer>
    </div>
  )
}

export function RequireAuth({ staff = false, admin = false }: { staff?: boolean; admin?: boolean }) {
  const { user, loading, profile, isStaff, isAdmin } = useAuth()
  const { t } = useI18n()
  const location = useLocation()
  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if ((staff || admin) && !profile) return <Spinner />
  if (admin && !isAdmin) return <div className="container"><Alert>{t('errors.forbidden')}</Alert></div>
  if (staff && !isStaff) return <div className="container"><Alert>{t('errors.forbidden')}</Alert></div>
  return <Outlet />
}
