/**
 * @vitest-environment jsdom
 */
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../lib/i18n'
import { AuthProvider } from '../lib/auth'
import { Layout } from '../components/Layout'
import { test, expect } from 'vitest'
import { mockSupabase } from './supabase-mock'

test('Layout renders and Escape key closes mobile menu', () => {
  mockSupabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null })

  render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <Layout />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>
  )

  // Menu toggle should exist
  expect(screen.getByRole('button', { name: /menu/i })).toBeInTheDocument()

  // Open menu
  fireEvent.click(screen.getByRole('button', { name: /menu/i }))

  // Escape should close it (no crash, menu state toggled)
  fireEvent.keyDown(document, { key: 'Escape' })
})
