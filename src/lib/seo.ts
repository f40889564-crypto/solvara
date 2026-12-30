export const BASE_URL = 'https://sollvara.netlify.app'

function meta(selector: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector)
  if (!el) {
    el = document.createElement('meta')
    const property = selector.match(/property="([^"]+)"/)?.[1]
    const name = selector.match(/name="([^"]+)"/)?.[1]
    const key = property ?? name
    if (!key) throw new Error(`Invalid meta selector: ${selector}`)
    const attr = property ? 'property' : 'name'
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.setAttribute('content', value)
}

function link(rel: string, href: string) {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!el) {
    el = document.createElement('link')
    el.rel = rel
    document.head.appendChild(el)
  }
  el.href = href
}

export function setDocumentSeo(options: {
  title: string
  description: string
  path?: string
  noindex?: boolean
  jsonLd?: object
}) {
  const path = options.path ?? window.location.pathname
  const url = `${BASE_URL}${path === '/' ? '' : path}`
  const title = options.title.slice(0, 60)
  const description = options.description.replace(/\s+/g, ' ').trim().slice(0, 160)
  const locale = document.documentElement.lang === 'uz' ? 'uz_UZ' : document.documentElement.lang === 'ru' ? 'ru_RU' : 'en_US'

  document.title = title
  meta('meta[name="author"]', 'Sollvara')
  meta('meta[name="application-name"]', 'Sollvara')
  meta('meta[name="theme-color"]', '#0a1a3c')
  meta('meta[name="description"]', description)
  meta('meta[name="robots"]', options.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large')
  meta('meta[name="googlebot"]', options.noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1')
  meta('meta[property="og:site_name"]', 'Sollvara')
  meta('meta[property="og:locale"]', locale)
  meta('meta[property="og:locale:alternate"]', locale === 'uz_UZ' ? 'en_US' : 'uz_UZ')
  meta('meta[property="og:title"]', title)
  meta('meta[property="og:description"]', description)
  meta('meta[property="og:url"]', url)
  meta('meta[property="og:type"]', 'website')
  meta('meta[property="og:image"]', `${BASE_URL}/og-image.png`)
  meta('meta[property="og:image:secure_url"]', `${BASE_URL}/og-image.png`)
  meta('meta[property="og:image:width"]', '1200')
  meta('meta[property="og:image:height"]', '630')
  meta('meta[property="og:image:alt"]', title)
  meta('meta[name="twitter:card"]', 'summary_large_image')
  meta('meta[name="twitter:title"]', title)
  meta('meta[name="twitter:description"]', description)
  meta('meta[name="twitter:image"]', `${BASE_URL}/og-image.png`)
  link('canonical', url)

  let script = document.head.querySelector<HTMLScriptElement>('script#seo-jsonld')
  if (!options.jsonLd) {
    script?.remove()
    return
  }
  if (!script) {
    script = document.createElement('script')
    script.id = 'seo-jsonld'
    script.type = 'application/ld+json'
    document.head.appendChild(script)
  }
  script.textContent = JSON.stringify(options.jsonLd)
}
