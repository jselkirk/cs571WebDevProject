import { createContext, useContext, useMemo, useState } from 'react'

// Categories carry a type so entry amounts can be signed (spend => negative).
const DEFAULT_CATEGORIES = [
  { name: 'Salary', type: 'income' },
  { name: 'Groceries', type: 'spend' },
  { name: 'Rent', type: 'spend' },
  { name: 'Utilities', type: 'spend' },
  { name: 'Entertainment', type: 'spend' },
]

const FinanceContext = createContext(null)

// Holds the shared finance data (categories + entries) so every page reads the
// same source of truth. Page-local UI state (form fields, view, modals) stays in
// the individual pages.
export function FinanceProvider({ children }) {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES)
  const [entries, setEntries] = useState([])

  const value = useMemo(
    () => ({ categories, setCategories, entries, setEntries }),
    [categories, entries],
  )

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>
}

export function useFinance() {
  const ctx = useContext(FinanceContext)
  if (!ctx) {
    throw new Error('useFinance must be used within a FinanceProvider')
  }
  return ctx
}
