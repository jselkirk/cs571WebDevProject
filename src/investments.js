// Shared investment helpers: the data shape, its derived values, and projection math.
//
//   { id, name, date, history: [event, ...] }
//
// `history` is an append-only, date-sorted list of two kinds of event:
//
//   { date, kind: 'buy',       payment, shares, note? }  money put in
//   { date, kind: 'valuation', value }                   observed total worth
//
// Nothing is ever overwritten, so past values stay available for projections and
// the Home graph. Totals are derived from the events rather than stored, so cost
// basis and share count can't drift out of sync with the history:
//
//   cost basis = sum of every buy's payment
//   shares     = sum of every buy's shares
//   value      = running total; a buy adds its payment, a valuation replaces it
//
// A buy raising the running value is what keeps contributions from reading as
// gains: put in $500 and the position is worth $500 more, basis is $500 higher,
// and gain/loss is unchanged.

import { addPeriods, fmt, parseLocalDate, toISODate, todayISO } from './finance.js'

// Re-exported so the investment pages can keep importing their date helpers from
// here; the implementations live in finance.js, shared with loans.
export { toISODate, todayISO, addPeriods }

export const PERIOD_UNITS = [
  { value: 'days', label: 'Days', each: 'day' },
  { value: 'weeks', label: 'Weeks', each: 'week' },
  { value: 'months', label: 'Months', each: 'month' },
  { value: 'years', label: 'Years', each: 'year' },
]

// Per-share amounts format like any other currency value (2 decimals). Kept as
// its own name so per-share precision can be changed in one place.
export const fmtPerShare = fmt

// Share counts read as 2 decimals.
export const fmtShares = (n) => n.toFixed(2)

// Guarded so a share-less investment renders as $0.0000 rather than NaN/∞.
export const perShare = (value, shares) => (shares > 0 ? value / shares : 0)

// Oldest first. On a shared date a buy sorts before a valuation, so a valuation
// recorded the same day is read as already reflecting that day's contribution.
function byEvent(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.kind === b.kind) return 0
  return a.kind === 'buy' ? -1 : 1
}

const sortHistory = (history) => [...history].sort(byEvent)

// Records saved by an earlier version have no typed events — either no history
// at all, or untyped `{ date, value }` snapshots whose first element was the
// purchase. Rebuild those into buy/valuation events so old data still loads.
export function normalizeInvestment(inv) {
  const fallbackDate = inv.date ?? todayISO()
  const initialBuy = {
    date: fallbackDate,
    kind: 'buy',
    payment: inv.payment ?? 0,
    shares: inv.shares ?? 0,
    note: 'Initial purchase',
  }

  const raw = Array.isArray(inv.history) ? inv.history : []
  const history =
    raw.length === 0
      ? [initialBuy]
      : raw.map((h, i) => {
          if (h.kind) return h
          // Legacy: index 0 was the purchase, the rest were observed values.
          return i === 0
            ? { ...initialBuy, date: h.date ?? fallbackDate }
            : { date: h.date, kind: 'valuation', value: h.value }
        })

  const sorted = sortHistory(history)
  return {
    id: inv.id,
    name: inv.name,
    // Anchor date is the first money in.
    date: sorted.find((h) => h.kind === 'buy')?.date ?? fallbackDate,
    history: sorted,
  }
}

export const buys = (inv) => inv.history.filter((h) => h.kind === 'buy')

export const costBasis = (inv) => buys(inv).reduce((sum, b) => sum + b.payment, 0)
export const totalShares = (inv) => buys(inv).reduce((sum, b) => sum + b.shares, 0)

// Totals as of a date, for rendering a historical row in its own context.
export const basisAsOf = (inv, dateStr) =>
  buys(inv).reduce((sum, b) => (b.date <= dateStr ? sum + b.payment : sum), 0)
export const sharesAsOf = (inv, dateStr) =>
  buys(inv).reduce((sum, b) => (b.date <= dateStr ? sum + b.shares : sum), 0)

// Every event with the running total value carried through it.
export function valueSeries(inv) {
  let running = 0
  return inv.history.map((h) => {
    running = h.kind === 'buy' ? running + h.payment : h.value
    return { ...h, value: running }
  })
}

export function latestEvent(inv) {
  const series = valueSeries(inv)
  return series[series.length - 1]
}

export const currentValue = (inv) => latestEvent(inv)?.value ?? 0
export const gain = (inv) => currentValue(inv) - costBasis(inv)
export const gainPct = (inv) => {
  const basis = costBasis(inv)
  return basis === 0 ? 0 : (gain(inv) / basis) * 100
}

// ---- Mutations: both append, neither overwrites ----

export function addValuation(inv, { date, value }) {
  return { ...inv, history: sortHistory([...inv.history, { date, kind: 'valuation', value }]) }
}

export function addBuy(inv, { date, payment, shares }) {
  const history = sortHistory([...inv.history, { date, kind: 'buy', payment, shares }])
  return {
    ...inv,
    // A backdated contribution can become the new earliest event.
    date: history.find((h) => h.kind === 'buy')?.date ?? inv.date,
    history,
  }
}

// ---- Aggregates ----

// Value of one investment as of `asOf` (a Date): the running total at its most
// recent event at or before that moment. Zero before the first purchase.
export function investmentValueAsOf(inv, asOf) {
  const known = valueSeries(inv).filter((s) => parseLocalDate(s.date) <= asOf)
  return known.length === 0 ? 0 : known[known.length - 1].value
}

export const portfolioValueAsOf = (investments, asOf) =>
  investments.reduce((sum, inv) => sum + investmentValueAsOf(inv, asOf), 0)

// Compound `rate`% per period forward from the latest known value. Period 0 is
// that known value, so the projection line starts where the actual data ends.
export function projectSeries(inv, rate, unit, periods) {
  const base = currentValue(inv)
  const from = latestEvent(inv).date
  const factor = 1 + rate / 100
  const out = []
  for (let k = 0; k <= periods; k++) {
    out.push({
      period: k,
      date: toISODate(addPeriods(from, unit, k)),
      value: base * factor ** k,
    })
  }
  return out
}
