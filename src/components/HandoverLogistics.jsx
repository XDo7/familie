import { useState } from 'react'
import { supabase } from '../lib/supabase.js'
import { formatHandoverLogistics } from '../utils/swapOverrides.js'

export default function HandoverLogistics({ date, logistics, canEdit, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [pickup, setPickup] = useState('')
  const [dropoff, setDropoff] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const lines = formatHandoverLogistics(logistics || {})

  function startEditing() {
    setPickup(logistics?.pickup_text || '')
    setDropoff(logistics?.dropoff_text || '')
    setError('')
    setEditing(true)
  }

  async function save(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const row = { swap_date: date, pickup_text: pickup.trim() || null, dropoff_text: dropoff.trim() || null, updated_at: new Date().toISOString() }
    const { error: saveError } = await supabase.from('handover_logistics').upsert(row, { onConflict: 'swap_date' })
    if (saveError) setError(`Kunne ikke lagre henting og levering: ${saveError.message}`)
    else { onSaved(row); setEditing(false) }
    setBusy(false)
  }

  return <section className="handover-logistics" aria-label="Henting og levering">
    <p className="eyebrow">HENTING &amp; LEVERING</p>
    {editing ? <form className="form-stack" onSubmit={save}>
      <label>Henting<input value={pickup} onChange={event => setPickup(event.target.value)} placeholder="For eksempel SFO kl. 15.30" /></label>
      <label>Levering<input value={dropoff} onChange={event => setDropoff(event.target.value)} placeholder="For eksempel skole kl. 08.15" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="day-edit-actions"><button className="primary" disabled={busy}>Lagre</button><button type="button" className="secondary" disabled={busy} onClick={() => setEditing(false)}>Avbryt</button></div>
    </form> : <>
      {lines.length ? lines.map(line => <p key={line}><strong>{line.slice(0, line.indexOf(':') + 1)}</strong>{line.slice(line.indexOf(':') + 1)}</p>) : <p className="muted">Ingen henting eller levering registrert.</p>}
      {canEdit && <button type="button" className="secondary" onClick={startEditing}>Rediger henting og levering</button>}
    </>}
  </section>
}
