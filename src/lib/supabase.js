import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// O FrotaPRO vive no schema 'frota' (pode dividir o projeto Supabase com outro app)
export const BUCKET = 'frota-comprovantes'
export const configurado = Boolean(url && key)
export const supabase = configurado ? createClient(url, key, { db: { schema: 'frota' } }) : null
