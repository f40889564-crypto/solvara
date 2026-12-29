import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import type { Organization, OrganizationMember } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

export default function Organizations() {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [items, setItems] = useState<Organization[]>([])
  const [myMemberships, setMyMemberships] = useState<OrganizationMember[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const pubRes = await supabase.from('organizations').select('*').order('created_at', { ascending: false }).limit(60)
    let memRes: { data: OrganizationMember[] | null } = { data: null }
    if (user) {
      try {
        memRes = await supabase.from('organization_members').select('*').eq('user_id', user.id)
      } catch {
        memRes = { data: null }
      }
    }
    if (pubRes.error) setError(t(errorKey(pubRes.error.message)))
    setItems((pubRes.data as Organization[] | null) ?? [])
    setMyMemberships(((memRes.data as OrganizationMember[] | null) ?? []))
    setLoading(false)
  }, [user, t])

  useEffect(() => {
    void load()
  }, [load])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!user) return
    if (name.trim().length < 3) return setError(t('organizations.nameShort'))
    if (slug.trim().length < 3) return setError(t('organizations.slugShort'))
    setBusy(true)
    const { data, error: err } = await supabase
      .from('organizations')
      .insert({
        owner_id: user.id,
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim() || null,
      })
      .select()
      .single()
    setBusy(false)
    if (err || !data) return setError(t(errorKey(err?.message)))
    setName('')
    setSlug('')
    setDescription('')
    void load()
    navigate(`/organizations/${data.id}`)
  }

  const myOrgIds = new Set(myMemberships.map((m) => m.organization_id))
  const otherOrgs = items.filter((o) => !myOrgIds.has(o.id))

  return (
    <div className="container section stack-lg">
      <PageHead
        title={t('organizations.title')}
        subtitle={t('organizations.subtitle')}
        actions={
          <Link to="/organizations" className="btn btn-primary">
            {t('organizations.create')}
          </Link>
        }
      />
      {error && <Alert>{error}</Alert>}
      {loading && <Spinner />}

      <section className="card stack">
        <h2>{t('organizations.myOrganizations')}</h2>
        {myMemberships.length === 0 ? (
          <p className="muted">{t('organizations.noMemberships')}</p>
        ) : (
          <ul className="list-reset stack tight">
            {myMemberships.map((m) => {
              const org = items.find((o) => o.id === m.organization_id)
              if (!org) return null
              return (
                <li key={m.id} className="row between wrap tight">
                  <Link to={`/organizations/${org.id}`}>
                    <strong>{org.name}</strong>
                  </Link>
                  <Badge tone={m.role === 'owner' ? 'green' : 'blue'}>
                    {t(`organizations.role.${m.role}`)}
                  </Badge>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card stack">
        <h2>{t('organizations.allOrganizations')}</h2>
        {otherOrgs.length === 0 ? (
          <p className="muted">{t('organizations.none')}</p>
        ) : (
          <ul className="grid grid-3 list-reset">
            {otherOrgs.map((o) => (
              <li key={o.id} className="card stack tight">
                <h3>
                  <Link to={`/organizations/${o.id}`}>{o.name}</Link>
                </h3>
                {o.description && <p className="muted clamp">{o.description}</p>}
                <div className="meta">
                  <span>{o.country ?? t('common.unknown')}</span>
                  <span className="muted">@{o.slug}</span>
                </div>
                <div className="row">
                  <Link to={`/organizations/${o.id}`} className="btn btn-ghost btn-sm">
                    {t('organizations.view')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!user && (
        <EmptyState
          title={t('organizations.loginToCreate')}
          hint={t('organizations.loginToCreateHint')}
          action={<Link to="/login" className="btn btn-primary">{t('nav.login')}</Link>}
        />
      )}

      {user && (
        <section className="card stack">
          <h2>{t('organizations.createNew')}</h2>
          <form className="stack" onSubmit={onSubmit}>
            <label>
              {t('organizations.name')}
              <input value={name} maxLength={120} required onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              {t('organizations.slug')}
              <input
                value={slug}
                maxLength={40}
                pattern="[a-z0-9\-]{3,40}"
                required
                placeholder="my-org"
                onChange={(e) => setSlug(e.target.value)}
              />
              <small className="muted">{t('organizations.slugHint')}</small>
            </label>
            <label>
              {t('organizations.description')}
              <textarea value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} />
            </label>
            {error && <Alert>{error}</Alert>}
            <button className="btn btn-primary" disabled={busy}>
              {busy ? t('common.loading') : t('organizations.create')}
            </button>
          </form>
        </section>
      )}
    </div>
  )
}
