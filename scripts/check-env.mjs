import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const fileEnv = {}
for (const file of ['.env.production', '.env.prod']) {
  try {
    const text = readFileSync(resolve(file), 'utf8')
    for (const line of text.split(/\r?\n/)) {
      const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
      if (match) fileEnv[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
    }
  } catch {
    // Netlify build environment may provide variables without a local env file.
  }
}

const url = process.env.VITE_SUPABASE_URL ?? fileEnv.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  console.error(
    '[build] VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are required. ' +
      'Set them in Netlify Environment variables, .env.production, or .env.prod.',
  )
  process.exit(1)
}

if (!/^https:\/\/.+\.supabase\.co\/?$/.test(url)) {
  console.error('[build] VITE_SUPABASE_URL must be a valid https://<project>.supabase.co URL.')
  process.exit(1)
}

if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
  console.error('[build] VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.')
  process.exit(1)
}

console.log('[build] Supabase environment verified')
