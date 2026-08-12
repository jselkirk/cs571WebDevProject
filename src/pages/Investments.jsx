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
import { usePageTitle } from '../usePageTitle.js'
import { Money, SignedMoney, SignedPercent } from '../components/Money.jsx'
import DateText, { spokenDate } from '../components/DateText.jsx'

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
  usePageTitle('Investments')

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

  // Table changes happen well below the control that caused them, so they are
  // announced rather than left to be discovered.
  const [status, setStatus] = useState('')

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
    const trimmed = name.trim()
    setInvestments((prev) => [
      ...prev,
      {
        id: newId(),
        name: trimmed,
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
    setStatus(
      `Added ${trimmed}: ${fmt(newInvestment.paymentNum)} for ` +
        `${fmtShares(newInvestment.sharesNum)} shares on ${spokenDate(date)}.`,
    )
    setName('')
    setPayment('')
    setShares('')
    setDate('')
  }

  function handleDeleteInvestment(id) {
    const gone = investments.find((inv) => inv.id === id)
    setInvestments((prev) => prev.filter((inv) => inv.id !== id))
    if (gone) setStatus(`Deleted the investment ${gone.name}.`)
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
    setStatus(
      `Recorded ${updateTarget.name} at ${fmt(updateValueNum)} as of ${spokenDate(updateDate)}.`,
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
    setStatus(
      `Added ${fmt(contribution.paymentNum)} and ${fmtShares(contribution.sharesNum)} ` +
        `shares to ${addTarget.name}.`,
    )
    setAddTarget(null)
  }

  return (
    <section aria-labelledby="page-title">
      {/* Header: title on the left, portfolio totals on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-3">
        <h1 className="mb-0" id="page-title">
          Investments
        </h1>
        {/* A definition list, so each figure is announced with the label it
            belongs to instead of as a loose run of numbers. */}
        <dl className="d-flex gap-4 text-end mb-0">
          <div>
            <dt className="text-secondary small fw-normal">Total Invested</dt>
            <dd className="fs-4 fw-bold mb-0">
              <Money value={totalInvested} />
            </dd>
          </div>
          <div>
            <dt className="text-secondary small fw-normal">Current Value</dt>
            <dd className="fs-4 fw-bold mb-0">
              <Money value={totalCurrent} />
            </dd>
          </div>
          <div>
            <dt className="text-secondary small fw-normal">Gain / Loss</dt>
            <dd className={`fs-4 fw-bold mb-0 ${signClass(totalGain)}`}>
              <SignedMoney value={totalGain} />
            </dd>
          </div>
        </dl>
      </div>

      <p aria-live="polite" role="status" className="visually-hidden">
        {status}
      </p>

      {/* New-investment form */}
      <Card className="mb-3">
        <Card.Body>
          <h2 className="visually-hidden">Add an investment</h2>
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
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    id="investment-payment"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={payment}
                    onChange={(e) => setPayment(e.target.value)}
                    aria-describedby="investment-payment-help"
                  />
                </InputGroup>
                <span id="investment-payment-help" className="visually-hidden">
                  Amount in US dollars.
                </span>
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
                {/* Read-only: derived from the two fields above, never typed in.
                    Left in the tab order so the derived figure can actually be
                    reached and read — readOnly already blocks editing. */}
                <Form.Control
                  id="investment-per-share"
                  type="text"
                  readOnly
                  className="bg-body-secondary fw-semibold"
                  aria-describedby="investment-per-share-help"
                  value={newInvestment.preview === null ? '—' : fmtPerShare(newInvestment.preview)}
                />
                <span id="investment-per-share-help" className="visually-hidden">
                  Calculated from the payment and share count. Not editable.
                </span>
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
      <h2 className="visually-hidden">Holdings</h2>
      <Table striped bordered hover responsive className="align-middle">
        <caption className="visually-hidden">
          Every investment held, with cost basis, current value, and gain or loss.{' '}
          {investments.length} {investments.length === 1 ? 'holding' : 'holdings'}.
        </caption>
        <thead>
          <tr>
            <th scope="col">Investment</th>
            <th scope="col">Purchased</th>
            <th scope="col" className="text-end">
              Total Invested
            </th>
            <th scope="col" className="text-end">
              Shares
            </th>
            <th scope="col" className="text-end">
              Avg Cost / Share
            </th>
            <th scope="col" className="text-end">
              Current Value
            </th>
            <th scope="col" className="text-end">
              Value per Share
            </th>
            <th scope="col" className="text-end">
              Gain / Loss
            </th>
            <th scope="col" className="text-center">
              Actions
            </th>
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
                  <th scope="row" className="fw-semibold">
                    {inv.name}
                  </th>
                  <td>
                    <DateText value={inv.date} />
                    {/* Flag that this holding was built up over multiple buys */}
                    {contributions > 0 && (
                      <div className="text-secondary small">
                        +{contributions} later {contributions === 1 ? 'addition' : 'additions'}
                      </div>
                    )}
                  </td>
                  <td className="text-end">
                    <Money value={basis} />
                  </td>
                  <td className="text-end">{fmtShares(sharesHeld)}</td>
                  <td className="text-end">{fmtPerShare(perShare(basis, sharesHeld))}</td>
                  <td className="text-end">
                    <Money value={value} />
                    {/* Surface when this value is from, so a stale figure is obvious */}
                    {lastEvent.date !== inv.date && (
                      <div className="text-secondary small">
                        as of <DateText value={lastEvent.date} />
                      </div>
                    )}
                  </td>
                  <td className="text-end">{fmtPerShare(perShare(value, sharesHeld))}</td>
                  <td className="text-end">
                    <SignedMoney value={change} />
                    <div className="small">
                      <SignedPercent value={gainPct(inv)} />
                    </div>
                  </td>
                  <td>
                    <div className="d-flex flex-column align-items-stretch gap-1">
                      {/* Every row has the same three buttons, so each needs the
                          holding's name in its label to be told apart. */}
                      <ButtonGroup size="sm" aria-label={`Actions for ${inv.name}`}>
                        <Button
                          as={Link}
                          to={`/investments/${inv.id}`}
                          variant="outline-success"
                          aria-label={`Project future outcomes for ${inv.name}`}
                        >
                          Project
                        </Button>
                        <Button
                          variant="outline-primary"
                          onClick={() => openUpdateModal(inv)}
                          aria-label={`Record the current value of ${inv.name}`}
                        >
                          Update
                        </Button>
                        <Button
                          variant="outline-dark"
                          onClick={() => openAddModal(inv)}
                          aria-label={`Add more money to ${inv.name}`}
                        >
                          Add
                        </Button>
                      </ButtonGroup>
                      <Button
                        variant="link"
                        size="sm"
                        className="text-danger p-0"
                        onClick={() => handleDeleteInvestment(inv.id)}
                        aria-label={`Delete the investment ${inv.name}`}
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
        {investments.length > 0 && (
          <tfoot className="table-emphasis">
            <tr className="fw-bold">
              <th scope="row" colSpan={2}>
                Total
              </th>
              <td className="text-end">
                <Money value={totalInvested} />
              </td>
              <td colSpan={2}></td>
              <td className="text-end">
                <Money value={totalCurrent} />
              </td>
              <td></td>
              <td className="text-end">
                <SignedMoney value={totalGain} />
              </td>
              <td></td>
            </tr>
          </tfoot>
        )}
      </Table>

      {/* ---- Update value modal ---- */}
      <Modal
        show={updateTarget !== null}
        onHide={() => setUpdateTarget(null)}
        centered
        aria-labelledby="update-value-title"
      >
        {updateTarget && (
          <Form onSubmit={confirmUpdate}>
            <Modal.Header closeButton>
              <Modal.Title id="update-value-title">Update {updateTarget.name}</Modal.Title>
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
                  aria-describedby="update-date-help"
                />
                <Form.Text id="update-date-help">
                  On or after {spokenDate(updateTarget.date)}, when the investment was
                  first purchased.
                </Form.Text>
              </Form.Group>

              <Form.Group className="mb-3" controlId="update-value">
                <Form.Label>Current total value</Form.Label>
                <InputGroup>
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    value={updateValue}
                    onChange={(e) => setUpdateValue(e.target.value)}
                    aria-describedby="update-value-help"
                  />
                </InputGroup>
                <Form.Text id="update-value-help">
                  {fmtShares(totalShares(updateTarget))} shares —{' '}
                  {fmt(costBasis(updateTarget))} invested
                </Form.Text>
              </Form.Group>

              {/* Live readout of what this entry implies */}
              {updateValue !== '' && Number.isFinite(updateValueNum) && (
                <div className="d-flex justify-content-between border-top pt-2" aria-live="polite">
                  <span className="text-secondary">
                    {fmtPerShare(perShare(updateValueNum, totalShares(updateTarget)))} per share
                  </span>
                  <span className="fw-semibold">
                    <SignedMoney
                      value={updateValueNum - costBasis(updateTarget)}
                      context="compared with the amount invested"
                    />
                    <span aria-hidden="true"> vs. invested</span>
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
      <Modal
        show={addTarget !== null}
        onHide={() => setAddTarget(null)}
        centered
        aria-labelledby="add-to-investment-title"
      >
        {addTarget && (
          <Form onSubmit={confirmContribution}>
            <Modal.Header closeButton>
              <Modal.Title id="add-to-investment-title">Add to {addTarget.name}</Modal.Title>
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
                  <InputGroup.Text aria-hidden="true">$</InputGroup.Text>
                  <Form.Control
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={addPayment}
                    onChange={(e) => setAddPayment(e.target.value)}
                    aria-describedby="add-payment-help"
                  />
                </InputGroup>
                <span id="add-payment-help" className="visually-hidden">
                  Amount in US dollars.
                </span>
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
                  className="bg-body-secondary fw-semibold"
                  aria-describedby="add-per-share-help"
                  value={contribution.preview === null ? '—' : fmtPerShare(contribution.preview)}
                />
                <span id="add-per-share-help" className="visually-hidden">
                  Calculated from the payment and share count. Not editable.
                </span>
              </Form.Group>

              {/* What the holding becomes once this is applied */}
              {contribution.valid && (
                <dl className="border-top pt-2 small mb-0" aria-live="polite">
                  <div className="d-flex justify-content-between">
                    <dt className="text-secondary fw-normal">New total invested</dt>
                    <dd className="fw-semibold mb-0">
                      <Money value={costBasis(addTarget) + contribution.paymentNum} />
                    </dd>
                  </div>
                  <div className="d-flex justify-content-between">
                    <dt className="text-secondary fw-normal">New share count</dt>
                    <dd className="fw-semibold mb-0">
                      {fmtShares(totalShares(addTarget) + contribution.sharesNum)}
                    </dd>
                  </div>
                  <div className="d-flex justify-content-between">
                    <dt className="text-secondary fw-normal">New avg cost / share</dt>
                    <dd className="fw-semibold mb-0">
                      {fmtPerShare(
                        perShare(
                          costBasis(addTarget) + contribution.paymentNum,
                          totalShares(addTarget) + contribution.sharesNum,
                        ),
                      )}
                    </dd>
                  </div>
                </dl>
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
