import { useEffect, useRef, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { removePushSubscription, savePushSubscription } from '../lib/push.js'

const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim()
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const iosBrowser = ios && !window.matchMedia('(display-mode: standalone)').matches && !navigator.standalone
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export function usePushNotifications(user, role) {
  const [active, setActive] = useState(false)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    setActive(false)
    setError('')
    if (!user || !role || !supported) {
      busyRef.current = false
      setBusy(false)
      return
    }
    busyRef.current = true
    setBusy(true)
    async function check() {
      try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        const subscription = await registration?.pushManager.getSubscription()
        if (!subscription || Notification.permission !== 'granted') return
        const { data, error: loadError } = await supabase.from('push_subscriptions')
          .select('endpoint').eq('user_id', user.id).eq('role', role).eq('endpoint', subscription.endpoint).maybeSingle()
        if (loadError) throw loadError
        if (!cancelled) setActive(Boolean(data))
      } catch (loadError) {
        if (!cancelled) setError(`Kunne ikke hente varselstatus: ${loadError.message}`)
      } finally {
        if (!cancelled) {
          busyRef.current = false
          setBusy(false)
        }
      }
    }
    check()
    return () => { cancelled = true }
  }, [user?.id, role])

  async function toggle() {
    if (busyRef.current) return
    if (iosBrowser) {
      setError('På iPhone må du først velge Del → Legg til på Hjem-skjerm og åpne appen derfra for å aktivere varsler.')
      return
    }
    if (!supported || (!publicKey && !active)) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      if (active) {
        const registration = await navigator.serviceWorker.getRegistration('/')
        await removePushSubscription(supabase, registration, user.id)
        setActive(false)
      } else {
        const permission = await Notification.requestPermission()
        if (permission !== 'granted') throw new Error('Gi tillatelse til varsler i nettleserens innstillinger.')
        await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
        const registration = await navigator.serviceWorker.ready
        await savePushSubscription(supabase, registration, user.id, role, publicKey)
        setActive(true)
      }
    } catch (toggleError) {
      setError(`Kunne ikke endre varsler: ${toggleError.message}`)
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function cleanup() {
    if (busyRef.current) throw new Error('Vent til endringen av varsler er ferdig.')
    busyRef.current = true
    setBusy(true)
    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/')
        await removePushSubscription(supabase, registration, user.id)
      }
      setActive(false)
    } catch (cleanupError) {
      release()
      throw cleanupError
    }
  }

  function release() {
    busyRef.current = false
    setBusy(false)
  }

  return { active, busy, error, toggle, cleanup, release }
}

export default function PushToggle({ push }) {
  const disabledReason = !publicKey && !push.active ? 'Varsler er ikke konfigurert (VITE_VAPID_PUBLIC_KEY).' : !supported && !iosBrowser ? 'Denne nettleseren støtter ikke pushvarsler.' : ''
  const label = push.active ? 'Varsler på' : 'Slå på varsler'
  return <span title={disabledReason || label}>
    <button type="button" className={`icon-button push-button${push.active ? ' active' : ''}`} aria-label={label} aria-pressed={push.active}
      disabled={Boolean(disabledReason) || push.busy} onClick={push.toggle}>
      {push.active ? <Bell size={20} /> : <BellOff size={20} />}
    </button>
  </span>
}
