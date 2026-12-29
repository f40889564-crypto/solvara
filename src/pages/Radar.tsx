import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { useCategories, useProblemMarks } from '../lib/hooks'
import { errorKey } from '../lib/util'
import type { Problem } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

const PAGE = 12
const SELECT =
  'id,author_id,category_id,title,description,country,city,status,votes_count,comments_count,created_at,author:profiles!author_id(id,username,full_name)'

export function statusTone(s: string): 'blue' | 'green' | 'amber' | 'gray' | 'red' {
  if (s === 'solved') return 'green'
  if (s === 'in_progress') return 'amber'
  if (s === 'archived') return 'gray'
  if (s === 'hidden') return 'red'
  return 'blue'
}

export default function Radar() {
  const { t, categoryName, formatDate } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { categories } = useCategories()
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState<'new' | 'top'>('new')
  const [items, setItems] = useState<Problem[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const { voted, saved, toggleVote, toggleSave } = useProblemMarks(items.map((p) => p.id))

  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 350)
    return () => clearTimeout(id)
  }, [search])

  const load = useCallback(
    async (offset: number) => {
      setLoading(true)
      setError(null)
      let q = supabase.from('problems').select(SELECT, { count: 'exact' })
      if (category) q = q.eq('category_id', category)
      if (status) q = q.eq('status', status)
      if (term) q = q.textSearch('search', term, { type: 'websearch', config: 'simple' })
      q = sort === 'top' ? q.order('votes_count', { ascending: false }).order('created_at', { ascending: false }) : q.order('created_at', { ascending: false })
      const { data, count, error: err } = await q.range(offset, offset + PAGE - 1)
      setLoading(false)
      if (err) {
        setError(t(errorKey(err.message)))
        return
      }
      const rows = (data as unknown as Problem[]) ?? []
      setItems((prev) => (offset === 0 ? rows : [...prev, ...rows]))
      setTotal(count ?? 0)
    },
    [category, status, term, sort, t],
  )

  useEffect(() => {
    void load(0)
  }, [load])

  async function onVote(p: Problem) {
    if (!user) return navigate('/login', { state: { from: '/radar' } })
    const res = await toggleVote(p.id)
    if (res.error) return setError(t(errorKey(res.error)))
    setItems((prev) => prev.map((x) => (x.id === p.id ? { ...x, votes_count: Math.max(0, x.votes_count + res.delta) } : x)))
  }

  async function onSave(p: Problem) {
    if (!user) return navigate('/login', { state: { from: '/radar' } })
    const res = await toggleSave(p.id)
    if (res.error) setError(t(errorKey(res.error)))
  }

  const catById = new Map(categories.map((c) => [c.id, c]))

  return (
    <div className="container section">
      <PageHead
        title={t('radar.title')}
        subtitle={t('radar.subtitle')}
        actions={
          <Link to={user ? '/radar-new' : '/login'} className="btn btn-primary">
            {t('radar.submit')}
          </Link>
        }
      />

      <div className="filters card">
        <label className="grow">
          <span className="sr-only">{t('common.search')}</span>
          <input type="search" placeholder={t('radar.searchPlaceholder')} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label>
          <span className="sr-only">{t('radar.category')}</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">{t('radar.allCategories')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">{t('radar.status')}</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('radar.allStatuses')}</option>
            {['open', 'in_progress', 'solved', 'archived'].map((s) => (
              <option key={s} value={s}>
                {t(`status.problem.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">{t('radar.sort')}</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as 'new' | 'top')}>
            <option value="new">{t('radar.sortNew')}</option>
            <option value="top">{t('radar.sortTop')}</option>
          </select>
        </label>
      </div>

      {error && <Alert>{error}</Alert>}

      {items.length === 0 && !loading && !error && (
        <EmptyState
          title={t('radar.emptyTitle')}
          hint={t('radar.emptyHint')}
          action={
            <Link to={user ? '/radar-new' : '/login'} className="btn btn-primary">
              {t('radar.submit')}
            </Link>
          }
        />
      )}

      <ul className="list">
        {items.map((p) => (
          <li key={p.id} className="card problem-card">
            <div className="vote-col">
              <button
                type="button"
                className={`vote-btn ${voted.has(p.id) ? 'on' : ''}`}
                aria-pressed={voted.has(p.id)}
                aria-label={t('radar.vote')}
                onClick={() => void onVote(p)}
              >
                ▲
              </button>
              <strong>{p.votes_count}</strong>
            </div>
            <div className="grow">
              <div className="row wrap tight">
                <Badge tone={statusTone(p.status)}>{t(`status.problem.${p.status}`)}</Badge>
                {p.category_id && catById.get(p.category_id) && <Badge tone="gray">{categoryName(catById.get(p.category_id))}</Badge>}
              </div>
              <h3>
                <Link to={`/radar/${p.id}`}>{p.title}</Link>
              </h3>
              <p className="muted clamp">{p.description}</p>
              <div className="meta">
                <span>
                  {p.author ? (
                    <Link to={`/u/${p.author.username}`}>@{p.author.username}</Link>
                  ) : (
                    t('common.unknown')
                  )}
                </span>
                <span>{formatDate(p.created_at)}</span>
                {(p.city || p.country) && <span>📍 {[p.city, p.country].filter(Boolean).join(', ')}</span>}
                <span>💬 {p.comments_count}</span>
                <button type="button" className="link-btn" aria-pressed={saved.has(p.id)} onClick={() => void onSave(p)}>
                  {saved.has(p.id) ? t('radar.saved') : t('radar.save')}
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>

      {loading && <Spinner />}
      {!loading && items.length < total && (
        <div className="center-text">
          <button type="button" className="btn btn-ghost" onClick={() => void load(items.length)}>
            {t('common.loadMore')}
          </button>
        </div>
      )}
    </div>
  )
}
