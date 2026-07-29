import { useRef, useState } from 'react'
import { Card, Button, ButtonGroup, Modal, Alert, Spinner } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, signClass, parseLocalDate } from '../finance.js'
import { portfolioValueAsOf } from '../investments.js'
import { SHEET_NAMES, downloadWorkbook, readWorkbook } from '../workbook.js'

// The two lines on the chart, keyed by the `dataKey` the legend reports on click.
const LINES = [
  { key: 'total', name: 'Budget balance', color: '#198754' },
  { key: 'investments', name: 'Investments', color: '#0d6efd' },
]

// Cumulative budget balance and portfolio value at the end of each of the last
// `months` months. Portfolio value uses each investment's most recent recorded
// snapshot as of that month, which is why past values are kept on update.
function buildHistory(entries, investments, months = 6) {
  const now = new Date()
  const points = []
  for (let i = months - 1; i >= 0; i--) {
    // Last moment of the month that is `i` months before the current one.
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999)
    const total = entries.reduce(
      (sum, e) => (parseLocalDate(e.date) <= end ? sum + e.amount : sum),
      0,
    )
    points.push({
      label: end.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
      total,
      investments: portfolioValueAsOf(investments, end),
    })
  }
  return points
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

// One line per slice for the import summary, so a tab that couldn't be read is
// reported as left alone rather than counted as zero.
function importSummary({ categories, entries, investments, loans }) {
  // Investments and loans both count as records-plus-history-rows.
  const detail = (name, list) => {
    if (list === null) return `${name}: left unchanged`
    const rows = list.reduce((sum, item) => sum + item.history.length, 0)
    return `${name}: ${plural(list.length, 'record', 'records')}, ${plural(rows, 'row', 'rows')}`
  }

  return [
    entries === null
      ? `${SHEET_NAMES.budget}: left unchanged`
      : `${SHEET_NAMES.budget}: ${plural(entries.length, 'entry', 'entries')} across ` +
        `${plural(categories.length, 'category', 'categories')}`,
    detail(SHEET_NAMES.investments, investments),
    detail(SHEET_NAMES.loans, loans),
  ]
}

