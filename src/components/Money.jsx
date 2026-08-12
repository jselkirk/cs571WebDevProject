// Currency renderers that keep the meaning of a figure off the colour channel.
//
// `fmt` prints a leading "-" for negatives, but screen readers treat a bare
// hyphen inconsistently — some announce "dash", some swallow it entirely — so
// each component pairs the visible text (hidden from assistive tech) with an
// explicit spoken form. Sighted users who can't separate the two hues get the
// ▲/▼ glyph instead. Between the glyph, the sign, the spoken text, and the
// colour, the sign of every amount is carried four ways.

import { fmt } from '../finance.js'
import { balanceClass } from '../loans.js'

// "negative $50.00" rather than "-$50.00" — read aloud unambiguously.
const spoken = (value) => `${value < 0 ? 'negative ' : ''}$${Math.abs(value).toFixed(2)}`

// A plain currency figure: no colour, no glyph, but still spoken correctly.
export function Money({ value }) {
  return (
    <>
      <span aria-hidden="true">{fmt(value)}</span>
      <span className="visually-hidden">{spoken(value)}</span>
    </>
  )
}

// A figure where the sign is the point — gains, losses, budget entries.
// `context` names what the amount is, so the row still makes sense when a
// screen reader reads the cell on its own.
export function SignedMoney({ value, context = '' }) {
  const tone = value < 0 ? 'negative' : value > 0 ? 'positive' : 'neutral'
  const glyph = value < 0 ? '▼' : value > 0 ? '▲' : '–'
  const word = value < 0 ? 'down' : value > 0 ? 'up' : 'no change,'
  const suffix = context ? ` ${context}` : ''

  return (
    <span className={`amount-${tone}`}>
      <span aria-hidden="true" className="amount-indicator">
        {glyph}
      </span>
      <span aria-hidden="true">{fmt(value)}</span>
      <span className="visually-hidden">
        {word} {spoken(value)}
        {suffix}
      </span>
    </span>
  )
}

// A loan balance. Here the number itself carries no sign — a balance of $500 is
// money owed — so "owed" / "paid off" has to be said out loud rather than
// implied by red text.
export function BalanceOwed({ value }) {
  const owed = value > 0
  return (
    <span className={balanceClass(value)}>
      <span aria-hidden="true" className="amount-indicator">
        {owed ? '▼' : '✓'}
      </span>
      <span aria-hidden="true">{fmt(value)}</span>
      <span className="visually-hidden">
        {owed ? `${spoken(value)} still owed` : `${spoken(value)}, paid off`}
      </span>
    </span>
  )
}

// A percentage where the direction matters (gain %, projected change).
export function SignedPercent({ value, context = '' }) {
  const tone = value < 0 ? 'negative' : value > 0 ? 'positive' : 'neutral'
  const word = value < 0 ? 'down' : value > 0 ? 'up' : 'unchanged,'
  const suffix = context ? ` ${context}` : ''

  return (
    <span className={`amount-${tone}`}>
      <span aria-hidden="true">
        {value >= 0 ? '+' : ''}
        {value.toFixed(2)}%
      </span>
      <span className="visually-hidden">
        {word} {Math.abs(value).toFixed(2)} percent
        {suffix}
      </span>
    </span>
  )
}
