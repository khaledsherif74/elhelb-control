import { describe, test, expect, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockFetch, renderApp } from '../../test/utils'
import { refreshSession } from './refreshSession'

vi.mock('socket.io-client', async () => ({ io: (await import('../../test/socketMock')).ioMock }))

describe('auth', () => {
  test('no session: boot refresh fails → login page; signing in lands on devices', async () => {
    const user = userEvent.setup()
    mockFetch({
      'POST /api/auth/refresh': () => [401, { error: { message: 'No refresh token' } }],
      'POST /api/auth/login': () => [200, { accessToken: 'abc', user: { name: 'K' } }],
      'GET /api/devices': [],
      'GET /api/locations': [],
      'GET /api/me': { name: 'K' },
    })
    const { store } = renderApp('/', { signedIn: false })
    await user.type(await screen.findByLabelText('Email'), 'k@test.local')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('heading', { name: 'My devices' })).toBeInTheDocument()
    expect(store.getState().auth.accessToken).toBe('abc')
  })

  test('expired access token: one refresh, then the request is retried', async () => {
    let devicesCalls = 0
    const calls = mockFetch({
      'GET /api/devices': () => (++devicesCalls === 1 ? [401, {}] : [200, []]),
      'GET /api/locations': [],
      'GET /api/me': { name: 'K' },
      'POST /api/auth/refresh': () => [200, { accessToken: 'new' }],
    })
    const { store } = renderApp('/')
    expect(await screen.findByText('No devices yet')).toBeInTheDocument()
    expect(calls.filter((c) => c === 'POST /api/auth/refresh')).toHaveLength(1)
    expect(store.getState().auth.accessToken).toBe('new')
  })

  test('parallel refreshes share one request (refresh tokens are single-use)', async () => {
    const calls = mockFetch({ 'POST /api/auth/refresh': () => [200, { accessToken: 'x' }] })
    const dispatch = vi.fn()
    const results = await Promise.all([refreshSession(dispatch), refreshSession(dispatch), refreshSession(dispatch)])
    expect(results).toEqual([true, true, true])
    expect(calls).toEqual(['POST /api/auth/refresh'])
  })

  test('server down at boot shows retry, not the login page', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    renderApp('/', { signedIn: false })
    expect(await screen.findByText('Cannot reach the server.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})
