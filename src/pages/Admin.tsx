import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { useCategories } from '../lib/hooks'
import { errorKey } from '../lib/util'
import type { AuditLog, Evidence, EvidenceStatus, Problem, Profile, Project, ProjectStatus, Report, ReportStatus } from '../lib/types'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { evidenceTone, openEvidenceFile } from '../components/project/ProofTab'
import AdminPayments from './AdminPayments'

type Tab = 'overview' | 'users' | 'problems' | 'projects' | 'reports' | 'evidence' | 'payments' | 'categories' | 'security' | 'audit'

function useNotice() {
  const { t } = useI18n()
  const [notice, setNotice] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const fail = (m: string) => setNotice({ kind: 'error', text: t(errorKey(m)) })
  const ok = () => setNotice({ kind: 'success', text: t('common.saved') })
  return { notice, fail, ok, set: setNotice, clear: () => setNotice(null) }
}

function Overview() {
  const { t } = useI18n()
  const [counts, setCounts] = useState<Record<string, number>>({})
  useEffect(() => {
    const c = (table: string, apply?: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => {
      const q = base(table)
      return (apply ? apply(q) : q).then((r) => r.count ?? 0)
    }
    function base(table: string) {
      return supabase.from(table).select('id', { count: 'exact', head: true })
    }
    void Promise.all([
      c('profiles'),
      c('problems'),
      c('projects'),
      c('reports', (q) => q.eq('status', 'open')),
      c('evidence', (q) => q.in('status', ['pending', 'needs_info'])),
    ]).then(([users, problems, projects, reports, evidence]) => setCounts({ users, problems, projects, reports, evidence }))
  }, [])
  const keys = ['users', 'problems', 'projects', 'reports', 'evidence'] as const
  return (
    <div className="stack-lg">
      <div className="grid grid-3">
        {keys.map((k) => (
          <div key={k} className="card stat">
            <strong>{counts[k] ?? '…'}</strong>
            <span className="muted">{t(`admin.stats.${k}`)}</span>
          </div>
        ))}
      </div>
      <RecentActivity />
    </div>
  )
}

function Users() {
  const { t } = useI18n()
  const { isAdmin, user } = useAuth()
  const { notice, fail, ok } = useNotice()
  const [rows, setRows] = useState<Profile[]>([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    let query = supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(50)
    const safe = q.replace(/[,()%*\\]/g, ' ').trim()
    if (safe) query = query.ilike('username', `%${safe}%`)
    const { data } = await query
    setRows((data as Profile[] | null) ?? [])
    setLoading(false)
  }, [q])

  useEffect(() => {
    void load()
  }, [load])

  async function patch(id: string, values: Partial<Pick<Profile, 'role' | 'is_banned'>>) {
    const { error } = await supabase.from('profiles').update(values).eq('id', id)
    if (error) return fail(error.message)
    ok()
    await load()
  }

  return (
    <div className="stack">
      <input type="search" value={q} placeholder={t('admin.searchUsers')} onChange={(e) => setQ(e.target.value)} />
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      {loading ? (
        <Spinner />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>{t('auth.username')}</th>
                <th>{t('admin.role')}</th>
                <th>{t('admin.banned')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id}>
                  <td>
                    <Link to={`/u/${u.username}`}>@{u.username}</Link>
                  </td>
                  <td>
                    <select value={u.role} disabled={!isAdmin || u.id === user?.id} onChange={(e) => void patch(u.id, { role: e.target.value as Profile['role'] })}>
                      {(['user', 'moderator', 'admin'] as const).map((r) => (
                        <option key={r} value={r}>
                          {t(`admin.roles.${r}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button type="button" className={`btn btn-sm ${u.is_banned ? 'btn-danger' : 'btn-ghost'}`} disabled={!isAdmin || u.id === user?.id} onClick={() => void patch(u.id, { is_banned: !u.is_banned })}>
                      {u.is_banned ? t('admin.unban') : t('admin.ban')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function Problems() {
  const { t } = useI18n()
  const { isAdmin } = useAuth()
  const { notice, fail, ok } = useNotice()
  const [rows, setRows] = useState<Problem[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const { data } = await supabase.from('problems').select('id,title,status,author_id,created_at,votes_count').order('created_at', { ascending: false }).limit(60)
    setRows((data as Problem[] | null) ?? [])
    setLoading(false)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function setStatus(id: string, status: string) {
    const { error } = await supabase.from('problems').update({ status }).eq('id', id)
    if (error) return fail(error.message)
    ok()
    await load()
  }
  async function remove(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error } = await supabase.from('problems').delete().eq('id', id)
    if (error) return fail(error.message)
    await load()
  }

  if (loading) return <Spinner />
  return (
    <div className="stack">
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/radar/${p.id}`}>{p.title}</Link>
                </td>
                <td>
                  <select value={p.status} onChange={(e) => void setStatus(p.id, e.target.value)}>
                    {(['open', 'in_progress', 'solved', 'archived', 'hidden'] as const).map((s) => (
                      <option key={s} value={s}>
                        {t(`status.problem.${s}`)}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {isAdmin && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(p.id)}>
                      {t('common.delete')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Projects() {
  const { t } = useI18n()
  const { isAdmin } = useAuth()
  const { notice, fail, ok } = useNotice()
  const [rows, setRows] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    const { data } = await supabase.from('projects').select('*').order('created_at', { ascending: false }).limit(60)
    setRows((data as Project[] | null) ?? [])
    setLoading(false)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function setStatus(id: string, status: ProjectStatus) {
    const { error } = await supabase.from('projects').update({ status }).eq('id', id)
    if (error) return fail(error.message)
    ok()
    await load()
  }
  async function remove(id: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error } = await supabase.from('projects').delete().eq('id', id)
    if (error) return fail(error.message)
    await load()
  }

  if (loading) return <Spinner />
  return (
    <div className="stack">
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      <div className="table-wrap">
        <table>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link to={`/projects/${p.id}`}>{p.title}</Link>
                </td>
                <td>
                  <select value={p.status} onChange={(e) => void setStatus(p.id, e.target.value as ProjectStatus)}>
                    {(['planning', 'active', 'testing', 'completed', 'launched', 'archived'] as const).map((s) => (
                      <option key={s} value={s}>
                        {t(`status.project.${s}`)}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  {isAdmin && (
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove(p.id)}>
                      {t('common.delete')}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Reports() {
  const { t, formatDate } = useI18n()
  const { user } = useAuth()
  const { notice, fail, ok } = useNotice()
  const [rows, setRows] = useState<Report[]>([])
  const [filter, setFilter] = useState<'open' | 'all'>('open')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    let q = supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(60)
    if (filter === 'open') q = q.in('status', ['open', 'reviewing'])
    const { data } = await q
    setRows((data as Report[] | null) ?? [])
    setLoading(false)
  }, [filter])
  useEffect(() => {
    void load()
  }, [load])

  async function setStatus(r: Report, status: ReportStatus) {
    const { error } = await supabase
      .from('reports')
      .update({ status, handled_by: user!.id, resolution_note: (notes[r.id] ?? r.resolution_note ?? '').trim() || null })
      .eq('id', r.id)
    if (error) return fail(error.message)
    ok()
    await load()
  }

  function link(r: Report) {
    if (r.target_type === 'problem') return `/radar/${r.target_id}`
    if (r.target_type === 'project') return `/projects/${r.target_id}`
    return null
  }

  if (loading) return <Spinner />
  return (
    <div className="stack">
      <select value={filter} onChange={(e) => setFilter(e.target.value as 'open' | 'all')} aria-label={t('radar.status')}>
        <option value="open">{t('admin.openReports')}</option>
        <option value="all">{t('admin.allReports')}</option>
      </select>
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      {rows.length === 0 && <p className="muted">{t('admin.noReports')}</p>}
      {rows.map((r) => (
        <div key={r.id} className="card stack tight">
          <div className="row wrap tight">
            <Badge tone={r.status === 'open' ? 'red' : r.status === 'reviewing' ? 'amber' : 'gray'}>{t(`admin.reportStatus.${r.status}`)}</Badge>
            <Badge tone="blue">{t(`admin.targets.${r.target_type}`)}</Badge>
            <Badge tone="gray">{t(`report.reasons.${r.reason}`)}</Badge>
            <small className="muted">{formatDate(r.created_at)}</small>
            {link(r) ? <Link to={link(r)!}>{t('admin.openTarget')}</Link> : <small className="muted">{r.target_id}</small>}
          </div>
          {r.details && <p className="prewrap">{r.details}</p>}
          <input value={notes[r.id] ?? r.resolution_note ?? ''} maxLength={1000} placeholder={t('admin.resolutionNote')} onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))} />
          <div className="row wrap">
            {(['reviewing', 'resolved', 'dismissed'] as const).map((s) => (
              <button key={s} type="button" className="btn btn-ghost btn-sm" onClick={() => void setStatus(r, s)}>
                {t(`admin.reportStatus.${s}`)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

type EvRow = Evidence & { project: { id: string; title: string } | null }

function EvidenceReview() {
  const { t, formatDate } = useI18n()
  const { notice, fail, ok } = useNotice()
  const [rows, setRows] = useState<EvRow[]>([])
  const [filter, setFilter] = useState<'queue' | 'all'>('queue')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    let q = supabase.from('evidence').select('*, project:projects!project_id(id,title)').order('created_at', { ascending: true }).limit(60)
    if (filter === 'queue') q = q.in('status', ['pending', 'needs_info'])
    const { data } = await q
    setRows((data as unknown as EvRow[] | null) ?? [])
    setLoading(false)
  }, [filter])
  useEffect(() => {
    void load()
  }, [load])

  async function review(ev: EvRow, status: EvidenceStatus) {
    const note = (notes[ev.id] ?? '').trim()
    if ((status === 'rejected' || status === 'needs_info') && !note) return fail('required_note')
    const { error } = await supabase.from('evidence').update({ status, review_note: note || null }).eq('id', ev.id)
    if (error) return fail(error.message)
    ok()
    await load()
  }

  async function view(path: string) {
    const url = await openEvidenceFile(path)
    if (!url) return fail('generic')
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (loading) return <Spinner />
  return (
    <div className="stack">
      <select value={filter} onChange={(e) => setFilter(e.target.value as 'queue' | 'all')} aria-label={t('radar.status')}>
        <option value="queue">{t('admin.evidenceQueue')}</option>
        <option value="all">{t('admin.evidenceAll')}</option>
      </select>
      <Alert kind="info">{t('admin.evidenceRule')}</Alert>
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      {rows.length === 0 && <p className="muted">{t('admin.noEvidence')}</p>}
      {rows.map((ev) => (
        <div key={ev.id} className="card stack tight">
          <div className="row between wrap">
            <strong>{ev.title}</strong>
            <Badge tone={evidenceTone(ev.status)}>{t(`status.evidence.${ev.status}`)}</Badge>
          </div>
          <div className="meta">
            {ev.project && <Link to={`/projects/${ev.project.id}`}>{ev.project.title}</Link>}
            <span>{formatDate(ev.created_at)}</span>
            {ev.link_url && (
              <a href={ev.link_url} target="_blank" rel="noopener noreferrer nofollow">
                {t('proof.openLink')}
              </a>
            )}
            {ev.file_path && (
              <button type="button" className="link-btn" onClick={() => void view(ev.file_path!)}>
                {t('proof.openFile')}
              </button>
            )}
          </div>
          {ev.description && <p className="prewrap">{ev.description}</p>}
          <input value={notes[ev.id] ?? ev.review_note ?? ''} maxLength={1000} placeholder={t('admin.reviewNote')} onChange={(e) => setNotes((p) => ({ ...p, [ev.id]: e.target.value }))} />
          <div className="row wrap">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void review(ev, 'verified')}>
              {t('admin.verify')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void review(ev, 'needs_info')}>
              {t('admin.needsInfo')}
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => void review(ev, 'rejected')}>
              {t('admin.reject')}
            </button>
          </div>
        </div>
      ))}
    </div>
  )
}

function Categories() {
  const { t, categoryName } = useI18n()
  const { categories, reload } = useCategories(true)
  const { notice, fail, ok } = useNotice()
  const [slug, setSlug] = useState('')
  const [en, setEn] = useState('')
  const [uz, setUz] = useState('')
  const [ru, setRu] = useState('')

  async function add(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase
      .from('categories')
      .insert({ slug: slug.trim().toLowerCase(), name_en: en.trim(), name_uz: uz.trim(), name_ru: ru.trim(), sort_order: categories.length + 1 })
    if (error) return fail(error.message)
    setSlug('')
    setEn('')
    setUz('')
    setRu('')
    ok()
    await reload()
  }
  async function toggle(id: string, is_active: boolean) {
    const { error } = await supabase.from('categories').update({ is_active }).eq('id', id)
    if (error) return fail(error.message)
    await reload()
  }

  return (
    <div className="stack">
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      <form className="card stack" onSubmit={add}>
        <h3>{t('admin.addCategory')}</h3>
        <div className="grid grid-4">
          <input required value={slug} pattern="[a-z0-9\-]{2,40}" placeholder="slug" onChange={(e) => setSlug(e.target.value)} />
          <input required value={en} maxLength={60} placeholder="English" onChange={(e) => setEn(e.target.value)} />
          <input required value={uz} maxLength={60} placeholder="O‘zbekcha" onChange={(e) => setUz(e.target.value)} />
          <input required value={ru} maxLength={60} placeholder="Русский" onChange={(e) => setRu(e.target.value)} />
        </div>
        <button className="btn btn-primary">{t('common.add')}</button>
      </form>
      <div className="table-wrap">
        <table>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>{categoryName(c)}</td>
                <td className="muted">{c.slug}</td>
                <td>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => void toggle(c.id, !c.is_active)}>
                    {c.is_active ? t('admin.deactivate') : t('admin.activate')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Audit() {
  const { t, formatDate } = useI18n()
  const [rows, setRows] = useState<AuditLog[]>([])
  const [names, setNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(100)
      const logs = (data as AuditLog[] | null) ?? []
      setRows(logs)
      const ids = Array.from(new Set(logs.map((l) => l.actor_id).filter((x): x is string => !!x)))
      if (ids.length) {
        const { data: ps } = await supabase.from('profiles').select('id,username').in('id', ids)
        setNames(Object.fromEntries(((ps as { id: string; username: string }[] | null) ?? []).map((p) => [p.id, p.username])))
      }
      setLoading(false)
    })()
  }, [])

  if (loading) return <Spinner />
  if (rows.length === 0) return <p className="muted">{t('admin.noAudit')}</p>
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>{t('admin.when')}</th>
            <th>{t('admin.actor')}</th>
            <th>{t('admin.action')}</th>
            <th>{t('admin.target')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td>{formatDate(l.created_at)}</td>
              <td>{l.actor_id ? `@${names[l.actor_id] ?? '…'}` : '—'}</td>
              <td>{l.action}</td>
              <td className="muted small">{l.target_id}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface CodeStatus {
  configured: boolean
  uses_left: number
  updated_at?: string
}

function RecentActivity() {
  const { t, formatDate } = useI18n()
  const { isAdmin } = useAuth()
  const [rows, setRows] = useState<AuditLog[]>([])

  useEffect(() => {
    if (!isAdmin) return
    void supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(8)
      .then(({ data }) => setRows((data as AuditLog[] | null) ?? []))
  }, [isAdmin])

  if (!isAdmin) return null
  return (
    <section className="card stack">
      <h2>{t('admin.recent')}</h2>
      {rows.length === 0 ? (
        <p className="muted">{t('admin.noAudit')}</p>
      ) : (
        <ul className="list-reset stack tight">
          {rows.map((l) => (
            <li key={l.id} className="row between wrap">
              <span>{l.action}</span>
              <small className="muted">{formatDate(l.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Security() {
  const { t, formatDate } = useI18n()
  const { notice, set } = useNotice()
  const [status, setStatus] = useState<CodeStatus | null>(null)
  const [admins, setAdmins] = useState<{ id: string; username: string }[]>([])
  const [code, setCode] = useState('')
  const [uses, setUses] = useState('3')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const [s, a] = await Promise.all([
      supabase.rpc('admin_code_status'),
      supabase.from('profiles').select('id,username').eq('role', 'admin').order('created_at'),
    ])
    if (!s.error && s.data) setStatus(s.data as CodeStatus)
    setAdmins((a.data as { id: string; username: string }[] | null) ?? [])
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const { data, error } = await supabase.rpc('set_admin_code', { p_code: code, p_uses: Number(uses) })
    setBusy(false)
    if (error) return set({ kind: 'error', text: t(errorKey(error.message)) })
    const r = data as { ok: boolean; error?: string }
    if (!r.ok) return set({ kind: 'error', text: t('admin.security.weak') })
    setCode('')
    set({ kind: 'success', text: t('admin.security.saved') })
    await load()
  }

  async function disable() {
    if (!window.confirm(t('admin.security.confirmDisable'))) return
    const { error } = await supabase.rpc('set_admin_code', { p_code: '', p_uses: 0 })
    if (error) return set({ kind: 'error', text: t(errorKey(error.message)) })
    set({ kind: 'success', text: t('admin.security.disabled') })
    await load()
  }

  return (
    <div className="stack-lg">
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      <section className="card stack">
        <h2>{t('admin.security.codeTitle')}</h2>
        <p className="muted">{t('admin.security.intro')}</p>
        {status ? (
          <div className="row wrap">
            <Badge tone={status.configured && status.uses_left > 0 ? 'green' : 'gray'}>
              {status.configured && status.uses_left > 0 ? t('admin.security.active') : t('admin.security.inactive')}
            </Badge>
            <Badge tone="blue">{t('admin.security.usesLeft', { n: status.uses_left })}</Badge>
            {status.updated_at && <small className="muted">{t('admin.security.updated', { date: formatDate(status.updated_at) })}</small>}
          </div>
        ) : (
          <Spinner />
        )}
        <form className="stack" onSubmit={save}>
          <label>
            {t('admin.security.newCode')}
            <input type="password" autoComplete="off" spellCheck={false} minLength={16} maxLength={64} required value={code} onChange={(e) => setCode(e.target.value)} />
            <small className="muted">{t('admin.security.codeRule')}</small>
          </label>
          <label>
            {t('admin.security.uses')}
            <select value={uses} onChange={(e) => setUses(e.target.value)}>
              {[1, 2, 3, 5, 10].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <div className="row wrap">
            <button className="btn btn-primary" disabled={busy}>
              {t('admin.security.save')}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => void disable()}>
              {t('admin.security.disable')}
            </button>
          </div>
        </form>
      </section>

      <section className="card stack">
        <h2>{t('admin.security.admins')}</h2>
        <ul className="list-reset stack tight">
          {admins.map((a) => (
            <li key={a.id}>
              <Link to={`/u/${a.username}`}>@{a.username}</Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="card stack">
        <h2>{t('admin.security.tips')}</h2>
        <ul>
          {(['t1', 't2', 't3', 't4', 't5'] as const).map((k) => (
            <li key={k}>{t(`admin.security.tipList.${k}`)}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}

export default function Admin() {
  const { t } = useI18n()
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState<Tab>('overview')
  const tabs: { key: Tab; adminOnly?: boolean }[] = [
    { key: 'overview' },
    { key: 'reports' },
    { key: 'evidence' },
    { key: 'payments', adminOnly: true },
    { key: 'problems' },
    { key: 'projects' },
    { key: 'users' },
    { key: 'categories', adminOnly: true },
    { key: 'security', adminOnly: true },
    { key: 'audit', adminOnly: true },
  ]
  return (
    <div className="container section stack-lg">
      <PageHead title={t('admin.title')} subtitle={isAdmin ? t('admin.subtitleAdmin') : t('admin.subtitleMod')} />
      <div className="tabs" role="tablist">
        {tabs
          .filter((x) => !x.adminOnly || isAdmin)
          .map((x) => (
            <button key={x.key} role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'active' : ''} onClick={() => setTab(x.key)}>
              {t(`admin.tabs.${x.key}`)}
            </button>
          ))}
      </div>
      {tab === 'overview' && <Overview />}
      {tab === 'users' && <Users />}
      {tab === 'problems' && <Problems />}
      {tab === 'projects' && <Projects />}
      {tab === 'reports' && <Reports />}
      {tab === 'evidence' && <EvidenceReview />}
      {tab === 'payments' && isAdmin && <AdminPayments />}
      {tab === 'categories' && isAdmin && <Categories />}
      {tab === 'security' && isAdmin && <Security />}
      {tab === 'audit' && isAdmin && <Audit />}
    </div>
  )
}
