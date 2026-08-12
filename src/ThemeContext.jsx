import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

// Light/dark mode, driven through Bootstrap 5.3's `data-bs-theme` attribute on
// <html> — which is also what makes native controls (the date pickers, the
// number spinners) render dark, via the `color-scheme` property Bootstrap sets
// alongside it.
//
// Unlike the finance data, this lives in localStorage rather than
// sessionStorage: a display preference that resets every time the tab closes
// would be a nuisance rather than a feature.

const STORAGE_KEY = 'finance.theme'
const ThemeContext = createContext(null)

const prefersDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches

// localStorage throws in some privacy modes, so every access is guarded.
function storedTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => storedTheme() ?? (prefersDark() ? 'dark' : 'light'))
  // Whether the user has picked a side, as opposed to just inheriting the OS.
  const [explicit, setExplicit] = useState(() => storedTheme() !== null)

  useEffect(() => {
    document.documentElement.setAttribute('data-bs-theme', theme)
  }, [theme])

  // Until the switch is touched, keep following the operating system — someone
  // whose machine flips to dark at sunset should see the app follow.
  useEffect(() => {
    if (explicit) return undefined
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (event) => setThemeState(event.matches ? 'dark' : 'light')
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [explicit])

  const setTheme = useCallback((next) => {
    setThemeState(next)
    setExplicit(true)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Preference just won't survive a reload; not worth failing over.
    }
  }, [])

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    }),
    [theme, setTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return ctx
}
