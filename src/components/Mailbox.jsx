import { useEffect, useRef, useState } from 'react'
import { CalendarPlus, Check, Pencil, Send, ThumbsDown, ThumbsUp, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { hasUnreadMessages, markIncomingMessagesRead } from '../lib/parentMessages.js'

const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: '2-digit', month: '2-digit' })
const swapDateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat('nb-NO', { hour: '2-digit', minute: '2-digit' })
const swapStatusLabels = { pappa: 'Pappa', mamma: 'Mamma' }
const swapDecisionLabels = { pending: 'Venter på svar', accepted: 'Godtatt', declined: 'Avslått' }
const dateTime = value => {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
const chronological = (a, b) => {
  const aTime = dateTime(a.created_at)?.getTime() ?? 0
  const bTime = dateTime(b.created_at)?.getTime() ?? 0
  return aTime - bTime || String(a.id).localeCompare(String(b.id))
}
const swapRequestDate = value => {
  const [year, month, day] = value.split('-').map(Number)
  return swapDateFormat.format(new Date(year, month - 1, day))
}

export function useParentMessages(user, role, open) {
  const [messages, setMessages] = useState([])
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [swapRequests, setSwapRequests] = useState([])
  const [swapRequestsLoading, setSwapRequestsLoading] = useState(false)
  const [swapError, setSwapError] = useState('')
  const [swapRealtimeError, setSwapRealtimeError] = useState('')
  const refreshRef = useRef(() => {})
  const refreshSwapRequestsRef = useRef(() => {})
  const pendingReadUpdates = useRef(new Set())
  const otherRole = role === 'pappa' ? 'mamma' : 'pappa'
  const readColumn = role === 'pappa' ? 'read_by_pappa' : 'read_by_mamma'

  useEffect(() => {
    if (!user?.id || !role) {
      setMessages([])
      setError('')
      setRealtimeError('')
      setSwapRequests([])
      setSwapRequestsLoading(false)
      setSwapError('')
      setSwapRealtimeError('')
      return
    }
    let active = true
    let version = 0
    let swapVersion = 0
    let timer
    let swapTimer
    if (open) setMessages(rows => markIncomingMessagesRead(rows, role))
    async function refresh() {
      const current = ++version
      if (open) {
        const update = Promise.resolve(supabase.from('parent_messages').update({ [readColumn]: true }).eq('sender_role', otherRole).eq(readColumn, false))
        pendingReadUpdates.current.add(update)
        const { error: readError } = await update
        pendingReadUpdates.current.delete(update)
        if (!active || current !== version) return
        if (readError) { setError(`Kunne ikke markere meldinger som lest: ${readError.message}`); return }
      } else {
        await Promise.all(pendingReadUpdates.current)
        if (!active || current !== version) return
      }
      const rows = []
      for (let offset = 0; ; offset += 500) {
        const { data, error: loadError } = await supabase.from('parent_messages').select('*').order('created_at').order('id').range(offset, offset + 499)
        if (!active || current !== version) return
        if (loadError) { setError(`Kunne ikke hente meldinger: ${loadError.message}`); return }
        rows.push(...data)
        if (data.length < 500) break
      }
      setMessages(open ? markIncomingMessagesRead(rows, role) : rows)
      setError('')
    }
    async function refreshSwapRequests() {
      const current = ++swapVersion
      setSwapRequestsLoading(true)
      const rows = []
      try {
        for (let offset = 0; ; offset += 500) {
          const { data, error: loadError } = await supabase.from('swap_requests').select('*')
            .order('created_at').order('id').range(offset, offset + 499)
          if (!active || current !== swapVersion) return
          if (loadError) {
            setSwapError(`Kunne ikke hente bytteforespørsler: ${loadError.message}`)
            setSwapRequestsLoading(false)
            return
          }
          rows.push(...data)
          if (data.length < 500) break
        }
      } catch (loadError) {
        if (!active || current !== swapVersion) return
        setSwapError(`Kunne ikke hente bytteforespørsler: ${loadError.message}`)
        setSwapRequestsLoading(false)
        return
      }
      setSwapRequests(rows.sort(chronological))
      setSwapError('')
      setSwapRequestsLoading(false)
    }
    refreshRef.current = refresh
    refreshSwapRequestsRef.current = refreshSwapRequests
    const channel = supabase.channel(`parent-messages-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'parent_messages' }, payload => {
        if (!active) return
        clearTimeout(timer)
        if (open && payload.eventType === 'INSERT' && payload.new.sender_role === otherRole) {
          setMessages(rows => markIncomingMessagesRead(
            rows.some(row => row.id === payload.new.id) ? rows : [...rows, payload.new].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)),
            role,
          ))
          refresh()
        } else {
          timer = setTimeout(refresh, 150)
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'swap_requests' }, () => {
        if (!active) return
        clearTimeout(swapTimer)
        swapTimer = setTimeout(refreshSwapRequests, 100)
      })
      .subscribe(status => {
        if (!active) return
        if (status === 'SUBSCRIBED') { setRealtimeError(''); setSwapRealtimeError(''); refresh(); refreshSwapRequests() }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeError('Sanntidsoppdatering av meldinger er utilgjengelig. Last siden på nytt.')
          setSwapRealtimeError('Sanntidsoppdatering av bytteforespørsler er utilgjengelig. Last siden på nytt.')
        }
      })
    refresh()
    refreshSwapRequests()
    return () => {
      active = false
      version++
      swapVersion++
      clearTimeout(timer)
      clearTimeout(swapTimer)
      refreshRef.current = () => {}
      refreshSwapRequestsRef.current = () => {}
      supabase.removeChannel(channel)
    }
  }, [user?.id, role, open, otherRole, readColumn])

  return {
    messages, setMessages, error, setError, realtimeError, refreshRef,
    swapRequests, setSwapRequests, swapRequestsLoading, swapError, swapRealtimeError,
    refreshSwapRequestsRef, unread: hasUnreadMessages(messages, role, open),
  }
}

export default function Mailbox({ role, mailbox, deleteMode, onSwapResponded }) {
  const {
    messages, setMessages, error, setError, realtimeError, refreshRef,
    swapRequests = [], swapRequestsLoading = false, swapError = '', swapRealtimeError = '',
    refreshSwapRequestsRef = { current() {} },
  } = mailbox
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [swapSheetOpen, setSwapSheetOpen] = useState(false)
  const [swapDate, setSwapDate] = useState('')
  const [swapStatus, setSwapStatus] = useState(role)
  const [swapReason, setSwapReason] = useState('')
  const [swapBusy, setSwapBusy] = useState(false)
  const [requestBusy, setRequestBusy] = useState(null)
  const [messageBusy, setMessageBusy] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editBody, setEditBody] = useState('')
  const threadRef = useRef(null)
  const timeline = [...messages.map(item => ({ ...item, timelineType: 'message' })), ...swapRequests.map(item => ({ ...item, timelineType: 'swap' }))]
    .sort(chronological)
  const lastMessageId = timeline.at(-1)?.id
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

  async function sendSwapRequest(event) {
    event.preventDefault()
    if (!swapDate || !swapStatus || swapBusy) return
    setSwapBusy(true)
    setError('')
    try {
      const { error: insertError } = await supabase.from('swap_requests').insert({
        requested_by: role,
        target_date: swapDate,
        proposed_status: swapStatus,
        reason: swapReason.trim() || null,
      })
      if (insertError) { setError(`Kunne ikke sende bytteforespørselen: ${insertError.message}`); return }
      setSwapDate('')
      setSwapReason('')
      setSwapSheetOpen(false)
      await refreshSwapRequestsRef.current()
    } catch (insertError) {
      setError(`Kunne ikke sende bytteforespørselen: ${insertError.message}`)
    } finally {
      setSwapBusy(false)
    }
  }

  async function respondToSwapRequest(request, decision) {
    if (requestBusy !== null) return
    setRequestBusy(request.id)
    setError('')
    try {
      const { error: responseError } = await supabase.rpc('respond_to_swap_request', {
        p_request_id: request.id,
        p_decision: decision,
      })
      if (responseError) setError(`Kunne ikke svare på bytteforespørselen: ${responseError.message}`)
      else {
        try { await onSwapResponded?.() } catch (refreshError) {
          setError(`Svaret ble lagret, men kalenderen kunne ikke oppdateres: ${refreshError.message}`)
        }
        await refreshSwapRequestsRef.current()
      }
    } catch (responseError) {
      setError(`Kunne ikke svare på bytteforespørselen: ${responseError.message}`)
    } finally {
      setRequestBusy(null)
    }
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
      {timeline.length === 0 && <p className="muted">Ingen meldinger ennå.</p>}
      {timeline.map(message => message.timelineType === 'swap' ? <article key={`swap-${message.id}`} className={`message-bubble swap-request ${message.requested_by === role ? 'own' : ''}`}>
        <div className="message-meta"><span className={`message-role ${message.requested_by}`}>{message.requested_by === 'pappa' ? 'Pappa' : 'Mamma'}</span><time dateTime={message.created_at}>{dateFormat.format(new Date(message.created_at)).replace(/\.$/, '')} kl. {timeFormat.format(new Date(message.created_at))}</time></div>
        <p className="swap-request-summary">Bytteforespørsel · {swapRequestDate(message.target_date)}</p>
        <p className="swap-request-status">Hos {swapStatusLabels[message.proposed_status]}</p>
        {message.reason && <p className="swap-request-reason">{message.reason}</p>}
        <div className="message-actions">
          <span className={`swap-request-badge ${message.status}`} role="status">{swapDecisionLabels[message.status] || message.status}</span>
          {message.status === 'pending' && message.requested_by !== role && <span className="swap-request-actions">
            <button type="button" className="secondary swap-request-accept" disabled={requestBusy !== null} onClick={() => respondToSwapRequest(message, 'accepted')}><Check size={16} />{requestBusy === message.id ? 'Lagrer…' : 'Godta'}</button>
            <button type="button" className="secondary swap-request-decline" disabled={requestBusy !== null} onClick={() => respondToSwapRequest(message, 'declined')}><X size={16} />{requestBusy === message.id ? 'Lagrer…' : 'Avslå'}</button>
          </span>}
        </div>
      </article> : <article key={`message-${message.id}`} className={`message-bubble ${message.sender_role === role ? 'own' : ''}`}>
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
    {swapError && <p className="error" role="alert">{swapError}</p>}
    {swapRealtimeError && <p className="error" role="alert">{swapRealtimeError}</p>}
    {swapRequestsLoading && <p className="muted swap-request-loading" role="status">Henter bytteforespørsler…</p>}
    <div className="swap-request-composer">
      <form className="message-form" onSubmit={send}>
        <input aria-label="Melding" placeholder="Skriv en kort melding..." value={body} onChange={event => setBody(event.target.value)} maxLength={1000} />
        <button className="primary" type="submit" disabled={busy || !body.trim()} aria-label="Send melding"><Send size={18} /></button>
        <button type="button" className="secondary swap-request-toggle" aria-expanded={swapSheetOpen} onClick={() => setSwapSheetOpen(value => !value)}><CalendarPlus size={18} />Foreslå bytte</button>
      </form>
      {swapSheetOpen && <form className="swap-request-sheet" onSubmit={sendSwapRequest}>
        <label>Dato<input type="date" required value={swapDate} onChange={event => setSwapDate(event.target.value)} /></label>
        <label>Hos hvem denne dagen<select required value={swapStatus} onChange={event => setSwapStatus(event.target.value)}>{Object.entries(swapStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Kort kommentar <span className="optional">valgfritt</span><textarea value={swapReason} onChange={event => setSwapReason(event.target.value)} maxLength={500} rows={2} /></label>
        <div className="swap-request-sheet-actions"><button type="button" className="secondary" disabled={swapBusy} onClick={() => setSwapSheetOpen(false)}>Avbryt</button><button type="submit" className="primary" disabled={swapBusy || !swapDate}>{swapBusy ? 'Sender…' : 'Send forespørsel'}</button></div>
      </form>}
    </div>
  </section>
}
