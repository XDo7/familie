import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Cake, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Lock, Mail, Settings, X } from 'lucide-react'
import AppLogo from './components/AppLogo.jsx'
import BackupSettings from './components/BackupSettings.jsx'
import Mailbox, { useParentMessages } from './components/Mailbox.jsx'
import HandoverLogistics from './components/HandoverLogistics.jsx'
import PackingChecklist from './components/PackingChecklist.jsx'
import PushToggle, { usePushNotifications } from './components/PushToggle.jsx'
import { ActivitySettings, VacationSettings } from './components/OverlaySettings.jsx'
import SettingsSection from './components/SettingsSection.jsx'
import { supabase } from './lib/supabase.js'
import { parentRole } from './lib/parentMessages.js'
import { dateKey, generateCycle, monthDays, parseDate, weekdays } from './lib/calendar.js'
import { baseRotationStatus, generateAnnualSchedule, SCHEDULE_START_DATE } from './lib/annualSchedule.js'
import { vacationStatuses } from './lib/vacation.js'
import { activitiesForDate, vacationForDate } from './lib/overlays.js'
import { readScheduleCache, readStorage, scheduleKeys, validScheduleRows, writeScheduleCache, writeStorage } from './lib/scheduleCache.js'
import { upcomingItems } from './lib/upcoming.js'
import { getTodayStaySummary } from './lib/staySummary.js'
import { norwegianHolidays } from './utils/norwegianHolidays.js'
import { getSpecialDay } from './utils/specialDays.js'
import { getChecklistTargetDate, isPackingSwapDate } from './utils/packing.js'
import { resolveBaseStatus, resolveDayStatus } from './utils/swapOverrides.js'

const labels = { none: 'Ingen', pappa: 'Pappa', mamma: 'Mamma', pappa_mamma: 'P → M', mamma_pappa: 'M → P', dad_to_mom: 'P → M', mom_to_dad: 'M → P', pappa_ferie: 'Pappa ferie', mamma_ferie: 'Mamma ferie' }
const statusLabels = { none: 'Ingen registrering', pappa: 'Pappa', mamma: 'Mamma', pappa_mamma: 'Byttedag (Pappa → Mamma)', mamma_pappa: 'Byttedag (Mamma → Pappa)', dad_to_mom: 'Byttedag (Pappa → Mamma)', mom_to_dad: 'Byttedag (Mamma → Pappa)', pappa_ferie: 'Pappa ferie', mamma_ferie: 'Mamma ferie' }
const choices = ['pappa', 'mamma', 'pappa_mamma', 'mamma_pappa', 'none']
const dayChoices = ['pappa', 'mamma', 'pappa_mamma', 'mamma_pappa', 'none']
const isSwapStatus = status => ['pappa_mamma', 'mamma_pappa', 'dad_to_mom', 'mom_to_dad'].includes(status)
const familyPin = import.meta.env.VITE_FAMILY_PIN || '1234'
const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.trim() || 'pappa@visitation.local'
const mammaEmail = import.meta.env.VITE_MAMMA_EMAIL?.trim() || 'mamma@visitation.local'
const monthFormat = new Intl.DateTimeFormat('nb-NO', { month: 'long', year: 'numeric' })
const dateFormat = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', year: 'numeric' })

