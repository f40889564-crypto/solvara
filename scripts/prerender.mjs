import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createServer } from 'vite'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'

const baseUrl = 'https://sollvara.netlify.app'
const dist = resolve('dist')
const template = readFileSync(resolve(dist, 'index.html'), 'utf8')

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

async function fetchRows(table, query) {
  if (!supabaseUrl || !publishableKey) return []
  const response = await fetch(`${supabaseUrl}/rest/v1/${table}?${query}`, {
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${publishableKey}`,
    },
  })
  if (!response.ok) return []
  const rows = await response.json()
  return Array.isArray(rows) ? rows : []
}

const routes = [
  {
    path: '/',
    title: 'Sollvara — muammodan imkoniyatgacha',
    description: 'Sollvara — real muammolarni topish, sun’iy intellekt bilan tahlil qilish, jamoa tuzish, yechimni sinash va isbotlangan natijani ishga tushirish platformasi.',
    noscript: '<h1>Sollvara — muammodan imkoniyatgacha</h1><p>Real muammolarni toping, sun’iy intellekt bilan tahlil qiling, jamoa tuzing, yechimlarni sinang va isbotlangan natijani ishga tushiring.</p><h2>Muammodan isbotlangan yechimgacha</h2><p>Radar, AI tahlil, hamkorlik, loyihalar, tekshiruv va ishga tushirish jarayonlari bitta platformada.</p>',
  },
  {
    path: '/radar',
    title: 'Real muammolar radari — Sollvara',
    description: 'Jamiyatdagi real muammolarni ko‘ring, ovoz bering, izoh qoldiring va yechim uchun jamoa toping.',
    noscript: '<h1>Real muammolar radari</h1><p>Sollvara foydalanuvchilari real muammolarni ulashadi, ovoz beradi, muhokama qiladi va yechim uchun jamoa tuzadilar.</p>',
  },
  {
    path: '/connect',
    title: 'Hamkorlar va jamoalar — Sollvara',
    description: 'Loyiha uchun kerakli ko‘nikma va odamlarni toping yoki mavjud jamoaga qo‘shiling.',
    noscript: '<h1>Hamkorlar va jamoalar</h1><p>Kerakli ko‘nikmali odamlarni toping, loyihaga qo‘shilish so‘rovini yuboring va jamoa tuzing.</p>',
  },
  {
    path: '/projects',
    title: 'Loyihalar — Sollvara',
    description: 'Muammoga bog‘langan yechim loyihalarini ko‘ring, jamoa tuzing va vazifalarni birga bajaring.',
    noscript: '<h1>Sollvara loyihalari</h1><p>Muammoga bog‘langan yechim loyihalarini ko‘ring, rol va vazifalarni boshqarib birga ish qiling.</p>',
  },
  {
    path: '/organizations',
    title: 'Tashkilotlar — Sollvara',
    description: 'Tashkilotlarni ko‘ring, loyihalarga qo‘shiling va jamiyat muammolarini birga hal qiling.',
    noscript: '<h1>Sollvara tashkilotlari</h1><p>Tashkilotlarni ko‘ring, loyihalarga qo‘shiling va jamiyat muammolarini birga hal qiling.</p>',
  },
  {
    path: '/launch',
    title: 'Ishga tushirilgan yechimlar — Sollvara',
    description: 'Tekshiruvdan o‘tgan dalillar bilan ishga tushirilgan real yechimlarni ko‘ring.',
    noscript: '<h1>Ishga tushirilgan yechimlar</h1><p>Tekshiruvdan o‘tgan dalillar bilan ishga tushirilgan real yechimlar va natijalari.</p>',
  },
]

const privateRoutes = [
  '/login',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/dashboard',
  '/chat',
  '/payments',
  '/profile',
  '/notifications',
  '/admin',
  '/admin-access',
  '/radar-new',
  '/projects-new',
]

async function addDynamicRoutes() {
  const [problems, projects, organizations, profiles] = await Promise.all([
    fetchRows('problems', 'select=id,title,description,status&status=neq.hidden'),
    fetchRows('projects', 'select=id,title,summary,status,visibility&visibility=eq.public&status=neq.archived'),
    fetchRows('organizations', 'select=id,name,description'),
    fetchRows('profiles', 'select=username,full_name,bio&username=not.is.null'),
  ])

  for (const problem of problems) {
    routes.push({
      path: `/radar/${problem.id}`,
      title: `${problem.title} — Sollvara`,
      description: String(problem.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Real muammo va yechimlarni Sollvara platformasida ko‘ring.',
      noscript: `<h1>${escapeHtml(problem.title)}</h1><p>${escapeHtml(String(problem.description ?? '').slice(0, 500))}</p>`,
    })
  }

  for (const project of projects) {
    routes.push({
      path: `/projects/${project.id}`,
      title: `${project.title} — Sollvara`,
      description: String(project.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Sollvara loyihasi haqida batafsil.',
      noscript: `<h1>${escapeHtml(project.title)}</h1><p>${escapeHtml(String(project.summary ?? '').slice(0, 500))}</p>`,
    })
    if (project.status === 'launched') {
      routes.push({
        path: `/launch/${project.id}`,
        title: `${project.title} — Sollvara Launch`,
        description: String(project.summary ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Ishga tushirilgan Sollvara loyihasi.',
        noscript: `<h1>${escapeHtml(project.title)}</h1><p>${escapeHtml(String(project.summary ?? '').slice(0, 500))}</p>`,
      })
    }
  }

  for (const organization of organizations) {
    routes.push({
      path: `/organizations/${organization.id}`,
      title: `${organization.name} — Sollvara`,
      description: String(organization.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || `${organization.name} tashkiloti haqida Sollvara sahifasi.`,
      noscript: `<h1>${escapeHtml(organization.name)}</h1><p>${escapeHtml(String(organization.description ?? '').slice(0, 500))}</p>`,
    })
  }

  for (const profile of profiles) {
    const name = profile.full_name || profile.username
    routes.push({
      path: `/u/${encodeURIComponent(profile.username)}`,
      title: `${name} — Sollvara profili`,
      description: String(profile.bio ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || `${name} foydalanuvchisining ochiq Sollvara profili.`,
      noscript: `<h1>${escapeHtml(name)}</h1><p>${escapeHtml(String(profile.bio ?? '').slice(0, 500))}</p>`,
    })
  }
}

await addDynamicRoutes()

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function applySeo(html, route) {
  let output = html
  const title = escapeHtml(route.title)
  const description = escapeHtml(route.description)
  const canonical = `${baseUrl}${route.path === '/' ? '' : route.path}`
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: route.title,
    description: route.description,
    url: canonical,
    isPartOf: {
      '@type': 'WebSite',
      name: 'Sollvara',
      url: baseUrl,
    },
  })

  output = output.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
  output = output.replace(/<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${description}" />`)
  output = output.replace(/<meta name="robots" content="[^"]*"\s*\/?>/, `<meta name="robots" content="${route.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large'}" />`)
  output = output.replace(/<meta name="googlebot" content="[^"]*"\s*\/?>/, `<meta name="googlebot" content="${route.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'}" />`)
  output = output.replace(/<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${canonical}" />`)
  output = output.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${title}" />`)
  output = output.replace(/<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${description}" />`)
  output = output.replace(/<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${canonical}" />`)
  output = output.replace(/<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${title}" />`)
  output = output.replace(/<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${description}" />`)
  output = output.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${jsonLd}</script>`)

  const noscript = route.noscript
    ? `<noscript>${route.noscript}</noscript>`
    : `<noscript><h1>${title}</h1><p>${description}</p></noscript>`
  output = output.replace(/<noscript>[\s\S]*?<\/noscript>/, noscript)
  return output
}

function writeRoute(route, appHtml) {
  const output = applySeo(template, route).replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`)
  const target = route.path === '/'
    ? resolve(dist, 'index.html')
    : resolve(dist, route.path.slice(1), 'index.html')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, output)
}

Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { language: 'uz-UZ', languages: ['uz-UZ'] },
})
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
  clear: () => {},
  key: () => null,
  get length() {
    return 0
  },
}

const vite = await createServer({
  root: process.cwd(),
  mode: 'production',
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const [{ default: App }, { I18nProvider }, { AuthProvider }] = await Promise.all([
    vite.ssrLoadModule('/src/App.tsx'),
    vite.ssrLoadModule('/src/lib/i18n.tsx'),
    vite.ssrLoadModule('/src/lib/auth.tsx'),
  ])

  for (const route of routes) {
    const appHtml = renderToString(
      createElement(
        MemoryRouter,
        { initialEntries: [route.path] },
        createElement(I18nProvider, null, createElement(AuthProvider, null, createElement(App))),
      ),
    )
    writeRoute(route, appHtml)
  }

  for (const path of privateRoutes) {
    const title = `Sollvara — ${path.replace('/', '')}`
    const route = {
      path,
      title,
      description: 'Sollvara hesabingiz uchun shaxsiy sahifa.',
      noindex: true,
      noscript: '<p>Bu sahifa shaxsiy hisob ma’lumotlari uchun mo‘ljallangan.</p>',
    }
    const appHtml = renderToString(
      createElement(
        MemoryRouter,
        { initialEntries: [path] },
        createElement(I18nProvider, null, createElement(AuthProvider, null, createElement(App))),
      ),
    )
    writeRoute(route, appHtml)
  }
} finally {
  await vite.close()
}

console.log(`[prerender] Generated ${routes.length} public HTML routes`)
