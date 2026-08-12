import { useRef, useState } from 'react'
import { Card, Button, ButtonGroup, Modal, Alert, Spinner } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, signClass, parseLocalDate } from '../finance.js'
import { portfolioValueAsOf } from '../investments.js'
import { SHEET_NAMES, downloadWorkbook, readWorkbook } from '../workbook.js'
import { usePageTitle } from '../usePageTitle.js'
import { chartTheme } from '../palette.js'
import { useTheme } from '../ThemeContext.jsx'
import ChartFigure from '../components/ChartFigure.jsx'
import { Money, SignedMoney } from '../components/Money.jsx'

// The two lines on the chart. Each carries its own dash pattern as well as its
// own colour, so the pair is still tellable apart in greyscale. Built per
// render because the colours differ between the light and dark themes.
const buildLines = (chart) => [
  { key: 'total', name: 'Budget balance', ...chart.series.primary },
  { key: 'investments', name: 'Investments', ...chart.series.secondary },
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

// Spoken summary of the chart, so the shape of the trend is available without
// reading the table underneath it.
function chartSummary(history) {
  if (history.length === 0) return 'Line chart with no data yet.'
  const first = history[0]
  const last = history[history.length - 1]
  const trend = (from, to) => (to > from ? 'rising' : to < from ? 'falling' : 'flat')
  return (
    `Line chart of budget balance and investment value at the end of each of the last ` +
    `${history.length} months, ${first.label} to ${last.label}. ` +
    `Budget balance ${trend(first.total, last.total)} from ${fmt(first.total)} to ` +
    `${fmt(last.total)}. Investments ${trend(first.investments, last.investments)} from ` +
    `${fmt(first.investments)} to ${fmt(last.investments)}.`
  )
}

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
  usePageTitle('Home')

  const { theme } = useTheme()
  const chart = chartTheme(theme)
  const LINES = buildLines(chart)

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
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(null)
  const fileInput = useRef(null)

  async function handleExport() {
    setBusy('export')
    setError(null)
    setStatus('Building the workbook…')
    try {
      await downloadWorkbook({ categories, entries, investments, loans })
      setStatus('Workbook downloaded.')
    } catch (e) {
      setError(`Export failed: ${e.message}`)
      setStatus('')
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
    setStatus(`Reading ${file.name}…`)
    try {
      setPending({ ...(await readWorkbook(file)), fileName: file.name })
      setStatus('Workbook read. Confirm the import in the dialog.')
    } catch (err) {
      setError(
        `Could not read "${file.name}". It needs to be an .xlsx workbook — ${err.message}`,
      )
      setStatus('')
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
    setStatus('Data replaced from the workbook.')
  }

  const nothingToImport =
    pending !== null &&
    pending.entries === null &&
    pending.investments === null &&
    pending.loans === null

  function toggleLine(key) {
    setHidden((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  return (
    <section aria-labelledby="page-title">
      {/* Header: title on the left, workbook import/export on the right */}
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
        <h1 className="mb-0" id="page-title">
          Personal Finance Dashboard
        </h1>
        <ButtonGroup aria-label="Workbook import and export">
          <Button
            variant="outline-primary"
            onClick={() => fileInput.current?.click()}
            disabled={busy !== null}
            aria-busy={busy === 'import'}
            // The visible label stays put while the spinner runs, so the
            // button never loses its accessible name mid-action.
            aria-describedby="workbook-help"
          >
            {busy === 'import' && (
              <Spinner as="span" animation="border" size="sm" aria-hidden="true" className="me-2" />
            )}
            Import
          </Button>
          <Button
            variant="outline-success"
            onClick={handleExport}
            disabled={busy !== null}
            aria-busy={busy === 'export'}
            aria-describedby="workbook-help"
          >
            {busy === 'export' && (
              <Spinner as="span" animation="border" size="sm" aria-hidden="true" className="me-2" />
            )}
            Export
          </Button>
        </ButtonGroup>
        <p id="workbook-help" className="visually-hidden">
          Import loads budget, investment, and loan data from an Excel workbook, replacing
          what is in the app. Export saves everything to an Excel workbook, one tab per page.
        </p>
        {/* Driven by the Import button so the file picker itself stays hidden.
            display:none already keeps it out of the tab order and the
            accessibility tree; the label is here for anything that finds it. */}
        <input
          ref={fileInput}
          type="file"
          accept=".xlsx"
          className="d-none"
          aria-hidden="true"
          tabIndex={-1}
          aria-label="Choose an Excel workbook to import"
          onChange={handleFileChosen}
        />
      </div>

      <br></br>

      {/* Progress and completion of import/export, announced without stealing focus */}
      <p aria-live="polite" role="status" className="visually-hidden">
        {status}
      </p>

      {/* role="alert" so a failure interrupts rather than waiting to be found */}
      {error && (
        <Alert variant="danger" role="alert" dismissible onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Current balance */}
      <Card className="mb-4">
        <Card.Body className="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            <h2 className="text-secondary h6 mb-0" id="balance-label">
              Current Balance
            </h2>
            <p className={`display-6 fw-bold mb-0 ${signClass(balance)}`}>
              <SignedMoney value={balance} context="current balance" />
            </p>
          </div>
          <Button as={Link} to="/budget" variant="outline-success">
            Go to Budget
          </Button>
        </Card.Body>
      </Card>

      {/* Total value over time (default: end-of-month totals for the last 6 months) */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3" id="history-chart-title">
            Total Value — Last 6 Months
          </Card.Title>

          {/* Recharts' own legend only responds to a mouse click. These are real
              buttons: reachable by keyboard, and their pressed state is
              announced. The swatch repeats each line's dash pattern. */}
          <div
            className="d-flex flex-wrap gap-3 mb-2"
            role="group"
            aria-label="Show or hide chart lines"
          >
            {LINES.map((line) => {
              const shown = !hidden[line.key]
              return (
                <button
                  key={line.key}
                  type="button"
                  className="btn btn-sm btn-link text-decoration-none p-0 series-toggle"
                  aria-pressed={shown}
                  onClick={() => toggleLine(line.key)}
                >
                  <span
                    aria-hidden="true"
                    className="series-swatch"
                    style={{
                      borderTopColor: line.color,
                      borderTopStyle: line.dash ? 'dashed' : 'solid',
                    }}
                  />
                  <span className="series-label">{line.name}</span>
                </button>
              )
            })}
          </div>

          <ChartFigure
            height={300}
            description={chartSummary(history)}
            tableCaption="Budget balance and investment value at the end of each of the last 6 months"
            columns={[
              { key: 'label', label: 'Month' },
              { key: 'total', label: 'Budget balance', numeric: true },
              { key: 'investments', label: 'Investments', numeric: true },
            ]}
            rows={history.map((point) => ({
              key: point.label,
              cells: [
                point.label,
                <Money key="total" value={point.total} />,
                <Money key="investments" value={point.investments} />,
              ],
            }))}
          >
            <LineChart data={history} margin={{ top: 8, right: 20, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={{ stroke: chart.axisLine }}
                tick={chart.tick}
              />
              <YAxis
                width={80}
                tickFormatter={fmt}
                tickLine={false}
                axisLine={false}
                tick={chart.tick}
              />
              <Tooltip
                formatter={(value, name) => [fmt(value), name]}
                contentStyle={chart.tooltip}
                labelStyle={{ color: chart.tooltipText }}
                itemStyle={{ color: chart.tooltipText }}
              />
              {LINES.map((line) => (
                <Line
                  key={line.key}
                  type="monotone"
                  dataKey={line.key}
                  name={line.name}
                  stroke={line.color}
                  strokeWidth={2}
                  strokeDasharray={line.dash}
                  dot={{ r: 3, fill: line.color }}
                  activeDot={{ r: 5 }}
                  hide={!!hidden[line.key]}
                />
              ))}
            </LineChart>
          </ChartFigure>
        </Card.Body>
      </Card>

      {/* ---- Import confirmation: replacing everything is worth a look first ---- */}
      <Modal
        show={pending !== null}
        onHide={() => setPending(null)}
        centered
        aria-labelledby="import-modal-title"
      >
        {pending && (
          <>
            <Modal.Header closeButton>
              <Modal.Title id="import-modal-title">Import workbook</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              <p className="text-secondary small mb-2" id="import-source">
                Read from <strong>{pending.fileName}</strong>:
              </p>
              <ul className="mb-3" aria-describedby="import-source">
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
