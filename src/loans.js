// Shared loan helpers: the data shape, its derived values, and payoff math.
//
//   { id, name, date, apr, history: [event, ...] }
//
// `history` is an append-only, date-sorted list of two kinds of event:
//
//   { date, kind: 'origination', amount, downPayment, note? }  the loan is taken
//   { date, kind: 'payment',     amount }                      money paid back
//
// Like investments, nothing is ever overwritten, so the payment record stays
// available for the payoff projection. The balance is derived from the events
// rather than stored, so it can't drift out of sync with the history:
//
//   origination sets the balance to amount - downPayment
//   between events, interest accrues at the loan's APR
//   a payment reduces the balance by its amount (never past zero)
//
// Interest accrues simple over the days between two consecutive events and
// compounds at each event: a gap of `d` days multiplies the balance by
// (1 + APR/100 * d/365). The payoff projection walks month by month through the
// same function, so the projected line continues the recorded one on identical
// math rather than a separate amortization formula.

import { addPeriods, daysBetween, parseLocalDate, toISODate } from './finance.js'

// A 50-year ceiling on the projection: enough for any real loan, and a backstop
// for a payment too small to ever amortize.
export const MAX_PAYOFF_MONTHS = 600

export const fmtApr = (apr) => `${apr.toFixed(2)}%`

// Balance after `days` of interest at `apr`. A same-day or backdated gap accrues
// nothing rather than discounting the balance.
export const accrue = (balance, apr, days) =>
  days <= 0 ? balance : balance * (1 + (apr / 100) * (days / 365))

// Money is only meaningful to the cent, so a balance under half a cent is paid
// off. Without this, floating-point dust left by an exact payoff payment reads as
// still owing and adds a $0.00 row to the end of the schedule.
const settle = (balance) => (balance < 0.005 ? 0 : balance)

// Oldest first. On a shared date the origination sorts before a payment, so a
// payment made the day the loan opened is applied to the new balance.
function byEvent(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.kind === b.kind) return 0
  return a.kind === 'origination' ? -1 : 1
}

const sortHistory = (history) => [...history].sort(byEvent)

// Guard against a record whose history is missing or untyped (hand-edited
// storage, or data saved by an earlier version) so old data still loads.
export function normalizeLoan(loan) {
  const fallbackDate = loan.date ?? toISODate(new Date())
  const origination = {
    date: fallbackDate,
    kind: 'origination',
    amount: loan.amount ?? 0,
    downPayment: loan.downPayment ?? 0,
    note: 'Loan opened',
  }

  const raw = Array.isArray(loan.history) ? loan.history : []
  const typed = raw.filter((h) => h.kind === 'origination' || h.kind === 'payment')
  const history = typed.some((h) => h.kind === 'origination')
    ? typed
    : [origination, ...typed]

  const sorted = sortHistory(history)
  return {
    id: loan.id,
    name: loan.name,
    apr: Number(loan.apr) || 0,
    // Anchor date is the origination.
    date: sorted.find((h) => h.kind === 'origination')?.date ?? fallbackDate,
    history: sorted,
  }
}

export const payments = (loan) => loan.history.filter((h) => h.kind === 'payment')

export const origination = (loan) =>
  loan.history.find((h) => h.kind === 'origination') ?? {
    date: loan.date,
    amount: 0,
    downPayment: 0,
  }

export const originalAmount = (loan) => origination(loan).amount
export const downPayment = (loan) => origination(loan).downPayment

// Amount financed after the down payment — the balance the loan starts at.
export const amountFinanced = (loan) => originalAmount(loan) - downPayment(loan)

// Every event with the running balance carried through it, plus the interest
// that accrued since the previous event and how much of a payment went to
// principal. A payment smaller than the interest since the last one has a
// negative principal, which is the honest reading: the balance went up.
export function balanceSeries(loan) {
  let balance = 0
  let prevDate = null
  return loan.history.map((h) => {
    const before = prevDate === null ? balance : accrue(balance, loan.apr, daysBetween(prevDate, h.date))
    const interest = before - balance
    if (h.kind === 'origination') {
      balance = before + h.amount - h.downPayment
    } else {
      balance = settle(Math.max(0, before - h.amount))
    }
    prevDate = h.date
    return {
      ...h,
      balance,
      interest,
      // What the payment actually retired, after covering the new interest.
      principal: h.kind === 'payment' ? Math.min(h.amount, before) - interest : 0,
    }
  })
}

