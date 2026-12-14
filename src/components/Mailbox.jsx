import { useEffect, useRef, useState } from 'react'
import { Pencil, Send, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { hasUnreadMessages } from '../lib/parentMessages.js'

const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: '2-digit', month: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('nb-NO', { hour: '2-digit', minute: '2-digit' })

export function useParentMessages(user, role, open) {
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const refreshRef = useRef(() => {})
  const otherRole = role === 'pappa' ? 'mamma' : 'pappa'
  const readColumn = role === 'pappa' ? 'read_by_pappa' : 'read_by_mamma'

  useEffect(() => {
    if (!user?.id || !role) {
      setMessages([])
      setError('')
      setRealtimeError('')
      return
    }
    let active = true
    let version = 0
    let timer
    async function refresh() {
      const current = ++version
      if (open) {
        const { error: readError } = await supabase.from('parent_messages').update({ [readColumn]: true }).eq('sender_role', otherRole).eq(readColumn, false)
        if (!active || current !== version) return
        if (readError) { setError(`Kunne ikke markere meldinger som lest: ${readError.message}`); return }
      }
      const rows = []
      for (let offset = 0; ; offset += 500) {
        const { data, error: loadError } = await supabase.from('parent_messages').select('*').order('created_at').order('id').range(offset, offset + 499)
        if (!active || current !== version) return
        if (loadError) { setError(`Kunne ikke hente meldinger: ${loadError.message}`); return }
        rows.push(...data)
        if (data.length < 500) break
      }
      setMessages(rows)
      setError('')
    }
    refreshRef.current = refresh
    const channel = supabase.channel(`parent-messages-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parent_messages' }, () => {
        clearTimeout(timer)
        timer = setTimeout(refresh, 150)
      })
      .subscribe(status => {
        if (!active) return
        if (status === 'SUBSCRIBED') { setRealtimeError(''); refresh() }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setRealtimeError('Sanntidsoppdatering av meldinger er utilgjengelig. Last siden på nytt.')
      })
    refresh()
    return () => { active = false; version++; clearTimeout(timer); refreshRef.current = () => {}; supabase.removeChannel(channel) }
  }, [user?.id, role, open, otherRole, readColumn])

  return { messages, setMessages, error, setError, realtimeError, refreshRef, unread: role ? hasUnreadMessages(messages, role) : false }
}

export default function Mailbox({ role, mailbox, deleteMode }) {
  const { messages, setMessages, error, setError, realtimeError, refreshRef } = mailbox
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [messageBusy, setMessageBusy] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editBody, setEditBody] = useState('')
  const threadRef = useRef(null)
  const lastMessageId = messages.at(-1)?.id
  const otherRole = role === 'pappa' ? 'mamma' : 'pappa'

  useEffect(() => {
    const thread = threadRef.current
    if (thread) thread.scrollTo({ top: thread.scrollHeight, behavior: 'smooth' })
  }, [lastMessageId])

  async function send(event) {
    event.preventDefault()
    const trimmed = body.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError('')
    const { error: sendError } = await supabase.from('parent_messages').insert({ sender_role: role, body: trimmed })
    setBusy(false)
    if (sendError) setError(`Kunne ikke sende meldingen: ${sendError.message}`)
    else { setBody(''); refreshRef.current() }
  }

  async function react(message, reaction) {
    if (messageBusy) return
    setMessageBusy(message.id)
    setError('')
    const nextReaction = message.reaction === reaction ? null : reaction
    const { data, error: reactionError } = await supabase.from('parent_messages')
      .update({ reaction: nextReaction })
      .eq('id', message.id).eq('sender_role', otherRole).select('id').maybeSingle()
    if (reactionError || !data) setError(`Kunne ikke lagre reaksjonen: ${reactionError?.message || 'Meldingen finnes ikke lenger.'}`)
    else {
      setMessages(rows => rows.map(row => row.id === message.id ? { ...row, reaction: nextReaction } : row))
      await refreshRef.current()
    }
    setMessageBusy(null)
  }

  async function saveEdit(event, message) {
    event.preventDefault()
    const trimmed = editBody.trim()
    if (!trimmed || messageBusy) return
    if (trimmed === message.body) { setEditingId(null); return }
    setMessageBusy(message.id)
    setError('')
    const { data, error: editError } = await supabase.from('parent_messages')
      .update({ body: trimmed }).eq('id', message.id).eq('sender_role', role).select().maybeSingle()
    if (editError || !data) setError(`Kunne ikke redigere meldingen: ${editError?.message || 'Meldingen finnes ikke lenger.'}`)
    else {
      setMessages(rows => rows.map(row => row.id === message.id ? data : row))
      setEditingId(null)
      await refreshRef.current()
    }
    setMessageBusy(null)
  }

  async function deleteMessage(message) {
    if (role !== 'pappa' || !deleteMode || messageBusy || !window.confirm('Slette meldingen?')) return
    setMessageBusy(message.id)
    setError('')
    const { data, error: deleteError } = await supabase.from('parent_messages').delete().eq('id', message.id).select('id').maybeSingle()
    if (deleteError || !data) setError(`Kunne ikke slette meldingen: ${deleteError?.message || 'Meldingen finnes ikke lenger.'}`)
    else {
      setMessages(rows => rows.filter(row => row.id !== message.id))
      await refreshRef.current()
    }
    setMessageBusy(null)
  }

  return <section className="mailbox" aria-label="Meldinger">
    <div className="message-thread" ref={threadRef} aria-live="polite">
      {messages.length === 0 && <p className="muted">Ingen meldinger ennå.</p>}
      {messages.map(message => <article key={message.id} className={`message-bubble ${message.sender_role === role ? 'own' : ''}`}>
        <div className="message-meta"><span className={`message-role ${message.sender_role}`}>{message.sender_role === 'pappa' ? 'Pappa' : 'Mamma'}</span><time dateTime={message.created_at}>{dateFormat.format(new Date(message.created_at)).replace(/\.$/, '')} kl. {timeFormat.format(new Date(message.created_at))}</time>{message.edited_at && <span>(redigert)</span>}</div>
        {editingId === message.id ? <form className="message-edit" onSubmit={event => saveEdit(event, message)}>
          <textarea aria-label="Rediger melding" value={editBody} onChange={event => setEditBody(event.target.value)} maxLength={1000} rows={3} autoFocus />
          <div><button type="button" className="secondary" disabled={messageBusy !== null} onClick={() => setEditingId(null)}>Avbryt</button><button type="submit" className="primary" disabled={messageBusy !== null || !editBody.trim()}>Lagre</button></div>
        </form> : <p>{message.body}</p>}
        <div className="message-actions">
          {message.sender_role !== role ? <>
            <button type="button" className={`reaction-button up ${message.reaction === 'up' ? 'active' : ''}`} aria-label="Tommel opp" aria-pressed={message.reaction === 'up'} disabled={messageBusy !== null} onClick={() => react(message, 'up')}><ThumbsUp size={18} /></button>
            <button type="button" className={`reaction-button down ${message.reaction === 'down' ? 'active' : ''}`} aria-label="Tommel ned" aria-pressed={message.reaction === 'down'} disabled={messageBusy !== null} onClick={() => react(message, 'down')}><ThumbsDown size={18} /></button>
          </> : <>
            {message.reaction === 'up' && <span className="reaction-badge up" aria-label="Mottakeren svarte tommel opp" role="img"><ThumbsUp size={18} /></span>}
            {message.reaction === 'down' && <span className="reaction-badge down" aria-label="Mottakeren svarte tommel ned" role="img"><ThumbsDown size={18} /></span>}
            <button type="button" className="message-edit-button" aria-label="Rediger melding" disabled={messageBusy !== null || editingId === message.id} onClick={() => { setEditingId(message.id); setEditBody(message.body); setError('') }}><Pencil size={16} /></button>
          </>}
          {role === 'pappa' && deleteMode && <button type="button" className="message-delete" aria-label="Slett melding" disabled={messageBusy !== null} onClick={() => deleteMessage(message)}><Trash2 size={16} /></button>}
        </div>
      </article>)}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {realtimeError && <p className="error" role="alert">{realtimeError}</p>}
    <form className="message-form" onSubmit={send}>
      <input aria-label="Melding" placeholder="Skriv en kort melding..." value={body} onChange={event => setBody(event.target.value)} maxLength={1000} />
      <button className="primary" type="submit" disabled={busy || !body.trim()} aria-label="Send melding"><Send size={18} /></button>
    </form>
  </section>
}
