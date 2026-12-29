import { useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n'

const SCENES = ['radar', 'ai', 'team', 'proof', 'launch'] as const
type Scene = (typeof SCENES)[number]
const ICONS: Record<Scene, string> = { radar: '📡', ai: '🧠', team: '🤝', proof: '🛡️', launch: '🚀' }
const DURATION = 5400

function SceneBody({ scene }: { scene: Scene }) {
  const { t } = useI18n()
  const k = (x: string) => t(`home.demo.scenes.${scene}.${x}`)

  if (scene === 'radar')
    return (
      <div className="sc sc-radar">
        {(['a', 'b', 'c'] as const).map((x, n) => (
          <div key={x} className="sc-row" style={{ animationDelay: `${n * 160}ms` }}>
            <span className={`sc-vote ${n === 0 ? 'hot' : ''}`}>▲</span>
            <div className="grow">
              <strong>{k(x)}</strong>
              <div className="sc-line">
                <i style={{ width: n === 0 ? '78%' : n === 1 ? '52%' : '34%' }} />
              </div>
            </div>
          </div>
        ))}
      </div>
    )

  if (scene === 'ai')
    return (
      <div className="sc sc-ai">
        {(['a', 'b', 'c'] as const).map((x, n) => (
          <div key={x} className="sc-sol" style={{ animationDelay: `${n * 260}ms` }}>
            <span className="sc-num">{n + 1}</span>
            <strong>{k(x)}</strong>
            <div className="sc-meter">
              <i style={{ width: n === 0 ? '82%' : n === 1 ? '64%' : '45%', animationDelay: `${n * 260 + 300}ms` }} />
            </div>
          </div>
        ))}
        <div className="sc-road">{k('text')}</div>
      </div>
    )

  if (scene === 'team')
    return (
      <div className="sc sc-team">
        <div className="sc-people">
          {(['a', 'b', 'c'] as const).map((x, n) => (
            <div key={x} className="sc-person" style={{ animationDelay: `${n * 420}ms` }}>
              <span className="sc-avatar">{k(x).slice(0, 1)}</span>
              <small>{k(x)}</small>
              <b className="sc-ok" style={{ animationDelay: `${n * 420 + 500}ms` }}>✓</b>
            </div>
          ))}
        </div>
        <div className="sc-road">{k('text')}</div>
      </div>
    )

  if (scene === 'proof')
    return (
      <div className="sc sc-proof">
        <div className="sc-file">
          <span>📎</span>
          <strong>{k('a')}</strong>
        </div>
        <div className="sc-status">
          <b className="st1">{k('b')}</b>
          <b className="st2">🔍</b>
          <b className="st3">✓ {k('c')}</b>
        </div>
        <div className="sc-road">{k('text')}</div>
      </div>
    )

  return (
    <div className="sc sc-launch">
      <div className="sc-rocket">🚀</div>
      <div className="sc-outcome">
        <strong>{k('a')}</strong>
        <div className="sc-line">
          <i style={{ width: '88%' }} />
        </div>
        <div className="sc-line">
          <i style={{ width: '64%' }} />
        </div>
        <small>{k('b')}</small>
      </div>
      <div className="sc-road">{k('text')}</div>
    </div>
  )
}

// Auto-playing, code-drawn walkthrough of the product flow (an illustration, not real data).
export function DemoReel() {
  const { t } = useI18n()
  const [i, setI] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return
    const id = setTimeout(() => setI((x) => (x + 1) % SCENES.length), DURATION)
    return () => clearTimeout(id)
  }, [i, paused])

  const scene = SCENES[i]

  return (
    <div className="reel" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)}>
      <div className="reel-tabs" role="tablist" aria-label={t('home.demo.title')}>
        {SCENES.map((s, n) => (
          <button key={s} role="tab" aria-selected={n === i} className={n === i ? 'active' : ''} onClick={() => setI(n)}>
            <span aria-hidden="true">{ICONS[s]}</span>
            <span>{t(`home.demo.scenes.${s}.label`)}</span>
          </button>
        ))}
      </div>
      <div className="reel-window">
        <div className="reel-bar">
          <span />
          <span />
          <span />
          <em>sollvara.netlify.app / {scene}</em>
        </div>
        <div className="reel-body">
          <h3 key={`h-${scene}`} className="reel-head">
            {t(`home.demo.scenes.${scene}.heading`)}
          </h3>
          <SceneBody key={scene} scene={scene} />
        </div>
        <div className="reel-progress" aria-hidden="true">
          <i key={`${i}-${paused}`} style={{ animationDuration: `${DURATION}ms`, animationPlayState: paused ? 'paused' : 'running' }} className={paused ? 'paused' : ''} />
        </div>
      </div>
      <p className="reel-note">{t('home.demo.note')}</p>
    </div>
  )
}
