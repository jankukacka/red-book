import { describe, expect, it, vi } from 'vitest'
import {
  authorizeUrl,
  canReadActivities,
  exchangeCode,
  parseCallback,
  StravaClient,
  StravaError,
} from './api'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const tokenBody = { access_token: 'A2', refresh_token: 'R2', expires_at: 9999 }
const creds = { clientId: '42', clientSecret: 'secret' }

describe('OAuth helpers', () => {
  it('builds the authorize link', () => {
    const url = new URL(authorizeUrl('42', 'https://app.example/', 'xyz'))
    expect(url.origin + url.pathname).toBe('https://www.strava.com/oauth/authorize')
    expect(url.searchParams.get('client_id')).toBe('42')
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.example/')
    expect(url.searchParams.get('scope')).toBe('activity:read_all')
    expect(url.searchParams.get('state')).toBe('xyz')
  })

  it('recognises the redirect back, and nothing else', () => {
    expect(parseCallback('?state=s&code=c&scope=read,activity:read_all')).toEqual({
      state: 's',
      code: 'c',
      error: undefined,
      scope: 'read,activity:read_all',
    })
    expect(parseCallback('?state=s&error=access_denied')?.error).toBe('access_denied')
    expect(parseCallback('?bundle=https://x')).toBeUndefined()
    expect(parseCallback('?code=c')).toBeUndefined()
  })

  it('checks the granted scope', () => {
    expect(canReadActivities('read,activity:read_all')).toBe(true)
    expect(canReadActivities('read')).toBe(false)
    expect(canReadActivities(undefined)).toBe(false)
  })
})

describe('exchangeCode', () => {
  it('posts a form with the secret and maps the answer', async () => {
    const fetchImpl = vi.fn(async () => json(tokenBody))
    const t = await exchangeCode(creds, 'CODE', fetchImpl as unknown as typeof fetch)
    expect(t).toEqual({ accessToken: 'A2', refreshToken: 'R2', expiresAt: 9999 })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://www.strava.com/oauth/token')
    const body = init.body as URLSearchParams
    expect(body.get('code')).toBe('CODE')
    expect(body.get('client_secret')).toBe('secret')
    expect(body.get('grant_type')).toBe('authorization_code')
  })

  it('explains a rejected login', async () => {
    const fetchImpl = async () => json({ message: 'Bad Request' }, 400)
    await expect(exchangeCode(creds, 'x', fetchImpl as unknown as typeof fetch)).rejects.toThrow(
      /client id and secret/,
    )
  })
})

describe('StravaClient', () => {
  const valid = { accessToken: 'A', refreshToken: 'R', expiresAt: 5000 }

  it('sends the bearer token', async () => {
    const fetchImpl = vi.fn(async () => json([]))
    const client = new StravaClient(creds, valid, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => 1000,
    })
    await client.listActivities(2, 30)
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://www.strava.com/api/v3/athlete/activities?page=2&per_page=30')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer A')
  })

  it('refreshes an expired token once, then calls the API with the new one', async () => {
    const onTokens = vi.fn()
    const fetchImpl = vi.fn(async (url: string, _init?: RequestInit) =>
      url.includes('/oauth/token') ? json(tokenBody) : json([]),
    )
    const client = new StravaClient(creds, valid, {
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: () => 6000,
      onTokens,
    })
    await Promise.all([client.listActivities(1), client.listActivities(2)])
    expect(fetchImpl.mock.calls.filter(([u]) => String(u).includes('/oauth/token'))).toHaveLength(1)
    expect(onTokens).toHaveBeenCalledWith({ accessToken: 'A2', refreshToken: 'R2', expiresAt: 9999 })
    const api = fetchImpl.mock.calls.find(([u]) => String(u).includes('/athlete/activities'))!
    expect(((api[1] as RequestInit).headers as Record<string, string>).Authorization).toBe('Bearer A2')
  })

  it('maps streams keyed by type', async () => {
    const fetchImpl = async () =>
      json({ latlng: { data: [[1, 2]] }, time: { data: [0] }, distance: { data: [0] } })
    const client = new StravaClient(creds, valid, { fetchImpl: fetchImpl as unknown as typeof fetch, now: () => 0 })
    expect(await client.getStreams(1)).toEqual({ latlng: [[1, 2]], time: [0], altitude: undefined })
  })

  it('reports rate limits and revoked access', async () => {
    const status = (s: number) =>
      new StravaClient(creds, valid, {
        fetchImpl: (async () => json({}, s)) as unknown as typeof fetch,
        now: () => 0,
      }).getActivity(1)
    await expect(status(429)).rejects.toMatchObject({ status: 429, message: expect.stringMatching(/limit/) })
    await expect(status(401)).rejects.toBeInstanceOf(StravaError)
  })
})
