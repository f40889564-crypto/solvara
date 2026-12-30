import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { DemoPayment, DemoDeveloperCard } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

interface PayableOrder {
  id: string
  title: string
  developer_id: string | null
  status: string
}

export default function Payments() {
  const { t } = useI18n()
  const { user, accountType } = useAuth()
  const [orders, setOrders] = useState<PayableOrder[]>([])
  const [payments, setPayments] = useState<DemoPayment[]>([])
  const [orderId, setOrderId] = useState('')
  const [amount, setAmount] = useState('')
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
    const [orderRes, paymentRes, cardRes] = await Promise.all([
      supabase.from('orders').select('id,title,developer_id,status').eq('buyer_id', user.id).in('status', ['accepted', 'in_progress', 'completed']),
      supabase.from('demo_payments').select('*').or(`payer_id.eq.${user.id},payee_id.eq.${user.id}`).order('created_at', { ascending: false }),
      supabase.from('demo_developer_cards').select('*').eq('user_id', user.id).maybeSingle(),
    ])
    setOrders(((orderRes.data as PayableOrder[] | null) ?? []).filter((o) => !!o.developer_id))
    setPayments((paymentRes.data as DemoPayment[] | null) ?? [])
    setDeveloperCard((cardRes.data as DemoDeveloperCard | null) ?? null)
    setOrderId((current) => current || ((orderRes.data as PayableOrder[] | null) ?? []).find((o) => o.developer_id)?.id || '')
    setLoading(false)
  }, [user])

  useEffect(() => {
    void load()
  }, [load])

  async function pay(e: FormEvent) {
    e.preventDefault()
    if (!user || !orderId) return
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) return setError(t('payments.invalidAmount'))
    const order = orders.find((o) => o.id === orderId)
    if (!order?.developer_id) return setError(t('payments.noDeveloper'))
    setBusy(true)
    setError(null)
    setSuccess(null)
    const { error: err } = await supabase.from('demo_payments').insert({
      order_id: order.id,
      payer_id: user.id,
      payee_id: order.developer_id,
      amount: value,
      currency: 'UZS',
      status: 'demo_pending',
    })
    setBusy(false)
    if (err) return setError(err.message)
    setAmount('')
    setSuccess(t('payments.demoCreated'))
    await load()
  }

  async function confirm(id: string) {
    setBusy(true)
    const { error: err } = await supabase.from('demo_payments').update({ status: 'demo_paid' }).eq('id', id).eq('payer_id', user?.id)
    setBusy(false)
    if (err) return setError(err.message)
    setSuccess(t('payments.demoPaid'))
    await load()
  }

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

  if (accountType === 'developer') {
    return (
      <div className="container section stack-lg">
        <PageHead title={t('payments.developerTitle')} subtitle={t('payments.developerSubtitle')} />
        {error && <Alert>{error}</Alert>}
        {success && <Alert kind="success">{success}</Alert>}
        <form className="card payment-form" onSubmit={saveCard}>
          <h2>{t('payments.cardTitle')}</h2>
          <p className="muted">{t('payments.cardSecureHint')}</p>
          {developerCard && <Alert kind="info">{t('payments.cardSavedMask', { last4: developerCard.card_last4, expiry: developerCard.card_expiry })}</Alert>}
          <label>{t('payments.cardHolder')}<input value={cardHolder} onChange={(e) => setCardHolder(e.target.value)} maxLength={80} required /></label>
          <label>{t('payments.cardNumber')}<input inputMode="numeric" value={cardNumber} onChange={(e) => setCardNumber(e.target.value.replace(/[^\d ]/g, '').slice(0, 23))} placeholder="0000 0000 0000 0000" required /></label>
          <label>{t('payments.cardExpiry')}<input value={cardExpiry} onChange={(e) => setCardExpiry(e.target.value)} placeholder="MM/YY" maxLength={5} required /></label>
          <button className="btn btn-primary" disabled={busy}>{busy ? t('common.loading') : t('payments.saveCard')}</button>
        </form>
        {loading ? <Spinner /> : payments.length === 0 ? <EmptyState title={t('payments.empty')} /> : (
          <section className="payment-list">{payments.map((p) => <article key={p.id} className="card payment-card"><div><strong>{p.amount.toLocaleString()} UZS</strong><small className="muted">{p.status}</small></div><Badge tone={p.status === 'demo_paid' ? 'green' : 'amber'}>{t(`payments.status.${p.status}`)}</Badge></article>)}</section>
        )}
      </div>
    )
  }

  return (
    <div className="container section stack-lg">
      <PageHead title={t('payments.title')} subtitle={t('payments.subtitle')} />
      <div className="payment-demo-banner"><strong>{t('payments.demoBanner')}</strong><p>{t('payments.demoBannerText')}</p></div>
      {error && <Alert>{error}</Alert>}
      {success && <Alert kind="success">{success}</Alert>}
      {accountType === 'organization' || accountType === 'buyer' ? (
        <form className="card payment-form" onSubmit={pay}>
          <h2>{t('payments.create')}</h2>
          <label>{t('payments.order')}<select value={orderId} onChange={(e) => setOrderId(e.target.value)} required><option value="">{t('payments.selectOrder')}</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}</select></label>
          <label>{t('payments.amount')}<input type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100000" required /></label>
          <button className="btn btn-primary" disabled={busy || loading || !orderId}>{busy ? t('common.loading') : t('payments.createDemo')}</button>
        </form>
      ) : null}
      <section className="stack">
        <h2>{t('payments.history')}</h2>
        {loading ? <Spinner /> : payments.length === 0 ? <EmptyState title={t('payments.empty')} /> : (
          <div className="payment-list">{payments.map((p) => <article key={p.id} className="card payment-card"><div><strong>{p.amount.toLocaleString()} UZS</strong><small className="muted">{new Date(p.created_at).toLocaleDateString()}</small></div><Badge tone={p.status === 'demo_paid' ? 'green' : p.status === 'demo_cancelled' ? 'gray' : 'amber'}>{t(`payments.status.${p.status}`)}</Badge>{p.status === 'demo_pending' && p.payer_id === user?.id && <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void confirm(p.id)}>{t('payments.confirmDemo')}</button>}</article>)}</div>
        )}
      </section>
    </div>
  )
}
