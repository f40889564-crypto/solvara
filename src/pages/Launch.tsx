import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { errorKey } from '../lib/util'
import type { Project } from '../lib/types'
import { Alert, EmptyState, PageHead, Spinner } from '../components/ui'

export default function Launch() {
  const { t, formatDate } = useI18n()
  const [items, setItems] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void supabase
      .from('projects')
      .select('*')
      .eq('status', 'launched')
      .eq('visibility', 'public')
      .order('launched_at', { ascending: false })
      .limit(60)
      .then(({ data, error: err }) => {
        if (err) setError(t(errorKey(err.message)))
        setItems((data as Project[] | null) ?? [])
        setLoading(false)
      })
  }, [t])

  return (
    <div className="container section">
      <PageHead title={t('launch.title')} subtitle={t('launch.subtitle')} />
      {error && <Alert>{error}</Alert>}
      {loading && <Spinner />}
      {!loading && items.length === 0 && <EmptyState title={t('launch.none')} hint={t('launch.noneHint')} />}
      <ul className="grid grid-3 list-reset">
        {items.map((p) => (
          <li key={p.id} className="card stack tight">
            <h3>
              <Link to={`/launch/${p.id}`}>{p.title}</Link>
            </h3>
            <p className="muted clamp">{p.outcome || p.summary}</p>
            {p.launched_at && <small className="muted">{formatDate(p.launched_at)}</small>}
          </li>
        ))}
      </ul>
    </div>
  )
}
