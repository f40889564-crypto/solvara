import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setDocumentSeo } from '../lib/seo'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { errorKey } from '../lib/util'
import type { Organization, OrganizationMember, Project } from '../lib/types'
import { Alert, Avatar, Badge, EmptyState, Spinner } from '../components/ui'

export default function OrganizationDetail() {
  const { id = '' } = useParams()
  const { t } = useI18n()
  const { user } = useAuth()
  const [org, setOrg] = useState<Organization | null>(null)
  const [members, setMembers] = useState<OrganizationMember[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [myRole, setMyRole] = useState<'owner' | 'admin' | 'member' | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    const orgRes = await supabase.from('organizations').select('*').eq('id', id).maybeSingle()
    let memRes: { data: OrganizationMember[] | null } = { data: null }
    try {
      memRes = await supabase
        .from('organization_members')
        .select('*, profile:profiles!user_id(id,username,full_name)')
        .eq('organization_id', id)
        .order('created_at')
    } catch {
      memRes = { data: null }
    }
    let projRes: { data: Project[] | null } = { data: null }
    if (user) {
      try {
        projRes = await supabase
          .from('projects')
          .select('*')
          .eq('owner_id', id)
          .order('created_at', { ascending: false })
          .limit(60)
      } catch {
        projRes = { data: null }
      }
    }
    if (orgRes.error) return setError(t(errorKey(orgRes.error.message)))
    setOrg((orgRes.data as Organization | null) ?? null)
    setMembers(((memRes.data as OrganizationMember[] | null) ?? []))
    setProjects(((projRes.data as Project[] | null) ?? []))
    if (user) {
      const me = (memRes.data as OrganizationMember[] | null)?.find((m) => m.user_id === user.id)
      setMyRole(me ? me.role : null)
    }
    setLoading(false)
  }, [id, user, t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!org) return
    setDocumentSeo({
      title: `${org.name} — Sollvara`,
      description: org.description || `${org.name} tashkiloti haqida Sollvara sahifasi.`,
      path: `/organizations/${id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: org.name,
        description: org.description || undefined,
        url: `https://sollvara.netlify.app/organizations/${id}`,
      },
    })
  }, [org, id])

  if (loading) return <Spinner />
  if (!org)
    return (
      <div className="container section">
        <EmptyState title={t('organizations.notFound')} action={<Link to="/organizations" className="btn btn-primary">{t('nav.organizations')}</Link>} />
      </div>
    )

  const isAdmin = myRole === 'admin' || myRole === 'owner'
  const ownerProfile = members.find((m) => m.user_id === org.owner_id)?.profile ?? null

  return (
    <div className="container section stack-lg">
      <header className="stack tight">
        <div className="row wrap tight">
          <Badge tone="blue">@{org.slug}</Badge>
          {org.country && <span className="muted">📍 {org.country}</span>}
        </div>
        <h1>{org.name}</h1>
        {org.description && <p className="prewrap">{org.description}</p>}
        <div className="row wrap">
          <span className="muted">{t('organizations.owner')}:</span>
          {ownerProfile ? (
            <Link to={`/u/${ownerProfile.username}`}>
              @{ownerProfile.username}
            </Link>
          ) : (
            t('common.unknown')
          )}
        </div>
        {error && <Alert>{error}</Alert>}
      </header>

      <section className="card stack">
        <h2>{t('organizations.members')}</h2>
        {members.length === 0 ? (
          <p className="muted">{t('organizations.noMembers')}</p>
        ) : (
          <ul className="list-reset stack tight">
            {members.map((m) => {
              const prof = m.profile
              return (
                <li key={m.id} className="row between wrap">
                  <div className="row">
                    <Avatar name={prof?.full_name} username={prof?.username} />
                    <div>
                      {prof ? (
                        <>
                          <Link to={`/u/${prof.username}`}>
                            <strong>{prof.full_name || prof.username}</strong>
                          </Link>
                          <div className="muted small">@{prof.username}</div>
                        </>
                      ) : (
                        t('common.unknown')
                      )}
                    </div>
                  </div>
                  <Badge tone={m.role === 'owner' ? 'green' : m.role === 'admin' ? 'blue' : 'gray'}>
                    {t(`organizations.role.${m.role}`)}
                  </Badge>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card stack">
        <h2>{t('organizations.projects')}</h2>
        {projects.length === 0 ? (
          <p className="muted">{t('organizations.noProjects')}</p>
        ) : (
          <ul className="grid grid-3 list-reset">
            {projects.map((p) => (
              <li key={p.id} className="card stack tight">
                <h3>
                  <Link to={`/projects/${p.id}`}>{p.title}</Link>
                </h3>
                <p className="muted clamp">{p.summary}</p>
                <Badge tone={p.status === 'launched' ? 'green' : p.status === 'active' || p.status === 'testing' ? 'amber' : 'blue'}>
                  {t(`status.project.${p.status}`)}
                </Badge>
              </li>
            ))}
          </ul>
        )}
        {isAdmin && (
          <Link to="/projects-new" className="btn btn-primary btn-sm">
            {t('projects.new')}
          </Link>
        )}
      </section>
    </div>
  )
}
