import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

let supabase = null
let supabaseStatus = 'missing'

if (url && anonKey) {
  try {
    supabase = createClient(url, anonKey)
    supabaseStatus = 'initialized'
  } catch (error) {
    supabaseStatus = 'invalid'
    console.warn('Supabase client could not be initialized. Check your configuration.', error)
  }
}

export { supabase, supabaseStatus }
