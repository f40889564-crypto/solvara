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

export default function Payments() {
  const { t } = useI18n()
  const { user, accountType } = useAuth()
  const [requests, setRequests] = useState<PaymentRequest[]>([])
  const [profileMap, setProfileMap] = useState<Record<string, PublicProfile>>({})
  const [receiptUrls, setReceiptUrls] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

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
      rows.length ? supabase.from('payment_receipts').select('*').in('payment_request_id', rows.map((r) => r.id)) : Promise.resolve({ data: [] }),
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

  const statusTone = (status: PaymentRequest['status']) =>
    status === 'verified' ? 'green' : status === 'rejected' ? 'red' : 'amber'

  return (
    <div className="container section stack-lg">
      <PageHead
        title={accountType === 'developer' ? t('payments.developerTitle') : t('payments.title')}
        subtitle={accountType === 'developer' ? t('payments.developerSubtitle') : t('payments.subtitle')}
      />
      {error && <Alert>{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}
      {loading ? <Spinner /> : requests.length === 0 ? (
        <EmptyState title={t('payments.empty')} />
      ) : (
        <section className="payment-request-grid">
          {requests.map((request) => {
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
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}
