import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Eye, EyeOff } from 'lucide-react'
import SettingsSection from './SettingsSection.jsx'
import { supabase } from '../lib/supabase.js'
import { createBackup, restoreBackup, validateBackup } from '../lib/backup.js'

export default function BackupSettings({ email, report, clearCachedRows }) {
  const [snapshot, setSnapshot] = useState(null)
  const [cloudReady, setCloudReady] = useState(false)
  const [showEmail, setShowEmail] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const fileInput = useRef(null)

  useEffect(() => {
    let active = true
    async function load() {
      const { data, error: loadError } = await supabase.from('app_backups').select('updated_at').eq('id', 1).maybeSingle()
      if (!active) return
      if (loadError) setError(`Kunne ikke hente cloud backup: ${loadError.message}`)
      else { setSnapshot(data); setCloudReady(true) }
    }
    load()
    return () => { active = false }
  }, [])

  async function run(action, success) {
    setBusy(true); setError(''); setMessage('')
    let refresh = false
    let reloadTemplate = false
    const markChanged = (template = false) => { refresh = true; reloadTemplate = template }
    try { if (await action(markChanged) !== false) setMessage(success) }
    catch (err) { setError(err.message) }
    finally {
      if (refresh) await report(reloadTemplate)
      setBusy(false)
    }
  }

  function exportFile() {
    run(async () => {
      const backup = await createBackup(supabase)
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `visitation-backup-${backup.exported_at.slice(0, 10)}.json`
      link.click()
      URL.revokeObjectURL(url)
    }, 'Sikkerhetskopien er lastet ned.')
  }

  async function importFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await run(async markChanged => {
      let backup
      try { backup = validateBackup(JSON.parse(await file.text())) }
      catch (err) { throw new Error(`Kunne ikke lese sikkerhetskopien: ${err.message}`) }
      if (!window.confirm('Gjenopprette fra filen? Eksisterende oppføringer med samme ID eller dato overskrives. Andre oppføringer beholdes.')) return false
      markChanged(true)
      await restoreBackup(supabase, backup)
    }, 'Sikkerhetskopien er gjenopprettet.')
  }

  function saveCloud() {
    run(async () => {
      const payload = await createBackup(supabase)
      const updated_at = new Date().toISOString()
      const { error: saveError } = await supabase.from('app_backups').upsert({ id: 1, payload, updated_at })
      if (saveError) throw new Error(`Kunne ikke lagre cloud backup: ${saveError.message}`)
      setSnapshot({ updated_at }); setCloudReady(true)
    }, 'Sikkerhetskopien er lagret i skyen.')
  }

  function restoreCloud() {
    if (!window.confirm('Gjenopprette fra skyen? Eksisterende oppføringer med samme ID eller dato overskrives. Andre oppføringer beholdes.')) return
    run(async markChanged => {
      const { data, error: loadError } = await supabase.from('app_backups').select('payload, updated_at').eq('id', 1).maybeSingle()
      if (loadError) throw new Error(`Kunne ikke hente cloud backup: ${loadError.message}`)
      if (!data) { setSnapshot(null); throw new Error('Ingen cloud backup funnet.') }
      validateBackup(data.payload)
      markChanged(true)
      await restoreBackup(supabase, data.payload)
      setSnapshot({ updated_at: data.updated_at })
    }, 'Sikkerhetskopien er gjenopprettet.')
  }

  function reset(all) {
    const warning = all
      ? 'Slette alle samværsdager, notater, ferier og aktiviteter? Turnusen og cloud backup beholdes. Dette kan ikke angres uten en sikkerhetskopi.'
      : 'Slette alle samværsdager og notater? Den lagrede 6-ukers turnusen, ferier og aktiviteter beholdes.'
    if (!window.confirm(warning)) return
    run(async markChanged => {
      const tables = all ? [['visitation_days', 'date'], ['vacations', 'id'], ['activities', 'id']] : [['visitation_days', 'date']]
      markChanged()
      for (const [table, key] of tables) {
        const { error: deleteError } = await supabase.from(table).delete().not(key, 'is', null)
        if (deleteError) throw new Error(`Kunne ikke nullstille ${table}: ${deleteError.message}. Tidligere tabeller kan allerede være endret.`)
        clearCachedRows(table, () => true)
      }
    }, 'Nullstillingen er fullført.')
  }

  return <>
    <SettingsSection title="Backup">
      <p className="muted">Ta sikkerhetskopi av alle samværsdager, ferier, fritidsaktiviteter og notater.</p>
      <div className="backup-actions">
        <button type="button" className="primary" disabled={busy} onClick={exportFile}>Eksporter JSON</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => fileInput.current.click()}>Importer JSON</button>
        <input ref={fileInput} type="file" accept=".json,application/json" hidden onChange={importFile} />
      </div>
      <div className="cloud-backup">
        <div className="cloud-heading"><h4>Cloud Backup</h4><span className="cloud-status"><i className={`dot${snapshot ? ' cloud-found' : ''}`} />{!cloudReady ? 'Status utilgjengelig' : snapshot ? 'Cloud backup funnet' : 'Ingen cloud backup ennå'}</span></div>
        <div className="cloud-account"><span>Innlogget som {showEmail ? email : '••••••••'}</span><button type="button" className="email-toggle" onClick={() => setShowEmail(value => !value)} aria-label={showEmail ? 'Skjul e-post' : 'Vis e-post'} aria-pressed={showEmail}>{showEmail ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
        {snapshot && <p className="muted cloud-date">Sist lagret i skyen: {new Intl.DateTimeFormat('nb-NO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(snapshot.updated_at))}</p>}
        <div className="backup-actions"><button type="button" className="secondary" disabled={busy} onClick={saveCloud}>Lagre i skyen</button><button type="button" className="secondary" disabled={busy || !snapshot} onClick={restoreCloud}>Gjenopprett fra skyen</button></div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    </SettingsSection>
    <SettingsSection title="Reset Options" icon={AlertTriangle}>
      <div className="reset-actions"><button type="button" className="secondary" disabled={busy} onClick={() => reset(false)}>Tilbakestill til standard 6-ukers turnus</button><button type="button" className="secondary danger" disabled={busy} onClick={() => reset(true)}>Nullstill alt</button></div>
      {error && <p className="error" role="alert">{error}</p>}{message && <p className="success" role="status">{message}</p>}
    </SettingsSection>
  </>
}
