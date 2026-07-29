import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, Row, Col, Form, InputGroup, Button, Table, Badge, Alert } from 'react-bootstrap'
import {
  ResponsiveContainer,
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
  balanceClass,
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

  return (
    <section>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h1 className="mb-0">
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
          <div className="text-secondary">
            {fmtApr(loan.apr)} APR · opened {loan.date}
            {madePayments > 0 &&
              ` · ${madePayments} ${madePayments === 1 ? 'payment' : 'payments'} recorded`}
          </div>
        </div>
        <Button as={Link} to="/loans" variant="outline-secondary">
          ← Back to Loans
        </Button>
      </div>

      {/* Where the loan stands today */}
      <Row className="g-3 mb-4">
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Balance Owed</div>
              <div className={`fs-5 fw-bold ${balanceClass(balance)}`}>{fmt(balance)}</div>
              <div className="text-secondary small">as of {latestLoanEvent(loan).date}</div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Borrowed</div>
              <div className="fs-5 fw-bold">{fmt(amountFinanced(loan))}</div>
              <div className="text-secondary small">
                {fmt(originalAmount(loan))} less {fmt(downPayment(loan))} down
              </div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Paid to Date</div>
              <div className="fs-5 fw-bold">{fmt(totalPaid(loan))}</div>
              <div className="text-secondary small">
                {fmt(interestPaid(loan))} to interest · {paidOffPct(loan).toFixed(1)}% retired
              </div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Projected Payoff</div>
              <div className="fs-5 fw-bold">
                {projection?.paidOff ? monthsLabel(projection.months) : paidOff ? 'Done' : '—'}
              </div>
              {projection?.paidOff && (
                <div className="text-secondary small">
                  by {projection.payoffDate} · {fmt(projection.totalInterest)} interest
                </div>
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
          <Row className="g-3 align-items-end">
            <Col xs={12} md="auto">
              <Form.Label htmlFor="loan-monthly">Monthly payment</Form.Label>
              <InputGroup>
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  id="loan-monthly"
                  type="number"
                  min="0"
                  step="10"
                  value={monthly}
                  onChange={(e) => setMonthly(e.target.value)}
                  isInvalid={monthly !== '' && !validMonthly}
                  disabled={paidOff}
                />
              </InputGroup>
              {!paidOff && (
                <Form.Text>
                  At least {fmt(interestFloor)} covers this month&apos;s interest.
                </Form.Text>
              )}
            </Col>

            <Col xs={12} md="auto">
              <Form.Label htmlFor="loan-suggested">5-year payoff</Form.Label>
              {/* One-click way back to a payment that clears the balance in 60 months. */}
              <div className="d-flex gap-2">
                <Form.Control
                  id="loan-suggested"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="bg-body-secondary fw-semibold"
                  style={{ maxWidth: '9rem' }}
                  value={paidOff ? '—' : fmt(paymentForTerm(loan, DEFAULT_TERM_MONTHS))}
                />
                <Button
                  variant="outline-secondary"
                  disabled={paidOff}
                  onClick={() =>
                    setMonthly(paymentForTerm(loan, DEFAULT_TERM_MONTHS).toFixed(2))
                  }
                >
                  Use
                </Button>
              </div>
            </Col>

            <Col xs={12} md>
              <div className="text-secondary">
                {paidOff ? (
                  'This loan is paid off — nothing left to project.'
                ) : projection?.paidOff ? (
                  <>
                    Paying <strong>{fmt(monthlyNum)}</strong> a month clears{' '}
                    {fmt(balance)} in <strong>{monthsLabel(projection.months)}</strong>,
                    for {fmt(projection.totalPaid)} total —{' '}
                    {fmt(projection.totalInterest)} of it interest.
                  </>
                ) : validMonthly ? (
                  'This payment never clears the balance — see the warning below.'
                ) : (
                  'Enter a monthly payment to project the payoff timeline.'
                )}
              </div>
            </Col>
          </Row>

          {/* The one case where the projection has no end: interest outruns the payment */}
          {!paidOff && validMonthly && !coversInterest && (
            <Alert variant="warning" className="mb-0 mt-3">
              <strong>{fmt(monthlyNum)} a month doesn&apos;t cover the interest.</strong> At{' '}
              {fmtApr(loan.apr)} this balance accrues about {fmt(interestFloor)} in the first
              month, so the debt grows instead of shrinking. Raise the payment above that to
              reach a payoff.
            </Alert>
          )}
          {!paidOff && projection && !projection.paidOff && coversInterest && (
            <Alert variant="warning" className="mb-0 mt-3">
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
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 8, right: 20, bottom: 4, left: 8 }}>
                <CartesianGrid stroke="#e9ecef" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickLine={false}
                  axisLine={{ stroke: '#dee2e6' }}
                  tick={{ fill: '#6c757d', fontSize: 12 }}
                  minTickGap={24}
                />
                <YAxis
                  width={80}
                  tickFormatter={fmt}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#6c757d', fontSize: 12 }}
                />
                <Tooltip
                  formatter={(v, name) => [fmt(v), name]}
                  labelStyle={{ color: '#212529' }}
                />
                <Legend />
                {/* Zero is the target, so mark it explicitly */}
                <ReferenceLine y={0} stroke="#adb5bd" />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Balance owed"
                  stroke="#dc3545"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#dc3545' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="projected"
                  name="Projected payoff"
                  stroke="#0d6efd"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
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
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Event</th>
                    <th className="text-end">Interest</th>
                    <th className="text-end">Principal</th>
                    <th className="text-end">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((h, i) => (
                    <tr key={`${h.date}-${h.kind}-${i}`}>
                      <td>{h.date}</td>
                      <td>
                        {h.kind === 'origination' ? (
                          <>
                            <Badge bg="dark">Opened</Badge>{' '}
                            <span className="text-secondary">
                              {fmt(h.amount)}
                              {h.downPayment > 0 && ` · ${fmt(h.downPayment)} down`}
                            </span>
                          </>
                        ) : (
                          <>
                            <Badge bg="primary">Payment</Badge>{' '}
                            <span className="text-secondary">{fmt(h.amount)}</span>
                          </>
                        )}
                      </td>
                      <td className="text-end">
                        {h.kind === 'payment' ? fmt(h.interest) : '—'}
                      </td>
                      <td className="text-end">
                        {h.kind === 'payment' ? fmt(h.principal) : '—'}
                      </td>
                      <td className={`text-end ${balanceClass(h.balance)}`}>{fmt(h.balance)}</td>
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
                <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                  <Table striped bordered hover responsive size="sm" className="mb-0">
                    <thead>
                      <tr>
                        <th>Month</th>
                        <th>Date</th>
                        <th className="text-end">Payment</th>
                        <th className="text-end">Interest</th>
                        <th className="text-end">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projection.rows.map((r) => (
                        <tr key={r.month}>
                          <td>{r.month}</td>
                          <td>{r.date}</td>
                          <td className="text-end">{r.month === 0 ? '—' : fmt(r.payment)}</td>
                          <td className="text-end">{r.month === 0 ? '—' : fmt(r.interest)}</td>
                          <td className={`text-end ${balanceClass(r.balance)}`}>
                            {fmt(r.balance)}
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
