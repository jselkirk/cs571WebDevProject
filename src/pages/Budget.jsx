import { useMemo, useState } from 'react'
import {
  Card,
  Row,
  Col,
  Form,
  InputGroup,
  Button,
  ButtonGroup,
  ToggleButton,
  Table,
  Modal,
} from 'react-bootstrap'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, signClass, parseLocalDate } from '../finance.js'
import { usePageTitle } from '../usePageTitle.js'
import { SignedMoney } from '../components/Money.jsx'
import DateText, { spokenDate } from '../components/DateText.jsx'

// Given an entry date and a grouping period, return a sortable key + display label.
function periodInfo(dateStr, period) {
  const date = parseLocalDate(dateStr)
  const y = date.getFullYear()
  const m = date.getMonth() + 1

  if (period === 'year') {
    return { key: String(y), label: String(y) }
  }

  if (period === 'month') {
    return {
      key: `${y}-${String(m).padStart(2, '0')}`,
      label: date.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
    }
  }

  // week: group by the Sunday that starts the week
  const start = new Date(date)
  start.setDate(date.getDate() - date.getDay())
  const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(
    start.getDate(),
  ).padStart(2, '0')}`
  const label = `Wk of ${start.toLocaleString('en-US', { month: 'short', day: 'numeric' })}`
  return { key, label }
}

const VIEWS = [
  { value: 'timeline', label: 'Timeline' },
  { value: 'spreadsheet', label: 'Spreadsheet' },
]
const PERIODS = [
  { value: 'year', label: 'Year' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
]

function Budget() {
  usePageTitle('Budget')

  const { categories, setCategories, entries, setEntries } = useFinance()
  const [category, setCategory] = useState(categories[0]?.name ?? '')
  const [date, setDate] = useState('')
  const [amount, setAmount] = useState('')

  const [view, setView] = useState('timeline') // 'timeline' | 'spreadsheet'
  const [period, setPeriod] = useState('month') // 'year' | 'month' | 'week'

  // Add-category modal state
  const [showAddModal, setShowAddModal] = useState(false)
  const [newCatName, setNewCatName] = useState('')
  const [newCatType, setNewCatType] = useState('spend')

  // Remove-category modal state
  const [showRemoveModal, setShowRemoveModal] = useState(false)
  const [removeTarget, setRemoveTarget] = useState('')

  // Announces additions and removals, which otherwise only show up as a silent
  // change somewhere further down the page.
  const [status, setStatus] = useState('')

  // The type ('income' | 'spend') of the currently selected category.
  const selectedType = categories.find((c) => c.name === category)?.type ?? 'spend'

  // Running total of every entry (spend entries are already stored negative).
  const balance = entries.reduce((sum, e) => sum + e.amount, 0)

  // ---- Add category (modal) ----
  function openAddModal() {
    setNewCatName('')
    setNewCatType('spend')
    setShowAddModal(true)
  }

  function confirmAddCategory(e) {
    e?.preventDefault()
    const trimmed = newCatName.trim()
    if (!trimmed) return
    const existing = categories.find((c) => c.name === trimmed)
    if (!existing) {
      setCategories((prev) => [...prev, { name: trimmed, type: newCatType }])
    }
    setCategory(trimmed)
    setShowAddModal(false)
    setStatus(
      existing
        ? `${trimmed} already exists and is now selected.`
        : `Added the ${newCatType} category ${trimmed}.`,
    )
  }

  // ---- Remove category (modal) ----
  function openRemoveModal() {
    if (categories.length === 0) return
    setRemoveTarget(category || categories[0].name)
    setShowRemoveModal(true)
  }

  function confirmRemoveCategory() {
    const remaining = categories.filter((c) => c.name !== removeTarget)
    setCategories(remaining)
    if (category === removeTarget) {
      setCategory(remaining[0]?.name ?? '')
    }
    setShowRemoveModal(false)
    setStatus(`Removed the category ${removeTarget}.`)
  }

  // ---- Add entry ----
  function handleAddEntry() {
    if (!category || !date || amount === '') return
    // Spend categories are recorded as negative regardless of what's typed.
    const magnitude = Math.abs(Number(amount))
    const signed = selectedType === 'spend' ? -magnitude : magnitude
    const entry = {
      id: `${date}-${category}-${entries.length}`,
      category,
      date,
      amount: signed,
    }
    setEntries((prev) => [...prev, entry])
    setDate('')
    setAmount('')
    setStatus(`Added ${fmt(signed)} to ${category} on ${spokenDate(date)}.`)
  }

  function handleDeleteEntry(id) {
    const gone = entries.find((e) => e.id === id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
    if (gone) setStatus(`Deleted the ${gone.category} entry from ${spokenDate(gone.date)}.`)
  }

  // Pivot the entries into a categories × time-periods grid for the spreadsheet view.
  const pivot = useMemo(() => {
    const rowCategories = Array.from(
      new Set([...categories.map((c) => c.name), ...entries.map((e) => e.category)]),
    )

    const periodLabels = new Map()
    const cells = new Map() // `${category}||${periodKey}` -> summed amount
    for (const e of entries) {
      const { key, label } = periodInfo(e.date, period)
      periodLabels.set(key, label)
      const cellKey = `${e.category}||${key}`
      cells.set(cellKey, (cells.get(cellKey) ?? 0) + e.amount)
    }
    const periodKeys = [...periodLabels.keys()].sort()

    return { rowCategories, periodKeys, periodLabels, cells }
  }, [categories, entries, period])

  const periodLabel = PERIODS.find((p) => p.value === period)?.label.toLowerCase() ?? period

  return (
    <section aria-labelledby="page-title">
      {/* Header: title on the left, current balance on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap mb-3">
        <h1 className="mb-0" id="page-title">
          Budget
        </h1>
        <div className="text-end">
          <h2 className="text-secondary small mb-0">Current Balance</h2>
          <p className={`fs-4 fw-bold mb-0 ${signClass(balance)}`}>
            <SignedMoney value={balance} context="current balance" />
          </p>
        </div>
      </div>

      {/* Live region for add/remove/delete, none of which move focus */}
      <p aria-live="polite" role="status" className="visually-hidden">
        {status}
      </p>

      {/* Control row: Category (dropdown + add/remove) | Date | Amount | Add Entry */}
      <Card className="mb-3">
        <Card.Body>
          <h2 className="visually-hidden">Add a budget entry</h2>
          <Row className="g-3 align-items-end">
            <Col xs={12} md="auto">
              <Form.Label htmlFor="category-select">Category</Form.Label>
              <InputGroup>
                <Form.Select
                  id="category-select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} · {c.type === 'income' ? 'Income' : 'Spend'}
                    </option>
                  ))}
                </Form.Select>
                <Button variant="outline-secondary" onClick={openAddModal}>
                  <span aria-hidden="true">+ </span>Add
                  <span className="visually-hidden"> a category</span>
                </Button>
                <Button
                  variant="outline-secondary"
                  onClick={openRemoveModal}
                  disabled={categories.length === 0}
                >
                  <span aria-hidden="true">− </span>Remove
                  <span className="visually-hidden"> a category</span>
                </Button>
              </InputGroup>
            </Col>

            <Col xs={6} md="auto">
              <Form.Label htmlFor="date-input">Date</Form.Label>
              <Form.Control
                id="date-input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Col>

            <Col xs={6} md="auto">
              <Form.Label htmlFor="amount-input">Amount</Form.Label>
              <InputGroup>
                {/* Sign indicator reflects the selected category's type. It is a
                    picture of the rule spelled out in amount-help, so it is
                    hidden rather than read as a stray "+" or "−". */}
                <InputGroup.Text
                  aria-hidden="true"
                  className={signClass(selectedType === 'spend' ? -1 : 1)}
                >
                  {selectedType === 'spend' ? '−' : '+'}
                </InputGroup.Text>
                <Form.Control
                  id="amount-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-describedby="amount-help"
                />
              </InputGroup>
              {/* The spoken equivalent of the +/− prefix, so it says nothing a
                  sighted user isn't already shown. Kept visually hidden: on
                  screen it would both stretch this auto-width column and, in a
                  row aligned on its bottom edge, lift this input above the
                  others. */}
              <span id="amount-help" className="visually-hidden">
                {category
                  ? `Enter a positive number. ${category} is ${
                      selectedType === 'spend'
                        ? 'a spend category, so this is recorded as a subtraction.'
                        : 'an income category, so this is recorded as an addition.'
                    }`
                  : 'Enter a positive number.'}
              </span>
            </Col>

            <Col xs={12} md="auto">
              <Button
                variant="success"
                onClick={handleAddEntry}
                disabled={!category || !date || amount === ''}
              >
                Add Entry
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* View toggle: Timeline | Spreadsheet (with year/month/week when in spreadsheet) */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <ButtonGroup aria-label="Choose how to display entries">
          {VIEWS.map((v) => (
            <ToggleButton
              key={v.value}
              id={`view-${v.value}`}
              type="radio"
              name="view"
              variant="outline-success"
              value={v.value}
              checked={view === v.value}
              onChange={(e) => setView(e.currentTarget.value)}
            >
              {v.label}
            </ToggleButton>
          ))}
        </ButtonGroup>

        {view === 'spreadsheet' && (
          <ButtonGroup aria-label="Group spreadsheet columns by">
            {PERIODS.map((p) => (
              <ToggleButton
                key={p.value}
                id={`period-${p.value}`}
                type="radio"
                name="period"
                variant="outline-secondary"
                value={p.value}
                checked={period === p.value}
                onChange={(e) => setPeriod(e.currentTarget.value)}
              >
                {p.label}
              </ToggleButton>
            ))}
          </ButtonGroup>
        )}
      </div>

      {/* Grid at the bottom — timeline list OR the categories × periods spreadsheet */}
      {view === 'timeline' ? (
        <Table striped bordered hover responsive>
          <caption className="visually-hidden">
            Every budget entry in the order it was added, {entries.length}{' '}
            {entries.length === 1 ? 'entry' : 'entries'} in total.
          </caption>
          <thead>
            <tr>
              <th scope="col">Category</th>
              <th scope="col">Date</th>
              <th scope="col" className="text-end">
                Amount
              </th>
              <th scope="col">
                <span className="visually-hidden">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={4} className="text-center text-muted fst-italic py-4">
                  No entries yet. Add one above to get started.
                </td>
              </tr>
            ) : (
              entries.map((entry) => (
                <tr key={entry.id}>
                  {/* The category names the row, so it is the row's header */}
                  <th scope="row" className="fw-normal">
                    {entry.category}
                  </th>
                  <td>
                    <DateText value={entry.date} />
                  </td>
                  <td className="text-end">
                    <SignedMoney value={entry.amount} />
                  </td>
                  <td className="text-center">
                    <Button
                      variant="link"
                      size="sm"
                      className="text-danger p-0"
                      onClick={() => handleDeleteEntry(entry.id)}
                      // "✕" alone is announced as "times" or skipped entirely,
                      // and every row's button would sound identical.
                      aria-label={`Delete the ${entry.category} entry of ${fmt(
                        entry.amount,
                      )} on ${spokenDate(entry.date)}`}
                    >
                      <span aria-hidden="true">✕</span>
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      ) : entries.length === 0 ? (
        <Table bordered>
          <tbody>
            <tr>
              <td className="text-center text-muted fst-italic py-4">
                No entries yet. Add one above to get started.
              </td>
            </tr>
          </tbody>
        </Table>
      ) : (
        <Table bordered hover responsive className="align-middle">
          <caption className="visually-hidden">
            Budget totals by category, one column per {periodLabel}, with row and column
            totals.
          </caption>
          <thead className="table-emphasis">
            <tr>
              <th scope="col">Category</th>
              {pivot.periodKeys.map((k) => (
                <th key={k} scope="col" className="text-end">
                  {pivot.periodLabels.get(k)}
                </th>
              ))}
              <th scope="col" className="text-end">
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            {pivot.rowCategories.map((cat) => {
              let rowTotal = 0
              return (
                <tr key={cat}>
                  <th scope="row" className="fw-semibold">
                    {cat}
                  </th>
                  {pivot.periodKeys.map((k) => {
                    const value = pivot.cells.get(`${cat}||${k}`)
                    if (value) rowTotal += value
                    return (
                      <td key={k} className="text-end">
                        {value ? <SignedMoney value={value} /> : ''}
                      </td>
                    )
                  })}
                  <td className="text-end fw-bold">
                    <SignedMoney value={rowTotal} context={`total for ${cat}`} />
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="table-emphasis">
            <tr className="fw-bold">
              <th scope="row">Total</th>
              {pivot.periodKeys.map((k) => {
                const colTotal = pivot.rowCategories.reduce(
                  (sum, cat) => sum + (pivot.cells.get(`${cat}||${k}`) ?? 0),
                  0,
                )
                return (
                  <td key={k} className="text-end">
                    <SignedMoney
                      value={colTotal}
                      context={`total for ${pivot.periodLabels.get(k)}`}
                    />
                  </td>
                )
              })}
              <td className="text-end">
                <SignedMoney value={balance} context="overall total" />
              </td>
            </tr>
          </tfoot>
        </Table>
      )}

      {/* ---- Add category modal ---- */}
      <Modal
        show={showAddModal}
        onHide={() => setShowAddModal(false)}
        centered
        aria-labelledby="add-category-title"
      >
        <Form onSubmit={confirmAddCategory}>
          <Modal.Header closeButton>
            <Modal.Title id="add-category-title">Add Category</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="new-category-name">
              <Form.Label>Category name</Form.Label>
              <Form.Control
                autoFocus
                type="text"
                placeholder="e.g. Freelance, Car Payment"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
              />
            </Form.Group>
            {/* A fieldset/legend so the pair is announced as one question
                rather than two unrelated radio buttons */}
            <fieldset>
              <legend className="form-label fs-6">Type</legend>
              <Form.Check
                inline
                type="radio"
                name="new-cat-type"
                id="new-cat-income"
                label="Income (positive)"
                checked={newCatType === 'income'}
                onChange={() => setNewCatType('income')}
              />
              <Form.Check
                inline
                type="radio"
                name="new-cat-type"
                id="new-cat-spend"
                label="Spend (negative)"
                checked={newCatType === 'spend'}
                onChange={() => setNewCatType('spend')}
              />
            </fieldset>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button variant="success" type="submit" disabled={!newCatName.trim()}>
              Add Category
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ---- Remove category modal ---- */}
      <Modal
        show={showRemoveModal}
        onHide={() => setShowRemoveModal(false)}
        centered
        aria-labelledby="remove-category-title"
      >
        <Modal.Header closeButton>
          <Modal.Title id="remove-category-title">Remove Category</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group controlId="remove-category-select">
            <Form.Label>Select a category to remove</Form.Label>
            <Form.Select
              value={removeTarget}
              onChange={(e) => setRemoveTarget(e.target.value)}
              aria-describedby="remove-category-help"
            >
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} · {c.type === 'income' ? 'Income' : 'Spend'}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <p className="text-muted small mt-2 mb-0" id="remove-category-help">
            Existing entries under this category will remain in the grid.
          </p>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowRemoveModal(false)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirmRemoveCategory} disabled={!removeTarget}>
            Remove
          </Button>
        </Modal.Footer>
      </Modal>
    </section>
  )
}

export default Budget