function Home() {
  const {
    categories,
    setCategories,
    entries,
    setEntries,
    investments,
    setInvestments,
    loans,
    setLoans,
  } = useFinance()
  const balance = entries.reduce((sum, e) => sum + e.amount, 0)
  const history = buildHistory(entries, investments, 6)

  // Lines the user has clicked off in the legend, by dataKey.
  const [hidden, setHidden] = useState({})

  // Import/export state: `busy` names the running action, `pending` holds a
  // parsed workbook waiting for the user to confirm the overwrite.
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [pending, setPending] = useState(null)
  const fileInput = useRef(null)

  async function handleExport() {
    setBusy('export')
    setError(null)
    try {
      await downloadWorkbook({ categories, entries, investments, loans })
    } catch (e) {
      setError(`Export failed: ${e.message}`)
    } finally {
      setBusy(null)
    }
  }

  async function handleFileChosen(e) {
    const file = e.target.files?.[0]
    // Clear the input so picking the same file again still fires a change event.
    e.target.value = ''
    if (!file) return
    setBusy('import')
    setError(null)
    try {
      setPending({ ...(await readWorkbook(file)), fileName: file.name })
    } catch (err) {
      setError(
        `Could not read "${file.name}". It needs to be an .xlsx workbook — ${err.message}`,
      )
    } finally {
      setBusy(null)
    }
  }

  // Only the slices that came back from a readable tab are replaced.
  function applyImport() {
    if (pending.categories !== null) setCategories(pending.categories)
    if (pending.entries !== null) setEntries(pending.entries)
    if (pending.investments !== null) setInvestments(pending.investments)
    if (pending.loans !== null) setLoans(pending.loans)
    setPending(null)
  }

  const nothingToImport =
    pending !== null &&
    pending.entries === null &&
    pending.investments === null &&
    pending.loans === null

  // Recharts hands the clicked legend entry over; read its dataKey defensively,
  // since the payload has carried it at either level across versions.
  function toggleLine(entry) {
    const key = typeof entry === 'string' ? entry : (entry?.dataKey ?? entry?.payload?.dataKey)
    if (!key) return
    setHidden((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <section>
      {/* Header: title on the left, workbook import/export on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
        <h1 className="mb-0">Welcome to Your Personal Finance Dashboard</h1>
        <ButtonGroup>
          <Button
            variant="outline-primary"
            onClick={() => fileInput.current?.click()}
            disabled={busy !== null}
            title="Load budget, investment, and loan data from an Excel workbook"
          >
            {busy === 'import' ? (
              <Spinner as="span" animation="border" size="sm" role="status" />
            ) : (
              'Import'
            )}
          </Button>
          <Button
            variant="outline-success"
            onClick={handleExport}
            disabled={busy !== null}
            title="Save all data to an Excel workbook — one tab per page"
          >
            {busy === 'export' ? (
              <Spinner as="span" animation="border" size="sm" role="status" />
            ) : (
              'Export'
            )}
          </Button>
        </ButtonGroup>
        {/* Driven by the Import button so the file picker itself stays hidden */}
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx"
          className="d-none"
          onChange={handleFileChosen}
        />
      </div>

      <p className="text-secondary">
        Track your budget, investments, and loans all in one place. Use the menu
        above to navigate between sections.
      </p>

      {error && (
        <Alert variant="danger" dismissible onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Current balance */}
      <Card className="mb-4">
        <Card.Body className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <div className="text-secondary">Current Balance</div>
            <div className={`display-6 fw-bold ${signClass(balance)}`}>{fmt(balance)}</div>
          </div>
          <Button as={Link} to="/budget" variant="outline-success">
            Go to Budget
          </Button>
        </Card.Body>
      </Card>

      {/* Total value over time (default: end-of-month totals for the last 6 months) */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3">
            Total Value — Last 6 Months
          </Card.Title>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer>
              <LineChart data={history} margin={{ top: 8, right: 20, bottom: 4, left: 8 }}>
                <CartesianGrid stroke="#e9ecef" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: '#dee2e6' }}
                  tick={{ fill: '#6c757d', fontSize: 12 }}
                />
                <YAxis
                  width={80}
                  tickFormatter={fmt}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#6c757d', fontSize: 12 }}
                />
                <Tooltip
                  formatter={(value, name) => [fmt(value), name]}
                  labelStyle={{ color: '#212529' }}
                />
                {/* Clicking a legend entry hides or restores its line */}
                <Legend
                  onClick={toggleLine}
                  wrapperStyle={{ cursor: 'pointer', userSelect: 'none' }}
                  // `inactive` is the hidden flag coming back from the Line, and
                  // recharts already greys the label — this just strikes it out.
                  formatter={(value, entry) => (
                    <span style={{ textDecoration: entry.inactive ? 'line-through' : 'none' }}>
                      {value}
                    </span>
                  )}
                />
                {LINES.map((line) => (
                  <Line
                    key={line.key}
                    type="monotone"
                    dataKey={line.key}
                    name={line.name}
                    stroke={line.color}
                    strokeWidth={2}
                    dot={{ r: 3, fill: line.color }}
                    activeDot={{ r: 5 }}
                    hide={!!hidden[line.key]}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card.Body>
      </Card>

      {/* ---- Import confirmation: replacing everything is worth a look first ---- */}
      <Modal show={pending !== null} onHide={() => setPending(null)} centered>
        {pending && (
          <>
            <Modal.Header closeButton>
              <Modal.Title>Import workbook</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="text-secondary small mb-2">
                Read from <strong>{pending.fileName}</strong>:
              </p>
              <ul className="mb-3">
                {importSummary(pending).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>

              {pending.warnings.length > 0 && (
                <Alert variant="warning" className="small mb-3">
                  <div className="fw-semibold mb-1">
                    {pending.warnings.length}{' '}
                    {pending.warnings.length === 1 ? 'problem' : 'problems'} in the workbook:
                  </div>
                  <ul className="mb-0 ps-3">
                    {pending.warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </Alert>
              )}

              {nothingToImport ? (
                <p className="mb-0">
                  Nothing in this workbook could be read, so your current data will be left
                  alone.
                </p>
              ) : (
                <p className="mb-0">
                  This <strong>replaces</strong> the data currently in the app. Anything you
                  haven&apos;t exported will be lost.
                </p>
              )}
            </Modal.Body>
            <Modal.Footer>
              <Button variant="secondary" onClick={() => setPending(null)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={applyImport} disabled={nothingToImport}>
                Replace Data
              </Button>
            </Modal.Footer>
          </>
        )}
      </Modal>
    </section>
  )
}

export default Home
