import { useCallback, useState } from 'react'

/** Drafts survive refresh; only a successful server save means shared data is saved. */
export function readDraft<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null')
    return value && value.version === 1 ? (value.data as T) : fallback
  } catch {
    return fallback
  }
}
export function writeDraft<T>(key: string, data: T): boolean {
  try {
    localStorage.setItem(key, JSON.stringify({ version: 1, data }))
    return true
  } catch {
    return false
  }
}
export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* Server data still determines completion. */
  }
}
export function useDraft<T>(key: string, fallback: T): [T, (value: T) => void, boolean] {
  const [value, setValue] = useState<T>(() => readDraft(key, fallback))
  const [saved, setSaved] = useState(true)
  const update = useCallback(
    (next: T) => {
      setValue(next)
      setSaved(writeDraft(key, next))
    },
    [key],
  )
  return [value, update, saved]
}
export { saveError } from '../shared/save-errors.ts'
