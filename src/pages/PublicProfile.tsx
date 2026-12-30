import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setDocumentSeo } from '../lib/seo'
import { useI18n } from '../lib/i18n'
import type { Problem, Project, PublicProfile as PublicProfileT } from '../lib/types'
import { Avatar, Badge, EmptyState, ReportButton, Spinner } from '../components/ui'

export default function PublicProfile() {
  const { username = '' } = useParams()
  const { t, formatDate } = useI18n()
  const [profile, setProfile] = useState<PublicProfileT | null>(null)
  const [problems, setProblems] = useState<Pick<Problem, 'id' | 'title' | 'status' | 'created_at'>[]>([])
  const [launched, setLaunched] = useState<Pick<Project, 'id' | 'title'>[]>([])
  const [joined, setJoined] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    void (async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id,username,full_name,bio,skills,country,created_at')
        .eq('username', username.toLowerCase())
        .maybeSingle()
      const p = data as (PublicProfileT & { created_at: string }) | null
      setProfile(p)
      if (p) {
        setJoined(p.created_at)
        const [pr, lp] = await Promise.all([
          supabase.from('problems').select('id,title,status,created_at').eq('author_id', p.id).neq('status', 'hidden').order('created_at', { ascending: false }).limit(20),
          supabase.from('projects').select('id,title').eq('owner_id', p.id).eq('status', 'launched').eq('visibility', 'public'),
        ])
        setProblems((pr.data as typeof problems | null) ?? [])
        setLaunched((lp.data as typeof launched | null) ?? [])
      }
      setLoading(false)
    })()
  }, [username])

  useEffect(() => {
    if (!profile) return
    const name = profile.full_name || profile.username
    setDocumentSeo({
      title: `${name} — Sollvara profili`,
      description: profile.bio || `${name} foydalanuvchisining ochiq Sollvara profili.`,
      path: `/u/${username}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        name,
        description: profile.bio || undefined,
        url: `https://sollvara.netlify.app/u/${username}`,
      },
    })
  }, [profile, username])

  if (loading) return <Spinner />
  if (!profile)
    return (
      <div className="container section">
        <EmptyState title={t('profile.notFound')} />
      </div>
    )

  return (
    <div className="container section stack-lg">
      <header className="card row">
        <Avatar name={profile.full_name} username={profile.username} size={72} />
        <div className="stack tight grow">
          <h1>{profile.full_name || profile.username}</h1>
          <div className="muted">
            @{profile.username}
            {profile.country ? ` · ${profile.country}` : ''}
            {joined ? ` · ${t('profile.joined', { date: formatDate(joined) })}` : ''}
          </div>
          {profile.bio && <p className="prewrap">{profile.bio}</p>}
          {(profile.skills?.length ?? 0) > 0 && (
            <div className="row wrap tight">
              {profile.skills!.map((s) => (
                <Badge key={s}>{s}</Badge>
              ))}
            </div>
          )}
          <ReportButton targetType="user" targetId={profile.id} />
        </div>
      </header>
      <div className="grid grid-2">
        <section className="card stack">
          <h2>{t('profile.problems')}</h2>
          {problems.length === 0 && <p className="muted">{t('profile.noneYet')}</p>}
          {problems.map((p) => (
            <div key={p.id} className="row between wrap tight">
              <Link to={`/radar/${p.id}`}>{p.title}</Link>
              <small className="muted">{formatDate(p.created_at)}</small>
            </div>
          ))}
        </section>
        <section className="card stack">
          <h2>{t('profile.launches')}</h2>
          {launched.length === 0 && <p className="muted">{t('profile.noneYet')}</p>}
          {launched.map((p) => (
            <Link key={p.id} to={`/launch/${p.id}`}>
              🚀 {p.title}
            </Link>
          ))}
        </section>
      </div>
    </div>
  )
}
