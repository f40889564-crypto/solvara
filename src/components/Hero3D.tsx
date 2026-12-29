import { useRef } from 'react'
import { useI18n } from '../lib/i18n'

const FACES = ['📡', '🧠', '🤝', '🛠️', '🧪', '🛡️']

// Decorative 3D scene for the hero: layered cards + rotating cube that follow the pointer.
export function Hero3D() {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current
    if (!el || e.pointerType === 'touch') return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width - 0.5
    const py = (e.clientY - r.top) / r.height - 0.5
    el.style.setProperty('--ry', `${(px * 18).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-py * 14).toFixed(2)}deg`)
  }
  function onLeave() {
    const el = ref.current
    if (!el) return
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }

  return (
    <div className="h3d" ref={ref} onPointerMove={onMove} onPointerLeave={onLeave} aria-hidden="true">
      <div className="h3d-stage">
        <div className="h3d-orb" />
        <div className="h3d-cube">
          {FACES.map((f, i) => (
            <span key={i} className={`face f${i}`}>
              {f}
            </span>
          ))}
        </div>

        <div className="h3d-card c1">
          <span className="chip">📡 {t('home.hero3d.problemTag')}</span>
          <strong>{t('home.hero3d.problemTitle')}</strong>
          <div className="bars">
            <i />
            <i />
            <i />
          </div>
        </div>

        <div className="h3d-card c2">
          <span className="chip">🧠 {t('home.hero3d.aiTag')}</span>
          <div className="mini-sols">
            <span>1</span>
            <span>2</span>
            <span>3</span>
          </div>
          <small>{t('home.hero3d.aiLine')}</small>
        </div>

        <div className="h3d-card c3">
          <span className="chip">🛡️ {t('home.hero3d.proofTag')}</span>
          <div className="status-flow">
            <b className="s1">{t('home.hero3d.pending')}</b>
            <em>→</em>
            <b className="s2">✓ {t('home.hero3d.verified')}</b>
          </div>
        </div>

        <span className="h3d-example">{t('home.example')}</span>
      </div>
    </div>
  )
}
