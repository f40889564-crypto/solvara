import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import type { Project, PublicProfile } from '../lib/types'
import { Alert, Avatar, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

type Tab = 'people' | 'teams'

interface ManagedProject {
  id: string
  title: string
}

function PersonCard({ p, managed }: { p: PublicProfile; managed: ManagedProject[] }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [projectId, setProjectId] = useState(managed[0]?.id ?? '')
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function invite() {
    if (!projectId || !user) return
    setBusy(true)
    setMsg(null)
    const { error } = await supabase
      .from('join_requests')
      .insert({ project_id: projectId, user_id: p.id, created_by: user.id, kind: 'invite' })
    setBusy(false)
    setMsg(error ? { kind: 'error', text: t(errorKey(error.message)) } : { kind: 'success', text: t('connect.inviteSent') })
  }

  return (
    <li className="card person-card">
      <div className="row">
        <Avatar name={p.full_name} username={p.username} size={44} />
        <div>
          <Link to={`/u/${p.username}`}>
            <strong>{p.full_name || p.username}</strong>
          </Link>
          <div className="muted small">@{p.username}</div>
        </div>
      </div>
      {p.bio && <p className="muted clamp">{p.bio}</p>}
      {(p.skills?.length ?? 0) > 0 && (
        <div className="row wrap tight">
          {p.skills!.slice(0, 8).map((s) => (
            <Badge key={s} tone="blue">
              {s}
            </Badge>
          ))}
        </div>
      )}
      {managed.length > 0 && user?.id !== p.id && (
        <div className="stack tight">
          <div className="row">
            <select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label={t('connect.chooseProject')}>
              {managed.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void invite()}>
              {t('connect.invite')}
            </button>
          </div>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        </div>
      )}
    </li>
  )
}

function TeamCard({ p, pending, onRequested }: { p: Project; pending: boolean; onRequested: () => void }) {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  async function send() {
    if (!user) return navigate('/login', { state: { from: '/connect' } })
    setBusy(true)
    setMsg(null)
    const { error } = await supabase.from('join_requests').insert({
      project_id: p.id,
      user_id: user.id,
      created_by: user.id,
      kind: 'request',
      message: message.trim() || null,
    })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: t(errorKey(error.message)) })
    setMsg({ kind: 'success', text: t('connect.requestSent') })
    setOpen(false)
    onRequested()
  }

  return (
    <li className="card stack tight">
      <div className="row wrap tight">
        <Badge tone="amber">{t(`status.project.${p.status}`)}</Badge>
      </div>
      <h3>
        <Link to={`/projects/${p.id}`}>{p.title}</Link>
      </h3>
      <p className="muted clamp">{p.summary}</p>
      <div className="row wrap tight">
        <small className="muted">{t('connect.lookingFor')}:</small>
        {p.looking_for.map((s) => (
          <Badge key={s} tone="blue">
            {s}
          </Badge>
        ))}
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {pending ? (
        <Badge tone="gray">{t('connect.requestPending')}</Badge>
      ) : open ? (
        <div className="stack tight">
          <textarea rows={3} maxLength={500} value={message} placeholder={t('connect.messagePlaceholder')} onChange={(e) => setMessage(e.target.value)} />
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => void send()}>
              {t('connect.sendRequest')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </button>
          </div>
          <small className="muted">{t('connect.noDm')}</small>
        </div>
      ) : (
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => (user ? setOpen(true) : navigate('/login', { state: { from: '/connect' } }))}>
          {t('connect.requestJoin')}
        </button>
      )}
    </li>
  )
}

