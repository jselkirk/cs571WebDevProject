// Shared finance helpers used across pages.

// Format a signed number as currency: 50 -> "$50.00", -50 -> "-$50.00".
export const fmt = (n) => `${n < 0 ? '-' : ''}$${Math.abs(n).toFixed(2)}`

// Bootstrap text-color class based on the sign of a value.
export const signClass = (n) => (n < 0 ? 'text-danger' : 'text-success')

// Parse a "YYYY-MM-DD" string into a local Date (avoids UTC off-by-one).
export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}
