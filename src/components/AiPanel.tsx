import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import type { AiAnalysis, AiResult } from '../lib/types'
import { Alert, Badge, Spinner } from './ui'

function arr<T>(v: T[] | undefined | null): T[] {
  return Array.isArray(v) ? v : []
}

function Result({ r }: { r: AiResult }) {
  const { t } = useI18n()
  return (
    <div className="ai-result stack">
      <section>
        <h4>{t('ai.summary')}</h4>
        <p>{r.summary}</p>
      </section>
      {arr(r.root_causes).length > 0 && (
        <section>
          <h4>{t('ai.rootCauses')}</h4>
          <ul>
            {arr(r.root_causes).map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      <section>
        <h4>{t('ai.solutions')}</h4>
        <div className="grid grid-3">
          {arr(r.solutions).map((s, i) => (
            <div key={i} className="card inner">
              <div className="row between wrap tight">
                <strong>
                  {i + 1}. {s.title}
                </strong>
                <Badge tone={s.feasibility >= 7 ? 'green' : s.feasibility >= 4 ? 'amber' : 'red'}>
                  {t('ai.feasibility')}: {s.feasibility}/10
                </Badge>
              </div>
              <p>{s.description}</p>
              {arr(s.pros).length > 0 && (
                <>
                  <small className="muted">{t('ai.pros')}</small>
                  <ul>
                    {arr(s.pros).map((x, j) => (
                      <li key={j}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
              {arr(s.cons).length > 0 && (
                <>
                  <small className="muted">{t('ai.cons')}</small>
                  <ul>
                    {arr(s.cons).map((x, j) => (
                      <li key={j}>{x}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          ))}
        </div>
      </section>
      {arr(r.risks).length > 0 && (
        <section>
          <h4>{t('ai.risks')}</h4>
          <ul>
            {arr(r.risks).map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {arr(r.resources_required).length > 0 && (
        <section>
          <h4>{t('ai.resources')}</h4>
          <ul>
            {arr(r.resources_required).map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </section>
      )}
      {arr(r.roadmap).length > 0 && (
        <section>
          <h4>{t('ai.roadmap')}</h4>
          <ol className="roadmap">
            {arr(r.roadmap).map((ph, i) => (
              <li key={i}>
                <strong>{ph.phase}</strong> <span className="muted">· {ph.duration}</span>
                <ul>
                  {arr(ph.steps).map((s, j) => (
                    <li key={j}>{s}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

export function AiPanel({ problemId }: { problemId: string }) {
  const { t, lang, formatDate } = useI18n()
  const { user } = useAuth()
  const [analyses, setAnalyses] = useState<AiAnalysis[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'error' | 'warn'; text: string } | null>(null)

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('ai_analyses')
      .select('id,problem_id,provider,model,language,result,created_at')
      .eq('problem_id', problemId)
      .order('created_at', { ascending: false })
      .limit(5)
    setAnalyses((data as AiAnalysis[] | null) ?? [])
    setLoading(false)
  }, [problemId])

  useEffect(() => {
    void load()
  }, [load])

  async function run() {
    setBusy(true)
    setNotice(null)
    const { error } = await supabase.functions.invoke('ai-architect', { body: { problem_id: problemId, language: lang } })
    if (error) {
      let code = 'generic'
      if (error instanceof FunctionsHttpError) {
        try {
          const body = (await error.context.json()) as { error?: string }
          code = body.error ?? 'generic'
        } catch {
          code = 'generic'
        }
      }
      if (code === 'ai_not_configured') setNotice({ kind: 'warn', text: t('ai.notConfigured') })
      else if (code === 'rate_limited') setNotice({ kind: 'error', text: t('ai.rateLimited') })
      else if (code === 'ai_bad_response') setNotice({ kind: 'error', text: t('ai.badResponse') })
      else setNotice({ kind: 'error', text: t('ai.failed') })
    } else {
      await load()
    }
    setBusy(false)
  }

  const latest = analyses[0]

  return (
    <section className="card stack" aria-labelledby="ai-title">
      <div className="row between wrap">
        <div>
          <h2 id="ai-title">🧠 {t('modules.architect.name')}</h2>
          <p className="muted">{t('ai.intro')}</p>
        </div>
        {user ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={run}>
            {busy ? t('ai.analyzing') : latest ? t('ai.reanalyze') : t('ai.analyze')}
          </button>
        ) : (
          <Link to="/login" className="btn btn-primary">
            {t('ai.loginToAnalyze')}
          </Link>
        )}
      </div>
      {notice && <Alert kind={notice.kind}>{notice.text}</Alert>}
      {busy && <Spinner label={t('ai.analyzing')} />}
      {loading && <Spinner />}
      {!loading && !latest && !busy && <p className="muted">{t('ai.none')}</p>}
      {latest && (
        <>
          <p className="muted small">
            {t('ai.generatedBy', { model: latest.model, date: formatDate(latest.created_at) })} · {t('ai.disclaimer')}
          </p>
          <Result r={latest.result} />
        </>
      )}
    </section>
  )
}
