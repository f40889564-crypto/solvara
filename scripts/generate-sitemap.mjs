import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const BASE_URL = 'https://sollvara.netlify.app'
const today = new Date().toISOString().slice(0, 10)

function loadProductionEnv() {
  const env = {}
  for (const file of ['.env.production', '.env.prod']) {
    try {
      const text = readFileSync(resolve(file), 'utf8')
      for (const line of text.split(/\r?\n/)) {
        const match = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/)
        if (match) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
      }
    } catch {
      // Netlify build environment may provide variables without a local env file.
    }
  }
  return env
}

const fileEnv = loadProductionEnv()
const supabaseUrl = process.env.VITE_SUPABASE_URL ?? fileEnv.VITE_SUPABASE_URL
const publishableKey = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? fileEnv.VITE_SUPABASE_PUBLISHABLE_KEY

const staticUrls = [
  { loc: '/', lastmod: today, priority: '1.0', changefreq: 'weekly' },
  { loc: '/radar', lastmod: today, priority: '0.9', changefreq: 'daily' },
  { loc: '/connect', lastmod: today, priority: '0.8', changefreq: 'weekly' },
  { loc: '/projects', lastmod: today, priority: '0.8', changefreq: 'daily' },
  { loc: '/organizations', lastmod: today, priority: '0.8', changefreq: 'weekly' },
  { loc: '/launch', lastmod: today, priority: '0.9', changefreq: 'daily' },
]

function normalizeRows(rows) {
  return Array.isArray(rows) ? rows : []
}

function xml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

function date(value) {
  if (!value) return today
  const parsed = new Date(value)
  return Number.isNaN(parsed.valueOf()) ? today : parsed.toISOString().slice(0, 10)
}

async function fetchRows(table, query, label) {
  if (!supabaseUrl || !publishableKey) {
    console.warn(`[sitemap] ${label}: Supabase env variables missing; static sitemap only`)
    return []
  }
  const rows = []
  const pageSize = 1000
  for (let offset = 0; ; offset += pageSize) {
    const url = `${supabaseUrl}/rest/v1/${table}?${query}&limit=${pageSize}&offset=${offset}`
    const response = await fetch(url, {
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
      },
    })
    if (!response.ok) {
      const body = await response.text()
      throw new Error(`${label} HTTP ${response.status}: ${body.slice(0, 180)}`)
    }
    const page = await response.json()
    if (!Array.isArray(page)) throw new Error(`${label}: REST response is not an array`)
    rows.push(...page)
    if (page.length < pageSize) break
  }
  return rows
}

async function buildDynamicUrls() {
  const urls = []
  const [problems, projects, organizations, profiles] = await Promise.all([
    fetchRows('problems', 'select=id,created_at&status=neq.hidden', 'problems'),
    fetchRows('projects', 'select=id,created_at,status,visibility&visibility=eq.public&status=neq.archived', 'projects'),
    fetchRows('organizations', 'select=id,created_at', 'organizations'),
    fetchRows('profiles', 'select=username,created_at&username=not.is.null', 'profiles'),
  ])

  for (const row of normalizeRows(problems)) {
    urls.push({ loc: `/radar/${row.id}`, lastmod: date(row.created_at), priority: '0.8', changefreq: 'weekly' })
  }
  for (const row of normalizeRows(projects)) {
    urls.push({ loc: `/projects/${row.id}`, lastmod: date(row.created_at), priority: '0.8', changefreq: 'weekly' })
    if (row.status === 'launched') {
      urls.push({ loc: `/launch/${row.id}`, lastmod: date(row.created_at), priority: '0.9', changefreq: 'monthly' })
    }
  }
  for (const row of normalizeRows(organizations)) {
    urls.push({ loc: `/organizations/${row.id}`, lastmod: date(row.created_at), priority: '0.7', changefreq: 'weekly' })
  }
  for (const row of normalizeRows(profiles)) {
    urls.push({ loc: `/u/${encodeURIComponent(row.username)}`, lastmod: date(row.created_at), priority: '0.6', changefreq: 'monthly' })
  }
  return urls
}

let dynamicUrls = []
try {
  dynamicUrls = await buildDynamicUrls()
} catch (error) {
  console.warn(`[sitemap] Dynamic URLs unavailable: ${error instanceof Error ? error.message : error}`)
  console.warn('[sitemap] Static sitemap generated; dynamic URLs will return on the next successful build')
}

const allUrls = [...staticUrls, ...dynamicUrls]
  .filter((url) => typeof url.loc === 'string' && url.loc.startsWith('/'))
  .filter((url, index, rows) => rows.findIndex((row) => row.loc === url.loc) === index)
const body = allUrls
  .map(
    (url) =>
      `  <url>\n    <loc>${xml(`${BASE_URL}${url.loc}`)}</loc>\n    <lastmod>${url.lastmod}</lastmod>\n    <changefreq>${url.changefreq}</changefreq>\n    <priority>${url.priority}</priority>\n  </url>`,
  )
  .join('\n')

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
writeFileSync(resolve('public/sitemap.xml'), sitemap, 'utf8')
console.log(`[sitemap] Generated ${allUrls.length} URLs (${dynamicUrls.length} dynamic)`)
