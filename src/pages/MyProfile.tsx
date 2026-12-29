import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey, parseList } from '../lib/util'
import type { Lang, Problem } from '../lib/types'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'

export default function MyProfile() {
  const { t, setLang } = useI18n()
  const { user, profile, refreshProfile } = useAuth()
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [bio, setBio] = useState('')
  const [skills, setSkills] = useState('')
  const [interests, setInterests] = useState('')
  const [country, setCountry] = useState('')
  const [language, setLanguage] = useState<Lang>('en')
  const [msg, setMsg] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState<Pick<Problem, 'id' | 'title' | 'status'>[]>([])
  const [saved, setSaved] = useState<Pick<Problem, 'id' | 'title' | 'status'>[]>([])

  useEffect(() => {
    if (!profile) return
    setFullName(profile.full_name ?? '')
    setUsername(profile.username)
    setBio(profile.bio ?? '')
    setSkills(profile.skills.join(', '))
    setInterests(profile.interests.join(', '))
    setCountry(profile.country ?? '')
    setLanguage(profile.language)
  }, [profile])

  useEffect(() => {
    if (!user) return
    void supabase.from('problems').select('id,title,status').eq('author_id', user.id).order('created_at', { ascending: false }).limit(20).then(({ data }) => setMine((data as typeof mine | null) ?? []))
    void supabase
      .from('saved_problems')
      .select('problem:problems!problem_id(id,title,status)')
      .order('created_at', { ascending: false })
      .limit(20)
      .then(({ data }) =>
        setSaved(
          ((data as unknown as { problem: Pick<Problem, 'id' | 'title' | 'status'> | null }[] | null) ?? [])
            .map((r) => r.problem)
            .filter((p): p is Pick<Problem, 'id' | 'title' | 'status'> => !!p),
        ),
      )
  }, [user])

  if (!profile) return <Spinner />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMsg(null)
    const uname = username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,24}$/.test(uname)) return setMsg({ kind: 'error', text: t('auth.usernameRule') })
    setBusy(true)
    const { error } = await supabase
      .from('profiles')
      .update({
        username: uname,
        full_name: fullName.trim() || null,
        bio: bio.trim() || null,
        skills: parseList(skills, 20),
        interests: parseList(interests, 20),
        country: country.trim() || null,
        language,
      })
      .eq('id', user!.id)
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: t(errorKey(error.message)) })
    setLang(language)
    await refreshProfile()
    setMsg({ kind: 'success', text: t('common.saved') })
  }

  return (
    <div className="container section stack-lg">
      <PageHead title={t('profile.title')} subtitle={t('profile.privacy')} />
      <form className="card stack" onSubmit={onSubmit}>
        <div className="grid grid-2">
          <label>
            {t('auth.fullName')}
            <input value={fullName} maxLength={80} onChange={(e) => setFullName(e.target.value)} />
          </label>
          <label>
            {t('auth.username')}
            <input value={username} maxLength={24} onChange={(e) => setUsername(e.target.value)} />
          </label>
        </div>
        <label>
          {t('profile.bio')}
          <textarea value={bio} maxLength={500} rows={3} onChange={(e) => setBio(e.target.value)} />
        </label>
        <label>
          {t('profile.skills')}
          <input value={skills} placeholder={t('profile.listHint')} onChange={(e) => setSkills(e.target.value)} />
        </label>
        <label>
          {t('profile.interests')}
          <input value={interests} placeholder={t('profile.listHint')} onChange={(e) => setInterests(e.target.value)} />
        </label>
        <div className="grid grid-2">
          <label>
            {t('problem.country')}
            <input value={country} maxLength={60} onChange={(e) => setCountry(e.target.value)} />
          </label>
          <label>
            {t('profile.language')}
            <select value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
              <option value="en">English</option>
              <option value="uz">O‘zbekcha</option>
              <option value="ru">Русский</option>
            </select>
          </label>
        </div>
        <p className="muted small">
          {t('profile.email')}: {user?.email} · {t('profile.emailPrivate')}
        </p>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t('common.loading') : t('common.save')}
        </button>
      </form>

      <div className="grid grid-2">
        <section className="card stack">
          <h2>{t('profile.myProblems')}</h2>
          {mine.length === 0 && <p className="muted">{t('profile.noneYet')}</p>}
          {mine.map((p) => (
            <div key={p.id} className="row between wrap tight">
              <Link to={`/radar/${p.id}`}>{p.title}</Link>
              <Badge tone="gray">{t(`status.problem.${p.status}`)}</Badge>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>{t('profile.savedProblems')}</h2>
          {saved.length === 0 && <p className="muted">{t('profile.noneYet')}</p>}
          {saved.map((p) => (
            <div key={p.id} className="row between wrap tight">
              <Link to={`/radar/${p.id}`}>{p.title}</Link>
              <Badge tone="gray">{t(`status.problem.${p.status}`)}</Badge>
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}
