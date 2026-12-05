import {
  authorizeUrl,
  canReadActivities,
  exchangeCode,
  StravaClient,
  StravaError,
  type AuthCallback,
  type StravaCredentials,
  type StravaTokens,
} from './api'

/** Credentials, OAuth state and tokens: per tab (gone when the tab closes), never in localStorage. */
const SESSION_KEY = 'redbook.strava'
/** The client id is not secret; remembered for convenience. */
const CLIENT_ID_KEY = 'redbook.strava.clientId'

interface Stored extends StravaCredentials {
  /** Set between leaving for Strava and coming back. */
  state?: string
  tokens?: StravaTokens
}

function readStored(): Stored | undefined {
  try {
    const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null')
    if (s && typeof s.clientId === 'string' && typeof s.clientSecret === 'string') return s
  } catch {
    // Unreadable or unavailable: act as not connected.
  }
  return undefined
}

function writeStored(s: Stored | undefined) {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s))
    else sessionStorage.removeItem(SESSION_KEY)
  } catch {
    // Private mode etc.: the connection just won't survive a reload.
  }
}

/**
 * The Strava connection of this tab. The user brings their own Strava API app. The login is
 * a redirect to Strava and back, so the secret has to survive a page load: it's kept in
 * sessionStorage (this tab only), like the tokens, so the session can refresh them.
 */
class StravaSession {
  client = $state.raw<StravaClient | undefined>(undefined)
  /** Why the last login attempt failed. */
  loginError = $state<string | undefined>(undefined)

  /** Pick up a connection from earlier in this tab. */
  restore() {
    const s = readStored()
    if (s?.tokens) this.client = this.makeClient(s, s.tokens)
  }

  get savedClientId(): string {
    try {
      return localStorage.getItem(CLIENT_ID_KEY) ?? ''
    } catch {
      return ''
    }
  }

  /** Leave for Strava's consent page; it sends the user back to this page with `?code=…`. */
  startLogin(creds: StravaCredentials) {
    const state = crypto.randomUUID()
    writeStored({ ...creds, state })
    try {
      localStorage.setItem(CLIENT_ID_KEY, creds.clientId)
    } catch {
      // Not remembering is fine.
    }
    location.assign(authorizeUrl(creds.clientId, redirectUri(), state))
  }

  /** Complete the login with the parameters Strava sent back. Never throws: sets `loginError`. */
  async finishLogin(cb: AuthCallback) {
    this.loginError = undefined
    const stored = readStored()
    try {
      if (!stored?.state || stored.state !== cb.state) {
        throw new StravaError('The login did not start in this tab. Connect again.')
      }
      if (cb.error || !cb.code) {
        throw new StravaError(
          cb.error === 'access_denied' ? 'Access was not granted on Strava.' : 'Strava login failed.',
        )
      }
      if (!canReadActivities(cb.scope)) {
        throw new StravaError('Red Book needs permission to read your activities. Connect again and keep it ticked.')
      }
      const tokens = await exchangeCode(stored, cb.code)
      writeStored({ clientId: stored.clientId, clientSecret: stored.clientSecret, tokens })
      this.client = this.makeClient(stored, tokens)
    } catch (e) {
      this.loginError = e instanceof Error ? e.message : String(e)
      if (stored) writeStored({ clientId: stored.clientId, clientSecret: stored.clientSecret })
    }
  }

  disconnect() {
    this.client = undefined
    this.loginError = undefined
    writeStored(undefined)
  }

  private makeClient(creds: StravaCredentials, tokens: StravaTokens) {
    return new StravaClient(creds, tokens, {
      onTokens: (t) => writeStored({ clientId: creds.clientId, clientSecret: creds.clientSecret, tokens: t }),
    })
  }
}

/** Where Strava sends the user back to: this page, without query or hash. */
export function redirectUri(): string {
  return location.origin + location.pathname
}

export const strava = new StravaSession()
