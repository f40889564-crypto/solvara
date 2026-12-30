import { useState, type FormEvent } from 'react'
import { useI18n } from '../lib/i18n'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import type { PublicProfile } from '../lib/types'
import { Alert, Avatar } from './ui'

export default function PaymentRequestModal({
  orderId,
  payee,
  onClose,
  resubmitRequestId,
  initialAmount,
  initialNote,
  initialExternalReference,
}: {
  orderId: string
  payee: PublicProfile | null
  onClose: () => void
  resubmitRequestId?: string
  initialAmount?: number
  initialNote?: string
  initialExternalReference?: string
}) {
  const { t } = useI18n()
  const { user } = useAuth()
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '')
  const [note, setNote] = useState(initialNote ?? '')
  const [externalReference, setExternalReference] = useState(initialExternalReference ?? '')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  function selectFile(next: File | undefined) {
    setError(null)
    if (!next) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(next.type)) {
      setError(t('payments.fileType'))
      return
    }
    if (next.size > 5 * 1024 * 1024) {
      setError(t('payments.fileSize'))
      return
    }
    setFile(next)
    setPreview(URL.createObjectURL(next))
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!user || !file) return
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) return setError(t('payments.invalidAmount'))
    setBusy(true)
    setError(null)
    try {
      const invoice = await supabase.rpc('set_payment_invoice', {
        p_order_id: orderId,
        p_amount: value,
      })
      if (invoice.error) throw new Error(invoice.error.message)
      const { data: requestId, error: requestError } = resubmitRequestId
        ? await supabase.rpc('resubmit_rejected_payment', {
            p_request_id: resubmitRequestId,
            p_amount: value,
            p_note: note.trim(),
            p_external_reference: externalReference.trim(),
          })
        : await supabase.rpc('create_payment_request', {
            p_order_id: orderId,
            p_amount: value,
            p_note: note.trim(),
            p_external_reference: externalReference.trim(),
          })
      if (requestError || !requestId) throw new Error(requestError?.message ?? 'payment_request_failed')

      const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
      const receiptPath = `${user.id}/${requestId}/receipt.${extension}`
      const upload = await supabase.storage.from('payment_receipts').upload(receiptPath, file, {
        contentType: file.type,
        upsert: false,
      })
      if (upload.error) throw new Error(upload.error.message)

      const receipt = await supabase.functions.invoke('payment-receipt-register', {
        body: {
          requestId,
          storagePath: receiptPath,
          mimeType: file.type,
          sizeBytes: file.size,
        },
      })
      if (receipt.error) throw new Error(receipt.error.message)
      setSuccess(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('payments.submitFailed'))
    } finally {
      setBusy(false)
    }
  }

  if (success) {
    return (
      <div className="modal-backdrop" role="presentation">
        <div className="modal-card payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-success-title">
          <div className="payment-success-icon">✓</div>
          <h2 id="payment-success-title">{t('payments.successTitle')}</h2>
          <p>{t('payments.successText')}</p>
          <button className="btn btn-primary" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </div>
    )
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
        <button type="button" className="modal-close" aria-label={t('common.cancel')} onClick={onClose}>×</button>
        <div className="payment-payee">
          <Avatar name={payee?.full_name} username={payee?.username} size={56} />
          <div>
            <small className="muted">{t('payments.sendTo')}</small>
            <h2 id="payment-modal-title">{payee?.full_name || payee?.username}</h2>
          </div>
        </div>
        {error && <Alert>{error}</Alert>}
        <form className="payment-modal-form" onSubmit={submit}>
          <label>{t('payments.amount')}
            <div className="amount-input"><input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} required /><span>UZS</span></div>
          </label>
          <label>{t('payments.externalReference')}
            <input value={externalReference} onChange={(e) => setExternalReference(e.target.value)} maxLength={120} placeholder={t('payments.externalReferencePlaceholder')} />
          </label>
          <label>{t('payments.note')}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder={t('payments.notePlaceholder')} />
          </label>
          <div className="receipt-drop">
            {preview ? (
              <img src={preview} alt={t('payments.receiptPreview')} />
            ) : (
              <div>
                <strong>{t('payments.uploadReceipt')}</strong>
                <small className="muted">{t('payments.uploadHint')}</small>
              </div>
            )}
            <label className="btn btn-ghost">{t('payments.chooseReceipt')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => selectFile(e.target.files?.[0])} /></label>
          </div>
          <div className="payment-guide">
            <strong>{t('payments.howTo')}</strong>
            <p>{t('payments.manualGuide')}</p>
          </div>
          {amount && (
            <div className="commission-preview">
              <div><span>{t('payments.gross')}</span><strong>{Number(amount).toLocaleString()} UZS</strong></div>
              <div><span>{t('payments.commission')}</span><strong>{Math.round(Number(amount) * 0.1).toLocaleString()} UZS</strong></div>
              <div className="developer-share"><span>{t('payments.developerShare')}</span><strong>{Math.round(Number(amount) * 0.9).toLocaleString()} UZS</strong></div>
            </div>
          )}
          <button className="btn btn-primary btn-lg" disabled={busy || !file || !amount}>{busy ? t('common.loading') : t('payments.submit')}</button>
        </form>
      </div>
    </div>
  )
}
