import { usePrefsStore } from '../stores/prefs-store'
import { enErrors, messages, type MessageKey } from './messages'

export type Vars = Record<string, string | number>
export type TFunction = (key: MessageKey, vars?: Vars) => string

/** Ambil teks sesuai bahasa yang dipilih. Variabel ditulis {nama} di teks. */
export function useT(): TFunction {
  const lang = usePrefsStore((s) => s.lang)
  return (key, vars) => {
    const raw = messages[lang][key] ?? messages.id[key]
    return vars ? raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`)) : raw
  }
}

/** Bahasa aktif saat ini ('id' | 'en'). */
export function useLang() {
  return usePrefsStore((s) => s.lang)
}

/** Helper ringkas bilingual (Indonesia / Inggris) untuk teks UI. */
export function useBilingual() {
  const lang = usePrefsStore((s) => s.lang)
  return (idText: string, enText: string) => (lang === 'en' ? enText : idText)
}

/** Locale Intl untuk tanggal dan angka sesuai bahasa. */
export function useLocale() {
  return usePrefsStore((s) => (s.lang === 'en' ? 'en-GB' : 'id-ID'))
}

/** Terjemahkan pesan galat/validasi berbahasa Indonesia bila ada padanannya. */
export function useTErr() {
  const lang = usePrefsStore((s) => s.lang)
  return (msg: string | undefined | null) => (msg && lang === 'en' ? (enErrors[msg] ?? msg) : (msg ?? undefined))
}
