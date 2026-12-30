import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type {
  DemoDeveloperCard,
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
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [cardHolder, setCardHolder] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [developerCard, setDeveloperCard] = useState<DemoDeveloperCard | null>(null)

  const load = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    const requestQuery = supabase
      .from('payment_requests')
      .select('*')
      .order('created_at', { ascending: false })
    const [requestRes, cardRes] = await Promise.all([
      accountType === 'developer'
        ? requestQuery.eq('payee_id', user.id)
        : requestQuery.eq('payer_id', user.id),
      supabase.from('demo_developer_cards').select('*').eq('user_id', user.id).maybeSingle(),
    ])
    if (requestRes.error) setError(requestRes.error.message)
    const rows = (requestRes.data as PaymentRequest[] | null) ?? []
    setRequests(rows)
    setDeveloperCard((cardRes.data as DemoDeveloperCard | null) ?? null)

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

  async function saveCard(e: FormEvent) {
    e.preventDefault()
    if (!user) return
    const digits = cardNumber.replace(/\D/g, '')
    if (digits.length < 12 || digits.length > 19) return setError(t('payments.cardNumberInvalid'))
    if (!/^(0[1-9]|1[0-2])\/([0-9]{2})$/.test(cardExpiry)) return setError(t('payments.cardExpiryInvalid'))
    setBusy(true)
    setError(null)
    setSuccess(null)
    const payload = {
      user_id: user.id,
      card_holder: cardHolder.trim(),
      card_last4: digits.slice(-4),
      card_expiry: cardExpiry,
    }
    const { error: err } = developerCard
      ? await supabase.from('demo_developer_cards').update(payload).eq('user_id', user.id)
      : await supabase.from('demo_developer_cards').insert(payload)
    setBusy(false)
    if (err) return setError(err.message)
    setCardNumber('')
    setCardExpiry('')
    setSuccess(t('payments.cardSaved'))
    await load()
  }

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
      {accountType === 'developer' && (
        <form className="card payment-form" onSubmit={saveCard}>
          <h2>{t('payments.cardTitle')}</h2>
          <p className="muted">{t('payments.cardSecureHint')}</p>
          {developerCard && <Alert kind="info">{t('payments.cardSavedMask', { last4: developerCard.card_last4, expiry: developerCard.card_expiry })}</Alert>}
          <label>{t('payments.cardHolder')}<input value={cardHolder} onChange={(e) => setCardHolder(e.target.value)} maxLength={80} required /></label>
          <label>{t('payments.cardNumber')}<input inputMode="numeric" value={cardNumber} onChange={(e) => setCardNumber(e.target.value.replace(/[^\d ]/g, '').slice(0, 23))} placeholder="0000 0000 0000 0000" required /></label>
          <label>{t('payments.cardExpiry')}<input value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="MM/YY" maxLength={5} required /></label>
          <button className="btn btn-primary" disabled={busy}>{busy ? t('common.loading') : t('payments.saveCard')}</button>
        </form>
      )}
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
