import { Link } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { NetworkCanvas } from '../components/NetworkCanvas'
import { Hero3D } from '../components/Hero3D'
import { DemoReel } from '../components/DemoReel'
import { Reveal, Tilt } from '../components/fx'
import './landing.css'

const MODULES = [
  { key: 'radar', icon: '📡', to: '/radar' },
  { key: 'architect', icon: '🧠', to: '/radar' },
  { key: 'connect', icon: '🤝', to: '/connect' },
  { key: 'projects', icon: '🛠️', to: '/projects' },
  { key: 'reality', icon: '🧪', to: '/projects' },
  { key: 'proof', icon: '🛡️', to: '/projects' },
  { key: 'launch', icon: '🚀', to: '/launch' },
  { key: 'admin', icon: '⚙️', to: '/admin' },
] as const

const STEPS = ['discover', 'analyze', 'team', 'build', 'test', 'prove', 'launch'] as const
const PAINS = [
  { key: 'a', icon: '💡' },
  { key: 'b', icon: '🧩' },
  { key: 'c', icon: '🔎' },
] as const
const WHY = [
  { key: 'all', icon: '🧭' },
  { key: 'ai', icon: '🧠' },
  { key: 'honest', icon: '✅' },
  { key: 'safe', icon: '🔒' },
  { key: 'lang', icon: '🌍' },
  { key: 'team', icon: '👥' },
] as const
const WHO = [
  { key: 'students', icon: '🎓' },
  { key: 'teams', icon: '🛠️' },
  { key: 'orgs', icon: '🏛️' },
  { key: 'innovators', icon: '💡' },
] as const
const FAQ = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'] as const

// Optional real video: set VITE_DEMO_VIDEO_URL (a YouTube link) in .env. Nothing is shown when it is not set.
function youtubeEmbed(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    let id = ''
    if (u.hostname === 'youtu.be') id = u.pathname.slice(1)
    else if (u.hostname.endsWith('youtube.com')) id = u.searchParams.get('v') ?? u.pathname.split('/').filter(Boolean).pop() ?? ''
    return /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
  } catch {
    return null
  }
}
const VIDEO = youtubeEmbed(import.meta.env.VITE_DEMO_VIDEO_URL as string | undefined)

