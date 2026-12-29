import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { useCategories } from '../lib/hooks'
import { errorKey } from '../lib/util'
import { Alert, PageHead } from '../components/ui'

export default function ProblemNew() {
  const { t, categoryName } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const { categories } = useCategories()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (title.trim().length < 8) return setError(t('problem.titleShort'))
    if (description.trim().length < 30) return setError(t('problem.descShort'))
    setBusy(true)
    const { data, error: err } = await supabase
      .from('problems')
      .insert({
        author_id: user!.id,
        category_id: categoryId || null,
        title: title.trim(),
        description: description.trim(),
        country: country.trim() || null,
        city: city.trim() || null,
        who_affected: who.trim() || null,
      })
      .select('id')
      .single()
    setBusy(false)
    if (err || !data) return setError(t(errorKey(err?.message)))
    navigate(`/radar/${data.id}`)
  }

  return (
    <div className="container narrow section">
      <PageHead title={t('problem.newTitle')} subtitle={t('problem.newSubtitle')} />
      <form className="card stack" onSubmit={onSubmit}>
        <Alert kind="info">{t('problem.privacyNote')}</Alert>
        <label>
          {t('problem.title')}
          <input value={title} maxLength={160} required onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          {t('problem.description')}
          <textarea value={description} maxLength={5000} rows={8} required onChange={(e) => setDescription(e.target.value)} />
          <small className="muted">{description.length}/5000</small>
        </label>
        <label>
          {t('radar.category')}
          <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {categoryName(c)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-2">
          <label>
            {t('problem.country')}
            <input value={country} maxLength={60} onChange={(e) => setCountry(e.target.value)} />
          </label>
          <label>
            {t('problem.city')}
            <input value={city} maxLength={80} onChange={(e) => setCity(e.target.value)} />
          </label>
        </div>
        <label>
          {t('problem.whoAffected')}
          <textarea value={who} maxLength={500} rows={3} onChange={(e) => setWho(e.target.value)} />
        </label>
        {error && <Alert>{error}</Alert>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t('common.loading') : t('problem.publish')}
        </button>
      </form>
    </div>
  )
}