export function latestLoanEvent(loan) {
  const series = balanceSeries(loan)
  return series[series.length - 1]
}

export const currentBalance = (loan) => latestLoanEvent(loan)?.balance ?? 0
export const isPaidOff = (loan) => currentBalance(loan) <= 0

// Money handed over so far: the down payment plus every payment since.
export const totalPaid = (loan) =>
  downPayment(loan) + payments(loan).reduce((sum, p) => sum + p.amount, 0)

export const interestPaid = (loan) =>
  balanceSeries(loan).reduce((sum, h) => (h.kind === 'payment' ? sum + h.interest : sum), 0)

// How far through the original balance the payments have gotten, 0–100.
export function paidOffPct(loan) {
  const financed = amountFinanced(loan)
  if (financed <= 0) return 100
  return Math.min(100, Math.max(0, ((financed - currentBalance(loan)) / financed) * 100))
}

// ---- Mutations: both append, neither overwrites ----

export function addLoanPayment(loan, { date, amount }) {
  return { ...loan, history: sortHistory([...loan.history, { date, kind: 'payment', amount }]) }
}

const daysInMonth = (year, monthIndex) => new Date(year, monthIndex + 1, 0).getDate()

// A backstop on generated payments in the spirit of MAX_PAYOFF_MONTHS: 50 years
// of monthly payments is past any real loan, and it stops a nonsense start date
// from generating forever.
export const MAX_RECURRING_PAYMENTS = 600

// Every occurrence of `dayOfMonth` from `start` through `through`, inclusive, as
// "YYYY-MM-DD" strings.
//
// A month too short for the requested day falls back to its last day, so a
// payment on the 31st lands once in February rather than being skipped. The
// dates are built from an explicit year/month/day rather than by stepping with
// addPeriods, because setMonth overflows — Jan 31 plus a month is March 3, which
// would drift the whole schedule.
export function recurringPaymentDates(start, dayOfMonth, through) {
  if (!Number.isInteger(dayOfMonth) || dayOfMonth < 1 || dayOfMonth > 31) return []

  const from = parseLocalDate(start)
  const to = parseLocalDate(through)
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to < from) return []

  const dates = []
  let year = from.getFullYear()
  let month = from.getMonth()

  // Bounded by the step count rather than by how many dates were kept, so an
  // occurrence that never advances can't spin.
  for (let step = 0; step < MAX_RECURRING_PAYMENTS; step++) {
    const occurrence = new Date(year, month, Math.min(dayOfMonth, daysInMonth(year, month)))
    if (occurrence > to) break
    // The first payment is the first occurrence on or after the start date, so
    // starting part-way through a month doesn't back-date one.
    if (occurrence >= from) dates.push(toISODate(occurrence))
    month += 1
    if (month > 11) {
      month = 0
      year += 1
    }
  }
  return dates
}

// Apply `amount` on every occurrence of `dayOfMonth` between `start` and
// `through`, appended as ordinary payment events — so each one accrues interest
// from the one before it on the same math as a hand-entered payment, and the
// whole schedule shows up in the history and the payoff projection.
//
// Payments stop as soon as the loan is clear: the one that would overshoot is
// trimmed to the balance owed that day, and none are generated after it. Paying
// on past a zero balance would otherwise inflate "Paid to Date", which sums
// payment amounts rather than reading the balance.
//
// Returns { loan, applied } — `applied` is what actually went on, which is what
// the caller needs to describe the result.
export function addRecurringPayments(loan, { start, dayOfMonth, amount, through }) {
  const applied = []
  let next = loan

  for (const date of recurringPaymentDates(start, dayOfMonth, through)) {
    const owed = settle(loanBalanceAsOf(next, parseLocalDate(date)))
    if (owed <= 0) break
    const payment = Math.min(amount, owed)
    next = addLoanPayment(next, { date, amount: payment })
    applied.push({ date, amount: payment })
    // A trimmed payment means this one cleared the loan.
    if (payment < amount) break
  }

  return { loan: next, applied }
}

