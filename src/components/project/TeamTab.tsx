import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'
import { errorKey } from '../../lib/util'
import type { JoinRequest, ProjectMember } from '../../lib/types'
import { Alert, Avatar, Badge, Spinner } from '../ui'

interface Props {
  projectId: string
  userId: string | null
  isManager: boolean
  onChanged: () => void
}

export function TeamTab({ projectId, userId, isManager, onChanged }: Props) {
  const { t } = useI18n()
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const { data: m } = await supabase
      .from('project_members')
      .select('project_id,user_id,role,title,profile:profiles!user_id(id,username,full_name,skills)')
      .eq('project_id', projectId)
      .order('created_at')
    setMembers((m as unknown as ProjectMember[] | null) ?? [])
    if (isManager) {
      const { data: r } = await supabase
        .from('join_requests')
        .select('*, profile:profiles!user_id(id,username,full_name,bio,skills)')
        .eq('project_id', projectId)
        .eq('status', 'pending')
        .order('created_at')
      setRequests((r as unknown as JoinRequest[] | null) ?? [])
    }
    setLoading(false)
  }, [projectId, isManager])

  useEffect(() => {
    void load()
  }, [load])

  async function decide(id: string, status: 'accepted' | 'declined' | 'cancelled') {
    setError(null)
    const { error: err } = await supabase.from('join_requests').update({ status }).eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    await load()
    onChanged()
  }

  async function removeMember(uid: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    setError(null)
    const { error: err } = await supabase.from('project_members').delete().eq('project_id', projectId).eq('user_id', uid)
    if (err) return setError(t(errorKey(err.message)))
    await load()
    onChanged()
  }

  if (loading) return <Spinner />

  const incoming = requests.filter((r) => r.kind === 'request')
  const outgoing = requests.filter((r) => r.kind === 'invite')

  return (
    <div className="stack-lg">
      {error && <Alert>{error}</Alert>}
      <section className="card stack">
        <h2>{t('team.members')}</h2>
        <ul className="list-reset stack tight">
          {members.map((m) => (
            <li key={m.user_id} className="row between wrap">
              <div className="row">
                <Avatar name={m.profile?.full_name} username={m.profile?.username} />
                <div>
                  {m.profile ? (
                    <Link to={`/u/${m.profile.username}`}>
                      <strong>{m.profile.full_name || m.profile.username}</strong>
                    </Link>
                  ) : (
                    t('common.unknown')
                  )}
                  <div className="muted small">@{m.profile?.username}</div>
                </div>
                <Badge tone={m.role === 'owner' ? 'green' : 'blue'}>{t(`team.role.${m.role}`)}</Badge>
              </div>
              {m.role !== 'owner' && (isManager || m.user_id === userId) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void removeMember(m.user_id)}>
                  {m.user_id === userId ? t('team.leave') : t('team.remove')}
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isManager && (
        <section className="card stack">
          <h2>{t('team.requests')}</h2>
          {incoming.length === 0 && <p className="muted">{t('team.noRequests')}</p>}
          {incoming.map((r) => (
            <div key={r.id} className="card inner stack tight">
              <div className="row between wrap">
                <div>
                  {r.profile ? (
                    <Link to={`/u/${r.profile.username}`}>
                      <strong>{r.profile.full_name || r.profile.username}</strong>
                    </Link>
                  ) : (
                    t('common.unknown')
                  )}
                  <div className="muted small">@{r.profile?.username}</div>
                </div>
                <div className="row">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => void decide(r.id, 'accepted')}>
                    {t('team.accept')}
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void decide(r.id, 'declined')}>
                    {t('team.decline')}
                  </button>
                </div>
              </div>
              {r.message && <p className="prewrap">{r.message}</p>}
              {(r.profile?.skills?.length ?? 0) > 0 && (
                <div className="row wrap tight">
                  {r.profile!.skills!.map((s) => (
                    <Badge key={s}>{s}</Badge>
                  ))}
                </div>
              )}
            </div>
          ))}
          {outgoing.length > 0 && (
            <>
              <h3>{t('team.invitesSent')}</h3>
              {outgoing.map((r) => (
                <div key={r.id} className="row between wrap">
                  <span>@{r.profile?.username}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void decide(r.id, 'cancelled')}>
                    {t('common.cancel')}
                  </button>
                </div>
              ))}
            </>
          )}
        </section>
      )}
    </div>
  )
}
