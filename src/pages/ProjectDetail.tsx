import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setDocumentSeo } from '../lib/seo'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey, parseList } from '../lib/util'
import type { Project, ProjectMember, ProjectStatus } from '../lib/types'
import { Alert, Badge, EmptyState, ReportButton, Spinner } from '../components/ui'
import { TeamTab } from '../components/project/TeamTab'
import { TasksTab } from '../components/project/TasksTab'
import { RealityTab } from '../components/project/RealityTab'
import { ProofTab } from '../components/project/ProofTab'
import { projectTone } from './Projects'

type Tab = 'overview' | 'team' | 'tasks' | 'reality' | 'proof' | 'launch'

function Overview({ project, isManager, isOwner, onChanged }: { project: Project; isManager: boolean; isOwner: boolean; onChanged: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [status, setStatus] = useState<ProjectStatus>(project.status)
  const [looking, setLooking] = useState(project.looking_for.join(', '))
  const [visibility, setVisibility] = useState(project.visibility)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)

  async function save() {
    setMsg(null)
    const { error } = await supabase.from('projects').update({ status, looking_for: parseList(looking), visibility }).eq('id', project.id)
    if (error) return setMsg({ kind: 'error', text: t(errorKey(error.message)) })
    setMsg({ kind: 'success', text: t('common.saved') })
    onChanged()
  }

  async function remove() {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error } = await supabase.from('projects').delete().eq('id', project.id)
    if (error) return setMsg({ kind: 'error', text: t(errorKey(error.message)) })
    navigate('/projects')
  }

  return (
    <section className="card stack">
      <p className="prewrap">{project.summary}</p>
      {project.problem_id && (
        <p>
          <Link to={`/radar/${project.problem_id}`}>↗ {t('projects.viewProblem')}</Link>
        </p>
      )}
      {project.looking_for.length > 0 && (
        <div className="row wrap tight">
          <small className="muted">{t('connect.lookingFor')}:</small>
          {project.looking_for.map((s) => (
            <Badge key={s}>{s}</Badge>
          ))}
        </div>
      )}
      {isManager && project.status !== 'launched' && (
        <div className="stack owner-tools">
          <h3>{t('projects.manage')}</h3>
          <div className="grid grid-3">
            <label>
              {t('radar.status')}
              <select value={status} onChange={(e) => setStatus(e.target.value as ProjectStatus)}>
                {(['planning', 'active', 'testing', 'completed', 'archived'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`status.project.${s}`)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('projects.visibility')}
              <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
                <option value="public">{t('projects.public')}</option>
                <option value="private">{t('projects.private')}</option>
              </select>
            </label>
            <label>
              {t('projects.lookingFor')}
              <input value={looking} onChange={(e) => setLooking(e.target.value)} placeholder={t('projects.lookingForHint')} />
            </label>
          </div>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <div className="row">
            <button type="button" className="btn btn-primary" onClick={() => void save()}>
              {t('common.save')}
            </button>
            {isOwner && (
              <button type="button" className="btn btn-danger" onClick={() => void remove()}>
                {t('common.delete')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function LaunchPanel({ project, onChanged }: { project: Project; onChanged: () => void }) {
  const { t } = useI18n()
  const [outcome, setOutcome] = useState(project.outcome ?? '')
  const [counts, setCounts] = useState<{ verified: number; pending: number; total: number } | null>(null)
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const launched = project.status === 'launched'

  useEffect(() => {
    void supabase
      .from('evidence')
      .select('status')
      .eq('project_id', project.id)
      .then(({ data }) => {
        const rows = (data as { status: string }[] | null) ?? []
        setCounts({
          verified: rows.filter((r) => r.status === 'verified').length,
          pending: rows.filter((r) => r.status === 'pending' || r.status === 'needs_info').length,
          total: rows.length,
        })
      })
  }, [project.id])

  async function publish(next: 'launched' | 'completed') {
    setMsg(null)
    const { error } = await supabase
      .from('projects')
      .update({ outcome: outcome.trim() || null, status: next, ...(next === 'launched' ? { visibility: 'public' } : {}) })
      .eq('id', project.id)
    if (error) return setMsg({ kind: 'error', text: t(errorKey(error.message)) })
    setMsg({ kind: 'success', text: next === 'launched' ? t('launch.published') : t('launch.unpublished') })
    onChanged()
  }

  return (
    <section className="card stack">
      <h2>🚀 {t('modules.launch.name')}</h2>
      <p className="muted">{t('launch.intro')}</p>
      {counts && (
        <div className="row wrap">
          <Badge tone={counts.verified > 0 ? 'green' : 'gray'}>{t('launch.verifiedCount', { n: counts.verified })}</Badge>
          <Badge tone="blue">{t('launch.pendingCount', { n: counts.pending })}</Badge>
        </div>
      )}
      {counts && counts.verified === 0 && <Alert kind="warn">{t('launch.noVerified')}</Alert>}
      <label>
        {t('launch.outcome')}
        <textarea value={outcome} rows={6} maxLength={4000} placeholder={t('launch.outcomeHint')} onChange={(e) => setOutcome(e.target.value)} />
      </label>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="row">
        {!launched ? (
          <button type="button" className="btn btn-primary" onClick={() => void publish('launched')}>
            {t('launch.publish')}
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" onClick={() => void publish('launched')}>
              {t('launch.update')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => void publish('completed')}>
              {t('launch.unpublish')}
            </button>
            <Link to={`/launch/${project.id}`} className="btn btn-primary">
              {t('launch.viewPublic')}
            </Link>
          </>
        )}
      </div>
    </section>
  )
}

export default function ProjectDetail() {
  const { id = '' } = useParams()
  const { t } = useI18n()
  const { user, isStaff } = useAuth()
  const [project, setProject] = useState<Project | null>(null)
  const [myRole, setMyRole] = useState<ProjectMember['role'] | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('overview')
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [reqMessage, setReqMessage] = useState('')

  const load = useCallback(async () => {
    const { data } = await supabase.from('projects').select('*').eq('id', id).maybeSingle()
    setProject((data as Project | null) ?? null)
    if (user) {
      const { data: m } = await supabase.from('project_members').select('role').eq('project_id', id).eq('user_id', user.id).maybeSingle()
      setMyRole((m as { role: ProjectMember['role'] } | null)?.role ?? null)
    } else setMyRole(null)
    setLoading(false)
  }, [id, user])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!project) return
    setDocumentSeo({
      title: `${project.title} — Zorvika`,
      description: project.summary,
      path: `/projects/${id}`,
      noindex: project.visibility !== 'public' || project.status === 'archived',
      jsonLd: project.visibility === 'public' ? {
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: project.title,
        description: project.summary,
        url: `https://sollvara.netlify.app/projects/${id}`,
        creator: {
          '@type': 'Organization',
          name: 'Zorvika',
        },
      } : undefined,
    })
  }, [project, id])

  if (loading) return <Spinner />
  if (!project)
    return (
      <div className="container section">
        <EmptyState title={t('projects.notFound')} action={<Link to="/projects" className="btn btn-primary">{t('nav.projects')}</Link>} />
      </div>
    )

  const isMember = myRole !== null
  const isManager = myRole === 'owner' || myRole === 'lead'
  const isOwner = myRole === 'owner'

  async function requestJoin() {
    setMsg(null)
    const { error } = await supabase
      .from('join_requests')
      .insert({ project_id: id, user_id: user!.id, created_by: user!.id, kind: 'request', message: reqMessage.trim() || null })
    setMsg(error ? { kind: 'error', text: t(errorKey(error.message)) } : { kind: 'success', text: t('connect.requestSent') })
  }

  const tabs: { key: Tab; show: boolean }[] = [
    { key: 'overview', show: true },
    { key: 'team', show: true },
    { key: 'tasks', show: isMember },
    { key: 'reality', show: true },
    { key: 'proof', show: isMember || isStaff },
    { key: 'launch', show: isManager },
  ]

  return (
    <div className="container section stack-lg">
      <header className="stack tight">
        <div className="row wrap tight">
          <Badge tone={projectTone(project.status)}>{t(`status.project.${project.status}`)}</Badge>
          {project.visibility === 'private' && <Badge tone="gray">{t('projects.private')}</Badge>}
        </div>
        <h1>{project.title}</h1>
        <div className="row wrap">
          {user && !isMember && project.visibility === 'public' && project.status !== 'archived' && (
            <div className="row wrap grow">
              <input className="grow" value={reqMessage} maxLength={500} placeholder={t('connect.messagePlaceholder')} onChange={(e) => setReqMessage(e.target.value)} />
              <button type="button" className="btn btn-primary" onClick={() => void requestJoin()}>
                {t('connect.requestJoin')}
              </button>
            </div>
          )}
          <ReportButton targetType="project" targetId={project.id} />
        </div>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      </header>

      <div className="tabs" role="tablist">
        {tabs
          .filter((x) => x.show)
          .map((x) => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'active' : ''} onClick={() => setTab(x.key)}>
              {t(`projectTabs.${x.key}`)}
            </button>
          ))}
      </div>

      {tab === 'overview' && <Overview project={project} isManager={isManager} isOwner={isOwner} onChanged={() => void load()} />}
      {tab === 'team' && <TeamTab projectId={id} userId={user?.id ?? null} isManager={isManager} onChanged={() => void load()} />}
      {tab === 'tasks' && user && <TasksTab projectId={id} userId={user.id} />}
      {tab === 'reality' && <RealityTab projectId={id} userId={user?.id ?? null} status={project.status} />}
      {tab === 'proof' && user && <ProofTab projectId={id} userId={user.id} />}
      {tab === 'launch' && isManager && <LaunchPanel project={project} onChanged={() => void load()} />}
    </div>
  )
}