// ---- Aggregates ----

// Balance owed as of `asOf` (a Date): the balance at the most recent event at or
// before that moment, carried forward with interest. Zero before origination.
export function loanBalanceAsOf(loan, asOf) {
  const known = balanceSeries(loan).filter((h) => parseLocalDate(h.date) <= asOf)
  if (known.length === 0) return 0
  const last = known[known.length - 1]
  return accrue(last.balance, loan.apr, daysBetween(last.date, toISODate(asOf)))
}

export const totalDebtAsOf = (loans, asOf) =>
  loans.reduce((sum, loan) => sum + loanBalanceAsOf(loan, asOf), 0)

// ---- Payoff projection ----

// Interest the balance will pick up over the month after the last event — the
// floor a monthly payment has to clear for the loan to ever reach zero.
export function monthlyInterest(loan) {
  const last = latestLoanEvent(loan)
  const next = toISODate(addPeriods(last.date, 'months', 1))
  return accrue(last.balance, loan.apr, daysBetween(last.date, next)) - last.balance
}

// The level payment that clears the balance in exactly `months` payments.
//
// Rather than the textbook amortization formula — which assumes a flat APR/12
// each period — this uses the same per-month growth factors payoffSeries walks,
// so the payment it returns really does land the projection on zero at `months`
// instead of leaving a stub payment behind for a long month.
//
//   owed with no payments = B * f1 * f2 * ... * fn
//   value of $1 paid each month = sum over m of (f(m+1) * ... * fn)
//
// and the payment is the first divided by the second.
export function paymentForTerm(loan, months) {
  const balance = currentBalance(loan)
  if (balance <= 0 || months <= 0) return 0
  const last = latestLoanEvent(loan)

  const factors = []
  let date = last.date
  for (let m = 1; m <= months; m++) {
    const next = toISODate(addPeriods(date, 'months', 1))
    factors.push(accrue(1, loan.apr, daysBetween(date, next)))
    date = next
  }

  const owed = factors.reduce((acc, f) => acc * f, balance)
  // Walk backwards: a payment in month m compounds through the months after it.
  let annuity = 0
  let compound = 1
  for (let m = months; m >= 1; m--) {
    annuity += compound
    compound *= factors[m - 1]
  }
  return owed / annuity
}

// Walk the balance forward a month at a time from the last recorded event,
// accruing interest and applying `monthlyPayment`, until the loan hits zero.
// The last row's payment is trimmed to whatever was left owing.
//
// Returns { rows, paidOff, months, payoffDate, totalPaid, totalInterest }.
// `paidOff` is false when the payment can't keep up with the interest — the rows
// still show the balance climbing, capped at MAX_PAYOFF_MONTHS.
export function payoffSeries(loan, monthlyPayment) {
  const last = latestLoanEvent(loan)
  let balance = last.balance
  let date = last.date
  const rows = [
    { month: 0, date, balance, payment: 0, interest: 0, principal: 0 },
  ]
  let paid = 0
  let interestTotal = 0

  for (let m = 1; m <= MAX_PAYOFF_MONTHS && balance > 0; m++) {
    const next = toISODate(addPeriods(date, 'months', 1))
    const grown = accrue(balance, loan.apr, daysBetween(date, next))
    const interest = grown - balance
    // Never collect more than is owed, so the final payment is the payoff amount.
    const payment = Math.min(monthlyPayment, grown)
    balance = settle(Math.max(0, grown - payment))
    paid += payment
    interestTotal += interest
    rows.push({ month: m, date: next, balance, payment, interest, principal: payment - interest })
    date = next
  }

  const paidOff = balance <= 0
  return {
    rows,
    paidOff,
    months: rows.length - 1,
    payoffDate: paidOff ? date : null,
    totalPaid: paid,
    totalInterest: interestTotal,
  }
}

// Loans are debts, so the sign convention is the opposite of the budget's: an
// outstanding balance reads as a warning, a cleared one as good news. A balance
// carries no sign of its own, which makes it the one figure where colour would
// otherwise be the only cue — <BalanceOwed> pairs this class with a glyph and
// the words "still owed" / "paid off".
export const balanceClass = (balance) => (balance > 0 ? 'amount-negative' : 'amount-positive')
