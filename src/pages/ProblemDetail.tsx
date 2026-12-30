import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { useCategories, useProblemMarks } from '../lib/hooks'
import { errorKey } from '../lib/util'
import type { Comment, Problem, ProblemStatus, Solution } from '../lib/types'
import { Alert, Avatar, Badge, EmptyState, ReportButton, Spinner } from '../components/ui'
import { AiPanel } from '../components/AiPanel'
import { statusTone } from './Radar'
import { setDocumentSeo } from '../lib/seo'

const AUTHOR = 'author:profiles!author_id(id,username,full_name)'

export default function ProblemDetail() {
  const { id = '' } = useParams()
  const { t, categoryName, formatDate } = useI18n()
  const { user, isStaff } = useAuth()
  const navigate = useNavigate()
  const { categories } = useCategories()
  const [problem, setProblem] = useState<Problem | null>(null)
  const [solutions, setSolutions] = useState<Solution[]>([])
  const [comments, setComments] = useState<Comment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [solTitle, setSolTitle] = useState('')
  const [solDesc, setSolDesc] = useState('')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const { voted, saved, toggleVote, toggleSave } = useProblemMarks([id])

  const load = useCallback(async () => {
    const [p, s, c] = await Promise.all([
      supabase.from('problems').select(`*, ${AUTHOR}`).eq('id', id).maybeSingle(),
      supabase.from('solutions').select(`*, ${AUTHOR}`).eq('problem_id', id).order('created_at'),
      supabase.from('comments').select(`*, ${AUTHOR}`).eq('problem_id', id).order('created_at'),
    ])
    setProblem((p.data as unknown as Problem | null) ?? null)
    setSolutions((s.data as unknown as Solution[] | null) ?? [])
    setComments((c.data as unknown as Comment[] | null) ?? [])
    setLoading(false)
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!problem) return
    const description = problem.description.replace(/\s+/g, ' ').trim()
    setDocumentSeo({
      title: `${problem.title} — Sollvara`,
      description,
      path: `/radar/${id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: problem.title,
        description,
        datePublished: problem.created_at,
        url: `https://sollvara.netlify.app/radar/${id}`,
      },
    })
  }, [problem, id])

  if (loading) return <Spinner />
  if (!problem)
    return (
      <div className="container section">
        <EmptyState title={t('problem.notFound')} action={<Link to="/radar" className="btn btn-primary">{t('nav.radar')}</Link>} />
      </div>
    )

  const isOwner = user?.id === problem.author_id
  const category = categories.find((c) => c.id === problem.category_id)

  async function onVote() {
    if (!user) return navigate('/login', { state: { from: `/radar/${id}` } })
    const res = await toggleVote(id)
    if (res.error) return setError(t(errorKey(res.error)))
    setProblem((p) => (p ? { ...p, votes_count: Math.max(0, p.votes_count + res.delta) } : p))
  }

  async function onSave() {
    if (!user) return navigate('/login', { state: { from: `/radar/${id}` } })
    const res = await toggleSave(id)
    if (res.error) setError(t(errorKey(res.error)))
  }

  async function setStatus(status: ProblemStatus) {
    setError(null)
    const { error: err } = await supabase.from('problems').update({ status }).eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    setProblem((p) => (p ? { ...p, status } : p))
  }

  async function remove() {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error: err } = await supabase.from('problems').delete().eq('id', id)
    if (err) return setError(t(errorKey(err.message)))
    navigate('/radar')
  }

  async function addSolution(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error: err } = await supabase
      .from('solutions')
      .insert({ problem_id: id, author_id: user!.id, title: solTitle.trim(), description: solDesc.trim() })
    setBusy(false)
    if (err) return setError(t(errorKey(err.message)))
    setSolTitle('')
    setSolDesc('')
    await load()
  }

  async function addComment(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const { error: err } = await supabase.from('comments').insert({ problem_id: id, author_id: user!.id, body: comment.trim() })
    setBusy(false)
    if (err) return setError(t(errorKey(err.message)))
    setComment('')
    await load()
  }

  async function deleteRow(table: 'comments' | 'solutions', rowId: string) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error: err } = await supabase.from(table).delete().eq('id', rowId)
    if (err) return setError(t(errorKey(err.message)))
    await load()
  }

  return (
    <div className="container section stack-lg">
      <article className="card stack">
        <div className="row wrap tight">
          <Badge tone={statusTone(problem.status)}>{t(`status.problem.${problem.status}`)}</Badge>
          {category && <Badge tone="gray">{categoryName(category)}</Badge>}
        </div>
        <h1>{problem.title}</h1>
        <div className="meta">
          {problem.author && <Link to={`/u/${problem.author.username}`}>@{problem.author.username}</Link>}
          <span>{formatDate(problem.created_at)}</span>
          {(problem.city || problem.country) && <span>📍 {[problem.city, problem.country].filter(Boolean).join(', ')}</span>}
        </div>
        <p className="prewrap">{problem.description}</p>
        {problem.who_affected && (
          <div>
            <h3>{t('problem.whoAffected')}</h3>
            <p className="prewrap">{problem.who_affected}</p>
          </div>
        )}
        {error && <Alert>{error}</Alert>}
        <div className="row wrap">
          <button type="button" className={`btn ${voted.has(id) ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={voted.has(id)} onClick={() => void onVote()}>
            ▲ {t('radar.vote')} · {problem.votes_count}
          </button>
          <button type="button" className="btn btn-ghost" aria-pressed={saved.has(id)} onClick={() => void onSave()}>
            {saved.has(id) ? t('radar.saved') : t('radar.save')}
          </button>
          {user && (
            <Link to={`/projects-new?problem=${id}`} className="btn btn-ghost">
              🛠️ {t('problem.startProject')}
            </Link>
          )}
          <ReportButton targetType="problem" targetId={id} />
        </div>
        {(isOwner || isStaff) && (
          <div className="row wrap owner-tools">
            <label className="inline">
              {t('radar.status')}
              <select value={problem.status} onChange={(e) => void setStatus(e.target.value as ProblemStatus)}>
                {(['open', 'in_progress', 'solved', 'archived'] as const).map((s) => (
                  <option key={s} value={s}>
                    {t(`status.problem.${s}`)}
                  </option>
                ))}
                {isStaff && <option value="hidden">{t('status.problem.hidden')}</option>}
              </select>
            </label>
            {isOwner && (
              <button type="button" className="btn btn-danger btn-sm" onClick={() => void remove()}>
                {t('common.delete')}
              </button>
            )}
          </div>
        )}
      </article>

      <AiPanel problemId={id} />

      <section className="card stack" aria-labelledby="sol-title">
        <h2 id="sol-title">{t('problem.solutions')}</h2>
        {solutions.length === 0 && <p className="muted">{t('problem.noSolutions')}</p>}
        {solutions.map((s) => (
          <div key={s.id} className="card inner">
            <strong>{s.title}</strong>
            <p className="prewrap">{s.description}</p>
            <div className="meta">
              {s.author && <Link to={`/u/${s.author.username}`}>@{s.author.username}</Link>}
              <span>{formatDate(s.created_at)}</span>
              {(user?.id === s.author_id || isStaff) && (
                <button type="button" className="link-btn" onClick={() => void deleteRow('solutions', s.id)}>
                  {t('common.delete')}
                </button>
              )}
            </div>
          </div>
        ))}
        {user ? (
          <form className="stack" onSubmit={addSolution}>
            <h3>{t('problem.proposeSolution')}</h3>
            <input value={solTitle} minLength={5} maxLength={160} required placeholder={t('problem.solutionTitle')} onChange={(e) => setSolTitle(e.target.value)} />
            <textarea value={solDesc} minLength={20} maxLength={4000} required rows={4} placeholder={t('problem.solutionDesc')} onChange={(e) => setSolDesc(e.target.value)} />
            <button className="btn btn-primary" disabled={busy}>
              {t('problem.addSolution')}
            </button>
          </form>
        ) : (
          <p>
            <Link to="/login">{t('nav.login')}</Link> {t('problem.loginToContribute')}
          </p>
        )}
      </section>

      <section className="card stack" aria-labelledby="com-title">
        <h2 id="com-title">
          {t('problem.comments')} ({comments.length})
        </h2>
        {comments.length === 0 && <p className="muted">{t('problem.noComments')}</p>}
        {comments.map((c) => (
          <div key={c.id} className="comment">
            <Avatar name={c.author?.full_name} username={c.author?.username} />
            <div className="grow">
              <div className="meta">
                {c.author && <Link to={`/u/${c.author.username}`}>@{c.author.username}</Link>}
                <span>{formatDate(c.created_at)}</span>
                {(user?.id === c.author_id || isStaff) && (
                  <button type="button" className="link-btn" onClick={() => void deleteRow('comments', c.id)}>
                    {t('common.delete')}
                  </button>
                )}
                {user && user.id !== c.author_id && <ReportButton targetType="comment" targetId={c.id} />}
              </div>
              <p className="prewrap">{c.body}</p>
            </div>
          </div>
        ))}
        {user && (
          <form className="stack" onSubmit={addComment}>
            <textarea value={comment} maxLength={2000} required rows={3} placeholder={t('problem.commentPlaceholder')} onChange={(e) => setComment(e.target.value)} />
            <button className="btn btn-primary" disabled={busy}>
              {t('problem.postComment')}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
