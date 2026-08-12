import { parseLocalDate } from '../finance.js'

// Dates are stored and shown as "YYYY-MM-DD". Screen readers read that as a run
// of digits — "two zero two six dash zero eight dash one one" — which is hard
// to follow down a long column. The compact form stays on screen; the spoken
// form is the one assistive tech picks up.
export const spokenDate = (dateStr) =>
  parseLocalDate(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

function DateText({ value }) {
  return (
    <>
      <span aria-hidden="true">{value}</span>
      <span className="visually-hidden">{spokenDate(value)}</span>
    </>
  )
}

export default DateText
