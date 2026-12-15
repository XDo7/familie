import { useState } from 'react'
import SettingsSection from './SettingsSection.jsx'
import { supabase } from '../lib/supabase.js'
import { validDate, validateRange } from '../lib/overlays.js'

const weekdays = ['Søndag', 'Mandag', 'Tirsdag', 'Onsdag', 'Torsdag', 'Fredag', 'Lørdag']
const emptyVacation = { parent: 'pappa', start_date: '', end_date: '', title: '' }
const emptyActivity = { title: '', schedule_type: 'weekly', day_of_week: '1', specific_date: '', start_date: '', end_date: '', time_label: '', location: '' }

function useOverlayForm(table, empty, report, removeCachedRow) {
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const change = (field, value) => setForm(current => ({ ...current, [field]: value }))
  const reset = () => { setForm(empty); setEditing(null); setError('') }
  function edit(item) {
    setForm(Object.fromEntries(Object.keys(empty).map(key => [key, String(item[key] ?? empty[key])])))
    setEditing(item.id); setError(''); setMessage('')
  }
  async function save(event, makeRecord) {
    event.preventDefault()
    setError(''); setMessage('')
    let record
    try { record = makeRecord(form) } catch (err) { setError(err.message); return }
    setBusy(true)
    try {
      const query = editing ? supabase.from(table).update(record).eq('id', editing) : supabase.from(table).insert(record)
      const { error: saveError } = await query.select('id').single()
      if (saveError) throw saveError
      reset(); setMessage('Lagret.'); await report()
    } catch (err) { setError(`Kunne ikke lagre: ${err.message}`) }
    finally { setBusy(false) }
  }
  async function remove(id) {
    if (!window.confirm('Er du sikker på at du vil slette?')) return
    setBusy(true); setError(''); setMessage('')
    try {
      const { error: deleteError } = await supabase.from(table).delete().eq('id', id).select('id').single()
      if (deleteError) throw deleteError
      removeCachedRow(table, id)
      if (editing === id) reset()
      setMessage('Slettet.'); await report()
    } catch (err) { setError(`Kunne ikke slette: ${err.message}`) }
    finally { setBusy(false) }
  }
  return { form, editing, busy, error, message, change, edit, reset, save, remove }
}

function Actions({ item, state }) {
  return <div className="overlay-actions"><button type="button" className="secondary" disabled={state.busy} onClick={() => state.edit(item)}>Rediger / Flytt</button><button type="button" className="secondary" disabled={state.busy} onClick={() => state.remove(item.id)}>Slett</button></div>
}

function Feedback({ state }) {
  return <>{state.error && <p className="error" role="alert">{state.error}</p>}{state.message && <p className="success" role="status">{state.message}</p>}</>
}

export function VacationSettings({ vacations, report, removeCachedRow }) {
  const state = useOverlayForm('vacations', emptyVacation, report, removeCachedRow)
  const { form, change } = state
  function record(value) {
    validateRange(value.start_date, value.end_date, true)
    return { ...value, title: value.title.trim() || null }
  }
  return <SettingsSection title="Ferier">
    <p className="muted">Ferier vises oppå kalenderen uten å endre dagvalg eller notater.</p>
    <form className="form-stack" onSubmit={event => state.save(event, record)}>
      <label>Forelder<select value={form.parent} onChange={event => change('parent', event.target.value)}><option value="pappa">Pappa (Blå)</option><option value="mamma">Mamma (Lilla)</option></select></label>
      <div className="form-row"><label>Fra dato<input type="date" required value={form.start_date} onChange={event => change('start_date', event.target.value)} /></label><label>Til dato<input type="date" required min={form.start_date || undefined} value={form.end_date} onChange={event => change('end_date', event.target.value)} /></label></div>
      <label>Tittel / Merknad <span className="optional">valgfritt</span><input value={form.title} onChange={event => change('title', event.target.value)} /></label>
      <button className="primary" disabled={state.busy}>{state.editing ? 'Lagre endringer' : 'Legg til ferie'}</button>
      {state.editing && <button type="button" className="secondary" onClick={state.reset} disabled={state.busy}>Avbryt redigering</button>}
    </form>
    <Feedback state={state} />
    <div className="overlay-list">{vacations.map(item => <div className="overlay-item" key={item.id}><div><strong>{item.title || `Ferie hos ${item.parent === 'pappa' ? 'Pappa' : 'Mamma'}`}</strong><span>{item.parent === 'pappa' ? 'Pappa' : 'Mamma'} · {item.start_date} – {item.end_date}</span></div><Actions item={item} state={state} /></div>)}</div>
  </SettingsSection>
}

