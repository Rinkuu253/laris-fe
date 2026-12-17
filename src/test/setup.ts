import 'fake-indexeddb/auto'

// localStorage sederhana untuk store yang persist (lingkungan uji = node).
if (typeof globalThis.localStorage === 'undefined') {
  const m = new Map<string, string>()
  globalThis.localStorage = {
    get length() {
      return m.size
    },
    clear: () => m.clear(),
    getItem: (k: string) => m.get(k) ?? null,
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
  } as Storage
}
