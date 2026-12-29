import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { supabase, EVIDENCE_BUCKET, EVIDENCE_MAX_BYTES, EVIDENCE_TYPES } from '../../lib/supabase'
import { useI18n } from '../../lib/i18n'
import { errorKey, isHttpUrl, safeFileName } from '../../lib/util'
import type { Evidence, EvidenceStatus } from '../../lib/types'
import { Alert, Badge, Spinner } from '../ui'

export function evidenceTone(s: EvidenceStatus): 'green' | 'amber' | 'red' | 'blue' {
  if (s === 'verified') return 'green'
  if (s === 'needs_info') return 'amber'
  if (s === 'rejected') return 'red'
  return 'blue'
}

export async function openEvidenceFile(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(EVIDENCE_BUCKET).createSignedUrl(path, 60)
  if (error || !data) return null
  return data.signedUrl
}

export function ProofTab({ projectId, userId }: { projectId: string; userId: string }) {
  const { t, formatDate } = useI18n()
  const [items, setItems] = useState<Evidence[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [link, setLink] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data } = await supabase.from('evidence').select('*').eq('project_id', projectId).order('created_at', { ascending: false })
    setItems((data as Evidence[] | null) ?? [])
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    void load()
  }, [load])

  function onFile(f: File | null) {
    setError(null)
    if (!f) return setFile(null)
    if (!EVIDENCE_TYPES.includes(f.type)) {
      setFile(null)
      return setError(t('proof.badType'))
    }
    if (f.size > EVIDENCE_MAX_BYTES) {
      setFile(null)
      return setError(t('proof.tooBig'))
    }
    setFile(f)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (!file && !link.trim()) return setError(t('proof.needFileOrLink'))
    if (link.trim() && !isHttpUrl(link.trim())) return setError(t('proof.badLink'))
    setBusy(true)
    let path: string | null = null
    if (file) {
      path = `${projectId}/${safeFileName(file.name)}`
      const { error: upErr } = await supabase.storage.from(EVIDENCE_BUCKET).upload(path, file, { contentType: file.type, upsert: false })
      if (upErr) {
        setBusy(false)
        return setError(t(errorKey(upErr.message)))
      }
    }
    const { error: err } = await supabase.from('evidence').insert({
      project_id: projectId,
      submitted_by: userId,
      title: title.trim(),
      description: description.trim() || null,
      file_path: path,
      link_url: link.trim() || null,
    })
    setBusy(false)
    if (err) {
      if (path) await supabase.storage.from(EVIDENCE_BUCKET).remove([path])
      return setError(t(errorKey(err.message)))
    }
    setTitle('')
    setDescription('')
    setLink('')
    setFile(null)
    await load()
  }

  async function remove(ev: Evidence) {
    if (!window.confirm(t('common.confirmDelete'))) return
    const { error: err } = await supabase.from('evidence').delete().eq('id', ev.id)
    if (err) return setError(t(errorKey(err.message)))
    if (ev.file_path) await supabase.storage.from(EVIDENCE_BUCKET).remove([ev.file_path])
    await load()
  }

  async function view(path: string) {
    const url = await openEvidenceFile(path)
    if (!url) return setError(t('errors.generic'))
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  if (loading) return <Spinner />

  return (
    <div className="stack-lg">
      <section className="card stack">
        <h2>{t('modules.proof.name')}</h2>
        <Alert kind="info">{t('proof.honesty')}</Alert>
        <form className="stack" onSubmit={submit}>
          <h3>{t('proof.add')}</h3>
          <input value={title} required minLength={3} maxLength={140} placeholder={t('proof.title')} onChange={(e) => setTitle(e.target.value)} />
          <textarea value={description} maxLength={2000} rows={3} placeholder={t('proof.description')} onChange={(e) => setDescription(e.target.value)} />
          <input value={link} type="url" placeholder={t('proof.link')} onChange={(e) => setLink(e.target.value)} />
          <label>
            {t('proof.file')}
            <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
            <small className="muted">{t('proof.fileHint')}</small>
          </label>
          {error && <Alert>{error}</Alert>}
          <button className="btn btn-primary" disabled={busy}>
            {busy ? t('common.loading') : t('proof.submit')}
          </button>
        </form>
      </section>

      <section className="stack">
        {items.length === 0 && <p className="muted">{t('proof.none')}</p>}
        {items.map((ev) => (
          <div key={ev.id} className="card stack tight">
            <div className="row between wrap">
              <strong>{ev.title}</strong>
              <Badge tone={evidenceTone(ev.status)}>{t(`status.evidence.${ev.status}`)}</Badge>
            </div>
            {ev.description && <p className="prewrap">{ev.description}</p>}
            {ev.review_note && (
              <Alert kind={ev.status === 'rejected' ? 'error' : 'info'}>
                {t('proof.reviewNote')}: {ev.review_note}
              </Alert>
            )}
            <div className="meta">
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
              {ev.submitted_by === userId && (ev.status === 'pending' || ev.status === 'needs_info') && (
                <button type="button" className="link-btn" onClick={() => void remove(ev)}>
                  {t('common.delete')}
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  )
}
