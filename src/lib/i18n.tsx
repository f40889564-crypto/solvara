import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import en from '../locales/en.json'
import uz from '../locales/uz.json'
import ru from '../locales/ru.json'
import type { Category, Lang } from './types'

type Dict = { [key: string]: string | Dict }
const dictionaries: Record<Lang, Dict> = { en: en as Dict, uz: uz as Dict, ru: ru as Dict }

export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'uz', label: 'UZ' },
  { code: 'ru', label: 'RU' },
]

const STORAGE_KEY = 'solvara.lang'

function lookup(dict: Dict, key: string): string | undefined {
  let cur: string | Dict | undefined = dict
  for (const part of key.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined
    cur = cur[part]
  }
  return typeof cur === 'string' ? cur : undefined
}

function detectLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'uz' || saved === 'ru') return saved
  } catch {
    /* storage unavailable */
  }
  const nav = (navigator.language || 'en').toLowerCase()
  if (nav.startsWith('uz')) return 'uz'
  if (nav.startsWith('ru')) return 'ru'
  return 'en'
}

interface I18nValue {
  lang: Lang
  setLang: (l: Lang) => void
  t: (key: string, vars?: Record<string, string | number>) => string
  categoryName: (c: Pick<Category, 'name_en' | 'name_uz' | 'name_ru'> | null | undefined) => string
  formatDate: (iso: string) => string
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detectLang)

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    try {
      localStorage.setItem(STORAGE_KEY, l)
    } catch {
      /* ignore */
    }
  }, [])

  const value = useMemo<I18nValue>(() => {
    const t = (key: string, vars?: Record<string, string | number>) => {
      let s = lookup(dictionaries[lang], key) ?? lookup(dictionaries.en, key) ?? key
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v))
      return s
    }
    const categoryName: I18nValue['categoryName'] = (c) => {
      if (!c) return ''
      return lang === 'uz' ? c.name_uz : lang === 'ru' ? c.name_ru : c.name_en
    }
    const locale = lang === 'uz' ? 'uz-UZ' : lang === 'ru' ? 'ru-RU' : 'en-US'
    const formatDate = (iso: string) =>
      new Date(iso).toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' })
    return { lang, setLang, t, categoryName, formatDate }
  }, [lang, setLang])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext)
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider')
  return ctx
}
