/**
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { I18nProvider } from '../lib/i18n'
import { AuthProvider } from '../lib/auth'
import { test, expect, vi } from 'vitest'
import Organizations from '../pages/Organizations'
import { mockSupabase } from './supabase-mock'

test('renders organizations page without crashing', async () => {
  mockSupabase.from.mockReturnValue({
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    then: vi.fn().mockResolvedValue({ data: null, error: null }),
  } as never)

  render(
    <MemoryRouter>
      <I18nProvider>
        <AuthProvider>
          <Organizations />
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>
  )

  await waitFor(() => {
    expect(screen.getByRole('heading', { level: 1, name: 'Organizations' })).toBeInTheDocument()
  })
})

