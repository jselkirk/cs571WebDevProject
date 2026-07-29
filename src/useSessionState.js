import { useEffect, useState } from 'react'

// Read an array back out of sessionStorage, falling back to `fallback` if the
// key is missing, unparseable, or not an array (e.g. hand-edited storage).
// `normalize`, when given, maps each loaded item so records saved by an older
// version of the app can be upgraded to the current shape.
function loadArray(key, fallback, normalize) {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return fallback
    return normalize ? parsed.map(normalize) : parsed
  } catch {
    // Storage unavailable (private mode / blocked) or bad JSON — use defaults.
    return fallback
  }
}

// Array state that mirrors itself into sessionStorage on every change, so the
// data survives a refresh but clears when the tab closes.
export function useSessionState(key, fallback, normalize) {
  const [value, setValue] = useState(() => loadArray(key, fallback, normalize))

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value))
    } catch {
      // Ignore quota/availability errors — the app still works in-memory.
    }
  }, [key, value])

  return [value, setValue]
}
