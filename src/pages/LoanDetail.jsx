import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, Row, Col, Form, InputGroup, Button, Table, Badge, Alert } from 'react-bootstrap'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt } from '../finance.js'
import {
  MAX_PAYOFF_MONTHS,
  amountFinanced,
  balanceSeries,
  currentBalance,
  downPayment,
  fmtApr,
  interestPaid,
  latestLoanEvent,
  monthlyInterest,
  originalAmount,
  paidOffPct,
  paymentForTerm,
  payoffSeries,
  payments,
  totalPaid,
} from '../loans.js'
import { usePageTitle } from '../usePageTitle.js'
import { chartTheme } from '../palette.js'
import { useTheme } from '../ThemeContext.jsx'
import ChartFigure from '../components/ChartFigure.jsx'
import { Money, BalanceOwed } from '../components/Money.jsx'
import DateText, { spokenDate } from '../components/DateText.jsx'

// The term used to seed the monthly payment field on a loan with no payment
// history yet: a five-year payoff is a reasonable starting point to adjust from.
const DEFAULT_TERM_MONTHS = 60

// A payment schedule this long is already at the projection ceiling; showing the
// years alongside the month count keeps a 400-row table readable.
const monthsLabel = (months) => {
  const years = Math.floor(months / 12)
  const rest = months % 12
  if (years === 0) return `${months} ${months === 1 ? 'month' : 'months'}`
  if (rest === 0) return `${years} ${years === 1 ? 'year' : 'years'}`
  return `${years}y ${rest}m`
}

