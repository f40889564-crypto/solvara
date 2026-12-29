/**
 * @vitest-environment jsdom
 */
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { I18nProvider } from '../lib/i18n'
import { useI18n } from '../lib/i18n'
import { test, expect, afterEach, beforeEach, vi } from 'vitest'

afterEach(() => cleanup())

beforeEach(() => {
  vi.stubGlobal('navigator', { language: 'en-US', languages: ['en-US'] })
  localStorage.clear()
})

function LangSwitcher() {
  const { t, lang, setLang } = useI18n()
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="text">{t('nav.connect')}</span>
      <button onClick={() => setLang('uz')}>UZ</button>
      <button onClick={() => setLang('ru')}>RU</button>
    </div>
  )
}

test('i18n defaults to English', () => {
  render(
    <I18nProvider>
      <LangSwitcher />
    </I18nProvider>
  )
  expect(screen.getByTestId('lang').textContent).toBe('en')
  expect(screen.getByTestId('text').textContent).toBe('Connect')
})

test('i18n switches language', () => {
  render(
    <I18nProvider>
      <LangSwitcher />
    </I18nProvider>
  )
  fireEvent.click(screen.getByText('UZ'))
  expect(screen.getByTestId('lang').textContent).toBe('uz')
  expect(screen.getByTestId('text').textContent).toBe('Hamkorlar')

  fireEvent.click(screen.getByText('RU'))
  expect(screen.getByTestId('lang').textContent).toBe('ru')
  expect(screen.getByTestId('text').textContent).toBe('Партнёры')
})

test('i18n defaults to English', () => {
  render(
    <I18nProvider>
      <LangSwitcher />
    </I18nProvider>
  )
  expect(screen.getByTestId('lang').textContent).toBe('en')
  expect(screen.getByTestId('text').textContent).toBe('Connect')
})
