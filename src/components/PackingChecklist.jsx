import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, Lock, Trash2, Unlock } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { parseDate } from '../lib/calendar.js'
import { getPackingProgress, getVisiblePackingItems } from '../utils/packing.js'

const dateFormat = new Intl.DateTimeFormat('nb-NO', { weekday: 'short', day: 'numeric', month: 'short' })

export default function PackingChecklist({ targetDate, selectedIsSwap, isAdmin }) {
  const [open, setOpen] = useState(selectedIsSwap)
  const [items, setItems] = useState([])
  const [checks, setChecks] = useState([])
  const [loading, setLoading] = useState(Boolean(supabase))
  const [pending, setPending] = useState({})
  const [managing, setManaging] = useState(false)
  const [label, setLabel] = useState('')
  const [error, setError] = useState('')
  const pendingRef = useRef({})
  const version = useRef(0)
  const mounted = useRef(false)

  useEffect(() => { setOpen(selectedIsSwap) }, [selectedIsSwap])

  const refresh = useCallback(async () => {
    if (!supabase) return
    const request = ++version.current
    try {
      const [itemResult, checkResult] = await Promise.all([
        supabase.from('packing_items').select('*').order('sort_order').order('created_at').order('id'),
        targetDate ? supabase.from('packing_checks').select('*').eq('swap_date', targetDate) : Promise.resolve({ data: [], error: null }),
      ])
      if (itemResult.error) throw itemResult.error
      if (checkResult.error) throw checkResult.error
      if (!mounted.current || request !== version.current) return
      setItems(itemResult.data)
      const optimistic = pendingRef.current
      setChecks([...checkResult.data.filter(check => !(check.item_id in optimistic)), ...Object.entries(optimistic).map(([item_id, checked]) => ({ item_id, checked }))])
    } catch (loadError) {
      if (mounted.current && request === version.current) setError(`Kunne ikke hente pakkelisten: ${loadError.message}`)
    } finally {
      if (mounted.current && request === version.current) setLoading(false)
    }
  }, [targetDate])

  useEffect(() => {
    mounted.current = true
    if (!supabase) { setLoading(false); return () => { mounted.current = false } }
    let timer
    const changed = () => { clearTimeout(timer); timer = setTimeout(refresh, 250) }
    const channel = supabase.channel(`packing-${targetDate || 'none'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_items' }, changed)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'packing_checks' }, changed)
      .subscribe(status => {
        if (status === 'SUBSCRIBED') refresh()
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setError('Sanntidsoppdatering av pakkelisten er utilgjengelig. Last siden på nytt.')
      })
    refresh()
    return () => { mounted.current = false; version.current++; clearTimeout(timer); supabase.removeChannel(channel) }
  }, [refresh, targetDate])

  async function toggle(item) {
    const checked = !checks.some(check => check.item_id === item.id && check.checked)
    pendingRef.current = { ...pendingRef.current, [item.id]: checked }
    setPending(pendingRef.current)
    setChecks(current => [...current.filter(check => check.item_id !== item.id), { item_id: item.id, checked }])
    setError('')
    try {
      const result = await supabase.from('packing_checks').upsert({ swap_date: targetDate, item_id: item.id, checked, updated_at: new Date().toISOString() })
      if (result.error) throw result.error
    } catch (saveError) {
      if (mounted.current) setError(`Kunne ikke lagre avkryssingen: ${saveError.message}`)
    } finally {
      const { [item.id]: _removed, ...remaining } = pendingRef.current
      pendingRef.current = remaining
      if (mounted.current) { setPending(remaining); refresh() }
    }
  }

  async function addItem(event) {
    event.preventDefault()
    const trimmed = label.trim()
    if (!trimmed || !targetDate) return
    setManaging(true)
    setError('')
    try {
      const result = await supabase.from('packing_items').insert({ label: trimmed, sort_order: Math.max(-1, ...items.map(item => item.sort_order)) + 1, locked: false, swap_date: targetDate })
      if (result.error) throw result.error
      if (mounted.current) { setLabel(''); await refresh() }
    } catch (saveError) {
      if (mounted.current) setError(`Kunne ikke legge til tingen: ${saveError.message}`)
    } finally {
      if (mounted.current) setManaging(false)
    }
  }

  async function removeItem(item) {
    if (!window.confirm(`Slette «${item.label}» fra pakkelisten? Tidligere avkryssinger forsvinner også.`)) return
    setManaging(true)
    setError('')
    try {
      const result = await supabase.from('packing_items').delete().eq('id', item.id).select('id')
      if (result.error) throw result.error
      if (!result.data.length) throw new Error('Tingen ble ikke slettet. Den kan ha blitt låst eller slettet av noen andre.')
      await refresh()
    } catch (deleteError) {
      if (mounted.current) setError(`Kunne ikke slette tingen: ${deleteError.message}`)
    } finally {
      if (mounted.current) setManaging(false)
    }
  }

  async function toggleLock(item) {
    if (!targetDate) return
    setManaging(true)
    setError('')
    try {
      const result = await supabase.from('packing_items').update({ locked: !item.locked, swap_date: item.locked ? targetDate : null }).eq('id', item.id).select('id')
      if (result.error) throw result.error
      if (!result.data.length) throw new Error('Tingen ble ikke oppdatert.')
      await refresh()
    } catch (saveError) {
      if (mounted.current) setError(`Kunne ikke endre låsen: ${saveError.message}`)
    } finally {
      if (mounted.current) setManaging(false)
    }
  }

  const activeItems = getVisiblePackingItems(items, targetDate)
  const progress = getPackingProgress(activeItems, checks)
  return <section className="packing">
    <button type="button" className="packing-heading" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span><span className="packing-title"><strong>Pakkeliste</strong><span className="packing-progress">{progress.done} / {progress.total}</span></span><small>{targetDate ? `Til byttedag ${dateFormat.format(parseDate(targetDate))}` : 'Ingen byttedag de neste 60 dagene'}</small></span>
      <ChevronDown size={18} aria-hidden="true" />
    </button>
    {open && <div className="packing-content">
      {error && <p className="error" role="alert">{error}</p>}
      {loading && <p className="muted">Henter pakkeliste …</p>}
      {!supabase && <p className="error" role="alert">Supabase er ikke konfigurert.</p>}
      {!loading && supabase && activeItems.length === 0 && <p className="muted">Ingen ting i pakkelisten ennå</p>}
      {!loading && activeItems.map(item => <div className="packing-item" key={item.id}>
        <label><input type="checkbox" checked={checks.some(check => check.item_id === item.id && check.checked)} disabled={!supabase || !targetDate || item.id in pending} onChange={() => toggle(item)} /> <span>{item.label}</span></label>
        {isAdmin ? <button type="button" className="packing-action" aria-label={`${item.locked ? 'Lås opp' : 'Lås'} ${item.label}`} disabled={managing || !targetDate} onClick={() => toggleLock(item)}>{item.locked ? <Lock size={16} /> : <Unlock size={16} />}</button>
          : item.locked && <span className="packing-lock" aria-label="Låst"><Lock size={16} /></span>}
        {(!item.locked || isAdmin) && <button type="button" className="packing-action packing-delete" aria-label={`Slett ${item.label}`} disabled={managing || Object.keys(pending).length > 0} onClick={() => removeItem(item)}><Trash2 size={16} /></button>}
      </div>)}
      <form className="packing-form" onSubmit={addItem}>
        <input aria-label="Ny ting" value={label} onChange={event => setLabel(event.target.value)} placeholder="Ny ting" maxLength={200} />
        <button className="secondary" disabled={!supabase || !targetDate || loading || managing || !label.trim()}>+ Legg til ting</button>
      </form>
    </div>}
  </section>
}
