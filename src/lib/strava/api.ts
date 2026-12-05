/**
 * Strava API client for the browser. The user brings their own Strava API app (client id +
 * secret), so no backend is needed: the secret is theirs, entered like the S3 keys.
 * Token exchange and the API both answer CORS preflights (checked 2026-12-05).
 */

export class StravaError extends Error {
  override name = 'StravaError'
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

const AUTHORIZE_URL = 'https://www.strava.com/oauth/authorize'
const TOKEN_URL = 'https://www.strava.com/oauth/token'
const API_URL = 'https://www.strava.com/api/v3'

export interface StravaCredentials {
  clientId: string
  clientSecret: string
}

export interface StravaTokens {
  accessToken: string
  refreshToken: string
  /** Epoch seconds. */
  expiresAt: number
}

export function authorizeUrl(clientId: string, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'activity:read_all',
    state,
  })
  return `${AUTHORIZE_URL}?${q}`
}

export interface AuthCallback {
  state: string
  code?: string
  /** e.g. `access_denied`. */
  error?: string
  /** Comma-separated scopes the user actually granted. */
  scope?: string
}

/** The OAuth redirect parameters of a page URL, if this is one (needs `state` and `code`/`error`). */
export function parseCallback(search: string): AuthCallback | undefined {
  const q = new URLSearchParams(search)
  const state = q.get('state')
  const code = q.get('code') ?? undefined
  const error = q.get('error') ?? undefined
  if (!state || (!code && !error)) return undefined
  return { state, code, error, scope: q.get('scope') ?? undefined }
}

/** Did the user allow reading activities? (They can untick it on Strava's consent screen.) */
export function canReadActivities(scope: string | undefined): boolean {
  return (scope ?? '').split(',').some((s) => s === 'activity:read_all' || s === 'activity:read')
}

interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_at: number
}

function toTokens(r: TokenResponse): StravaTokens {
  if (!r.access_token || !r.refresh_token || !Number.isFinite(r.expires_at)) {
    throw new StravaError('Strava sent an unexpected answer to the login.')
  }
  return { accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: r.expires_at }
}

type FetchImpl = typeof fetch

async function tokenRequest(body: Record<string, string>, doFetch: FetchImpl): Promise<StravaTokens> {
  let res: Response
  try {
    // A form body is a "simple" request: no preflight needed.
    res = await doFetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams(body),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    })
  } catch {
    throw new StravaError('Could not reach Strava. You may be offline.')
  }
  if (!res.ok) {
    throw new StravaError(
      res.status === 400 || res.status === 401
        ? 'Strava rejected the login. Check the client id and secret, or connect again.'
        : `Strava login failed (HTTP ${res.status}).`,
      res.status,
    )
  }
  return toTokens((await res.json()) as TokenResponse)
}

export function exchangeCode(
  creds: StravaCredentials,
  code: string,
  doFetch: FetchImpl = (...args) => fetch(...args),
): Promise<StravaTokens> {
  return tokenRequest(
    {
      client_id: creds.clientId,
      client_secret: creds.clientSecret,
      code,
      grant_type: 'authorization_code',
    },
    doFetch,
  )
}

export interface StravaSummaryActivity {
  id: number
  name: string
  /** Newer, finer sport name ("GravelRide"); `type` is the older one. */
  sport_type?: string
  type?: string
  /** UTC ISO. */
  start_date: string
  /** Metres. */
  distance: number
  total_elevation_gain?: number
  /** [lat, lng], missing for indoor/manual activities. */
  start_latlng?: [number, number] | []
  total_photo_count?: number
}

export interface StravaActivity extends StravaSummaryActivity {
  description?: string | null
}

export interface StravaStreams {
  latlng?: [number, number][]
  time?: number[]
  altitude?: number[]
}

export interface StravaPhoto {
  unique_id?: string
  /** Size (longest side) → URL. */
  urls?: Record<string, string>
  caption?: string | null
  /** [lat, lng]. */
  location?: [number, number] | null
  /** ISO. */
  created_at?: string
  /** 1 = Strava, 2 = Instagram. */
  source?: number
}

export interface ClientOptions {
  fetchImpl?: FetchImpl
  /** Epoch seconds; for tests. */
  now?: () => number
  /** Called when the tokens were refreshed, so the session can keep them. */
  onTokens?: (tokens: StravaTokens) => void
}

/** Refresh a little early so a request doesn't race the expiry. */
const EXPIRY_MARGIN_S = 60

export class StravaClient {
  private tokens: StravaTokens
  private doFetch: FetchImpl
  private now: () => number
  private refreshing: Promise<void> | undefined

  constructor(
    readonly creds: StravaCredentials,
    tokens: StravaTokens,
    private opts: ClientOptions = {},
  ) {
    this.tokens = tokens
    this.doFetch = opts.fetchImpl ?? ((...args) => fetch(...args))
    this.now = opts.now ?? (() => Date.now() / 1000)
  }

  get currentTokens(): StravaTokens {
    return this.tokens
  }

  private async ensureFresh() {
    if (this.tokens.expiresAt - EXPIRY_MARGIN_S > this.now()) return
    this.refreshing ??= tokenRequest(
      {
        client_id: this.creds.clientId,
        client_secret: this.creds.clientSecret,
        grant_type: 'refresh_token',
        refresh_token: this.tokens.refreshToken,
      },
      this.doFetch,
    )
      .then((t) => {
        this.tokens = t
        this.opts.onTokens?.(t)
      })
      .finally(() => (this.refreshing = undefined))
    await this.refreshing
  }

  private async get<T>(path: string, params: Record<string, string | number | boolean> = {}): Promise<T> {
    await this.ensureFresh()
    const query = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString()
    let res: Response
    try {
      res = await this.doFetch(`${API_URL}${path}${query ? `?${query}` : ''}`, {
        headers: { Authorization: `Bearer ${this.tokens.accessToken}` },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      })
    } catch {
      throw new StravaError('Could not reach Strava. You may be offline.')
    }
    if (res.status === 429) {
      throw new StravaError(
        "Strava's request limit is reached (100 per 15 minutes, 1000 per day). Try again later.",
        429,
      )
    }
    if (res.status === 401) {
      throw new StravaError('Strava refused access. Connect again and allow access to activities.', 401)
    }
    if (res.status === 404) throw new StravaError('Not found on Strava.', 404)
    if (!res.ok) throw new StravaError(`Strava request failed (HTTP ${res.status}).`, res.status)
    return (await res.json()) as T
  }

  /** Newest first. */
  listActivities(page: number, perPage = 30): Promise<StravaSummaryActivity[]> {
    return this.get('/athlete/activities', { page, per_page: perPage })
  }

  getActivity(id: number): Promise<StravaActivity> {
    return this.get(`/activities/${id}`)
  }

  /** Streams of an activity; keys the activity doesn't have are missing. */
  async getStreams(id: number): Promise<StravaStreams> {
    const r = await this.get<Record<string, { data: unknown[] }>>(`/activities/${id}/streams`, {
      keys: 'latlng,time,altitude',
      key_by_type: true,
    })
    return {
      latlng: r.latlng?.data as [number, number][] | undefined,
      time: r.time?.data as number[] | undefined,
      altitude: r.altitude?.data as number[] | undefined,
    }
  }

  getPhotos(id: number, size = 2048): Promise<StravaPhoto[]> {
    return this.get(`/activities/${id}/photos`, { size, photo_sources: true })
  }
}
