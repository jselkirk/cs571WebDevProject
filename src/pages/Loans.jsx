import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Card,
  Row,
  Col,
  Form,
  InputGroup,
  Button,
  ButtonGroup,
  Table,
  Modal,
  Badge,
} from 'react-bootstrap'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, parseLocalDate, todayISO } from '../finance.js'
import {
  addLoanPayment,
  addRecurringPayments,
  amountFinanced,
  currentBalance,
  downPayment,
  fmtApr,
  interestPaid,
  isPaidOff,
  latestLoanEvent,
  originalAmount,
  paidOffPct,
  payments,
  totalPaid,
} from '../loans.js'
import { usePageTitle } from '../usePageTitle.js'
import { Money, BalanceOwed } from '../components/Money.jsx'
import DateText, { spokenDate } from '../components/DateText.jsx'

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `loan-${Math.random().toString(36).slice(2)}`
}

// A currency field is usable when it parses to a finite number at or above
// `min` — down payments may be zero, payments may not.
function parseAmount(raw, min = 0) {
  const num = Number(raw)
  return {
    num,
    valid: raw !== '' && Number.isFinite(num) && num >= min,
  }
}

function Loans() {
  usePageTitle('Loans')

  const { loans, setLoans } = useFinance()

  // New-loan form
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState('')
  const [down, setDown] = useState('')
  const [apr, setApr] = useState('')

  // Record-payment modal. `payMode` switches between logging a single payment
  // and back-filling a standing monthly one.
  const [payTarget, setPayTarget] = useState(null)
  const [payAmount, setPayAmount] = useState('')
  const [payDate, setPayDate] = useState('')
  const [payMode, setPayMode] = useState('once') // 'once' | 'recurring'
  const [recurStart, setRecurStart] = useState('')
  const [recurDay, setRecurDay] = useState('')

  const today = todayISO()

  // Table changes happen well below the control that caused them.
  const [status, setStatus] = useState('')

  const loanAmount = parseAmount(amount, 0.01)
  const downAmount = parseAmount(down === '' ? '0' : down)
  const aprAmount = parseAmount(apr === '' ? '0' : apr)
  // A down payment covering the whole loan would leave nothing to track, and
  // that is the one rule the form can't express through input attributes — so
  // it is also spelled out under the field rather than only disabling Add.
  const downTooLarge = loanAmount.valid && downAmount.valid && downAmount.num >= loanAmount.num
  const canAdd =
    name.trim() !== '' &&
    date !== '' &&
    loanAmount.valid &&
    downAmount.valid &&
    aprAmount.valid &&
    !downTooLarge

  const totalBorrowed = loans.reduce((sum, loan) => sum + amountFinanced(loan), 0)
  const totalOwed = loans.reduce((sum, loan) => sum + currentBalance(loan), 0)
  const totalRepaid = loans.reduce((sum, loan) => sum + totalPaid(loan), 0)
  const totalInterest = loans.reduce((sum, loan) => sum + interestPaid(loan), 0)

  function handleAddLoan(e) {
    e?.preventDefault()
    if (!canAdd) return
    const trimmed = name.trim()
    setLoans((prev) => [
      ...prev,
      {
        id: newId(),
        name: trimmed,
        date,
        apr: aprAmount.num,
        // Taking the loan out is the first event; the down payment comes off the
        // balance right away.
        history: [
          {
            date,
            kind: 'origination',
            amount: loanAmount.num,
            downPayment: downAmount.num,
            note: 'Loan opened',
          },
        ],
      },
    ])
    setStatus(
      `Added the loan ${trimmed}: ${fmt(loanAmount.num - downAmount.num)} financed at ` +
        `${fmtApr(aprAmount.num)} APR.`,
    )
    setName('')
    setDate('')
    setAmount('')
    setDown('')
    setApr('')
  }

  function handleDeleteLoan(id) {
    const gone = loans.find((loan) => loan.id === id)
    setLoans((prev) => prev.filter((loan) => loan.id !== id))
    if (gone) setStatus(`Deleted the loan ${gone.name}.`)
  }

  // ---- Record a payment (modal) ----
  function openPaymentModal(loan) {
    setPayTarget(loan)
    setPayAmount('')
    setPayDate(today)
    setPayMode('once')
    // A standing payment usually starts with the loan, so default to
    // back-filling from the day it was opened, on that same day of the month.
    setRecurStart(loan.date)
    setRecurDay(String(parseLocalDate(loan.date).getDate()))
  }

  const paid = parseAmount(payAmount, 0.01)
  const validPayment =
    paid.valid &&
    payDate !== '' &&
    payTarget !== null &&
    // A payment before the loan existed would be nonsense.
    payDate >= payTarget.date

  // The balance this payment leaves behind, from the same math the table uses:
  // apply it to a copy of the loan and read the result.
  const previewBalance = validPayment
    ? currentBalance(addLoanPayment(payTarget, { date: payDate, amount: paid.num }))
    : null

  // ---- Recurring monthly payment ----
  const recurDayNum = Number(recurDay)
  const validRecurDay =
    recurDay !== '' && Number.isInteger(recurDayNum) && recurDayNum >= 1 && recurDayNum <= 31
  // The window runs from the start date to today, so a start in the future or
  // before the loan existed has nothing to generate.
  const validRecurStart =
    recurStart !== '' && payTarget !== null && recurStart >= payTarget.date && recurStart <= today

  // The whole schedule, worked out up front so the dialog can show exactly what
  // pressing the button will do. Same function the submit handler uses.
  const recurringPlan = useMemo(() => {
    if (payTarget === null || payMode !== 'recurring') return null
    if (!paid.valid || !validRecurStart || !validRecurDay) return null
    return addRecurringPayments(payTarget, {
      start: recurStart,
      dayOfMonth: recurDayNum,
      amount: paid.num,
      through: today,
    })
  }, [
    payTarget,
    payMode,
    paid.valid,
    paid.num,
    validRecurStart,
    validRecurDay,
    recurStart,
    recurDayNum,
    today,
  ])

  const scheduled = recurringPlan?.applied ?? []
  const scheduledTotal = scheduled.reduce((sum, p) => sum + p.amount, 0)
  // The generator trims the payment that clears the loan and stops there.
  const clearedEarly = scheduled.length > 0 && scheduled[scheduled.length - 1].amount < paid.num

  const canSubmitPayment = payMode === 'once' ? validPayment : scheduled.length > 0

  function confirmPayment(e) {
    e?.preventDefault()
    if (!canSubmitPayment) return

    if (payMode === 'recurring') {
      // Recomputed against the loan in `prev` rather than reusing the preview's
      // copy, so the write is against current state either way.
      setLoans((prev) =>
        prev.map((loan) =>
          loan.id === payTarget.id
            ? addRecurringPayments(loan, {
                start: recurStart,
                dayOfMonth: recurDayNum,
                amount: paid.num,
                through: today,
              }).loan
            : loan,
        ),
      )
      const after = currentBalance(recurringPlan.loan)
      setStatus(
        `Recorded ${scheduled.length} monthly ` +
          `${scheduled.length === 1 ? 'payment' : 'payments'} on ${payTarget.name}, ` +
          `${fmt(scheduledTotal)} in total from ${spokenDate(scheduled[0].date)} to ` +
          `${spokenDate(scheduled[scheduled.length - 1].date)}. ` +
          (after <= 0 ? 'This loan is now paid off.' : `${fmt(after)} still owed.`),
      )
      setPayTarget(null)
      return
    }

    setLoans((prev) =>
      prev.map((loan) =>
        loan.id === payTarget.id
          ? addLoanPayment(loan, { date: payDate, amount: paid.num })
          : loan,
      ),
    )
    setStatus(
      `Recorded a ${fmt(paid.num)} payment on ${payTarget.name}. ` +
        (previewBalance <= 0 ? 'This loan is now paid off.' : `${fmt(previewBalance)} still owed.`),
    )
    setPayTarget(null)
  }

  return (
    <section aria-labelledby="page-title">
      {/* Header: title on the left, debt totals on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <h1 className="mb-0" id="page-title">
          Loans
        </h1>
        <dl className="d-flex gap-4 text-end mb-0">
          <div>
            <dt className="text-secondary small fw-normal">Total Borrowed</dt>
            <dd className="fs-4 fw-bold mb-0">
              <Money value={totalBorrowed} />
            </dd>
          </div>
          <div>
            <dt className="text-secondary small fw-normal">Balance Owed</dt>
            <dd className="fs-4 fw-bold mb-0">
              <BalanceOwed value={totalOwed} />
            </dd>
          </div>
          <div>
            <dt className="text-secondary small fw-normal">Paid to Date</dt>
            <dd className="fs-4 fw-bold mb-0">
              <Money value={totalRepaid} />
            </dd>
          </div>
        </dl>
      </div>

      <p aria-live="polite" role="status" className="visually-hidden">
        {status}
      </p>

      {/* New-loan form */}
      <Card className="mb-3">
        <Card.Body>
          <h2 className="visually-hidden">Add a loan</h2>
          <Form onSubmit={handleAddLoan}>
            <Row className="g-3 align-items-end">
              <Col xs={12} md>
                <Form.Label htmlFor="loan-name">Loan</Form.Label>
                <Form.Control
                  id="loan-name"
                  type="text"
                  placeholder="e.g. Car Loan, Mortgage"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-date">Initial Date</Form.Label>
                <Form.Control
                  id="loan-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-amount">Loan Amount</Form.Label>
                <InputGroup>
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    id="loan-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    aria-describedby="loan-amount-help"
                  />
                </InputGroup>
                <span id="loan-amount-help" className="visually-hidden">
                  Amount in US dollars.
                </span>
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-down">Down Payment</Form.Label>
                <InputGroup>
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    id="loan-down"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={down}
                    onChange={(e) => setDown(e.target.value)}
                    isInvalid={downTooLarge}
                    aria-describedby="loan-down-help"
                  />
                </InputGroup>
                {/* Its message lives below the row — see loan-down-help */}
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-apr">APR</Form.Label>
                <InputGroup>
                  <Form.Control
                    id="loan-apr"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={apr}
                    onChange={(e) => setApr(e.target.value)}
                    aria-describedby="loan-apr-help"
                  />
                  <InputGroup.Text aria-hidden="true">%</InputGroup.Text>
                </InputGroup>
                <span id="loan-apr-help" className="visually-hidden">
                  Annual percentage rate, as a percentage.
                </span>
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-financed">Starting Balance</Form.Label>
                {/* Read-only: the loan amount less the down payment. Kept in the
                    tab order so the derived figure can be reached and read. */}
                <Form.Control
                  id="loan-financed"
                  type="text"
                  readOnly
                  className="bg-body-secondary fw-semibold"
                  aria-describedby="loan-financed-help"
                  value={
                    loanAmount.valid && downAmount.valid
                      ? fmt(loanAmount.num - downAmount.num)
                      : '—'
                  }
                />
                <span id="loan-financed-help" className="visually-hidden">
                  The loan amount less the down payment. Calculated, not editable.
                </span>
              </Col>

              <Col xs={12} md="auto">
                <Button variant="success" type="submit" disabled={!canAdd}>
                  Add Loan
                </Button>
              </Col>
            </Row>

            {/* The down payment's message sits on its own line under the row
                rather than inside its column. Inside, it would make that column
                taller than its neighbours, and a row aligned on its bottom edge
                would then lift that one input above the rest. It stays in the
                DOM as the field's description either way, and only becomes
                visible once the rule is actually broken — the red ring and the
                disabled button aren't an explanation on their own. */}
            <p
              id="loan-down-help"
              className={`form-text amount-negative mt-2 mb-0${
                downTooLarge ? '' : ' visually-hidden'
              }`}
            >
              {downTooLarge
                ? 'The down payment must be less than the loan amount.'
                : 'Optional. It must be less than the loan amount, and comes off the balance right away.'}
            </p>
          </Form>
        </Card.Body>
      </Card>

      {/* Active loans — balances carry interest forward from the last payment */}
      <h2 className="visually-hidden">Loans</h2>
      <Table striped bordered hover responsive className="align-middle">
        <caption className="visually-hidden">
          Every loan tracked, with the amount borrowed, what has been repaid, and the
          balance still owed. {loans.length} {loans.length === 1 ? 'loan' : 'loans'}.
        </caption>
        <thead>
          <tr>
            <th scope="col">Loan</th>
            <th scope="col">Opened</th>
            <th scope="col" className="text-end">
              APR
            </th>
            <th scope="col" className="text-end">
              Loan Amount
            </th>
            <th scope="col" className="text-end">
              Down Payment
            </th>
            <th scope="col" className="text-end">
              Paid to Date
            </th>
            <th scope="col" className="text-end">
              Balance
            </th>
            <th scope="col" className="text-end">
              Progress
            </th>
            <th scope="col" className="text-center">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {loans.length === 0 ? (
            <tr>
              <td colSpan={9} className="text-center text-muted fst-italic py-4">
                No loans yet. Add one above to get started.
              </td>
            </tr>
          ) : (
            loans.map((loan) => {
              const balance = currentBalance(loan)
              const lastEvent = latestLoanEvent(loan)
              const madePayments = payments(loan).length
              const interest = interestPaid(loan)
              return (
                <tr key={loan.id}>
                  <th scope="row" className="fw-semibold">
                    {loan.name}
                    {isPaidOff(loan) && (
                      <>
                        {' '}
                        <Badge bg="success">Paid off</Badge>
                      </>
                    )}
                  </th>
                  <td>
                    <DateText value={loan.date} />
                    {/* Flag that payments have been recorded against this loan */}
                    {madePayments > 0 && (
                      <div className="text-secondary small">
                        {madePayments} {madePayments === 1 ? 'payment' : 'payments'}
                      </div>
                    )}
                  </td>
                  <td className="text-end">{fmtApr(loan.apr)}</td>
                  <td className="text-end">
                    <Money value={originalAmount(loan)} />
                  </td>
                  <td className="text-end">
                    <Money value={downPayment(loan)} />
                  </td>
                  <td className="text-end">
                    <Money value={totalPaid(loan)} />
                    {interest > 0 && (
                      <div className="text-secondary small">
                        <Money value={interest} /> interest
                      </div>
                    )}
                  </td>
                  <td className="text-end fw-semibold">
                    <BalanceOwed value={balance} />
                    {/* Surface when this balance is from, so a stale figure is obvious */}
                    {lastEvent.date !== loan.date && (
                      <div className="text-secondary small fw-normal">
                        as of <DateText value={lastEvent.date} />
                      </div>
                    )}
                  </td>
                  <td className="text-end">
                    {paidOffPct(loan).toFixed(1)}
                    <span aria-hidden="true">%</span>
                    <span className="visually-hidden"> percent repaid</span>
                  </td>
                  <td>
                    <div className="d-flex flex-column align-items-stretch gap-1">
                      <ButtonGroup size="sm" aria-label={`Actions for ${loan.name}`}>
                        <Button
                          as={Link}
                          to={`/loans/${loan.id}`}
                          variant="outline-success"
                          aria-label={`Project the payoff timeline for ${loan.name}`}
                        >
                          Project
                        </Button>
                        <Button
                          variant="outline-primary"
                          onClick={() => openPaymentModal(loan)}
                          aria-label={`Record a payment on ${loan.name}`}
                        >
                          Update
                        </Button>
                      </ButtonGroup>
                      <Button
                        variant="link"
                        size="sm"
                        className="text-danger p-0"
                        onClick={() => handleDeleteLoan(loan.id)}
                        aria-label={`Delete the loan ${loan.name}`}
                      >
                        <span aria-hidden="true">✕ </span>Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
        {loans.length > 0 && (
          <tfoot className="table-emphasis">
            <tr className="fw-bold">
              <th scope="row" colSpan={3}>
                Total
              </th>
              <td className="text-end">
                <Money value={loans.reduce((sum, loan) => sum + originalAmount(loan), 0)} />
              </td>
              <td className="text-end">
                <Money value={loans.reduce((sum, loan) => sum + downPayment(loan), 0)} />
              </td>
              <td className="text-end">
                <Money value={totalRepaid} />
                {totalInterest > 0 && (
                  <div className="text-secondary small fw-normal">
                    <Money value={totalInterest} /> interest
                  </div>
                )}
              </td>
              <td className="text-end">
                <BalanceOwed value={totalOwed} />
              </td>
              <td colSpan={2}></td>
            </tr>
          </tfoot>
        )}
      </Table>

      {/* ---- Record payment modal ---- */}
      <Modal
        show={payTarget !== null}
        onHide={() => setPayTarget(null)}
        centered
        aria-labelledby="record-payment-title"
      >
        {payTarget && (
          <Form onSubmit={confirmPayment}>
            <Modal.Header closeButton>
              <Modal.Title id="record-payment-title">
                Record payment — {payTarget.name}
              </Modal.Title>
            </Modal.Header>
            <Modal.Body>
              {/* A fieldset, so the pair is announced as one question rather
                  than two unrelated radio buttons */}
              <fieldset className="mb-3">
                <legend className="form-label fs-6">Payment type</legend>
                <Form.Check
                  inline
                  type="radio"
                  name="pay-mode"
                  id="pay-mode-once"
                  label="One-time"
                  checked={payMode === 'once'}
                  onChange={() => setPayMode('once')}
                />
                <Form.Check
                  inline
                  type="radio"
                  name="pay-mode"
                  id="pay-mode-recurring"
                  label="Recurring monthly"
                  checked={payMode === 'recurring'}
                  onChange={() => setPayMode('recurring')}
                />
              </fieldset>

              <p className="text-secondary small">
                {payMode === 'once'
                  ? 'Log a payment you have already made. Interest accrues up to the payment date, and every payment is kept, so the history stays available for the payoff projection.'
                  : 'Log a payment you make every month. One payment is recorded on the chosen day of each month from the start date up to today, each accruing interest from the one before it.'}
              </p>

              {payMode === 'once' ? (
                <Form.Group className="mb-3" controlId="payment-date">
                  <Form.Label>Date paid</Form.Label>
                  <Form.Control
                    type="date"
                    min={payTarget.date}
                    max={today}
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    aria-describedby="payment-date-help"
                  />
                  <Form.Text id="payment-date-help">
                    On or after {spokenDate(payTarget.date)}, when the loan was opened.
                  </Form.Text>
                </Form.Group>
              ) : (
                <>
                  <Form.Group className="mb-3" controlId="recurring-start">
                    <Form.Label>First payment on or after</Form.Label>
                    <Form.Control
                      type="date"
                      min={payTarget.date}
                      max={today}
                      value={recurStart}
                      onChange={(e) => setRecurStart(e.target.value)}
                      isInvalid={recurStart !== '' && !validRecurStart}
                      aria-invalid={recurStart !== '' && !validRecurStart}
                      aria-describedby="recurring-start-help"
                    />
                    <Form.Text
                      id="recurring-start-help"
                      className={recurStart !== '' && !validRecurStart ? 'amount-negative' : ''}
                    >
                      {recurStart !== '' && !validRecurStart
                        ? `Pick a date between ${spokenDate(payTarget.date)}, when the loan was opened, and today.`
                        : `Between ${spokenDate(payTarget.date)} and today.`}
                    </Form.Text>
                  </Form.Group>

                  <Form.Group className="mb-3" controlId="recurring-day">
                    <Form.Label>Day of the month</Form.Label>
                    <Form.Control
                      type="number"
                      min="1"
                      max="31"
                      step="1"
                      value={recurDay}
                      onChange={(e) => setRecurDay(e.target.value)}
                      isInvalid={recurDay !== '' && !validRecurDay}
                      aria-invalid={recurDay !== '' && !validRecurDay}
                      aria-describedby="recurring-day-help"
                    />
                    <Form.Text
                      id="recurring-day-help"
                      className={recurDay !== '' && !validRecurDay ? 'amount-negative' : ''}
                    >
                      {recurDay !== '' && !validRecurDay
                        ? 'Enter a whole number from 1 to 31.'
                        : 'A month too short for this day uses its last day instead.'}
                    </Form.Text>
                  </Form.Group>
                </>
              )}

              <Form.Group className="mb-3" controlId="payment-amount">
                <Form.Label>
                  {payMode === 'once' ? 'Payment amount' : 'Amount paid each month'}
                </Form.Label>
                <InputGroup>
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    aria-describedby="payment-amount-help"
                  />
                </InputGroup>
                <Form.Text id="payment-amount-help">
                  {fmt(currentBalance(payTarget))} owed as of{' '}
                  {spokenDate(latestLoanEvent(payTarget).date)} · {fmtApr(payTarget.apr)} APR
                </Form.Text>
              </Form.Group>

              {/* Exactly what pressing the button will add, worked out from the
                  same function that will do it */}
              {payMode === 'recurring' && (
                <div className="border-top pt-2 small" aria-live="polite">
                  {recurringPlan === null ? (
                    <p className="text-secondary mb-0">
                      Enter an amount, a start date, and a day of the month to see the
                      schedule.
                    </p>
                  ) : scheduled.length === 0 ? (
                    <p className="amount-negative mb-0">
                      No payment dates fall between {spokenDate(recurStart)} and today.
                    </p>
                  ) : (
                    <>
                      <dl className="mb-0">
                        <div className="d-flex justify-content-between">
                          <dt className="text-secondary fw-normal">Payments to add</dt>
                          <dd className="fw-semibold mb-0">
                            {scheduled.length}
                            <span className="visually-hidden">
                              {scheduled.length === 1 ? ' payment' : ' payments'}
                            </span>
                          </dd>
                        </div>
                        <div className="d-flex justify-content-between">
                          <dt className="text-secondary fw-normal">First to last</dt>
                          <dd className="fw-semibold mb-0">
                            <DateText value={scheduled[0].date} />
                            <span aria-hidden="true"> → </span>
                            <span className="visually-hidden"> through </span>
                            <DateText value={scheduled[scheduled.length - 1].date} />
                          </dd>
                        </div>
                        <div className="d-flex justify-content-between">
                          <dt className="text-secondary fw-normal">Total paid</dt>
                          <dd className="fw-semibold mb-0">
                            <Money value={scheduledTotal} />
                          </dd>
                        </div>
                        <div className="d-flex justify-content-between">
                          <dt className="text-secondary fw-normal">Balance after</dt>
                          <dd className="fw-semibold mb-0">
                            <BalanceOwed value={currentBalance(recurringPlan.loan)} />
                          </dd>
                        </div>
                      </dl>
                      {clearedEarly && (
                        <p className="text-secondary mt-2 mb-0">
                          The schedule stops once the loan is clear — the last payment is
                          trimmed to {fmt(scheduled[scheduled.length - 1].amount)}, the amount
                          left owing that day.
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* What the loan becomes once this payment is applied */}
              {payMode === 'once' && previewBalance !== null && (
                <div className="d-flex justify-content-between border-top pt-2" aria-live="polite">
                  <span className="text-secondary" id="preview-balance-label">
                    Balance after payment
                  </span>
                  <span className="fw-semibold">
                    {previewBalance <= 0 ? (
                      <span className="amount-positive">
                        <span aria-hidden="true" className="amount-indicator">
                          ✓
                        </span>
                        Paid off
                      </span>
                    ) : (
                      <BalanceOwed value={previewBalance} />
                    )}
                  </span>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setPayTarget(null)}>
                Cancel
              </Button>
              {/* Names the count, so it's clear this writes more than one row */}
              <Button variant="primary" type="submit" disabled={!canSubmitPayment}>
                {payMode === 'once'
                  ? 'Save Payment'
                  : scheduled.length === 1
                    ? 'Save 1 Payment'
                    : `Save ${scheduled.length} Payments`}
              </Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>
    </section>
  )
}

export default Loans
