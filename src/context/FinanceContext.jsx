import { createContext, useContext, useMemo } from 'react'
import { useSessionState } from '../useSessionState.js'
import { normalizeInvestment } from '../investments.js'
import { normalizeLoan } from '../loans.js'

// Categories carry a type so entry amounts can be signed (spend => negative).
const DEFAULT_CATEGORIES = [
  { name: 'Salary', type: 'income' },
  { name: 'Groceries', type: 'spend' },
  { name: 'Rent', type: 'spend' },
  { name: 'Utilities', type: 'spend' },
  { name: 'Entertainment', type: 'spend' },
]

// sessionStorage keys — data survives refreshes but clears when the tab closes.
const CATEGORIES_KEY = 'finance.categories'
const ENTRIES_KEY = 'finance.entries'
const INVESTMENTS_KEY = 'finance.investments'
const LOANS_KEY = 'finance.loans'

const FinanceContext = createContext(null)

// Holds the shared finance data (budget categories + entries, investments, and
// loans) so every page reads the same source of truth: the investments list is
// written by Investments, read by InvestmentDetail for a single holding, and
// summed by Home for the portfolio line; loans follow the same pattern through
// Loans and LoanDetail. Every slice persists to sessionStorage so input survives
// a refresh. Page-local UI state (form fields, view, modals) stays in the
// individual pages.
export function FinanceProvider({ children }) {
  const [categories, setCategories] = useSessionState(CATEGORIES_KEY, DEFAULT_CATEGORIES)
  const [entries, setEntries] = useSessionState(ENTRIES_KEY, [])
  const [investments, setInvestments] = useSessionState(
    INVESTMENTS_KEY,
    [],
    normalizeInvestment,
  )
  const [loans, setLoans] = useSessionState(LOANS_KEY, [], normalizeLoan)

  const value = useMemo(
    () => ({
      categories,
      setCategories,
      entries,
      setEntries,
      investments,
      setInvestments,
      loans,
      setLoans,
    }),
    [
      categories,
      setCategories,
      entries,
      setEntries,
      investments,
      setInvestments,
      loans,
      setLoans,
    ],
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
