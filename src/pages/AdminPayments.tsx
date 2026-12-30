import { useCallback, useEffect, useState } from 'react'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type {
  PaymentCommission,
  PaymentAuditLog,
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
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all')
  const [search, setSearch] = useState('')
  const [auditLogs, setAuditLogs] = useState<PaymentAuditLog[]>([])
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
        ? supabase.from('payment_receipts').select('*').eq('is_active', true).in('payment_request_id', rows.map((r) => r.id))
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
    const auditRes = await supabase
      .from('payment_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setAuditLogs((auditRes.data as PaymentAuditLog[] | null) ?? [])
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

  async function markSuspicious(request: PaymentRequest) {
    const reason = window.prompt(t('adminPayments.suspiciousReason'))
    if (!reason || reason.trim().length < 5) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.rpc('mark_payment_suspicious', {
      p_request_id: request.id,
      p_reason: reason.trim(),
    })
    setBusy(false)
    if (err) return setError(err.message)
    await load()
  }

  function exportCsv() {
    const visible = requests.filter((r) => {
      const payer = profiles[r.payer_id]
      const payee = profiles[r.payee_id]
      const haystack = `${r.amount} ${r.status} ${r.external_reference ?? ''} ${r.note ?? ''} ${payer?.full_name ?? ''} ${payer?.username ?? ''} ${payee?.full_name ?? ''} ${payee?.username ?? ''}`.toLowerCase()
      return haystack.includes(search.toLowerCase())
    })
    const rows = [
      ['id', 'payer', 'payer_type', 'payee', 'amount', 'commission', 'developer_amount', 'status', 'created_at', 'external_reference', 'suspicious'],
      ...visible.map((r) => [
        r.id,
        profiles[r.payer_id]?.username ?? r.payer_id,
        r.payer_account_type,
        profiles[r.payee_id]?.username ?? r.payee_id,
        String(r.amount),
        String(r.commission?.commission_amount ?? ''),
        String(r.commission?.developer_amount ?? ''),
        r.status,
        r.created_at,
        r.external_reference ?? '',
        String(r.suspicious),
      ]),
    ]
    const csv = rows.map((row) => row.map((value) => `"${String(value).split('"').join('""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `sollvara-payments-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const visibleRequests = requests
    .filter((r) => statusFilter === 'all' || r.status === statusFilter)
    .filter((r) => {
      const payer = profiles[r.payer_id]
      const payee = profiles[r.payee_id]
      const haystack = `${r.amount} ${r.status} ${r.external_reference ?? ''} ${r.note ?? ''} ${payer?.full_name ?? ''} ${payer?.username ?? ''} ${payee?.full_name ?? ''} ${payee?.username ?? ''}`.toLowerCase()
      return haystack.includes(search.toLowerCase())
    })
  const total = visibleRequests.reduce((sum, r) => sum + Number(r.amount), 0)
  const verified = visibleRequests.filter((r) => r.status === 'verified')
  const commission = verified.reduce((sum, r) => sum + Number(r.commission?.commission_amount ?? 0), 0)
  const suspicious = visibleRequests.filter((r) => r.suspicious)
  const statusCounts = [
    { key: 'pending', count: visibleRequests.filter((r) => r.status === 'pending').length },
    { key: 'verified', count: visibleRequests.filter((r) => r.status === 'verified').length },
    { key: 'rejected', count: visibleRequests.filter((r) => r.status === 'rejected').length },
  ]
  const maxStatusCount = Math.max(1, ...statusCounts.map((x) => x.count))

  return (
    <div className="stack-lg">
      <div className="row between wrap">
        <div className="tabs compact-tabs">
          <button className={filter === 'pending' ? 'active' : ''} onClick={() => setFilter('pending')}>{t('adminPayments.pending')}</button>
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>{t('adminPayments.all')}</button>
        </div>
        <span className="muted small">{t('adminPayments.reviewHint')}</span>
      </div>
      <div className="admin-payment-toolbar">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('adminPayments.search')} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="all">{t('adminPayments.all')}</option>
          <option value="pending">{t('payments.status.pending')}</option>
          <option value="verified">{t('payments.status.verified')}</option>
          <option value="rejected">{t('payments.status.rejected')}</option>
        </select>
        <button className="btn btn-ghost" onClick={exportCsv}>{t('adminPayments.exportCsv')}</button>
      </div>
      <div className="payment-stats admin-payment-stats">
        <article className="card stat"><strong>{visibleRequests.length}</strong><span className="muted">{t('adminPayments.requests')}</span></article>
        <article className="card stat"><strong>{total.toLocaleString()} UZS</strong><span className="muted">{t('adminPayments.total')}</span></article>
        <article className="card stat"><strong>{commission.toLocaleString()} UZS</strong><span className="muted">{t('adminPayments.commission')}</span></article>
        <article className="card stat"><strong>{suspicious.length}</strong><span className="muted">{t('adminPayments.suspicious')}</span></article>
      </div>
      <div className="card admin-payment-chart">
        <h2>{t('adminPayments.statusChart')}</h2>
        <div className="payment-chart-bars">
          {statusCounts.map((item) => (
            <div key={item.key} className="payment-chart-row">
              <span>{t(`payments.status.${item.key}`)}</span>
              <div className="payment-chart-track"><div className={`payment-chart-fill ${item.key}`} style={{ width: `${(item.count / maxStatusCount) * 100}%` }} /></div>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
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
              {visibleRequests.map((request) => {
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
                      {request.suspicious && <Badge tone="red">{t('adminPayments.suspicious')}</Badge>}
                      {request.commission && (
                        <small className="muted admin-payment-split">
                          {t('payments.commission')}: {Number(request.commission.commission_amount).toLocaleString()} UZS
                          <br />
                          {t('payments.developerShare')}: {Number(request.commission.developer_amount).toLocaleString()} UZS
                        </small>
                      )}
                      <section className="card stack">
                        <h2>{t('adminPayments.audit')}</h2>
                        {auditLogs.length === 0 ? <EmptyState title={t('adminPayments.noAudit')} /> : (
                          <div className="table-wrap">
                            <table>
                              <thead><tr><th>{t('adminPayments.date')}</th><th>{t('adminPayments.action')}</th><th>{t('adminPayments.status')}</th></tr></thead>
                              <tbody>{auditLogs.map((log) => <tr key={log.id}><td>{new Date(log.created_at).toLocaleString()}</td><td>{log.action}</td><td>{log.old_status ?? '—'} → {log.new_status ?? '—'}</td></tr>)}</tbody>
                            </table>
                          </div>
                        )}
                      </section>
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
                          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void markSuspicious(request)}>{t('adminPayments.markSuspicious')}</button>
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
