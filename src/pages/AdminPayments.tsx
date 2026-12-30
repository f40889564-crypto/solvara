import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type {
  PaymentCommission,
  PaymentReceipt,
  PaymentRequest,
  PaymentVerification,
  PublicProfile,
} from '../lib/types'
import { Alert, Avatar, Badge, EmptyState, Spinner } from '../components/ui'

export default function AdminPayments() {
  const { t } = useI18n()
  const [requests, setRequests] = useState<PaymentRequest[]>([])
  const [profiles, setProfiles] = useState<Record<string, PublicProfile>>({})
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({})
  const [filter, setFilter] = useState<'pending' | 'all'>('pending')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<PaymentRequest | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    let query = supabase.from('payment_requests').select('*').order('created_at', { ascending: false })
    if (filter === 'pending') query = query.eq('status', 'pending')
    const { data, error: err } = await query
    if (err) {
      setError(err.message)
      setLoading(false)
      return
    }
    const rows = (data as PaymentRequest[] | null) ?? []
    setRequests(rows)
    const ids = [...new Set(rows.flatMap((r) => [r.payer_id, r.payee_id]))]
    const profileRes = ids.length
      ? await supabase.from('profiles').select('id,username,full_name,bio,skills,country').in('id', ids)
      : { data: [] }
    setProfiles(Object.fromEntries(((profileRes.data as PublicProfile[] | null) ?? []).map((p) => [p.id, p])))

    const [receipts, commissions, verifications] = await Promise.all([
      rows.length
        ? supabase.from('payment_receipts').select('*').in('payment_request_id', rows.map((r) => r.id))
        : Promise.resolve({ data: [] }),
      rows.length
        ? supabase.from('payment_commissions').select('*').in('payment_request_id', rows.map((r) => r.id))
        : Promise.resolve({ data: [] }),
      rows.length
        ? supabase.from('payment_verifications').select('*').in('payment_request_id', rows.map((r) => r.id))
        : Promise.resolve({ data: [] }),
    ])
    const receiptRows = (receipts.data as PaymentReceipt[] | null) ?? []
    const commissionRows = (commissions.data as PaymentCommission[] | null) ?? []
    const verificationRows = (verifications.data as PaymentVerification[] | null) ?? []
    setRequests((prev) =>
      prev.map((r) => ({
        ...r,
        receipt: receiptRows.find((x) => x.payment_request_id === r.id),
        commission: commissionRows.find((x) => x.payment_request_id === r.id),
        verification: verificationRows.find((x) => x.payment_request_id === r.id),
      })),
    )
    const urls: Record<string, string> = {}
    await Promise.all(receiptRows.map(async (receipt) => {
      const signed = await supabase.storage.from('payment_receipts').createSignedUrl(receipt.storage_path, 3600)
      if (signed.data?.signedUrl) urls[receipt.id] = signed.data.signedUrl
    }))
    setReceiptUrls(urls)
    setLoading(false)
  }, [filter])

  useEffect(() => {
    void load()
  }, [load])

  async function verify(id: string) {
    setBusy(true)
    setError(null)
    setSuccess(null)
    const { error: err } = await supabase.rpc('verify_payment_request', { p_request_id: id })
    setBusy(false)
    if (err) return setError(err.message)
    setSuccess(t('adminPayments.verified'))
    await load()
  }

  async function reject() {
    if (!rejecting || !rejectReason.trim()) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('reject_payment_request', {
      p_request_id: rejecting.id,
      p_reason: rejectReason.trim(),
    })
    setBusy(false)
    if (err) return setError(err.message)
    setRejecting(null)
    setRejectReason('')
    setSuccess(t('adminPayments.rejected'))
    await load()
  }

  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <div className="tabs compact-tabs">
          <button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>{t('adminPayments.pending')}</button>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>{t('adminPayments.all')}</button>
        </div>
        <span className="muted small">{t('adminPayments.reviewHint')}</span>
      </div>
      {error && <Alert>{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}
      {loading ? <Spinner /> : requests.length === 0 ? (
        <EmptyState title={t('adminPayments.empty')} />
      ) : (
        <div className="table-wrap admin-payment-table">
          <table>
            <thead>
              <tr>
                <th>{t('adminPayments.receipt')}</th>
                <th>{t('adminPayments.payer')}</th>
                <th>{t('adminPayments.developer')}</th>
                <th>{t('adminPayments.amount')}</th>
                <th>{t('adminPayments.date')}</th>
                <th>{t('adminPayments.status')}</th>
                <th>{t('adminPayments.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => {
                const payer = profiles[request.payer_id]
                const payee = profiles[request.payee_id]
                const receiptUrl = request.receipt ? receiptUrls[request.receipt.id] : undefined
                return (
                  <tr key={request.id}>
                    <td>
                      {receiptUrl ? (
                        <a href={receiptUrl} target="_blank" rel="noreferrer">
                          <img className="admin-payment-thumb" src={receiptUrl} alt={t('adminPayments.receipt')} />
                        </a>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <div className="admin-payment-person">
                        <Avatar name={payer?.full_name} username={payer?.username} size={34} />
                        <div><strong>{payer?.full_name || payer?.username}</strong><small className="muted">{request.payer_account_type === 'organization' ? t('payments.organization') : t('payments.user')}</small></div>
                      </div>
                    </td>
                    <td><strong>{payee?.full_name || payee?.username}</strong></td>
                    <td>
                      <strong>{Number(request.amount).toLocaleString()} UZS</strong>
                      {request.commission && (
                        <small className="muted admin-payment-split">
                          {t('payments.commission')}: {Number(request.commission.commission_amount).toLocaleString()} UZS
                          <br />
                          {t('payments.developerShare')}: {Number(request.commission.developer_amount).toLocaleString()} UZS
                        </small>
                      )}
                    </td>
                    <td>{new Date(request.created_at).toLocaleString()}</td>
                    <td>
                      <Badge tone={request.status === 'verified' ? 'green' : request.status === 'rejected' ? 'red' : 'amber'}>
                        {t(`payments.status.${request.status}`)}
                      </Badge>
                    </td>
                    <td>
                      {request.status === 'pending' && (
                        <div className="row wrap tight">
                          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void verify(request.id)}>{t('adminPayments.verify')}</button>
                          <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => { setRejecting(request); setRejectReason('') }}>{t('adminPayments.reject')}</button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {rejecting && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && setRejecting(null)}>
          <div className="modal-card" role="dialog" aria-modal="true">
            <h2>{t('adminPayments.rejectTitle')}</h2>
            <p className="muted">{t('adminPayments.rejectHint')}</p>
            <textarea value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} maxLength={1000} rows={4} />
            <div className="row wrap">
              <button className="btn btn-ghost" onClick={() => setRejecting(null)}>{t('common.cancel')}</button>
              <button className="btn btn-danger" disabled={busy || !rejectReason.trim()} onClick={() => void reject()}>{busy ? t('common.loading') : t('adminPayments.reject')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
