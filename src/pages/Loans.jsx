import { useState } from 'react'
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
import { fmt, todayISO } from '../finance.js'
import {
  addLoanPayment,
  amountFinanced,
  balanceClass,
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
  const { loans, setLoans } = useFinance()

  // New-loan form
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState('')
  const [down, setDown] = useState('')
  const [apr, setApr] = useState('')

  // Record-payment modal
  const [payTarget, setPayTarget] = useState(null)
  const [payAmount, setPayAmount] = useState('')
  const [payDate, setPayDate] = useState('')

  const loanAmount = parseAmount(amount, 0.01)
  const downAmount = parseAmount(down === '' ? '0' : down)
  const aprAmount = parseAmount(apr === '' ? '0' : apr)
  const canAdd =
    name.trim() !== '' &&
    date !== '' &&
    loanAmount.valid &&
    downAmount.valid &&
    aprAmount.valid &&
    // A down payment covering the whole loan would leave nothing to track.
    downAmount.num < loanAmount.num

  const totalBorrowed = loans.reduce((sum, loan) => sum + amountFinanced(loan), 0)
  const totalOwed = loans.reduce((sum, loan) => sum + currentBalance(loan), 0)
  const totalRepaid = loans.reduce((sum, loan) => sum + totalPaid(loan), 0)
  const totalInterest = loans.reduce((sum, loan) => sum + interestPaid(loan), 0)

  function handleAddLoan(e) {
    e?.preventDefault()
    if (!canAdd) return
    setLoans((prev) => [
      ...prev,
      {
        id: newId(),
        name: name.trim(),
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
    setName('')
    setDate('')
    setAmount('')
    setDown('')
    setApr('')
  }

  function handleDeleteLoan(id) {
    setLoans((prev) => prev.filter((loan) => loan.id !== id))
  }

  // ---- Record a payment (modal) ----
  function openPaymentModal(loan) {
    setPayTarget(loan)
    setPayAmount('')
    setPayDate(todayISO())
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

  function confirmPayment(e) {
    e?.preventDefault()
    if (!validPayment) return
    setLoans((prev) =>
      prev.map((loan) =>
        loan.id === payTarget.id
          ? addLoanPayment(loan, { date: payDate, amount: paid.num })
          : loan,
      ),
    )
    setPayTarget(null)
  }

  return (
    <section>
      {/* Header: title on the left, debt totals on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <h1 className="mb-0">Loans</h1>
        <div className="d-flex gap-4 text-end">
          <div>
            <div className="text-secondary small">Total Borrowed</div>
            <div className="fs-4 fw-bold">{fmt(totalBorrowed)}</div>
          </div>
          <div>
            <div className="text-secondary small">Balance Owed</div>
            <div className={`fs-4 fw-bold ${balanceClass(totalOwed)}`}>{fmt(totalOwed)}</div>
          </div>
          <div>
            <div className="text-secondary small">Paid to Date</div>
            <div className="fs-4 fw-bold">{fmt(totalRepaid)}</div>
          </div>
        </div>
      </div>

      {/* New-loan form */}
      <Card className="mb-3">
        <Card.Body>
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
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    id="loan-amount"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                  />
                </InputGroup>
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-down">Down Payment</Form.Label>
                <InputGroup>
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    id="loan-down"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={down}
                    onChange={(e) => setDown(e.target.value)}
                  />
                </InputGroup>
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
                  />
                  <InputGroup.Text>%</InputGroup.Text>
                </InputGroup>
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="loan-financed">Starting Balance</Form.Label>
                {/* Read-only: the loan amount less the down payment. */}
                <Form.Control
                  id="loan-financed"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="bg-body-secondary fw-semibold"
                  value={
                    loanAmount.valid && downAmount.valid
                      ? fmt(loanAmount.num - downAmount.num)
                      : '—'
                  }
                />
              </Col>

              <Col xs={12} md="auto">
                <Button variant="success" type="submit" disabled={!canAdd}>
                  Add Loan
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Active loans — balances carry interest forward from the last payment */}
      <Table striped bordered hover responsive className="align-middle">
        <thead>
          <tr>
            <th>Loan</th>
            <th>Opened</th>
            <th className="text-end">APR</th>
            <th className="text-end">Loan Amount</th>
            <th className="text-end">Down Payment</th>
            <th className="text-end">Paid to Date</th>
            <th className="text-end">Balance</th>
            <th className="text-end">Progress</th>
            <th className="text-center">Actions</th>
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
                  <td className="fw-semibold">
                    {loan.name}
                    {isPaidOff(loan) && (
                      <>
                        {' '}
                        <Badge bg="success">Paid off</Badge>
                      </>
                    )}
                  </td>
                  <td>
                    {loan.date}
                    {/* Flag that payments have been recorded against this loan */}
                    {madePayments > 0 && (
                      <div className="text-secondary small">
                        {madePayments} {madePayments === 1 ? 'payment' : 'payments'}
                      </div>
                    )}
                  </td>
                  <td className="text-end">{fmtApr(loan.apr)}</td>
                  <td className="text-end">{fmt(originalAmount(loan))}</td>
                  <td className="text-end">{fmt(downPayment(loan))}</td>
                  <td className="text-end">
                    {fmt(totalPaid(loan))}
                    {interest > 0 && (
                      <div className="text-secondary small">{fmt(interest)} interest</div>
                    )}
                  </td>
                  <td className={`text-end fw-semibold ${balanceClass(balance)}`}>
                    {fmt(balance)}
                    {/* Surface when this balance is from, so a stale figure is obvious */}
                    {lastEvent.date !== loan.date && (
                      <div className="text-secondary small fw-normal">as of {lastEvent.date}</div>
                    )}
                  </td>
                  <td className="text-end">{paidOffPct(loan).toFixed(1)}%</td>
                  <td>
                    <div className="d-flex flex-column align-items-stretch gap-1">
                      <ButtonGroup size="sm">
                        <Button
                          as={Link}
                          to={`/loans/${loan.id}`}
                          variant="outline-success"
                          title="Project this loan's payoff timeline"
                        >
                          Project
                        </Button>
                        <Button
                          variant="outline-primary"
                          onClick={() => openPaymentModal(loan)}
                          title="Record a payment made on this loan"
                        >
                          Update
                        </Button>
                      </ButtonGroup>
                      <Button
                        variant="link"
                        size="sm"
                        className="text-danger p-0"
                        onClick={() => handleDeleteLoan(loan.id)}
                        title="Delete loan"
                      >
                        ✕ Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              )
            })
          )}
        </tbody>
        {loans.length > 0 && (
          <tfoot className="table-light">
            <tr className="fw-bold">
              <td colSpan={3}>Total</td>
              <td className="text-end">
                {fmt(loans.reduce((sum, loan) => sum + originalAmount(loan), 0))}
              </td>
              <td className="text-end">
                {fmt(loans.reduce((sum, loan) => sum + downPayment(loan), 0))}
              </td>
              <td className="text-end">
                {fmt(totalRepaid)}
                {totalInterest > 0 && (
                  <div className="text-secondary small fw-normal">
                    {fmt(totalInterest)} interest
                  </div>
                )}
              </td>
              <td className={`text-end ${balanceClass(totalOwed)}`}>{fmt(totalOwed)}</td>
              <td colSpan={2}></td>
            </tr>
          </tfoot>
        )}
      </Table>

      {/* ---- Record payment modal ---- */}
      <Modal show={payTarget !== null} onHide={() => setPayTarget(null)} centered>
        {payTarget && (
          <Form onSubmit={confirmPayment}>
            <Modal.Header closeButton>
              <Modal.Title>Record payment — {payTarget.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="text-secondary small">
                Log a payment you have already made. Interest accrues up to the payment
                date, and every payment is kept, so the history stays available for the
                payoff projection.
              </p>

              <Form.Group className="mb-3" controlId="payment-date">
                <Form.Label>Date paid</Form.Label>
                <Form.Control
                  type="date"
                  min={payTarget.date}
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="payment-amount">
                <Form.Label>Payment amount</Form.Label>
                <InputGroup>
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                </InputGroup>
                <Form.Text>
                  {fmt(currentBalance(payTarget))} owed as of{' '}
                  {latestLoanEvent(payTarget).date} · {fmtApr(payTarget.apr)} APR
                </Form.Text>
              </Form.Group>

              {/* What the loan becomes once this payment is applied */}
              {previewBalance !== null && (
                <div className="d-flex justify-content-between border-top pt-2">
                  <span className="text-secondary">Balance after payment</span>
                  <span className={`fw-semibold ${balanceClass(previewBalance)}`}>
                    {previewBalance <= 0 ? 'Paid off' : fmt(previewBalance)}
                  </span>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setPayTarget(null)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={!validPayment}>
                Save Payment
              </Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>
    </section>
  )
}

export default Loans
