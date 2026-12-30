import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../lib/auth'
import { useI18n } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import type { ChatMessage, Conversation } from '../lib/types'
import { Alert, Avatar, EmptyState, PageHead, Spinner } from '../components/ui'
import PaymentRequestModal from '../components/PaymentRequestModal'

export default function Chat() {
  const { t, formatDate } = useI18n()
  const { user, accountType } = useAuth()
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [activeId, setActiveId] = useState('')
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [paymentOpen, setPaymentOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  const loadConversations = useCallback(async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    const { data, error: err } = await supabase
      .from('conversations')
      .select('*, order:orders(id,title,status), buyer:profiles!conversations_buyer_id_fkey(id,username,full_name), developer:profiles!conversations_developer_id_fkey(id,username,full_name)')
      .order('updated_at', { ascending: false })
    setLoading(false)
    if (err) return setError(err.message)
    const rows = (data as Conversation[] | null) ?? []
    setConversations(rows)
    setActiveId((current) => current || rows[0]?.id || '')
  }, [user])

  const loadMessages = useCallback(async (conversationId: string) => {
    if (!conversationId) return
    const { data, error: err } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
    if (err) return setError(err.message)
    setMessages((data as ChatMessage[] | null) ?? [])
  }, [])

  useEffect(() => {
    void loadConversations()
  }, [loadConversations])

  useEffect(() => {
    if (!activeId) return
    void loadMessages(activeId)
  }, [activeId, loadMessages])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    if (!user) return
    const channel = supabase
      .channel(`chat:${user.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const message = payload.new as ChatMessage
        if (message.conversation_id === activeId) {
          setMessages((prev) => prev.some((m) => m.id === message.id) ? prev : [...prev, message])
        }
      })
      .subscribe()
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [activeId, user])

  async function send(e: FormEvent) {
    e.preventDefault()
    if (!user || !activeId || !body.trim()) return
    setSending(true)
    setError(null)
    const { error: err } = await supabase.from('messages').insert({
      conversation_id: activeId,
      sender_id: user.id,
      body: body.trim(),
    })
    setSending(false)
    if (err) return setError(err.message)
    setBody('')
    await loadMessages(activeId)
  }

  const active = conversations.find((c) => c.id === activeId)
  const other = active && user ? (active.buyer_id === user.id ? active.developer : active.buyer) : null

  return (
    <div className="container section stack-lg">
      <PageHead title={t('chat.title')} subtitle={t('chat.subtitle')} />
      {error && <Alert>{error}</Alert>}
      {loading ? <Spinner /> : conversations.length === 0 ? (
        <EmptyState title={t('chat.empty')} hint={t('chat.emptyHint')} />
      ) : (
        <div className="chat-shell">
          <aside className="chat-list card">
            <h2>{t('chat.conversations')}</h2>
            <div className="chat-list-items">
              {conversations.map((c) => {
                const person = user && c.buyer_id === user.id ? c.developer : c.buyer
                return (
                  <button key={c.id} type="button" className={`chat-contact ${c.id === activeId ? 'active' : ''}`} onClick={() => setActiveId(c.id)}>
                    <Avatar name={person?.full_name} username={person?.username} size={42} />
                    <span className="chat-contact-copy">
                      <strong>{person?.full_name || person?.username || t('chat.unknown')}</strong>
                      <small>{c.order?.title}</small>
                    </span>
                  </button>
                )
              })}
            </div>
          </aside>
          <section className="chat-room card">
            <header className="chat-room-head">
              <Avatar name={other?.full_name} username={other?.username} size={42} />
              <div>
                <strong>{other?.full_name || other?.username || t('chat.unknown')}</strong>
                <small className="muted">{active?.order?.title}</small>
              </div>
              <span className="badge badge-blue">{accountType === 'developer' ? t('chat.developer') : t('chat.customer')}</span>
              {accountType !== 'developer' && active?.order && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setPaymentOpen(true)}>
                  {t('payments.sendPayment')}
                </button>
              )}
            </header>
            <div className="chat-messages">
              {messages.length === 0 && <EmptyState title={t('chat.noMessages')} />}
              {messages.map((m) => (
                <div key={m.id} className={`chat-message ${m.sender_id === user?.id ? 'mine' : ''}`}>
                  <p>{m.body}</p>
                  <time>{formatDate(m.created_at)}</time>
                </div>
              ))}
              <div ref={endRef} />
            </div>
            <form className="chat-compose" onSubmit={send}>
              <input value={body} maxLength={2000} onChange={(e) => setBody(e.target.value)} placeholder={t('chat.placeholder')} />
              <button className="btn btn-primary" disabled={sending || !body.trim()}>{sending ? t('common.loading') : t('chat.send')}</button>
            </form>
          </section>
        </div>
      )}
      {paymentOpen && active?.order && (
        <PaymentRequestModal
          orderId={active.order_id}
          payee={active.developer ?? null}
          onClose={() => setPaymentOpen(false)}
        />
      )}
    </div>
  )
}
