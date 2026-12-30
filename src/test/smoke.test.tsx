/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../lib/i18n'
import { AuthProvider } from '../lib/auth'
import { test, expect } from 'vitest'
import App from '../App'

test('renders landing', () => {
  render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>
  )
  expect(screen.getAllByText(/Sollvara/i).length).toBeGreaterThan(0)
})
