import { usePrefsStore } from '../stores/prefs-store'
import { messages, type MessageKey } from './messages'

/** Ambil teks sesuai bahasa yang dipilih. */
export function useT() {
  const lang = usePrefsStore((s) => s.lang)
  return (key: MessageKey) => messages[lang][key] ?? messages.id[key]
}
