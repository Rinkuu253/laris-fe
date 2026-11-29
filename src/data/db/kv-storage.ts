import type { StateStorage } from 'zustand/middleware'
import { db } from './database'

/**
 * Storage Zustand di atas IndexedDB: keranjang selamat dari refresh,
 * tab tertutup, atau baterai habis.
 */
export const indexedDbStorage: StateStorage = {
  getItem: async (name) => {
    const row = await db.kv.get(name)
    return (row?.value as string | undefined) ?? null
  },
  setItem: async (name, value) => {
    await db.kv.put({ key: name, value })
  },
  removeItem: async (name) => {
    await db.kv.delete(name)
  },
}
