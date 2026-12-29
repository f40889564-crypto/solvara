import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey, parseList } from '../lib/util'
import { Alert, PageHead } from '../components/ui'

export default function ProjectNew() {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const problemId = params.get('problem')
  const [linkedTitle, setLinkedTitle] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [lookingFor, setLookingFor] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!problemId) return
    void supabase
      .from('problems')
      .select('id,title')
      .eq('id', problemId)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setLinkedTitle((data as { title: string }).title)
        else setError(t('problem.notFound'))
      })
  }, [problemId, t])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (title.trim().length < 5) return setError(t('projects.titleShort'))
    if (summary.trim().length < 20) return setError(t('projects.summaryShort'))
    setBusy(true)
    const { data, error: err } = await supabase
      .from('projects')
      .insert({
        owner_id: user!.id,
        problem_id: linkedTitle ? problemId : null,
        title: title.trim(),
        summary: summary.trim(),
        visibility,
        looking_for: parseList(lookingFor),
      })
      .select('id')
      .single()
    setBusy(false)
    if (err || !data) return setError(t(errorKey(err?.message)))
    navigate(`/projects/${data.id}`)
  }

  return (
    <div className="container narrow section">
      <PageHead title={t('projects.newTitle')} />
      <form className="card stack" onSubmit={onSubmit}>
        {linkedTitle && <Alert kind="info">{t('projects.linkedProblem', { title: linkedTitle })}</Alert>}
        <label>
          {t('projects.name')}
          <input value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          {t('projects.summary')}
          <textarea value={summary} maxLength={3000} rows={6} required onChange={(e) => setSummary(e.target.value)} />
        </label>
        <label>
          {t('projects.lookingFor')}
          <input value={lookingFor} placeholder={t('projects.lookingForHint')} onChange={(e) => setLookingFor(e.target.value)} />
        </label>
        <label>
          {t('projects.visibility')}
          <select value={visibility} onChange={(e) => setVisibility(e.target.value as 'public' | 'private')}>
            <option value="public">{t('projects.public')}</option>
            <option value="private">{t('projects.private')}</option>
          </select>
        </label>
        {error && <Alert>{error}</Alert>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t('common.loading') : t('projects.create')}
        </button>
      </form>
    </div>
  )
}
