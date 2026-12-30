import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type {
  PaymentCommission,
  PaymentNotification,
  PaymentReceipt,
  PaymentRequest,
  PaymentVerification,
  PublicProfile,
} from '../lib/types'
import { Alert, Avatar, Badge, EmptyState, PageHead, Spinner } from '../components/ui'
import PaymentRequestModal from '../components/PaymentRequestModal'

export default function Payments() {
  const { t } = useI18n()
  const { user, accountType } = useAuth()
  const [requests, setRequests] = useState<PaymentRequest[]>([])
  const [profileMap, setProfileMap] = useState<Record<string, PublicProfile>>({})
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [reuploadRequest, setReuploadRequest] = useState<PaymentRequest | null>(null)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all')

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    const requestQuery = supabase
      .from('payment_requests')
      .select('*')
      .order('created_at', { ascending: false })
    const [requestRes] = await Promise.all([
      accountType === 'developer'
        ? requestQuery.eq('payee_id', user.id)
        : requestQuery.eq('payer_id', user.id),
    ])
    if (requestRes.error) setError(requestRes.error.message)
    const rows = (requestRes.data as PaymentRequest[] | null) ?? []
    setRequests(rows)

    const ids = [...new Set(rows.flatMap((r) => [r.payer_id, r.payee_id]))]
    if (ids.length > 0) {
      const profiles = await supabase
        .from('profiles')
        .select('id,username,full_name,bio,skills,country')
        .in('id', ids)
      setProfileMap(
        Object.fromEntries(
          ((profiles.data as PublicProfile[] | null) ?? []).map((p) => [p.id, p]),
        ),
      )
    }

    const [receipts, commissions, verifications] = await Promise.all([
      rows.length ? supabase.from('payment_receipts').select('*').eq('is_active', true).in('payment_request_id', rows.map((r) => r.id)) : Promise.resolve({ data: [] }),
      rows.length ? supabase.from('payment_commissions').select('*').in('payment_request_id', rows.map((r) => r.id)) : Promise.resolve({ data: [] }),
      rows.length ? supabase.from('payment_verifications').select('*').in('payment_request_id', rows.map((r) => r.id)) : Promise.resolve({ data: [] }),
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
  }, [accountType, user])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`payment-notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'payment_notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const n = payload.new as PaymentNotification
          setSuccess(n.body)
          void load()
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [load, user])

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`payment-status:${user.id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'payment_requests' },
        (payload) => {
          const updated = payload.new as PaymentRequest
          if (updated.payer_id === user.id || updated.payee_id === user.id) {
            setRequests((prev) => prev.map((r) => r.id === updated.id ? { ...r, ...updated } : r))
            void load()
          }
        },
      )
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [load, user])

  async function dispute(request: PaymentRequest) {
    const reason = window.prompt(t('payments.disputePrompt'))
    if (!reason || reason.trim().length < 10) return setError(t('payments.disputeShort'))
    const { error: err } = await supabase.rpc('submit_payment_dispute', {
      p_request_id: request.id,
      p_reason: reason.trim(),
    })
    if (err) return setError(err.message)
    setSuccess(t('payments.disputeSubmitted'))
  }

  const statusTone = (status: PaymentRequest['status']) =>
    status === 'verified' ? 'green' : status === 'rejected' ? 'red' : 'amber'
  const gross = requests.reduce((sum, r) => sum + Number(r.amount), 0)
  const verified = requests.filter((r) => r.status === 'verified')
  const developerTotal = verified.reduce((sum, r) => sum + Number(r.commission?.developer_amount ?? 0), 0)
  const commissionTotal = verified.reduce((sum, r) => sum + Number(r.commission?.commission_amount ?? 0), 0)

  return (
    <div className="container section stack-lg">
      <PageHead
        title={accountType === 'developer' ? t('payments.developerTitle') : t('payments.title')}
        subtitle={accountType === 'developer' ? t('payments.developerSubtitle') : t('payments.subtitle')}
      />
      {error && <Alert>{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}
      <div className="payment-stats">
        <article className="card stat"><strong>{requests.length}</strong><span className="muted">{t('payments.totalRequests')}</span></article>
        <article className="card stat"><strong>{verified.length}</strong><span className="muted">{t('payments.verifiedCount')}</span></article>
        <article className="card stat"><strong>{gross.toLocaleString()} UZS</strong><span className="muted">{t('payments.totalSubmitted')}</span></article>
        {accountType === 'developer' && (
          <>
            <article className="card stat"><strong>{developerTotal.toLocaleString()} UZS</strong><span className="muted">{t('payments.earnings')}</span></article>
            <article className="card stat"><strong>{commissionTotal.toLocaleString()} UZS</strong><span className="muted">{t('payments.commissionTotal')}</span></article>
          </>
        )}
      </div>
      <div className="payment-toolbar">
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('payments.search')} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}>
          <option value="all">{t('adminPayments.all')}</option>
          <option value="pending">{t('payments.status.pending')}</option>
          <option value="verified">{t('payments.status.verified')}</option>
          <option value="rejected">{t('payments.status.rejected')}</option>
        </select>
      </div>
      {loading ? <Spinner /> : requests.length === 0 ? (
        <EmptyState title={t('payments.empty')} />
      ) : (
        <section className="payment-request-grid">
          {requests
            .filter((request) => statusFilter === 'all' || request.status === statusFilter)
            .filter((request) => {
              const person = profileMap[accountType === 'developer' ? request.payer_id : request.payee_id]
              const haystack = `${request.note ?? ''} ${request.external_reference ?? ''} ${person?.full_name ?? ''} ${person?.username ?? ''} ${request.amount}`.toLowerCase()
              return haystack.includes(search.toLowerCase())
            })
            .map((request) => {
            const otherId = accountType === 'developer' ? request.payer_id : request.payee_id
            const other = profileMap[otherId]
            const receiptUrl = request.receipt ? receiptUrls[request.receipt.id] : undefined
            return (
              <article key={request.id} className="card payment-request-card">
                <div className="payment-request-head">
                  <Avatar name={other?.full_name} username={other?.username} size={44} />
                  <div>
                    <strong>{other?.full_name || other?.username || t('chat.unknown')}</strong>
                    <small className="muted">{request.payer_account_type === 'organization' ? t('payments.organization') : t('payments.user')}</small>
                  </div>
                  <Badge tone={statusTone(request.status)}>{t(`payments.status.${request.status}`)}</Badge>
                </div>
                <div className="payment-request-money">
                  <div><span>{t('payments.gross')}</span><strong>{Number(request.amount).toLocaleString()} UZS</strong></div>
                  {request.commission && (
                    <>
                      <div><span>{t('payments.commission')}</span><strong>{Number(request.commission.commission_amount).toLocaleString()} UZS</strong></div>
                      <div className="developer-share"><span>{t('payments.developerShare')}</span><strong>{Number(request.commission.developer_amount).toLocaleString()} UZS</strong></div>
                    </>
                  )}
                </div>
                {request.note && <p className="muted">{request.note}</p>}
                {request.external_reference && <p className="muted small">{t('payments.externalReference')}: {request.external_reference}</p>}
                {receiptUrl && (
                  <a href={receiptUrl} target="_blank" rel="noreferrer" className="payment-receipt">
                    <img src={receiptUrl} alt={t('payments.receiptPreview')} />
                    <span>{t('payments.openReceipt')}</span>
                  </a>
                )}
                <div className="payment-request-meta">
                  <span>{new Date(request.created_at).toLocaleString()}</span>
                  {request.verification?.reason && <p className="payment-rejection">{request.verification.reason}</p>}
                </div>
                {request.status === 'rejected' && accountType !== 'developer' && (
                  <button className="btn btn-primary btn-sm" onClick={() => setReuploadRequest(request)}>{t('payments.resubmit')}</button>
                )}
                {request.status !== 'pending' && accountType !== 'developer' && (
                  <button className="btn btn-ghost btn-sm" onClick={() => void dispute(request)}>{t('payments.dispute')}</button>
                )}
              </article>
            )
          })}
        </section>
      )}
      {reuploadRequest && (
        <PaymentRequestModal
          orderId={reuploadRequest.order_id}
          payee={profileMap[reuploadRequest.payee_id] ?? null}
          resubmitRequestId={reuploadRequest.id}
          initialAmount={Number(reuploadRequest.amount)}
          initialNote={reuploadRequest.note}
          initialExternalReference={reuploadRequest.external_reference ?? ''}
          onClose={() => { setReuploadRequest(null); void load() }}
        />
      )}
    </div>
  )
}
