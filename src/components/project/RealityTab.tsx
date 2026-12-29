import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'
import { errorKey } from '../../lib/util'
import type { Feedback, ProjectStatus } from '../../lib/types'
import { Alert, Badge, Spinner } from '../ui'

const OPEN_STATUSES: ProjectStatus[] = ['testing', 'active', 'completed', 'launched']

export function RealityTab({ projectId, userId, status }: { projectId: string; userId: string | null; status: ProjectStatus }) {
  const { t, formatDate } = useI18n()
  const [items, setItems] = useState<Feedback[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState<Feedback['kind']>('test_result')
  const [outcome, setOutcome] = useState('')
  const [rating, setRating] = useState('')
  const [body, setBody] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('feedback')
      .select('*, author:profiles!author_id(id,username,full_name)')
      .eq('project_id', projectId)
      .order('created_at', { ascending: false })
    setItems((data as unknown as Feedback[] | null) ?? [])
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const { error: err } = await supabase.from('feedback').insert({
      project_id: projectId,
      author_id: userId,
      kind,
      outcome: outcome || null,
      rating: rating ? Number(rating) : null,
      body: body.trim(),
    })
    if (err) return setError(t(errorKey(err.message)))
    setBody('')
    setOutcome('')
    setRating('')
    await load()
  }

  async function remove(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error: err } = await supabase.from('feedback').delete().eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    await load()
  }

  if (loading) return <Spinner />

  const count = (o: string) => items.filter((i) => i.outcome === o).length
  const rated = items.filter((i) => i.rating)
  const avg = rated.length ? (rated.reduce((s, i) => s + (i.rating ?? 0), 0) / rated.length).toFixed(1) : null

  return (
    <div className="stack-lg">
      <section className="card stack">
        <h2>{t('modules.reality.name')}</h2>
        <p className="muted">{t('reality.intro')}</p>
        {items.length > 0 ? (
          <div className="row wrap">
            <Badge tone="green">
              {t('reality.worked')}: {count('worked')}
            </Badge>
            <Badge tone="amber">
              {t('reality.partly')}: {count('partly')}
            </Badge>
            <Badge tone="red">
              {t('reality.failed')}: {count('failed')}
            </Badge>
            {avg && <Badge tone="blue">{t('reality.avgRating', { value: avg })}</Badge>}
            <Badge tone="gray">{t('reality.total', { n: items.length })}</Badge>
          </div>
        ) : (
          <p className="muted">{t('reality.none')}</p>
        )}
      </section>

      <section className="card stack">
        {!userId ? (
          <p>
            <Link to="/login">{t('nav.login')}</Link> {t('reality.loginToShare')}
          </p>
        ) : !OPEN_STATUSES.includes(status) ? (
          <Alert kind="info">{t('reality.notYet')}</Alert>
        ) : (
          <form className="stack" onSubmit={submit}>
            <h3>{t('reality.add')}</h3>
            <div className="grid grid-3">
              <label>
                {t('reality.kind')}
                <select value={kind} onChange={(e) => setKind(e.target.value as Feedback['kind'])}>
                  {(['test_result', 'feedback', 'observation'] as const).map((k) => (
                    <option key={k} value={k}>
                      {t(`reality.kinds.${k}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('reality.outcome')}
                <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
                  <option value="">{t('common.none')}</option>
                  {(['worked', 'partly', 'failed'] as const).map((o) => (
                    <option key={o} value={o}>
                      {t(`reality.${o}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('reality.rating')}
                <select value={rating} onChange={(e) => setRating(e.target.value)}>
                  <option value="">{t('common.none')}</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <textarea value={body} required minLength={5} maxLength={3000} rows={4} placeholder={t('reality.bodyPlaceholder')} onChange={(e) => setBody(e.target.value)} />
            {error && <Alert>{error}</Alert>}
            <button className="btn btn-primary">{t('reality.submit')}</button>
          </form>
        )}
      </section>

      <section className="stack">
        {items.map((f) => (
          <div key={f.id} className="card stack tight">
            <div className="row wrap tight">
              <Badge tone="gray">{t(`reality.kinds.${f.kind}`)}</Badge>
              {f.outcome && <Badge tone={f.outcome === 'worked' ? 'green' : f.outcome === 'partly' ? 'amber' : 'red'}>{t(`reality.${f.outcome}`)}</Badge>}
              {f.rating && <Badge tone="blue">★ {f.rating}/5</Badge>}
            </div>
            <p className="prewrap">{f.body}</p>
            <div className="meta">
              {f.author && <Link to={`/u/${f.author.username}`}>@{f.author.username}</Link>}
              <span>{formatDate(f.created_at)}</span>
              {f.author_id === userId && (
                <button type="button" className="link-btn" onClick={() => void remove(f.id)}>
                  {t('common.delete')}
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
