import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import type { Project } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

export function projectTone(s: string): 'blue' | 'green' | 'amber' | 'gray' {
  if (s === 'launched') return 'green'
  if (s === 'testing' || s === 'active') return 'amber'
  if (s === 'archived') return 'gray'
  return 'blue'
}

export default function Projects() {
  const { t, formatDate } = useI18n()
  const { user } = useAuth()
  const [tab, setTab] = useState<'explore' | 'mine'>('explore')
  const [items, setItems] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    void (async () => {
      let rows: Project[] = []
      if (tab === 'mine' && user) {
        const { data, error: err } = await supabase
          .from('project_members')
          .select('project:projects!project_id(*)')
          .eq('user_id', user.id)
        if (err && active) setError(t(errorKey(err.message)))
        rows = ((data as unknown as { project: Project | null }[] | null) ?? []).map((r) => r.project).filter((p): p is Project => !!p)
        rows.sort((a, b) => b.created_at.localeCompare(a.created_at))
      } else {
        const { data, error: err } = await supabase
          .from('projects')
          .select('*')
          .eq('visibility', 'public')
          .neq('status', 'archived')
          .order('created_at', { ascending: false })
          .limit(60)
        if (err && active) setError(t(errorKey(err.message)))
        rows = (data as Project[] | null) ?? []
      }
      if (active) {
        setItems(rows)
        setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [tab, user, t])

  return (
    <div className="container section">
      <PageHead
        title={t('projects.title')}
        subtitle={t('projects.subtitle')}
        actions={
          <Link to={user ? '/projects-new' : '/login'} className="btn btn-primary">
            {t('projects.new')}
          </Link>
        }
      />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'explore'} className={tab === 'explore' ? 'active' : ''} onClick={() => setTab('explore')}>
          {t('projects.explore')}
        </button>
        {user && (
          <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'active' : ''} onClick={() => setTab('mine')}>
            {t('projects.mine')}
          </button>
        )}
      </div>
      {error && <Alert>{error}</Alert>}
      {loading && <Spinner />}
      {!loading && items.length === 0 && (
        <EmptyState
          title={tab === 'mine' ? t('projects.noneMine') : t('projects.none')}
          hint={t('projects.noneHint')}
          action={
            <Link to={user ? '/projects-new' : '/login'} className="btn btn-primary">
              {t('projects.new')}
            </Link>
          }
        />
      )}
      <ul className="grid grid-3 list-reset">
        {items.map((p) => (
          <li key={p.id} className="card stack tight">
            <div className="row wrap tight">
              <Badge tone={projectTone(p.status)}>{t(`status.project.${p.status}`)}</Badge>
              {p.visibility === 'private' && <Badge tone="gray">{t('projects.private')}</Badge>}
            </div>
            <h3>
              <Link to={`/projects/${p.id}`}>{p.title}</Link>
            </h3>
            <p className="muted clamp">{p.summary}</p>
            <small className="muted">{formatDate(p.created_at)}</small>
          </li>
        ))}
      </ul>
    </div>
  )
}