export default function Landing() {
  const { t } = useI18n()
  const { user, isStaff } = useAuth()

  const visibleModules = isStaff ? MODULES : MODULES.filter((m) => m.key !== 'admin')

  return (
    <div className="home">
      {/* HERO */}
      <section className="hero2">
        <NetworkCanvas />
        <div className="hero2-glow g1" aria-hidden="true" />
        <div className="hero2-glow g2" aria-hidden="true" />
        <div className="container hero2-grid">
          <div className="hero2-copy">
            <p className="pill">{t('home.hero.eyebrow')}</p>
            <h1>Sollvara — {t('brand.tagline')}</h1>
            <p className="hero2-sub">{t('home.hero.subtitle')}</p>
            <div className="row wrap">
              <Link to="/radar" className="btn btn-glow btn-lg">
                {t('home.hero.ctaPrimary')} →
              </Link>
              <a href="#how" className="btn btn-outline-light btn-lg">
                {t('home.hero.ctaSecondary')}
              </a>
            </div>
            <p className="hero2-note">✓ {t('home.hero.note')}</p>
          </div>
          <Hero3D />
        </div>
        <a href="#what" className="scroll-cue" aria-label={t('home.scroll')}>
          <span />
        </a>
      </section>

      {/* TRUST STRIP */}
      <section className="strip">
        <div className="container strip-inner">
          {(['lang', 'verify', 'privacy', 'safe'] as const).map((k) => (
            <span key={k}>{t(`home.strip.${k}`)}</span>
          ))}
        </div>
      </section>

      {/* WHAT */}
      <section id="what" className="hsec container">
        <div className="what-grid">
          <Reveal>
            <p className="kicker">{t('home.what.kicker')}</p>
            <h2 className="hsec-title left">{t('home.what.title')}</h2>
            <p className="lead">{t('home.what.p1')}</p>
            <p className="lead">{t('home.what.p2')}</p>
          </Reveal>
          <Reveal delay={120}>
            <ul className="what-list">
              {(['b1', 'b2', 'b3', 'b4'] as const).map((b, i) => (
                <li key={b} style={{ transitionDelay: `${i * 90}ms` }}>
                  <span className="tick">✓</span>
                  <span>{t(`home.what.${b}`)}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      {/* PROBLEM */}
      <section className="hsec band">
        <div className="container">
          <Reveal>
            <p className="kicker center">{t('home.pain.kicker')}</p>
            <h2 className="hsec-title">{t('home.pain.title')}</h2>
            <p className="lead center narrow-lead">{t('home.pain.subtitle')}</p>
          </Reveal>
          <div className="grid grid-3 gap-lg">
            {PAINS.map((p, i) => (
              <Reveal key={p.key} delay={i * 110}>
                <Tilt className="glass-card">
                  <span className="big-icon">{p.icon}</span>
                  <h3>{t(`home.pain.items.${p.key}.title`)}</h3>
                  <p>{t(`home.pain.items.${p.key}.text`)}</p>
                </Tilt>
              </Reveal>
            ))}
          </div>
          <Reveal delay={200}>
            <p className="solution-line">→ {t('home.pain.solution')}</p>
          </Reveal>
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="hsec container">
        <Reveal>
          <p className="kicker center">{t('home.how.kicker')}</p>
          <h2 className="hsec-title">{t('home.how.title')}</h2>
        </Reveal>
        <ol className="timeline">
          {STEPS.map((s, i) => (
            <li key={s} className={i % 2 ? 'right' : 'left'}>
              <Reveal delay={60}>
                <Tilt className="step-card">
                  <span className="step-num">{i + 1}</span>
                  <h3>{t(`home.how.steps.${s}.title`)}</h3>
                  <p>{t(`home.how.steps.${s}.text`)}</p>
                </Tilt>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      {/* DEMO */}
      <section className="hsec dark">
        <div className="container">
          <Reveal>
            <p className="kicker center light">{t('home.demo.kicker')}</p>
            <h2 className="hsec-title light">{t('home.demo.title')}</h2>
            <p className="lead center narrow-lead light">{t('home.demo.subtitle')}</p>
          </Reveal>
          <Reveal delay={120}>
            <DemoReel />
          </Reveal>
          {VIDEO && (
            <Reveal delay={160}>
              <h3 className="video-title">{t('home.demo.videoTitle')}</h3>
              <div className="video-frame">
                <iframe
                  src={VIDEO}
                  title={t('home.demo.videoTitle')}
                  loading="lazy"
                  allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              </div>
            </Reveal>
          )}
        </div>
      </section>

      {/* MODULES */}
      <section className="hsec container">
        <Reveal>
          <p className="kicker center">{t('home.modules.kicker')}</p>
          <h2 className="hsec-title">{t('landing.modulesTitle')}</h2>
        </Reveal>
        <div className="grid grid-4 gap-lg">
          {visibleModules.map((m, i) => (
            <Reveal key={m.key} delay={(i % 4) * 90}>
              <Tilt className="mod-card">
                <Link to={m.to}>
                  <span className="mod-icon" aria-hidden="true">
                    {m.icon}
                  </span>
                  <h3>{t(`modules.${m.key}.name`)}</h3>
                  <p>{t(`modules.${m.key}.text`)}</p>
                  <span className="mod-go">{t('home.modules.open')} →</span>
                </Link>
              </Tilt>
            </Reveal>
          ))}
        </div>
      </section>

      {/* WHY */}
      <section className="hsec band">
        <div className="container">
          <Reveal>
            <p className="kicker center">{t('home.why.kicker')}</p>
            <h2 className="hsec-title">{t('home.why.title')}</h2>
          </Reveal>
          <div className="grid grid-3 gap-lg">
            {WHY.map((w, i) => (
              <Reveal key={w.key} delay={(i % 3) * 100}>
                <Tilt className="why-card">
                  <span className="why-icon">{w.icon}</span>
                  <h3>{t(`home.why.items.${w.key}.title`)}</h3>
                  <p>{t(`home.why.items.${w.key}.text`)}</p>
                </Tilt>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* WHO */}
      <section className="hsec container">
        <Reveal>
          <p className="kicker center">{t('home.who.kicker')}</p>
          <h2 className="hsec-title">{t('home.who.title')}</h2>
        </Reveal>
        <div className="grid grid-4 gap-lg">
          {WHO.map((w, i) => (
            <Reveal key={w.key} delay={i * 90}>
              <div className="who-card">
                <span className="who-icon">{w.icon}</span>
                <h3>{t(`home.who.items.${w.key}.title`)}</h3>
                <p>{t(`home.who.items.${w.key}.text`)}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="hsec band">
        <div className="container faq-wrap">
          <Reveal>
            <p className="kicker center">{t('home.faq.kicker')}</p>
            <h2 className="hsec-title">{t('home.faq.title')}</h2>
          </Reveal>
          <div className="faq">
            {FAQ.map((q, i) => (
              <Reveal key={q} delay={i * 60}>
                <details>
                  <summary>{t(`home.faq.items.${q}.q`)}</summary>
                  <p>{t(`home.faq.items.${q}.a`)}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="final">
        <NetworkCanvas />
        <div className="container center-text final-inner">
          <Reveal>
            <h2>{t('home.final.title')}</h2>
            <p>{t('home.final.text')}</p>
            <div className="row wrap center">
              <Link to="/radar" className="btn btn-glow btn-lg">
                {t('home.hero.ctaPrimary')} →
              </Link>
              {!user ? (
                <Link to="/signup" className="btn btn-outline-light btn-lg">
                  {t('landing.ctaJoin')}
                </Link>
              ) : (
                <Link to="/radar-new" className="btn btn-outline-light btn-lg">
                  {t('landing.ctaSubmit')}
                </Link>
              )}
            </div>
          </Reveal>
        </div>
      </section>
    </div>
  )
}