export default function Connect() {
  const { t } = useI18n()
  const { user } = useAuth()
  const [tab, setTab] = useState<Tab>('people')
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [skill, setSkill] = useState('')
  const [people, setPeople] = useState<PublicProfile[]>([])
  const [teams, setTeams] = useState<Project[]>([])
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set())
  const [managed, setManaged] = useState<ManagedProject[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setTimeout(() => setTerm(search.trim()), 350)
    return () => clearTimeout(id)
  }, [search])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (tab === 'people') {
      let q = supabase.from('profiles').select('id,username,full_name,bio,skills,country').order('created_at', { ascending: false }).limit(60)
      const safe = term.replace(/[,()%*\\]/g, ' ').trim()
      if (safe) q = q.or(`username.ilike.%${safe}%,full_name.ilike.%${safe}%`)
      if (user) q = q.neq('id', user.id)
      const { data, error: err } = await q
      if (err) setError(t(errorKey(err.message)))
      setPeople((data as PublicProfile[] | null) ?? [])
    } else {
      const { data, error: err } = await supabase
        .from('projects')
        .select('*')
        .eq('visibility', 'public')
        .in('status', ['planning', 'active', 'testing'])
        .order('created_at', { ascending: false })
        .limit(60)
      if (err) setError(t(errorKey(err.message)))
      setTeams(((data as Project[] | null) ?? []).filter((p) => p.looking_for.length > 0))
      if (user) {
        const { data: reqs } = await supabase.from('join_requests').select('project_id').eq('user_id', user.id).eq('status', 'pending').eq('kind', 'request')
        setPendingIds(new Set((reqs ?? []).map((r: { project_id: string }) => r.project_id)))
      }
    }
    setLoading(false)
  }, [tab, term, user, t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!user) {
      setManaged([])
      return
    }
    void supabase
      .from('project_members')
      .select('role, project:projects!project_id(id,title,status)')
      .eq('user_id', user.id)
      .in('role', ['owner', 'lead'])
      .then(({ data }) => {
        const rows = (data as unknown as { project: { id: string; title: string; status: string } | null }[] | null) ?? []
        setManaged(rows.filter((r) => r.project && r.project.status !== 'archived').map((r) => ({ id: r.project!.id, title: r.project!.title })))
      })
  }, [user])

  const filtered = skill.trim()
    ? people.filter((p) => (p.skills ?? []).some((s) => s.toLowerCase().includes(skill.trim().toLowerCase())))
    : people

  return (
    <div className="container section">
      <PageHead title={t('connect.title')} subtitle={t('connect.subtitle')} />
      <div className="tabs" role="tablist">
        {(['people', 'teams'] as Tab[]).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>
            {t(`connect.tab.${k}`)}
          </button>
        ))}
      </div>
      {tab === 'people' && (
        <div className="filters card">
          <label className="grow">
            <span className="sr-only">{t('common.search')}</span>
            <input type="search" value={search} placeholder={t('connect.searchPeople')} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">{t('connect.skill')}</span>
            <input type="search" value={skill} placeholder={t('connect.skillFilter')} onChange={(e) => setSkill(e.target.value)} />
          </label>
        </div>
      )}
      {error && <Alert>{error}</Alert>}
      {loading && <Spinner />}
      {!loading && tab === 'people' && (
        filtered.length === 0 ? (
          <EmptyState title={t('connect.noPeople')} />
        ) : (
          <ul className="grid grid-3 list-reset">
            {filtered.map((p) => (
              <PersonCard key={p.id} p={p} managed={managed} />
            ))}
          </ul>
        )
      )}
      {!loading && tab === 'teams' && (
        teams.length === 0 ? (
          <EmptyState
            title={t('connect.noTeams')}
            hint={t('connect.noTeamsHint')}
            action={
              <Link to={user ? '/projects-new' : '/login'} className="btn btn-primary">
                {t('projects.new')}
              </Link>
            }
          />
        ) : (
          <ul className="grid grid-3 list-reset">
            {teams.map((p) => (
              <TeamCard key={p.id} p={p} pending={pendingIds.has(p.id)} onRequested={() => void load()} />
            ))}
          </ul>
        )
      )}
    </div>
  )
}
