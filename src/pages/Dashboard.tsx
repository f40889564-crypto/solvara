import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { AccountType } from '../lib/types'
import { Alert, Badge, EmptyState, PageHead, Spinner } from '../components/ui'

type OrderStatus = 'open' | 'accepted' | 'in_progress' | 'completed' | 'cancelled'
interface Order {
  id: string
  buyer_id: string
  developer_id: string | null
  title: string
  description: string
  status: OrderStatus
  created_at: string
}

export default function Dashboard() {
  const { t } = useI18n()
  const { user, accountType, setAccountType } = useAuth()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)
  const [choosing, setChoosing] = useState<AccountType | ''>('')

  const load = useCallback(async () => {
    if (!user || !accountType) return
    setLoading(true)
    setError(null)
    let query = supabase.from('orders').select('*').order('created_at', { ascending: false }).limit(60)
    if (accountType === 'buyer' || accountType === 'organization') query = query.eq('buyer_id', user.id)
    if (accountType === 'developer') query = query.or(`status.eq.open,developer_id.eq.${user.id}`)
    const { data, error: err } = await query
    setOrders((data as Order[] | null) ?? [])
    if (err) setError(err.message)
    setLoading(false)
  }, [accountType, user])

  useEffect(() => {
    void load()
  }, [load])

  async function chooseRole() {
    if (!choosing) return
    setBusy(true)
    const res = await setAccountType(choosing)
    setBusy(false)
    if (res.error) setError(res.error)
  }

  async function createOrder(e: FormEvent) {
    e.preventDefault()
    if (!user || !title.trim()) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase.from('orders').insert({
      buyer_id: user.id,
      title: title.trim(),
      description: description.trim(),
    })
    setBusy(false)
    if (err) return setError(err.message)
    setTitle('')
    setDescription('')
    await load()
  }

  async function acceptOrder(id: string) {
    if (!user) return
    setBusy(true)
    setError(null)
    const { error: err } = await supabase
      .from('orders')
      .update({ developer_id: user.id, status: 'accepted' })
      .eq('id', id)
      .eq('status', 'open')
    setBusy(false)
    if (err) return setError(err.message)
    const order = orders.find((o) => o.id === id)
    if (order) {
      await supabase.from('conversations').insert({
        order_id: id,
        buyer_id: order.buyer_id,
        developer_id: user.id,
      })
    }
    await load()
  }

  if (!accountType) {
    return (
      <div className="container narrow section">
        <div className="card stack">
          <h1>{t('dashboard.chooseRoleTitle')}</h1>
          <p className="muted">{t('dashboard.chooseRoleText')}</p>
          {error && <Alert>{error}</Alert>}
          <div className="role-choice-grid">
          {(['buyer', 'developer', 'organization'] as const).map((type) => (
            <label key={type} className={`role-choice ${choosing === type ? 'selected' : ''}`}>
              <input type="radio" name="accountType" checked={choosing === type} onChange={() => setChoosing(type)} />
              <span className={`role-icon role-icon-${type}`} aria-hidden="true">
                {type === 'buyer' ? '🧾' : type === 'developer' ? '💻' : '🏢'}
              </span>
              <span className="role-copy"><strong>{t(`auth.accountType.${type}.title`)}</strong><small className="muted">{t(`auth.accountType.${type}.text`)}</small></span>
            </label>
          ))}
          </div>
          <button className="btn btn-primary" disabled={!choosing || busy} onClick={() => void chooseRole()}>
            {busy ? t('common.loading') : t('dashboard.chooseRoleButton')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="container section stack-lg">
      <PageHead title={t(`dashboard.${accountType}.title`)} subtitle={t(`dashboard.${accountType}.subtitle`)} />
      <div className="dashboard-shortcuts">
        <Link to="/chat" className="shortcut-card"><span>💬</span><strong>{t('nav.chat')}</strong><small>{t('dashboard.shortcutChat')}</small></Link>
        <Link to="/payments" className="shortcut-card"><span>💳</span><strong>{t('nav.payments')}</strong><small>{t('dashboard.shortcutPayments')}</small></Link>
      </div>
      {error && <Alert>{error}</Alert>}
      {(accountType === 'buyer' || accountType === 'organization') && (
        <>
          <form className="card stack" onSubmit={createOrder}>
            <h2>{t('dashboard.buyer.createTitle')}</h2>
            <label>{t('dashboard.buyer.orderTitle')}<input required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            <label>{t('dashboard.buyer.orderDescription')}<textarea required rows={4} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
            <button className="btn btn-primary" disabled={busy}>{busy ? t('common.loading') : t('dashboard.buyer.createButton')}</button>
          </form>
          <section className="card stack">
            <h2>{t('dashboard.buyer.myOrders')}</h2>
            {loading ? <Spinner /> : orders.length === 0 ? <EmptyState title={t('dashboard.buyer.noOrders')} /> : (
              <ul className="list-reset stack">{orders.map((o) => <li key={o.id} className="card inner stack tight"><div className="row between wrap"><strong>{o.title}</strong><Badge tone={o.status === 'open' ? 'amber' : o.status === 'accepted' ? 'blue' : 'green'}>{t(`dashboard.status.${o.status}`)}</Badge></div><p>{o.description}</p></li>)}</ul>
            )}
          </section>
        </>
      )}
      {accountType === 'developer' && (
        <section className="card stack">
          <h2>{t('dashboard.developer.openOrders')}</h2>
          {loading ? <Spinner /> : orders.length === 0 ? <EmptyState title={t('dashboard.developer.noOrders')} /> : (
            <ul className="list-reset stack">{orders.map((o) => <li key={o.id} className="card inner stack tight"><strong>{o.title}</strong><p>{o.description}</p><button className="btn btn-primary" disabled={busy} onClick={() => void acceptOrder(o.id)}>{t('dashboard.developer.accept')}</button></li>)}</ul>
          )}
        </section>
      )}
      {accountType === 'organization' && (
        <section className="card stack">
          <h2>{t('dashboard.organization.title')}</h2>
          <p className="muted">{t('dashboard.organization.text')}</p>
          <div className="row wrap"><Link to="/organizations" className="btn btn-primary">{t('dashboard.organization.manage')}</Link><Link to="/organizations" className="btn btn-ghost">{t('dashboard.organization.create')}</Link></div>
        </section>
      )}
    </div>
  )
}
