import { S3Store, type S3Config } from './s3'

const SETTINGS_KEY = 'redbook.cloud'

type Settings = Pick<S3Config, 'endpoint' | 'region' | 'bucket'>

function loadSettings(): Settings {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}')
    return {
      endpoint: typeof s.endpoint === 'string' ? s.endpoint : '',
      region: typeof s.region === 'string' ? s.region : 'auto',
      bucket: typeof s.bucket === 'string' ? s.bucket : '',
    }
  } catch {
    return { endpoint: '', region: 'auto', bucket: '' }
  }
}

/**
 * The storage connection for this page session. The access key and secret live only in
 * memory (never in IndexedDB/localStorage): a password manager fills them in the form.
 * Endpoint, region and bucket are not secret and are remembered for convenience.
 */
class CloudSession {
  store = $state.raw<S3Store | undefined>(undefined)

  /** Verifies the credentials with a list call; keeps the connection only if it works. */
  async connect(config: S3Config): Promise<void> {
    const store = new S3Store(config)
    await store.list()
    this.store = store
    const { endpoint, region, bucket } = config
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ endpoint, region, bucket }))
    } catch {
      // Private mode etc.: not remembering is fine.
    }
  }

  disconnect() {
    this.store = undefined
  }

  get saved(): Settings {
    return loadSettings()
  }
}

export const cloud = new CloudSession()
