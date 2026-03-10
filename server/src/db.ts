import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createClient, SupabaseClient } from '@supabase/supabase-js'

// Load ../.env.local so the standalone server process picks up the same
// env vars that Next.js uses, without needing a separate dotenv package.
function loadEnvLocal() {
  try {
    const envPath = resolve(import.meta.dirname, '../../.env.local')
    const content = readFileSync(envPath, 'utf-8')
    for (const line of content.split('\n')) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith('#')) continue
      const eqIdx = trimmed.indexOf('=')
      if (eqIdx === -1) continue
      const k = trimmed.slice(0, eqIdx)
      const v = trimmed.slice(eqIdx + 1)
      if (!process.env[k]) process.env[k] = v
    }
  } catch {
    // .env.local not found — rely on env vars already set
  }
}

loadEnvLocal()

let client: SupabaseClient | null = null

export function getDb(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    if (!url || !key) throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars')
    client = createClient(url, key)
  }
  return client
}
