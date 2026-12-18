import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** .env doldurulmadıysa uygulama yine açılır, üstte uyarı gösterilir. */
export const supabaseConfigured = Boolean(url && anonKey)

export const supabase = createClient(url || 'http://localhost:54321', anonKey || 'eksik-anahtar', {
  auth: { persistSession: true, autoRefreshToken: true },
})

export const DEMO_MODE = import.meta.env.VITE_DEMO === 'true'