function Modal({ title, onClose, children }) {
  useEffect(() => {
    function onKey(event) { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return <div className="overlay" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Lukk"><X size={20} /></button></div>
      {children}
    </section>
  </div>
}

function PinScreen({ onUnlock }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  function submit(event) {
    event.preventDefault()
    if (pin === familyPin && /^\d{4}$/.test(pin)) {
      writeStorage('familie-pin', pin)
      onUnlock()
    } else setError('Feil PIN-kode. Prøv igjen.')
  }
  return <main className="pin-screen"><div className="pin-card">
    <div className="brand-icon"><AppLogo size={54} /></div><p className="eyebrow">VELKOMMEN TIL</p>
    <h1>VISITATION</h1><p className="muted">Et lite sted for familiens store og små planer.</p>
    <form onSubmit={submit}><label htmlFor="pin">Visitation-PIN</label>
      <input id="pin" inputMode="numeric" autoComplete="off" type="password" maxLength={4} pattern="[0-9]{4}" value={pin} onChange={event => { setPin(event.target.value.replace(/\D/g, '')); setError('') }} placeholder="••••" required />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary full" type="submit">Åpne kalenderen <ChevronRight size={18} /></button>
    </form>
  </div></main>
}

function Login({ onClose }) {
  const [role, setRole] = useState('pappa')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (!supabase) { setError('Supabase er ikke konfigurert.'); return }
    setBusy(true)
    const { error: loginError } = await supabase.auth.signInWithPassword({ email: role === 'pappa' ? adminEmail : mammaEmail, password })
    setBusy(false)
    if (loginError) setError(`Innlogging feilet: ${loginError.message}`)
    else onClose()
  }
  return <Modal title="Foreldre-innlogging" onClose={onClose}>
    <p className="muted modal-intro">Logg inn for å se meldinger.</p>
    <form className="form-stack" onSubmit={submit}>
      <div className="login-roles" role="group" aria-label="Velg forelder">
        {['pappa', 'mamma'].map(option => <button type="button" key={option} aria-pressed={role === option} className={role === option ? 'selected' : ''} onClick={() => setRole(option)}>{option === 'pappa' ? 'Pappa' : 'Mamma'}</button>)}
      </div>
      <label>Passord<input type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Logger inn …' : 'Logg inn'}</button>
    </form>
  </Modal>
}

function DayCard({ date, day, holiday, vacation, override, effectiveStatus, activities, admin, role, onSave, onRemoveOverride, logistics, onLogisticsSaved, staySummary, packingTarget, selectedIsSwap, isPackingAdmin }) {
  const [open, setOpen] = useState(true)
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState(day?.status || baseRotationStatus(date))
  const [note, setNote] = useState(day?.note || '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(event) {
    event.preventDefault()
    setBusy(true)
    const message = await onSave(date, status, note)
    setBusy(false)
    if (message) setError(message)
    else setEditing(false)
  }
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    const message = await onRemoveOverride(date)
    if (message) setError(message)
    setBusy(false)
  }
  function startEditing() {
    setStatus(day?.status || baseRotationStatus(date))
    setNote(day?.note || '')
    setError('')
    setEditing(true)
  }
  const currentStatus = effectiveStatus
  return <section className="day-card" aria-label="Valgt dag">
    <div className="stay-summary border-b border-[#262626] pb-3 mb-3" data-status={staySummary.status}>
      <div className="stay-summary-current"><i className={`dot ${staySummary.status}`} /><strong>{staySummary.text}</strong></div>
      {staySummary.next && <p className="stay-summary-next">{staySummary.next}</p>}
    </div>
    <h2 className="day-card-heading"><button type="button" aria-expanded={open} aria-controls="day-card-content" onClick={() => setOpen(value => !value)}>
      <span>{dateFormat.format(parseDate(date))}</span>
      {open ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
    </button></h2>
    <div id="day-card-content" hidden={!open}>
    <div className="day-badges">
      <span className={`status-badge ${currentStatus}`}>{statusLabels[currentStatus]}</span>
    {holiday && <p className="holiday-badge">Helligdag: {holiday}</p>}
    {getSpecialDay(date) && <p className="birthday-badge"><Cake size={14} aria-hidden="true" /> Bursdag</p>}
    {vacation && <p className={`vacation-badge ${vacation.parent}_ferie`}>Ferie hos {vacation.parent === 'pappa' ? 'Pappa' : 'Mamma'}{vacation.title ? ` · ${vacation.title}` : ''}</p>}
    </div>
    {override && <div className="day-override"><p>Dagsbytte: {statusLabels[override.override_status]}{vacation ? ' (overstyres av ferie)' : ''}</p>{isPackingAdmin && <button type="button" className="secondary" disabled={busy} onClick={remove}>Fjern dagsbytte</button>}</div>}
    {error && !editing && <p className="error" role="alert">{error}</p>}
    {activities.length > 0 && <div className="day-activities"><p className="eyebrow">FRITIDSAKTIVITETER</p>{activities.map(activity => <div className="activity-row" key={activity.id}><strong>{activity.title}</strong>{(activity.time_label || activity.location) && <span>{[activity.time_label, activity.location].filter(Boolean).join(' · ')}</span>}</div>)}</div>}
    <div className="day-note"><p className="eyebrow">NOTAT</p><p className={day?.note ? '' : 'muted'}>{day?.note || 'Ingen notater for denne dagen'}</p></div>
    {admin && (editing ? <form onSubmit={save} className="form-stack day-edit">
      <p className="muted">Hvem er barnet hos denne dagen?</p>
      <div className="choice-grid">{dayChoices.map(choice => <button type="button" key={choice} onClick={() => setStatus(choice)} aria-pressed={status === choice} className={`choice ${status === choice ? 'selected' : ''}`}><span className={`dot ${choice}`} />{choice === 'none' ? 'Fjern' : isSwapStatus(choice) ? `Byttedag ${labels[choice]}` : labels[choice]}</button>)}</div>
      <label>Notat <span className="optional">valgfritt</span><textarea rows="3" value={note} onChange={event => setNote(event.target.value)} placeholder="For eksempel: Hentes på skolen 16:00" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="day-edit-actions"><button className="primary" disabled={busy}>{busy ? 'Lagrer …' : 'Lagre dag'}</button><button type="button" className="secondary" disabled={busy} onClick={() => setEditing(false)}>Avbryt</button></div>
    </form> : <button type="button" className="secondary day-edit-button" onClick={startEditing}>Rediger dag</button>)}
    {(selectedIsSwap || logistics) && <HandoverLogistics date={date} logistics={logistics} canEdit={Boolean(role)} onSaved={onLogisticsSaved} />}
    <PackingChecklist key={packingTarget} targetDate={packingTarget} selectedIsSwap={selectedIsSwap} isAdmin={isPackingAdmin} />
    </div>
  </section>
}

const annualYears = [2026, 2027, 2028, 2029, 2030, 2031]

async function countYear(year) {
  const { count, error } = await supabase.from('visitation_days').select('*', { count: 'exact', head: true })
    .gte('date', year === 2026 ? SCHEDULE_START_DATE : `${year}-01-01`).lte('date', `${year}-12-31`)
  if (error) throw error
  return count
}

function AnnualGenerator({ report, clearCachedRows }) {
  const [counts, setCounts] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const countVersion = useRef(0)

  const loadCounts = useCallback(async () => {
    const version = ++countVersion.current
    try {
      const values = await Promise.all(annualYears.map(countYear))
      if (version === countVersion.current) setCounts(Object.fromEntries(annualYears.map((year, index) => [year, values[index]])))
    } catch (err) {
      if (version === countVersion.current) { setCounts(null); setError(`Kunne ikke hente årsstatus: ${err.message}`) }
    }
  }, [])

  useEffect(() => {
    loadCounts()
    let timer
    const channel = supabase.channel('annual-schedule-counts').on('postgres_changes', { event: '*', schema: 'public', table: 'visitation_days' }, () => {
      clearTimeout(timer)
      timer = setTimeout(loadCounts, 250)
    }).subscribe()
    return () => { countVersion.current++; clearTimeout(timer); supabase.removeChannel(channel) }
  }, [loadCounts])

  async function generateYear(year) {
    setBusy(true); setError(''); setMessage('')
    try {
      const count = await countYear(year)
      if (count > 0 && !window.confirm(`${year} har ${count} dager. Generering overskriver dagvalg og notater i perioden. Fortsette?`)) return
      const rows = generateAnnualSchedule(year)
      if (rows.length === 0) {
        setMessage('Automatisk årsplan starter 18. desember 2026. Tidligere datoer kan legges inn manuelt.')
        return
      }
      const { error: saveError } = await supabase.from('visitation_days').upsert(rows, { onConflict: 'date' })
      if (saveError) throw saveError
      setMessage(`Årsplanen for ${year} er generert.`)
      await Promise.all([loadCounts(), report()])
    } catch (err) { setError(`Kunne ikke generere ${year}: ${err.message}`) }
    finally { setBusy(false) }
  }

  async function clearYear(year) {
    if (!window.confirm(`Fjerne alle dager og notater for ${year}?`)) return
    setBusy(true); setError(''); setMessage('')
    try {
      const { error: deleteError } = await supabase.from('visitation_days').delete().gte('date', year === 2026 ? SCHEDULE_START_DATE : `${year}-01-01`).lte('date', `${year}-12-31`)
      if (deleteError) throw deleteError
      clearCachedRows('visitation_days', row => row.date >= (year === 2026 ? SCHEDULE_START_DATE : `${year}-01-01`) && row.date <= `${year}-12-31`)
      setMessage(`Årsplanen for ${year} er fjernet.`)
      await Promise.all([loadCounts(), report()])
    } catch (err) { setError(`Kunne ikke fjerne ${year}: ${err.message}`) }
    finally { setBusy(false) }
  }

  return <SettingsSection title="Årsplan etter turnus (1 år av gangen)">
    <p className="muted">Automatisk utfylling gjelder fra 18. desember 2026. Enkeltdager før dette legges inn manuelt i kalenderen.</p>
    <p className="muted">Generering erstatter dagvalg og notater i perioden.</p>
    <div className="year-list">{annualYears.map(year => <div className="year-row" key={year}>
      <div><strong>{year}</strong><span>{counts ? `${counts[year]} dager${counts[year] ? ' utfylt' : ''}` : 'Henter status …'}</span></div>
      <div className="year-actions"><button type="button" className="primary" disabled={busy || !counts} onClick={() => generateYear(year)}>Generer {year}</button>
        <button type="button" className="secondary" disabled={busy || !counts} onClick={() => clearYear(year)}>Fjern {year}</button></div>
    </div>)}</div>
    {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    {!counts && error && <button type="button" className="secondary" onClick={() => { setError(''); loadCounts() }}>Prøv igjen</button>}
  </SettingsSection>
}

function SettingsPage({ admin, email, onLogin, onLogout, report, removeCachedRow, clearCachedRows, vacations, activities }) {
  const [pattern, setPattern] = useState(Array(42).fill('none'))
  const [start, setStart] = useState('')
  const [weeks, setWeeks] = useState('6')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [templateReady, setTemplateReady] = useState(false)
  const [templateVersion, setTemplateVersion] = useState(0)

  useEffect(() => {
    if (!admin || !supabase) return
    let active = true
    setTemplateReady(false)
    async function load() {
      const { data, error: loadError } = await supabase.from('shift_templates').select('pattern').eq('id', 1).maybeSingle()
      if (!active) return
      if (loadError) setError(`Kunne ikke hente turnusen: ${loadError.message}`)
      else if (data && Array.isArray(data.pattern) && data.pattern.length === 42 && data.pattern.every(value => choices.includes(value))) setPattern(data.pattern)
      else if (data) { setError('Den lagrede turnusen er ugyldig.'); return }
      else setPattern(Array(42).fill('none'))
      if (!loadError) setTemplateReady(true)
    }
    load()
    return () => { active = false }
  }, [admin, templateVersion])
  function cycle(index) {
    setPattern(current => current.map((value, i) => i === index ? choices[(choices.indexOf(value) + 1) % choices.length] : value))
    setMessage('')
  }
  async function saveTemplate() {
    const { error: saveError } = await supabase.from('shift_templates').upsert({ id: 1, pattern, updated_at: new Date().toISOString() })
    if (saveError) throw saveError
  }
  async function saveOnly() {
    setBusy(true); setError(''); setMessage('')
    try { await saveTemplate(); setMessage('Turnusen er lagret.') }
    catch (err) { setError(`Kunne ikke lagre turnusen: ${err.message}`) }
    finally { setBusy(false) }
  }
  async function generate(event) {
    event.preventDefault()
    setError(''); setMessage('')
    if (!start || parseDate(start).getDay() !== 1) { setError('Startdato må være en mandag.'); return }
    setBusy(true)
    try {
      await saveTemplate()
      const rows = generateCycle(start, Number(weeks), pattern)
      const { error: saveError } = await supabase.from('visitation_days').upsert(rows, { onConflict: 'date' })
      if (saveError) throw saveError
      setMessage(`Kalenderen er fylt ut for ${weeks} uker.`)
      await report()
    } catch (err) { setError(`Kunne ikke fylle ut kalenderen: ${err.message}`) }
    finally { setBusy(false) }
  }
  return <section className="settings-page" aria-label="Innstillinger">
    <div className="settings-account"><div><strong>{admin ? 'Redigeringsmodus' : 'Visningsmodus'}</strong><p className="muted">{admin ? 'Du er logget inn som administrator.' : 'Logg inn for å gjøre endringer.'}</p></div>
      <button className="secondary" onClick={admin ? onLogout : onLogin}>{admin ? 'Logg ut' : 'Admin innlogging'}</button></div>
    {admin && <VacationSettings report={report} removeCachedRow={removeCachedRow} vacations={vacations} />}
    {admin && <ActivitySettings report={report} removeCachedRow={removeCachedRow} activities={activities} />}
    {admin && <AnnualGenerator report={report} clearCachedRows={clearCachedRows} />}
    {admin && <SettingsSection title="6-ukers turnus">
      <p className="muted">Trykk på en dag for å endre den. Mønsteret gjentas hver sjette uke.</p>
      <div className="pattern-header"><span />{weekdays.map(day => <span key={day}>{day}</span>)}</div>
      {Array.from({ length: 6 }, (_, week) => <div className="pattern-row" key={week}><span className="week-label">U{week + 1}</span>{weekdays.map((day, index) => {
        const i = week * 7 + index
        return <button type="button" key={day} disabled={!templateReady || busy} className={`pattern-day ${pattern[i]}`} onClick={() => cycle(i)} aria-label={`Uke ${week + 1}, ${day}: ${labels[pattern[i]]}. Trykk for å endre.`}>{pattern[i] === 'none' ? '–' : pattern[i] === 'pappa' ? 'P' : pattern[i] === 'mamma' ? 'M' : labels[pattern[i]]}</button>
      })}</div>)}
      <div className="pattern-legend"><span><i className="dot pappa" /> Pappa</span><span><i className="dot mamma" /> Mamma</span><span><i className="dot pappa_mamma" /> Byttedag</span></div>
      <button type="button" className="secondary save-template" disabled={!templateReady || busy} onClick={saveOnly}>Lagre turnus</button>
      <form className="form-stack generate-form" onSubmit={generate}>
        <div className="form-row"><label>Startdato <span className="optional">(mandag)</span><input type="date" value={start} onChange={event => setStart(event.target.value)} required /></label>
          <label>Antall uker fremover<select value={weeks} onChange={event => setWeeks(event.target.value)}>{[6, 12, 24, 52].map(n => <option key={n} value={n}>{n} uker</option>)}</select></label></div>
        <p className="hint">Eksisterende dagvalg i perioden overskrives. Notater beholdes.</p>
        <button className="primary" disabled={!templateReady || busy}>{busy ? 'Lagrer …' : 'Fyll ut kalender'}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    </SettingsSection>}
    {admin && <BackupSettings email={email} clearCachedRows={clearCachedRows} report={async reloadTemplate => { if (reloadTemplate) setTemplateVersion(version => version + 1); await report() }} />}
  </section>
}

export default function App() {
  const [unlocked, setUnlocked] = useState(() => readStorage('familie-pin') === familyPin && /^\d{4}$/.test(familyPin))
  const [session, setSession] = useState(null)
  const [month, setMonth] = useState(() => { const today = new Date(); return new Date(today.getFullYear(), today.getMonth(), 1) })
  const [selectedDate, setSelectedDate] = useState(() => dateKey(new Date()))
  const [today, setToday] = useState(() => dateKey(new Date()))
  const [initialRows] = useState(() => Object.fromEntries(Object.keys(scheduleKeys).map(table => [table, readScheduleCache(table)])))
  const cachedRows = useRef(initialRows)
  const [days, setDays] = useState(() => Object.fromEntries(initialRows.visitation_days.map(row => [row.date, row])))
  const [vacations, setVacations] = useState(() => initialRows.vacations)
  const [activities, setActivities] = useState(() => initialRows.activities)
  const [dayOverrides, setDayOverrides] = useState(() => Object.fromEntries(initialRows.day_overrides.map(row => [row.date, row])))
  const [logistics, setLogistics] = useState({})
  const [modal, setModal] = useState(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [legendOpen, setLegendOpen] = useState(false)
  const [messagesOpen, setMessagesOpen] = useState(false)
  const [pendingMessages, setPendingMessages] = useState(() => new URLSearchParams(window.location.search).get('messages') === '1')
  const [deleteMode, setDeleteMode] = useState(false)
  const [dayCardVersion, setDayCardVersion] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(Boolean(supabase))
  const refreshVersion = useRef(0)
  const commitRows = useCallback((table, rows) => {
    const sorted = [...rows]
    if (table === 'vacations') sorted.sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    if (table === 'activities') sorted.sort((a, b) => a.title.localeCompare(b.title, 'nb') || a.id.localeCompare(b.id))
    writeScheduleCache(table, sorted)
    cachedRows.current = { ...cachedRows.current, [table]: sorted }
    if (table === 'visitation_days') setDays(Object.fromEntries(sorted.map(row => [row.date, row])))
    if (table === 'day_overrides') setDayOverrides(Object.fromEntries(sorted.map(row => [row.date, row])))
    if (table === 'vacations') setVacations(sorted)
    if (table === 'activities') setActivities(sorted)
  }, [])
  const clearCachedRows = useCallback((table, predicate) => {
    refreshVersion.current++
    commitRows(table, cachedRows.current[table].filter(row => !predicate(row)))
  }, [commitRows])
  const removeCachedRow = useCallback((table, key) => {
    clearCachedRows(table, row => row[scheduleKeys[table]] === key)
  }, [clearCachedRows])
  const user = session?.user
  const role = parentRole(user, adminEmail, mammaEmail)
  const admin = role === 'pappa'
  const mailbox = useParentMessages(user, role, messagesOpen && Boolean(role))
  const push = usePushNotifications(user, role)
  useEffect(() => {
    let timer
    function updateToday() {
      clearTimeout(timer)
      const now = new Date()
      setToday(dateKey(now))
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      timer = setTimeout(updateToday, midnight - now + 50)
    }
    updateToday()
    document.addEventListener('visibilitychange', updateToday)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', updateToday) }
  }, [])
  useEffect(() => { setDeleteMode(false) }, [user?.id, role, messagesOpen])
  useEffect(() => {
    const worker = navigator.serviceWorker
    if (!worker) return
    const onMessage = event => {
      if (event.data?.type === 'OPEN_MESSAGES') setPendingMessages(true)
    }
    worker.addEventListener('message', onMessage)
    return () => worker.removeEventListener('message', onMessage)
  }, [])
  useEffect(() => {
    if (role && pendingMessages) {
      setPendingMessages(false)
      setSettingsOpen(false)
      setModal(null)
      setMessagesOpen(true)
      const url = new URL(window.location.href)
      if (url.searchParams.get('messages') === '1') {
        url.searchParams.delete('messages')
        window.history.replaceState(window.history.state, '', url)
      }
    }
  }, [role, pendingMessages])
  const refresh = useCallback(async () => {
    if (!supabase) return
    const version = ++refreshVersion.current
    async function loadRows(table, key) {
      const rows = []
      let last = ''
      while (true) {
        let query = supabase.from(table).select('*').order(key).limit(500)
        if (last) query = query.gt(key, last)
        const { data, error: loadError } = await query
        if (loadError) throw loadError
        rows.push(...data)
        if (data.length < 500) return rows
        last = data.at(-1)[key]
      }
    }
    try {
      const results = await Promise.allSettled([
        ...Object.entries(scheduleKeys).map(async ([table, key]) => {
          const rows = await loadRows(table, key)
          if (version === refreshVersion.current) commitRows(table, rows)
        }),
        (async () => {
          const rows = await loadRows('handover_logistics', 'swap_date')
          if (version === refreshVersion.current) setLogistics(Object.fromEntries(rows.map(row => [row.swap_date, row])))
        })(),
      ])
      if (version !== refreshVersion.current) return
      const failed = results.find(result => result.status === 'rejected')
      if (failed) throw failed.reason
      setError('')
    } catch (loadError) {
      if (version === refreshVersion.current) setError(`Kunne ikke hente kalenderen: ${loadError.message}`)
    } finally {
      if (version === refreshVersion.current) setLoading(false)
    }
  }, [commitRows])
  useEffect(() => {
    if (!supabase || !unlocked) return
    let active = true
    supabase.auth.getSession().then(({ data, error: authError }) => {
      if (!active) return
      if (authError) setError(`Kunne ikke hente innlogging: ${authError.message}`)
      else setSession(data.session)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (parentRole(nextSession?.user, adminEmail, mammaEmail) !== 'pappa') setSettingsOpen(false)
      if (!parentRole(nextSession?.user, adminEmail, mammaEmail)) setMessagesOpen(false)
    })
    let refreshTimer
    const changed = payload => {
      refreshVersion.current++
      const table = payload?.table
      const key = scheduleKeys[table]
      if (key && payload.eventType === 'DELETE' && payload.old?.[key] != null) {
        removeCachedRow(table, payload.old[key])
      } else if (key && (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') && validScheduleRows(table, [payload.new])) {
        commitRows(table, [...cachedRows.current[table].filter(row => row[key] !== payload.new[key] && row[key] !== payload.old?.[key]), payload.new])
      }
      clearTimeout(refreshTimer)
      refreshTimer = setTimeout(refresh, 250)
    }
    const channel = supabase.channel('visitation-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visitation_days' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vacations' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'activities' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'day_overrides' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'handover_logistics' }, changed)
      .subscribe(status => {
      if (status === 'SUBSCRIBED') refresh()
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setError('Sanntidsoppdatering er utilgjengelig. Last siden på nytt.')
    })
    refresh()
    return () => { active = false; clearTimeout(refreshTimer); refreshVersion.current++; subscription.unsubscribe(); supabase.removeChannel(channel) }
  }, [unlocked, refresh, removeCachedRow, commitRows])
  const tiles = useMemo(() => monthDays(month), [month])
  const holidays = useMemo(() => norwegianHolidays(month.getFullYear()), [month])
  const staySummary = getTodayStaySummary({ today, visitationDays: days, vacations, dayOverrides })
  const upcoming = upcomingItems(days, vacations, activities, today, dayOverrides)
  async function saveDay(date, status, note) {
    if (!supabase || !admin) return 'Du må være logget inn for å redigere.'
    const trimmed = note.trim()
    const { error: saveError } = await supabase.from('visitation_days').upsert({ date, status, note: trimmed || null }, { onConflict: 'date' })
    if (saveError) return `Kunne ikke lagre dagen: ${saveError.message}`
    await refresh()
    return null
  }
  async function removeOverride(date) {
    if (!supabase || user?.email?.toLowerCase() !== 'xdoseven@gmail.com') return 'Bare Pappa kan fjerne dagsbytter.'
    const { data, error: deleteError } = await supabase.from('day_overrides').delete().eq('date', date).select('date').maybeSingle()
    if (deleteError || !data) return `Kunne ikke fjerne dagsbyttet: ${deleteError?.message || 'Dagsbyttet finnes ikke lenger.'}`
    removeCachedRow('day_overrides', date)
    await refresh()
    return null
  }
  async function logout() {
    try {
      await push.cleanup()
    } catch (cleanupError) {
      setError(`Kunne ikke slå av varsler før utlogging: ${cleanupError.message}`)
      return
    }
    const { error: logoutError } = await supabase.auth.signOut()
    if (logoutError) {
      push.release()
      setError(`Kunne ikke logge ut: ${logoutError.message}`)
    }
    else setSettingsOpen(false)
  }
  function changeMonth(offset) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1)
    setMonth(nextMonth)
    setSelectedDate(dateKey(nextMonth))
  }
  function goToToday() {
    const now = new Date()
    setSettingsOpen(false)
    setMessagesOpen(false)
    setPendingMessages(false)
    setDeleteMode(false)
    setModal(null)
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1))
    setSelectedDate(dateKey(now))
    setDayCardVersion(version => version + 1)
  }
  if (!unlocked) return <PinScreen onUnlock={() => setUnlocked(true)} />
  return <main className={`app-shell${messagesOpen && role ? ' chat-open' : ''}`}>
    <header className="header">
      <div className="header-main">
        <h1><button type="button" className="header-brand active:opacity-80 transition-opacity cursor-pointer" aria-label="Gå til dagens dato i kalenderen" onClick={goToToday}><AppLogo size={40} /><span>VISITATION</span></button></h1>
        <span className="header-divider" aria-hidden="true" />
        <h2 className="header-title">{messagesOpen && role ? 'Meldinger' : settingsOpen ? 'Settings' : 'Vår kalender'}<span>.</span></h2>
      </div>
      <div className="header-actions">
        {messagesOpen && role && <PushToggle push={push} />}
        {messagesOpen && role && (admin
          ? <button type="button" className={`secondary chat-action${deleteMode ? ' active' : ''}`} aria-pressed={deleteMode} onClick={() => setDeleteMode(mode => !mode)}>{deleteMode ? 'Ferdig' : 'Rediger'}</button>
          : <button className="secondary chat-action" onClick={logout}>Logg ut</button>)}
        {role ? <button className={`icon-button mail-button${messagesOpen ? ' active' : ''}`} aria-label={mailbox.unread ? 'Meldinger, uleste meldinger' : 'Meldinger'} aria-pressed={messagesOpen} onClick={() => { setMessagesOpen(open => !open); setSettingsOpen(false) }}><Mail size={20} />{mailbox.unread && <span className="mail-unread bg-red-500" aria-hidden="true" />}</button> : <button className="icon-button" aria-label="Foreldre-innlogging" onClick={() => setModal('login')}><Lock size={20} /></button>}
        {admin && !messagesOpen && <button className={`icon-button settings-button${settingsOpen ? ' active' : ''}`} aria-label="Innstillinger" aria-pressed={settingsOpen} onClick={() => setSettingsOpen(open => !open)}><Settings size={20} /></button>}
      </div>
    </header>
    {!supabase && <div className="notice" role="alert">Supabase er ikke konfigurert. Kalenderen kan ikke synkroniseres.</div>}
    {error && <div className="notice" role="alert">{error}</div>}
    {messagesOpen && role && push.error && <div className="notice" role="alert">{push.error}</div>}
    {messagesOpen && role ? <Mailbox key={`${user.id}-${role}`} role={role} mailbox={mailbox} deleteMode={admin && deleteMode} onSwapResponded={refresh} /> : settingsOpen && admin ? <SettingsPage admin={admin} email={session.user.email} onLogin={() => setModal('login')} onLogout={logout} report={refresh} removeCachedRow={removeCachedRow} clearCachedRows={clearCachedRows} vacations={vacations} activities={activities} /> : <>
    <section className="calendar-card" aria-label="Kalender">
      <div className="month-nav"><button className="icon-button" aria-label="Forrige måned" onClick={() => changeMonth(-1)}><ChevronLeft size={20} /></button><h2>{monthFormat.format(month)}</h2><button className="icon-button" aria-label="Neste måned" onClick={() => changeMonth(1)}><ChevronRight size={20} /></button></div>
      <div className="calendar-grid weekday-row">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{tiles.map((date, index) => {
        if (!date) return <div key={`empty-${index}`} />
        const key = dateKey(date); const day = days[key]; const vacation = vacationForDate(vacations, key); const dayActivities = activitiesForDate(activities, key)
        const status = resolveDayStatus(key, { vacations, dayOverrides, visitationDays: days }); const isSwap = isSwapStatus(status); const isVacation = vacationStatuses.includes(status); const holiday = holidays.get(key); const specialDay = getSpecialDay(key)
        const activeOverride = !vacation && dayOverrides[key]
        const base = activeOverride ? resolveBaseStatus(key, days) : isVacation ? (vacationStatuses.includes(day?.status) ? baseRotationStatus(key) : day?.status) : null
        const baseColor = base === 'mamma' || base === 'mamma_ferie' ? 'mamma' : base === 'pappa' || base === 'pappa_ferie' || isSwapStatus(base) ? 'pappa' : null
        return <button key={key} className={`day-tile ${status} ${holiday ? 'holiday' : ''} ${key === today ? 'today' : ''} ${key === selectedDate ? 'selected-day' : ''}`} onClick={() => setSelectedDate(key)} aria-pressed={key === selectedDate} aria-label={`${dateFormat.format(date)}, ${isSwap ? `byttedag ${labels[status]}` : labels[status]}${specialDay ? `, ${specialDay.label}` : ''}${holiday ? `, helligdag: ${holiday}` : ''}${baseColor ? `, grunnplan: ${statusLabels[base]}` : ''}${day?.note ? ', har notat' : ''}${dayActivities.length ? `, ${dayActivities.length} ${dayActivities.length === 1 ? 'aktivitet' : 'aktiviteter'}` : ''}`}><span className="day-number">{date.getDate()}</span>{specialDay && <span className="pointer-events-none absolute top-0.5 left-0.5 z-10 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0A0A0A]/90 ring-1 ring-white/25"><Cake className="h-2.5 w-2.5 text-white" strokeWidth={2.25} aria-hidden="true" /></span>}{status !== 'none' && <span className="day-label">{isSwap ? 'Byttedag' : isVacation ? 'Ferie' : labels[status]}</span>}{isSwap && <span className="day-direction">{labels[status]}</span>}{baseColor && <span className={`rotation-dot ${baseColor}`} />}{dayActivities.length > 0 && <span className="activity-dot" />}</button>
      })}</div>
      {loading && <p className="hint">Henter kalender …</p>}
      <button type="button" className="legend-toggle" aria-expanded={legendOpen} aria-controls="calendar-legend" onClick={() => setLegendOpen(open => !open)}>
        <span>Tegnforklaring</span>
        {legendOpen ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
      </button>
      <div id="calendar-legend" hidden={!legendOpen}>
        <div className="legend"><span><i className="dot pappa" />Pappa</span><span><i className="dot mamma" />Mamma</span><span><i className="dot pappa_mamma" />Byttedag</span><span><i className="dot pappa_ferie" />Ferie (Pappa)</span><span><i className="dot mamma_ferie" />Ferie (Mamma)</span></div>
        <p className="hint rotation-hint">Prikken på ferie- og byttedager med dagsbytte viser grunnplan: grønn for Pappa/byttedag, gul for Mamma. Turkis prikk viser aktivitet. Rød kant viser helligdag.</p>
      </div>
    </section>
    <DayCard key={`${selectedDate}-${role}-${dayCardVersion}`} date={selectedDate} day={days[selectedDate]} holiday={holidays.get(selectedDate)} vacation={vacationForDate(vacations, selectedDate)} override={dayOverrides[selectedDate]} effectiveStatus={resolveDayStatus(selectedDate, { vacations, dayOverrides, visitationDays: days })} activities={activitiesForDate(activities, selectedDate)} admin={admin} role={role} onSave={saveDay} onRemoveOverride={removeOverride} logistics={logistics[selectedDate]} onLogisticsSaved={row => setLogistics(rows => ({ ...rows, [row.swap_date]: row }))} staySummary={staySummary} packingTarget={getChecklistTargetDate({ selectedDate, today, visitationDays: days, vacations, dayOverrides })} selectedIsSwap={isPackingSwapDate(selectedDate, days, undefined, vacations, dayOverrides)} isPackingAdmin={admin && user?.email?.toLowerCase() === 'xdoseven@gmail.com'} />
    <div className="accordions"><details><summary><span><strong>Kommende byttedager, ferier &amp; notater</strong><small>Det som skjer fremover</small></span><ChevronDown size={20} /></summary><div className="details-content">{upcoming.length ? upcoming.map(item => <div className="upcoming" key={item.key}>
      <strong>{item.vacation ? <>{shortDateFormat.format(parseDate(item.vacation.start_date))}{item.vacation.start_date !== item.vacation.end_date && <> – {shortDateFormat.format(parseDate(item.vacation.end_date))}</>}</> : dateFormat.format(parseDate(item.date))}</strong>
      <span className={`upcoming-badge ${item.type === 'birthday' ? 'birthday-badge' : ''}`}>{item.type === 'birthday' && <Cake size={14} aria-hidden="true" />}{item.badge}</span>
      {item.vacation && <p>Ferie hos {item.vacation.parent === 'pappa' ? 'Pappa' : 'Mamma'}{item.vacation.title ? ` · ${item.vacation.title}` : ''}</p>}
      {item.activity && <p>{item.activity.title}{item.activity.time_label || item.activity.location ? ` · ${[item.activity.time_label, item.activity.location].filter(Boolean).join(' · ')}` : ''}</p>}
      {item.title && <p>{item.title}</p>}{item.note && <p>{item.note}</p>}
    </div>) : <p className="muted">Ingen kommende byttedager, ferier eller notater.</p>}</div></details></div>
    <footer>LAGET FOR FAMILIEN <span>♥</span></footer>
    </>}
    {modal === 'login' && <Login onClose={() => setModal(null)} />}
  </main>
}