export function ActivitySettings({ activities, report, removeCachedRow }) {
  const state = useOverlayForm('activities', emptyActivity, report, removeCachedRow)
  const { form, change } = state
  function record(value) {
    if (!value.title.trim()) throw new RangeError('Skriv inn et aktivitetsnavn.')
    if (value.schedule_type === 'weekly') validateRange(value.start_date, value.end_date)
    else if (!validDate(value.specific_date)) throw new RangeError('Velg en gyldig dato.')
    return {
      title: value.title.trim(), schedule_type: value.schedule_type,
      day_of_week: value.schedule_type === 'weekly' ? Number(value.day_of_week) : null,
      specific_date: value.schedule_type === 'single' ? value.specific_date : null,
      start_date: value.schedule_type === 'weekly' ? value.start_date || null : null,
      end_date: value.schedule_type === 'weekly' ? value.end_date || null : null,
      time_label: value.time_label.trim() || null, location: value.location.trim() || null,
    }
  }
  return <SettingsSection title="Fritidsaktiviteter">
    <form className="form-stack" onSubmit={event => state.save(event, record)}>
      <label>Navn<input required value={form.title} onChange={event => change('title', event.target.value)} placeholder="Fotballtrening" /></label>
      <label>Type<select value={form.schedule_type} onChange={event => change('schedule_type', event.target.value)}><option value="weekly">Fast ukentlig aktivitet</option><option value="single">Enkeltdag / Arrangement</option></select></label>
      {form.schedule_type === 'weekly' ? <><label>Ukedag<select value={form.day_of_week} onChange={event => change('day_of_week', event.target.value)}>{[1, 2, 3, 4, 5, 6, 0].map(day => <option key={day} value={day}>{weekdays[day]}</option>)}</select></label>
        <div className="form-row"><label>Fra dato <span className="optional">valgfritt</span><input type="date" value={form.start_date} onChange={event => change('start_date', event.target.value)} /></label><label>Til dato <span className="optional">valgfritt</span><input type="date" min={form.start_date || undefined} value={form.end_date} onChange={event => change('end_date', event.target.value)} /></label></div></> :
        <label>Dato<input type="date" required value={form.specific_date} onChange={event => change('specific_date', event.target.value)} /></label>}
      <label>Tid <span className="optional">valgfritt</span><input value={form.time_label} onChange={event => change('time_label', event.target.value)} placeholder="17:30–18:30" /></label>
      <label>Sted <span className="optional">valgfritt</span><input value={form.location} onChange={event => change('location', event.target.value)} /></label>
      <button className="primary" disabled={state.busy}>{state.editing ? 'Lagre endringer' : 'Legg til aktivitet'}</button>
      {state.editing && <button type="button" className="secondary" onClick={state.reset} disabled={state.busy}>Avbryt redigering</button>}
    </form>
    <Feedback state={state} />
    <div className="overlay-list">{activities.map(item => <div className="overlay-item" key={item.id}><div><strong>{item.title}</strong><span>{item.schedule_type === 'weekly' ? `${weekdays[item.day_of_week]}${item.start_date ? ` fra ${item.start_date}` : ''}${item.end_date ? ` til ${item.end_date}` : ''}` : item.specific_date}{item.time_label ? ` · ${item.time_label}` : ''}{item.location ? ` · ${item.location}` : ''}</span></div><Actions item={item} state={state} /></div>)}</div>
  </SettingsSection>
}
