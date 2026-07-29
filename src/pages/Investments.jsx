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
} from 'react-bootstrap'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, signClass } from '../finance.js'
import {
  addBuy,
  addValuation,
  buys,
  costBasis,
  currentValue,
  fmtPerShare,
  fmtShares,
  gain,
  gainPct,
  latestEvent,
  perShare,
  todayISO,
  totalShares,
} from '../investments.js'

function newId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `inv-${Math.random().toString(36).slice(2)}`
}

// Shared validation for the payment/shares pair, used by both the new-investment
// form and the add-to-investment modal.
function parseContribution(payment, shares) {
  const paymentNum = Number(payment)
  const sharesNum = Number(shares)
  const validPayment = payment !== '' && Number.isFinite(paymentNum) && paymentNum > 0
  const validShares = shares !== '' && Number.isFinite(sharesNum) && sharesNum > 0
  return {
    paymentNum,
    sharesNum,
    valid: validPayment && validShares,
    // Live per-share preview, or null until both fields are usable.
    preview: validPayment && validShares ? perShare(paymentNum, sharesNum) : null,
  }
}

function Investments() {
  const { investments, setInvestments } = useFinance()

  // New-investment form
  const [name, setName] = useState('')
  const [payment, setPayment] = useState('')
  const [shares, setShares] = useState('')
  const [date, setDate] = useState('')

  // Update-value modal
  const [updateTarget, setUpdateTarget] = useState(null)
  const [updateValue, setUpdateValue] = useState('')
  const [updateDate, setUpdateDate] = useState('')

  // Add-to-investment modal
  const [addTarget, setAddTarget] = useState(null)
  const [addPayment, setAddPayment] = useState('')
  const [addShares, setAddShares] = useState('')
  const [addDate, setAddDate] = useState('')

  const newInvestment = parseContribution(payment, shares)
  const canAdd = name.trim() !== '' && date !== '' && newInvestment.valid

  const contribution = parseContribution(addPayment, addShares)
  const canContribute = contribution.valid && addDate !== ''

  const totalInvested = investments.reduce((sum, inv) => sum + costBasis(inv), 0)
  const totalCurrent = investments.reduce((sum, inv) => sum + currentValue(inv), 0)
  const totalGain = totalCurrent - totalInvested

  function handleAddInvestment(e) {
    e?.preventDefault()
    if (!canAdd) return
    setInvestments((prev) => [
      ...prev,
      {
        id: newId(),
        name: name.trim(),
        date,
        // The purchase is the first buy event.
        history: [
          {
            date,
            kind: 'buy',
            payment: newInvestment.paymentNum,
            shares: newInvestment.sharesNum,
            note: 'Initial purchase',
          },
        ],
      },
    ])
    setName('')
    setPayment('')
    setShares('')
    setDate('')
  }

  function handleDeleteInvestment(id) {
    setInvestments((prev) => prev.filter((inv) => inv.id !== id))
  }

  // ---- Update recorded value (modal) ----
  function openUpdateModal(inv) {
    setUpdateTarget(inv)
    setUpdateValue(String(currentValue(inv)))
    setUpdateDate(todayISO())
  }

  const updateValueNum = Number(updateValue)
  const validUpdate =
    updateValue !== '' &&
    Number.isFinite(updateValueNum) &&
    updateValueNum >= 0 &&
    updateDate !== '' &&
    updateTarget !== null &&
    // A valuation before the first purchase would be nonsense.
    updateDate >= updateTarget.date

  function confirmUpdate(e) {
    e?.preventDefault()
    if (!validUpdate) return
    setInvestments((prev) =>
      prev.map((inv) =>
        inv.id === updateTarget.id
          ? addValuation(inv, { date: updateDate, value: updateValueNum })
          : inv,
      ),
    )
    setUpdateTarget(null)
  }

  // ---- Add to an existing investment (modal) ----
  function openAddModal(inv) {
    setAddTarget(inv)
    setAddPayment('')
    setAddShares('')
    setAddDate(todayISO())
  }

  function confirmContribution(e) {
    e?.preventDefault()
    if (!canContribute) return
    setInvestments((prev) =>
      prev.map((inv) =>
        inv.id === addTarget.id
          ? addBuy(inv, {
              date: addDate,
              payment: contribution.paymentNum,
              shares: contribution.sharesNum,
            })
          : inv,
      ),
    )
    setAddTarget(null)
  }

  return (
    <section>
      {/* Header: title on the left, portfolio totals on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <h1 className="mb-0">Investments</h1>
        <div className="d-flex gap-4 text-end">
          <div>
            <div className="text-secondary small">Total Invested</div>
            <div className="fs-4 fw-bold">{fmt(totalInvested)}</div>
          </div>
          <div>
            <div className="text-secondary small">Current Value</div>
            <div className="fs-4 fw-bold">{fmt(totalCurrent)}</div>
          </div>
          <div>
            <div className="text-secondary small">Gain / Loss</div>
            <div className={`fs-4 fw-bold ${signClass(totalGain)}`}>{fmt(totalGain)}</div>
          </div>
        </div>
      </div>

      {/* New-investment form */}
      <Card className="mb-3">
        <Card.Body>
          <Form onSubmit={handleAddInvestment}>
            <Row className="g-3 align-items-end">
              <Col xs={12} md>
                <Form.Label htmlFor="investment-name">Investment</Form.Label>
                <Form.Control
                  id="investment-name"
                  type="text"
                  placeholder="e.g. VTSAX, AAPL"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="investment-date">Date Purchased</Form.Label>
                <Form.Control
                  id="investment-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="investment-payment">Initial Payment</Form.Label>
                <InputGroup>
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    id="investment-payment"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={payment}
                    onChange={(e) => setPayment(e.target.value)}
                  />
                </InputGroup>
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="investment-shares">Shares Purchased</Form.Label>
                <Form.Control
                  id="investment-shares"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={shares}
                  onChange={(e) => setShares(e.target.value)}
                />
              </Col>

              <Col xs={6} md="auto">
                <Form.Label htmlFor="investment-per-share">Paid per Share</Form.Label>
                {/* Read-only: derived from the two fields above, never typed in. */}
                <Form.Control
                  id="investment-per-share"
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="bg-body-secondary fw-semibold"
                  value={newInvestment.preview === null ? '—' : fmtPerShare(newInvestment.preview)}
                />
              </Col>

              <Col xs={12} md="auto">
                <Button variant="success" type="submit" disabled={!canAdd}>
                  Add Investment
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Holdings — basis and shares are running totals across every contribution */}
      <Table striped bordered hover responsive className="align-middle">
        <thead>
          <tr>
            <th>Investment</th>
            <th>Purchased</th>
            <th className="text-end">Total Invested</th>
            <th className="text-end">Shares</th>
            <th className="text-end">Avg Cost / Share</th>
            <th className="text-end">Current Value</th>
            <th className="text-end">Value per Share</th>
            <th className="text-end">Gain / Loss</th>
            <th className="text-center">Actions</th>
          </tr>
        </thead>
        <tbody>
          {investments.length === 0 ? (
            <tr>
              <td colSpan={9} className="text-center text-muted fst-italic py-4">
                No investments yet. Add one above to get started.
              </td>
            </tr>
          ) : (
            investments.map((inv) => {
              const basis = costBasis(inv)
              const sharesHeld = totalShares(inv)
              const value = currentValue(inv)
              const change = gain(inv)
              const lastEvent = latestEvent(inv)
              const contributions = buys(inv).length - 1
              return (
                <tr key={inv.id}>
                  <td className="fw-semibold">{inv.name}</td>
                  <td>
                    {inv.date}
                    {/* Flag that this holding was built up over multiple buys */}
                    {contributions > 0 && (
                      <div className="text-secondary small">
                        +{contributions} later {contributions === 1 ? 'addition' : 'additions'}
                      </div>
                    )}
                  </td>
                  <td className="text-end">{fmt(basis)}</td>
                  <td className="text-end">{fmtShares(sharesHeld)}</td>
                  <td className="text-end">{fmtPerShare(perShare(basis, sharesHeld))}</td>
                  <td className="text-end">
                    {fmt(value)}
                    {/* Surface when this value is from, so a stale figure is obvious */}
                    {lastEvent.date !== inv.date && (
                      <div className="text-secondary small">as of {lastEvent.date}</div>
                    )}
                  </td>
                  <td className="text-end">{fmtPerShare(perShare(value, sharesHeld))}</td>
                  <td className={`text-end ${signClass(change)}`}>
                    {fmt(change)}
                    <div className="small">
                      {change >= 0 ? '+' : ''}
                      {gainPct(inv).toFixed(2)}%
                    </div>
                  </td>
                  <td>
                    <div className="d-flex flex-column align-items-stretch gap-1">
                      <ButtonGroup size="sm">
                        <Button
                          as={Link}
                          to={`/investments/${inv.id}`}
                          variant="outline-success"
                          title="Project future outcomes for this investment"
                        >
                          Project
                        </Button>
                        <Button
                          variant="outline-primary"
                          onClick={() => openUpdateModal(inv)}
                          title="Record this investment's current value"
                        >
                          Update
                        </Button>
                        <Button
                          variant="outline-dark"
                          onClick={() => openAddModal(inv)}
                          title="Add more money to this investment"
                        >
                          Add
                        </Button>
                      </ButtonGroup>
                      <Button
                        variant="link"
                        size="sm"
                        className="text-danger p-0"
                        onClick={() => handleDeleteInvestment(inv.id)}
                        title="Delete investment"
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
        {investments.length > 0 && (
          <tfoot className="table-light">
            <tr className="fw-bold">
              <td colSpan={2}>Total</td>
              <td className="text-end">{fmt(totalInvested)}</td>
              <td colSpan={2}></td>
              <td className="text-end">{fmt(totalCurrent)}</td>
              <td></td>
              <td className={`text-end ${signClass(totalGain)}`}>{fmt(totalGain)}</td>
              <td></td>
            </tr>
          </tfoot>
        )}
      </Table>

      {/* ---- Update value modal ---- */}
      <Modal show={updateTarget !== null} onHide={() => setUpdateTarget(null)} centered>
        {updateTarget && (
          <Form onSubmit={confirmUpdate}>
            <Modal.Header closeButton>
              <Modal.Title>Update {updateTarget.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="text-secondary small">
                Record what this investment is worth now. Earlier values are kept, so
                the history stays available for projections and the Home graph.
              </p>

              <Form.Group className="mb-3" controlId="update-date">
                <Form.Label>As of date</Form.Label>
                <Form.Control
                  type="date"
                  min={updateTarget.date}
                  value={updateDate}
                  onChange={(e) => setUpdateDate(e.target.value)}
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="update-value">
                <Form.Label>Current total value</Form.Label>
                <InputGroup>
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    value={updateValue}
                    onChange={(e) => setUpdateValue(e.target.value)}
                  />
                </InputGroup>
                <Form.Text>
                  {fmtShares(totalShares(updateTarget))} shares —{' '}
                  {fmt(costBasis(updateTarget))} invested
                </Form.Text>
              </Form.Group>

              {/* Live readout of what this entry implies */}
              {updateValue !== '' && Number.isFinite(updateValueNum) && (
                <div className="d-flex justify-content-between border-top pt-2">
                  <span className="text-secondary">
                    {fmtPerShare(perShare(updateValueNum, totalShares(updateTarget)))} per share
                  </span>
                  <span
                    className={`fw-semibold ${signClass(
                      updateValueNum - costBasis(updateTarget),
                    )}`}
                  >
                    {fmt(updateValueNum - costBasis(updateTarget))} vs. invested
                  </span>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setUpdateTarget(null)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={!validUpdate}>
                Save Value
              </Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>

      {/* ---- Add to investment modal ---- */}
      <Modal show={addTarget !== null} onHide={() => setAddTarget(null)} centered>
        {addTarget && (
          <Form onSubmit={confirmContribution}>
            <Modal.Header closeButton>
              <Modal.Title>Add to {addTarget.name}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="text-secondary small">
                Buy more of this investment. The payment and shares are added to the
                existing totals, and the addition is recorded on the date below.
              </p>

              <Form.Group className="mb-3" controlId="add-date">
                <Form.Label>Date added</Form.Label>
                <Form.Control
                  type="date"
                  value={addDate}
                  onChange={(e) => setAddDate(e.target.value)}
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="add-payment">
                <Form.Label>Additional payment</Form.Label>
                <InputGroup>
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={addPayment}
                    onChange={(e) => setAddPayment(e.target.value)}
                  />
                </InputGroup>
              </Form.Group>

              <Form.Group className="mb-3" controlId="add-shares">
                <Form.Label>Shares purchased</Form.Label>
                <Form.Control
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={addShares}
                  onChange={(e) => setAddShares(e.target.value)}
                />
              </Form.Group>

              <Form.Group className="mb-3" controlId="add-per-share">
                <Form.Label>Paid per share</Form.Label>
                <Form.Control
                  type="text"
                  readOnly
                  tabIndex={-1}
                  className="bg-body-secondary fw-semibold"
                  value={contribution.preview === null ? '—' : fmtPerShare(contribution.preview)}
                />
              </Form.Group>

              {/* What the holding becomes once this is applied */}
              {contribution.valid && (
                <div className="border-top pt-2 small">
                  <div className="d-flex justify-content-between">
                    <span className="text-secondary">New total invested</span>
                    <span className="fw-semibold">
                      {fmt(costBasis(addTarget) + contribution.paymentNum)}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-secondary">New share count</span>
                    <span className="fw-semibold">
                      {fmtShares(totalShares(addTarget) + contribution.sharesNum)}
                    </span>
                  </div>
                  <div className="d-flex justify-content-between">
                    <span className="text-secondary">New avg cost / share</span>
                    <span className="fw-semibold">
                      {fmtPerShare(
                        perShare(
                          costBasis(addTarget) + contribution.paymentNum,
                          totalShares(addTarget) + contribution.sharesNum,
                        ),
                      )}
                    </span>
                  </div>
                </div>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setAddTarget(null)}>
                Cancel
              </Button>
              <Button variant="dark" type="submit" disabled={!canContribute}>
                Add to Investment
              </Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>
    </section>
  )
}

export default Investments
