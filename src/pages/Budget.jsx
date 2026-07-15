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
  }

  function handleDeleteEntry(id) {
    setEntries((prev) => prev.filter((e) => e.id !== id))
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

  return (
    <section>
      {/* Header: title on the left, current balance on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap mb-3">
        <h1 className="mb-0">Budget</h1>
        <div className="text-end">
          <div className="text-secondary small">Current Balance</div>
          <div className={`fs-4 fw-bold ${signClass(balance)}`}>{fmt(balance)}</div>
        </div>
      </div>

      {/* Control row: Category (dropdown + add/remove) | Date | Amount | Add Entry */}
      <Card className="mb-3">
        <Card.Body>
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
                <Button
                  variant="outline-secondary"
                  onClick={openAddModal}
                  title="Add category"
                >
                  + Add
                </Button>
                <Button
                  variant="outline-secondary"
                  onClick={openRemoveModal}
                  title="Remove a category"
                  disabled={categories.length === 0}
                >
                  − Remove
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
                {/* Sign indicator reflects the selected category's type */}
                <InputGroup.Text className={signClass(selectedType === 'spend' ? -1 : 1)}>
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
                />
              </InputGroup>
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
        <ButtonGroup>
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
          <ButtonGroup>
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
          <thead>
            <tr>
              <th>Category</th>
              <th>Date</th>
              <th className="text-end">Amount</th>
              <th aria-label="Actions"></th>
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
                  <td>{entry.category}</td>
                  <td>{entry.date}</td>
                  <td className={`text-end ${signClass(entry.amount)}`}>
                    {fmt(entry.amount)}
                  </td>
                  <td className="text-center">
                    <Button
                      variant="link"
                      size="sm"
                      className="text-danger p-0"
                      onClick={() => handleDeleteEntry(entry.id)}
                      title="Delete entry"
                    >
                      ✕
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
          <thead className="table-light">
            <tr>
              <th>Category</th>
              {pivot.periodKeys.map((k) => (
                <th key={k} className="text-end">
                  {pivot.periodLabels.get(k)}
                </th>
              ))}
              <th className="text-end">Total</th>
            </tr>
          </thead>
          <tbody>
            {pivot.rowCategories.map((cat) => {
              let rowTotal = 0
              return (
                <tr key={cat}>
                  <td className="fw-semibold">{cat}</td>
                  {pivot.periodKeys.map((k) => {
                    const value = pivot.cells.get(`${cat}||${k}`)
                    if (value) rowTotal += value
                    return (
                      <td key={k} className={`text-end ${value ? signClass(value) : ''}`}>
                        {value ? fmt(value) : ''}
                      </td>
                    )
                  })}
                  <td className={`text-end fw-bold ${signClass(rowTotal)}`}>{fmt(rowTotal)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot className="table-light">
            <tr className="fw-bold">
              <td>Total</td>
              {pivot.periodKeys.map((k) => {
                const colTotal = pivot.rowCategories.reduce(
                  (sum, cat) => sum + (pivot.cells.get(`${cat}||${k}`) ?? 0),
                  0,
                )
                return (
                  <td key={k} className={`text-end ${signClass(colTotal)}`}>
                    {fmt(colTotal)}
                  </td>
                )
              })}
              <td className={`text-end ${signClass(balance)}`}>{fmt(balance)}</td>
            </tr>
          </tfoot>
        </Table>
      )}

      {/* ---- Add category modal ---- */}
      <Modal show={showAddModal} onHide={() => setShowAddModal(false)} centered>
        <Form onSubmit={confirmAddCategory}>
          <Modal.Header closeButton>
            <Modal.Title>Add Category</Modal.Title>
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
            <Form.Group>
              <Form.Label className="d-block">Type</Form.Label>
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
            </Form.Group>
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
      <Modal show={showRemoveModal} onHide={() => setShowRemoveModal(false)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Remove Category</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group controlId="remove-category-select">
            <Form.Label>Select a category to remove</Form.Label>
            <Form.Select
              value={removeTarget}
              onChange={(e) => setRemoveTarget(e.target.value)}
            >
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} · {c.type === 'income' ? 'Income' : 'Spend'}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <p className="text-muted small mt-2 mb-0">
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
