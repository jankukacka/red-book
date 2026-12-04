import { clear, createStore, delMany, get, keys, setMany } from 'idb-keyval'

/** Minimal key-value storage. IndexedDB in the app, in-memory in tests. Values may be Blobs. */
export interface KV {
  get<T>(key: string): Promise<T | undefined>
  setMany(entries: [string, unknown][]): Promise<void>
  delMany(keys: string[]): Promise<void>
  keys(): Promise<string[]>
  clear(): Promise<void>
}

export function idbKV(dbName = 'red-book', storeName = 'kv'): KV {
  const store = createStore(dbName, storeName)
  return {
    get: (key) => get(key, store),
    setMany: (entries) => setMany(entries, store),
    delMany: (ks) => delMany(ks, store),
    keys: async () => (await keys(store)).filter((k): k is string => typeof k === 'string'),
    clear: () => clear(store),
  }
}

export function memoryKV(): KV & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>()
  return {
    data,
    get: async <T>(key: string) => data.get(key) as T | undefined,
    setMany: async (entries) => entries.forEach(([k, v]) => data.set(k, v)),
    delMany: async (ks) => ks.forEach((k) => data.delete(k)),
    keys: async () => [...data.keys()],
    clear: async () => data.clear(),
  }
}
