import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import type { AppNotification, JoinRequest } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

function target(n: AppNotification): string | null {
  if (n.type === 'new_comment' && n.data.problem_id) return `/radar/${n.data.problem_id}`
  if (n.data.project_id) return `/projects/${n.data.project_id}`
  return null
}

export default function Notifications() {
  const { t, formatDate } = useI18n()
  const { user } = useAuth()
  const [items, setItems] = useState<AppNotification[]>([])
  const [invites, setInvites] = useState<JoinRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    const [n, inv] = await Promise.all([
      supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(50),
      supabase
        .from('join_requests')
        .select('*, project:projects!project_id(id,title)')
        .eq('user_id', user.id)
        .eq('kind', 'invite')
        .eq('status', 'pending'),
    ])
    setItems((n.data as AppNotification[] | null) ?? [])
    setInvites((inv.data as unknown as JoinRequest[] | null) ?? [])
    setLoading(false)
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const n = payload.new as AppNotification
          setItems((prev) => [n, ...prev.filter((i) => i.id !== n.id)].slice(0, 50))
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => {
          const n = payload.new as AppNotification
          setItems((prev) => prev.map((i) => (i.id === n.id ? n : i)))
        },
      )
    void channel.subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [user])

  async function markAll() {
    const { error: err } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
    if (err) return setError(t(errorKey(err.message)))
    await load()
  }

  async function markOne(id: string) {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, read_at: new Date().toISOString() } : x)))
  }

  async function answer(id: string, status: 'accepted' | 'declined') {
    setError(null)
    const { error: err } = await supabase.from('join_requests').update({ status }).eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    await load()
  }

  if (loading) return <Spinner />

  return (
    <div className="container narrow section stack-lg">
      <PageHead
        title={t('notifications.title')}
        actions={
          items.some((i) => !i.read_at) ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void markAll()}>
              {t('notifications.markAll')}
            </button>
          ) : undefined
        }
      />
      {error && <Alert>{error}</Alert>}

      {invites.length > 0 && (
        <section className="card stack">
          <h2>{t('notifications.invites')}</h2>
          {invites.map((r) => (
            <div key={r.id} className="row between wrap">
              <Link to={`/projects/${r.project_id}`}>{r.project?.title ?? t('common.unknown')}</Link>
              <div className="row">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void answer(r.id, 'accepted')}>
                  {t('team.accept')}
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void answer(r.id, 'declined')}>
                  {t('team.decline')}
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {items.length === 0 ? (
        <EmptyState title={t('notifications.none')} />
      ) : (
        <ul className="list-reset stack tight">
          {items.map((n) => {
            const to = target(n)
            return (
              <li key={n.id} className={`card row between wrap ${n.read_at ? 'read' : 'unread'}`}>
                <div>
                  {!n.read_at && <Badge tone="blue">{t('notifications.new')}</Badge>}{' '}
                  {to ? <Link to={to} onClick={() => void markOne(n.id)}>{t(`notifications.types.${n.type}`)}</Link> : t(`notifications.types.${n.type}`)}
                  <div className="muted small">{formatDate(n.created_at)}</div>
                </div>
                {!n.read_at && (
                  <button type="button" className="link-btn" onClick={() => void markOne(n.id)}>
                    {t('notifications.markRead')}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
