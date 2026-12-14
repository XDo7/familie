import { AlertCircle, CheckCircle2 } from 'lucide-react'
import { supabaseStatus } from './lib/supabase.js'

export default function App() {
  const initialized = supabaseStatus === 'initialized'

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 text-slate-900">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-3xl font-semibold tracking-tight">Familie</h1>
        <p className="mt-2 text-sm text-slate-600">Your app is ready to grow.</p>
        <div
          role="status"
          className={`mt-8 flex items-start gap-2 rounded-lg p-3 text-sm ${
            initialized ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'
          }`}
        >
          {initialized ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          <div>
            <p className="font-medium">
              {initialized ? 'Supabase client initialized' : 'Supabase not configured'}
            </p>
            <p className="mt-1">
              {initialized
                ? 'Client initialized locally; connectivity has not been checked.'
                : 'Set a valid VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable Supabase.'}
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