// The same span, spelled out — "3y 4m" is read as "three why four em".
const spokenMonths = (months) => {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const parts = []
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`)
  if (rest > 0 || years === 0) parts.push(`${rest} ${rest === 1 ? 'month' : 'months'}`)
  return parts.join(' and ')
}

// Seed the control with the most recent payment if there is one — that is what
// the user is most likely projecting forward — otherwise a five-year payoff.
function defaultPayment(loan) {
  const made = payments(loan)
  const seed =
    made.length > 0
      ? made[made.length - 1].amount
      : paymentForTerm(loan, DEFAULT_TERM_MONTHS)
  return seed > 0 ? seed.toFixed(2) : ''
}

function LoanDetail() {
  const { id } = useParams()
  const { loans } = useFinance()
  const loan = loans.find((l) => l.id === id)
  const chart = chartTheme(useTheme().theme)

  usePageTitle(loan ? loan.name : 'Loan not found')

  // Projection control: what the user intends to pay each month from here.
  const [monthly, setMonthly] = useState(() => (loan ? defaultPayment(loan) : ''))

  const monthlyNum = Number(monthly)
  const validMonthly = monthly !== '' && Number.isFinite(monthlyNum) && monthlyNum > 0

  // Below this the payment never covers the month's interest, so the balance
  // climbs instead of falling — worth naming rather than just drawing.
  const interestFloor = loan && currentBalance(loan) > 0 ? monthlyInterest(loan) : 0
  const coversInterest = validMonthly && monthlyNum > interestFloor

  const projection = useMemo(() => {
    if (!loan || !validMonthly || currentBalance(loan) <= 0) return null
    return payoffSeries(loan, monthlyNum)
  }, [loan, validMonthly, monthlyNum])

  // Recorded balances and the projection share one date axis. The final recorded
  // point also carries a `projected` value so the two lines join up.
  const chartData = useMemo(() => {
    if (!loan) return []
    const actual = balanceSeries(loan).map((h) => ({ date: h.date, actual: h.balance }))
    if (projection) {
      actual[actual.length - 1].projected = projection.rows[0].balance
      return [
        ...actual,
        ...projection.rows.slice(1).map((r) => ({ date: r.date, projected: r.balance })),
      ]
    }
    return actual
  }, [loan, projection])

  if (!loan) {
    return (
      <section>
        <h1>Loan not found</h1>
        <p className="text-secondary">
          This loan no longer exists — it may have been deleted, or the session data
          was cleared when the tab closed.
        </p>
        <Button as={Link} to="/loans" variant="outline-success">
          Back to Loans
        </Button>
      </section>
    )
  }

  const balance = currentBalance(loan)
  const events = balanceSeries(loan)
  const madePayments = payments(loan).length
  const paidOff = balance <= 0

  const chartSummary =
    `Line chart of ${loan.name}. A solid line shows the recorded balance across ` +
    `${events.length} ${events.length === 1 ? 'event' : 'events'} from ` +
    `${spokenDate(events[0].date)} to ${spokenDate(events[events.length - 1].date)}, ` +
    `ending at ${fmt(balance)}.` +
    (projection?.paidOff
      ? ` A dashed line projects the balance falling to zero over ` +
        `${spokenMonths(projection.months)}, by ${spokenDate(projection.payoffDate)}.`
      : projection
        ? ' A dashed line projects the balance forward without reaching zero.'
        : ' No projection is shown.')

  return (
    <section aria-labelledby="page-title">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h1 className="mb-0" id="page-title">
            {loan.name}
            {paidOff && (
              <>
                {' '}
                <Badge bg="success" className="align-middle fs-6">
                  Paid off
                </Badge>
              </>
            )}
          </h1>
          <p className="text-secondary mb-0">
            {fmtApr(loan.apr)} APR · opened <DateText value={loan.date} />
            {madePayments > 0 &&
              ` · ${madePayments} ${madePayments === 1 ? 'payment' : 'payments'} recorded`}
          </p>
        </div>
        <Button as={Link} to="/loans" variant="outline-secondary">
          <span aria-hidden="true">← </span>Back to Loans
        </Button>
      </div>

      {/* Where the loan stands today */}
      <h2 className="visually-hidden">Summary</h2>
      <Row className="g-3 mb-4">
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Balance Owed</h3>
              <p className="fs-5 fw-bold mb-0">
                <BalanceOwed value={balance} />
              </p>
              <p className="text-secondary small mb-0">
                as of <DateText value={latestLoanEvent(loan).date} />
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Borrowed</h3>
              <p className="fs-5 fw-bold mb-0">
                <Money value={amountFinanced(loan)} />
              </p>
              <p className="text-secondary small mb-0">
                <Money value={originalAmount(loan)} /> less{' '}
                <Money value={downPayment(loan)} /> down
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Paid to Date</h3>
              <p className="fs-5 fw-bold mb-0">
                <Money value={totalPaid(loan)} />
              </p>
              <p className="text-secondary small mb-0">
                <Money value={interestPaid(loan)} /> to interest
                <span aria-hidden="true"> · </span>
                <span className="visually-hidden">, </span>
                {paidOffPct(loan).toFixed(1)}
                <span aria-hidden="true">% retired</span>
                <span className="visually-hidden"> percent retired</span>
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Projected Payoff</h3>
              <p className="fs-5 fw-bold mb-0">
                {projection?.paidOff ? (
                  <>
                    <span aria-hidden="true">{monthsLabel(projection.months)}</span>
                    <span className="visually-hidden">{spokenMonths(projection.months)}</span>
                  </>
                ) : paidOff ? (
                  'Done'
                ) : (
                  '—'
                )}
              </p>
              {projection?.paidOff && (
                <p className="text-secondary small mb-0">
                  by <DateText value={projection.payoffDate} />
                  <span aria-hidden="true"> · </span>
                  <span className="visually-hidden">, </span>
                  <Money value={projection.totalInterest} /> interest
                </p>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Projection control */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3">
            Project Payoff Timeline
          </Card.Title>
          {/* Aligned on the top, not the bottom: the hint under the payment
              field makes that column taller, and bottom alignment would lift
              its input above the controls beside it. */}
          <Row className="g-3 align-items-start">
            <Col xs={12} md="auto">
              <Form.Label htmlFor="loan-monthly">Monthly payment</Form.Label>
              <InputGroup>
                <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                <Form.Control
                  id="loan-monthly"
                  type="number"
                  min="0"
                  step="10"
                  value={monthly}
                  onChange={(e) => setMonthly(e.target.value)}
                  isInvalid={monthly !== '' && !validMonthly}
                  aria-invalid={monthly !== '' && !validMonthly}
                  disabled={paidOff}
                  aria-describedby="loan-monthly-help"
                />
              </InputGroup>
              {/* field-hint caps the width so the column doesn't reflow as
                  this text switches between its three variants */}
              <Form.Text id="loan-monthly-help" className="field-hint">
                {paidOff
                  ? 'This loan is paid off, so there is nothing left to project.'
                  : monthly !== '' && !validMonthly
                    ? 'Enter an amount greater than zero.'
                    : `At least ${fmt(interestFloor)} covers this month's interest.`}
              </Form.Text>
            </Col>

            <Col xs={12} md="auto">
              <Form.Label htmlFor="loan-suggested">5-year payoff</Form.Label>
              {/* One-click way back to a payment that clears the balance in 60 months. */}
              <div className="d-flex gap-2">
                <Form.Control
                  id="loan-suggested"
                  type="text"
                  readOnly
                  className="bg-body-secondary fw-semibold"
                  style={{ maxWidth: '9rem' }}
                  aria-describedby="loan-suggested-help"
                  value={paidOff ? '—' : fmt(paymentForTerm(loan, DEFAULT_TERM_MONTHS))}
                />
                <Button
                  variant="outline-secondary"
                  disabled={paidOff}
                  onClick={() =>
                    setMonthly(paymentForTerm(loan, DEFAULT_TERM_MONTHS).toFixed(2))
                  }
                  aria-label="Use the 5-year payoff amount as the monthly payment"
                >
                  Use
                </Button>
              </div>
              <span id="loan-suggested-help" className="visually-hidden">
                The monthly payment that would clear this balance in 60 months. Calculated,
                not editable.
              </span>
            </Col>

            <Col xs={12} md>
              {/* No label of its own, so it reserves a label's height to stay
                  level with the inputs beside it */}
              <div className="form-label label-spacer" aria-hidden="true">
                &nbsp;
              </div>
              {/* Restates the control as a sentence, announced politely as it changes */}
              <p className="text-secondary mb-0" aria-live="polite">
                {paidOff ? (
                  'This loan is paid off — nothing left to project.'
                ) : projection?.paidOff ? (
                  <>
                    Paying <strong>{fmt(monthlyNum)}</strong> a month clears{' '}
                    {fmt(balance)} in <strong>{spokenMonths(projection.months)}</strong>,
                    for {fmt(projection.totalPaid)} total —{' '}
                    {fmt(projection.totalInterest)} of it interest.
                  </>
                ) : validMonthly ? (
                  'This payment never clears the balance — see the warning below.'
                ) : (
                  'Enter a monthly payment to project the payoff timeline.'
                )}
              </p>
            </Col>
          </Row>

          {/* The one case where the projection has no end: interest outruns the payment */}
          {!paidOff && validMonthly && !coversInterest && (
            <Alert variant="warning" role="alert" className="mb-0 mt-3">
              <strong>{fmt(monthlyNum)} a month doesn&apos;t cover the interest.</strong> At{' '}
              {fmtApr(loan.apr)} this balance accrues about {fmt(interestFloor)} in the first
              month, so the debt grows instead of shrinking. Raise the payment above that to
              reach a payoff.
            </Alert>
          )}
          {!paidOff && projection && !projection.paidOff && coversInterest && (
            <Alert variant="warning" role="alert" className="mb-0 mt-3">
              Still owing after {MAX_PAYOFF_MONTHS / 12} years — the projection stops there.
              Raise the monthly payment to see a payoff date.
            </Alert>
          )}
        </Card.Body>
      </Card>

      {/* Recorded balance + projection down to zero, on one axis */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3">
            Balance &amp; Payoff Projection
          </Card.Title>
          <ChartFigure
            height={320}
            description={chartSummary}
            tableCaption={`Recorded and projected balance of ${loan.name} by date`}
            columns={[
              { key: 'date', label: 'Date' },
              { key: 'actual', label: 'Balance owed', numeric: true },
              { key: 'projected', label: 'Projected payoff', numeric: true },
            ]}
            rows={chartData.map((point, i) => ({
              key: `${point.date}-${i}`,
              cells: [
                <DateText key="date" value={point.date} />,
                point.actual === undefined ? '—' : <Money key="a" value={point.actual} />,
                point.projected === undefined ? '—' : <Money key="p" value={point.projected} />,
              ],
            }))}
          >
            <LineChart data={chartData} margin={{ top: 8, right: 20, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={{ stroke: chart.axisLine }}
                tick={chart.tick}
                minTickGap={24}
              />
              <YAxis
                width={80}
                tickFormatter={fmt}
                tickLine={false}
                axisLine={false}
                tick={chart.tick}
              />
              <Tooltip
                formatter={(v, name) => [fmt(v), name]}
                contentStyle={chart.tooltip}
                labelStyle={{ color: chart.tooltipText }}
                itemStyle={{ color: chart.tooltipText }}
              />
              <Legend />
              {/* Zero is the target, so mark it explicitly */}
              <ReferenceLine y={0} stroke={chart.axisLine} />
              <Line
                type="monotone"
                dataKey="actual"
                name="Balance owed"
                stroke={chart.series.primary.color}
                strokeWidth={2}
                dot={{ r: 3, fill: chart.series.primary.color }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="projected"
                name="Projected payoff"
                stroke={chart.series.secondary.color}
                strokeWidth={2}
                strokeDasharray={chart.series.secondary.dash}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ChartFigure>
        </Card.Body>
      </Card>

      <Row className="g-3">
        {/* Every event, kept on update so the payment record is never lost */}
        <Col xs={12} lg={6}>
          <Card className="h-100">
            <Card.Body>
              <Card.Title as="h2" className="h5 mb-3">
                Payment History
              </Card.Title>
              <Table striped bordered hover responsive size="sm" className="mb-0">
                <caption className="visually-hidden">
                  Every recorded event for {loan.name}, from the origination through each
                  payment.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Event</th>
                    <th scope="col" className="text-end">
                      Interest
                    </th>
                    <th scope="col" className="text-end">
                      Principal
                    </th>
                    <th scope="col" className="text-end">
                      Balance
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((h, i) => (
                    <tr key={`${h.date}-${h.kind}-${i}`}>
                      <th scope="row" className="fw-normal">
                        <DateText value={h.date} />
                      </th>
                      <td>
                        {h.kind === 'origination' ? (
                          <>
                            {/* bg-dark would vanish into a dark page */}
                            <Badge bg={null} className="badge-neutral">
                              Opened
                            </Badge>{' '}
                            <span className="text-secondary">
                              <Money value={h.amount} />
                              {h.downPayment > 0 && (
                                <>
                                  <span aria-hidden="true"> · </span>
                                  <span className="visually-hidden">, </span>
                                  <Money value={h.downPayment} /> down
                                </>
                              )}
                            </span>
                          </>
                        ) : (
                          <>
                            <Badge bg="primary">Payment</Badge>{' '}
                            <span className="text-secondary">
                              <Money value={h.amount} />
                            </span>
                          </>
                        )}
                      </td>
                      <td className="text-end">
                        {h.kind === 'payment' ? (
                          <Money value={h.interest} />
                        ) : (
                          <>
                            <span aria-hidden="true">—</span>
                            <span className="visually-hidden">not applicable</span>
                          </>
                        )}
                      </td>
                      <td className="text-end">
                        {h.kind === 'payment' ? (
                          <Money value={h.principal} />
                        ) : (
                          <>
                            <span aria-hidden="true">—</span>
                            <span className="visually-hidden">not applicable</span>
                          </>
                        )}
                      </td>
                      <td className="text-end">
                        <BalanceOwed value={h.balance} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>

        {/* Projected schedule, month by month, down to zero */}
        <Col xs={12} lg={6}>
          <Card className="h-100">
            <Card.Body>
              <Card.Title as="h2" className="h5 mb-3">
                Projected Schedule
              </Card.Title>
              {!projection ? (
                <p className="text-muted fst-italic mb-0">
                  {paidOff
                    ? 'This loan is paid off.'
                    : 'Enter a monthly payment above to generate a schedule.'}
                </p>
              ) : (
                // Scrollable regions need to be keyboard-reachable, or the rows
                // below the fold can only be got at with a mouse.
                <div
                  style={{ maxHeight: 320, overflowY: 'auto' }}
                  tabIndex={0}
                  role="region"
                  aria-label={`Projected payment schedule for ${loan.name}, scrollable`}
                >
                  <Table striped bordered hover responsive size="sm" className="mb-0">
                    <caption className="visually-hidden">
                      Projected balance after each monthly payment of {fmt(monthlyNum)}.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">Month</th>
                        <th scope="col">Date</th>
                        <th scope="col" className="text-end">
                          Payment
                        </th>
                        <th scope="col" className="text-end">
                          Interest
                        </th>
                        <th scope="col" className="text-end">
                          Balance
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {projection.rows.map((r) => (
                        <tr key={r.month}>
                          <th scope="row" className="fw-normal">
                            {r.month}
                          </th>
                          <td>
                            <DateText value={r.date} />
                          </td>
                          <td className="text-end">
                            {r.month === 0 ? (
                              <>
                                <span aria-hidden="true">—</span>
                                <span className="visually-hidden">none</span>
                              </>
                            ) : (
                              <Money value={r.payment} />
                            )}
                          </td>
                          <td className="text-end">
                            {r.month === 0 ? (
                              <>
                                <span aria-hidden="true">—</span>
                                <span className="visually-hidden">none</span>
                              </>
                            ) : (
                              <Money value={r.interest} />
                            )}
                          </td>
                          <td className="text-end">
                            <BalanceOwed value={r.balance} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </section>
  )
}

export default LoanDetail
