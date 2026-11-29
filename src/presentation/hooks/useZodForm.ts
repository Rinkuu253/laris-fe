import { useState } from 'react'
import type { z } from 'zod'

type Errors<T> = Partial<Record<keyof T, string>>

/**
 * Form kecil dengan validasi Zod: nilai di state, error per field,
 * submit hanya jalan bila skema lolos. Validasi = Zod, state = React/Zustand.
 */
export function useZodForm<S extends z.ZodObject>(schema: S, initial: z.input<S>) {
  type In = z.input<S>
  const [values, setValues] = useState<In>(initial)
  const [errors, setErrors] = useState<Errors<In>>({})

  const set = <K extends keyof In>(key: K, value: In[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const validate = (): z.output<S> | null => {
    const r = schema.safeParse(values)
    if (r.success) {
      setErrors({})
      return r.data
    }
    const next: Errors<In> = {}
    for (const issue of r.error.issues) {
      const k = issue.path[0] as keyof In
      if (k && !next[k]) next[k] = issue.message
    }
    setErrors(next)
    return null
  }

  const handleSubmit = (fn: (data: z.output<S>) => void | Promise<void>) => (e?: { preventDefault(): void }) => {
    e?.preventDefault()
    const data = validate()
    if (data) return fn(data)
  }

  return { values, errors, set, setValues, validate, handleSubmit, reset: () => setValues(initial) }
}
