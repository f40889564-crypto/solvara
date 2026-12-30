import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { setDocumentSeo } from '../lib/seo'
import { useI18n } from '../lib/i18n'
import type { Evidence, Project, PublicProfile } from '../lib/types'
import { Alert, Badge, EmptyState, ReportButton, Spinner } from '../components/ui'

type PublicEvidence = Pick<Evidence, 'id' | 'title' | 'description' | 'link_url' | 'reviewed_at'>

export default function LaunchDetail() {
  const { id = '' } = useParams()
  const { t, formatDate } = useI18n()
  const [project, setProject] = useState<Project | null>(null)
  const [owner, setOwner] = useState<PublicProfile | null>(null)
  const [evidence, setEvidence] = useState<PublicEvidence[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    void (async () => {
      const { data } = await supabase.from('projects').select('*').eq('id', id).eq('status', 'launched').eq('visibility', 'public').maybeSingle()
      const p = (data as Project | null) ?? null
      setProject(p)
      if (p) {
        const [o, e] = await Promise.all([
          supabase.from('profiles').select('id,username,full_name').eq('id', p.owner_id).maybeSingle(),
          supabase.from('evidence').select('id,title,description,link_url,reviewed_at').eq('project_id', id).eq('status', 'verified').order('reviewed_at', { ascending: false }),
        ])
        setOwner((o.data as PublicProfile | null) ?? null)
        setEvidence((e.data as PublicEvidence[] | null) ?? [])
      }
      setLoading(false)
    })()
  }, [id])

  useEffect(() => {
    if (!project) return
    setDocumentSeo({
      title: `${project.title} — Sollvara Launch`,
      description: project.outcome || project.summary,
      path: `/launch/${id}`,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CreativeWork',
        name: project.title,
        description: project.outcome || project.summary,
        url: `https://sollvara.netlify.app/launch/${id}`,
      },
    })
  }, [project, id])

  if (loading) return <Spinner />
  if (!project)
    return (
      <div className="container section">
        <EmptyState title={t('launch.notFound')} action={<Link to="/launch" className="btn btn-primary">{t('nav.launch')}</Link>} />
      </div>
    )

  return (
    <div className="container section stack-lg">
      <header className="stack tight">
        <Badge tone="green">🚀 {t('status.project.launched')}</Badge>
        <h1>{project.title}</h1>
        <div className="meta">
          {owner && <Link to={`/u/${owner.username}`}>@{owner.username}</Link>}
          {project.launched_at && <span>{formatDate(project.launched_at)}</span>}
          <ReportButton targetType="project" targetId={project.id} />
        </div>
      </header>
      <section className="card stack">
        <h2>{t('launch.about')}</h2>
        <p className="prewrap">{project.summary}</p>
        {project.problem_id && (
          <p>
            <Link to={`/radar/${project.problem_id}`}>↗ {t('projects.viewProblem')}</Link>
          </p>
        )}
      </section>
      <section className="card stack">
        <h2>{t('launch.outcomeTitle')}</h2>
        <p className="prewrap">{project.outcome}</p>
      </section>
      <section className="card stack">
        <h2>{t('launch.evidenceTitle')}</h2>
        {evidence.length === 0 ? (
          <Alert kind="warn">{t('launch.publicNoVerified')}</Alert>
        ) : (
          <>
            <p className="muted">{t('launch.verifiedNote', { n: evidence.length })}</p>
            {evidence.map((ev) => (
              <div key={ev.id} className="card inner stack tight">
                <div className="row between wrap tight">
                  <strong>{ev.title}</strong>
                  <Badge tone="green">✓ {t('status.evidence.verified')}</Badge>
                </div>
                {ev.description && <p className="prewrap">{ev.description}</p>}
                <div className="meta">
                  {ev.reviewed_at && <span>{formatDate(ev.reviewed_at)}</span>}
                  {ev.link_url && (
                    <a href={ev.link_url} target="_blank" rel="noopener noreferrer nofollow">
                      {t('proof.openLink')}
                    </a>
                  )}
                </div>
              </div>
            ))}
          </>
        )}
      </section>
    </div>
  )
}
