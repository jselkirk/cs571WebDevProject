// Shared finance helpers used across pages.

// Format a signed number as currency: 50 -> "$50.00", -50 -> "-$50.00".
export const fmt = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`

// Colour class based on the sign of a value. These resolve to the colour-blind
// safe teal/vermillion pair in a11y.css rather than Bootstrap's red/green,
// which is indistinguishable under the common colour deficiencies. Colour is
// only ever a redundant cue — see the <SignedMoney> component for the glyph
// and spoken text that carry the same meaning.
export const signClass = (n) => (n < 0 ? 'amount-negative' : 'amount-positive')

// Parse a "YYYY-MM-DD" string into a local Date (avoids UTC off-by-one).
export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// Format a Date back into the "YYYY-MM-DD" strings used throughout the app.
export function toISODate(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export const todayISO = () => toISODate(new Date())

// Advance a "YYYY-MM-DD" string by `count` periods of `unit`, returning a Date.
export function addPeriods(dateStr, unit, count) {
  const d = parseLocalDate(dateStr)
  if (unit === 'days') d.setDate(d.getDate() + count)
  else if (unit === 'weeks') d.setDate(d.getDate() + count * 7)
  else if (unit === 'months') d.setMonth(d.getMonth() + count)
  else d.setFullYear(d.getFullYear() + count)
  return d
}

// Whole days from one "YYYY-MM-DD" to another. Rounded so a DST shift inside
// the span can't leave a fractional day.
export const daysBetween = (fromStr, toStr) =>
  Math.round((parseLocalDate(toStr) - parseLocalDate(fromStr)) / 86_400_000)
