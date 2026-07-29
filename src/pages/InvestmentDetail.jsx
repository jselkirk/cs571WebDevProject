import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, Row, Col, Form, InputGroup, Button, Table, Badge } from 'react-bootstrap'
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
import { fmt, signClass } from '../finance.js'
import {
  PERIOD_UNITS,
  basisAsOf,
  buys,
  costBasis,
  currentValue,
  fmtPerShare,
  fmtShares,
  gain,
  gainPct,
  latestEvent,
  perShare,
  projectSeries,
  sharesAsOf,
  totalShares,
  valueSeries,
} from '../investments.js'

// Enough periods to be useful without rendering thousands of chart points.
const MAX_PERIODS = 120

function InvestmentDetail() {
  const { id } = useParams()
  const { investments } = useFinance()
  const investment = investments.find((inv) => inv.id === id)

  // Projection controls: `rate`% compounded per `unit`, for `periods` units.
  const [rate, setRate] = useState('7')
  const [unit, setUnit] = useState('years')
  const [periods, setPeriods] = useState('10')

  const rateNum = Number(rate)
  const periodsNum = Number(periods)
  const validRate = rate !== '' && Number.isFinite(rateNum)
  const validPeriods =
    periods !== '' && Number.isInteger(periodsNum) && periodsNum >= 1 && periodsNum <= MAX_PERIODS

  const projection = useMemo(() => {
    if (!investment || !validRate || !validPeriods) return []
    return projectSeries(investment, rateNum, unit, periodsNum)
  }, [investment, validRate, validPeriods, rateNum, unit, periodsNum])

  // Past events and the projection share one date axis. The final actual point
  // also carries a `projected` value so the two lines join up.
  const chartData = useMemo(() => {
    if (!investment) return []
    const actual = valueSeries(investment).map((h) => ({ date: h.date, actual: h.value }))
    if (projection.length > 0) {
      actual[actual.length - 1].projected = projection[0].value
      return [...actual, ...projection.slice(1).map((p) => ({ date: p.date, projected: p.value }))]
    }
    return actual
  }, [investment, projection])

  if (!investment) {
    return (
      <section>
        <h1>Investment not found</h1>
        <p className="text-secondary">
          This investment no longer exists — it may have been deleted, or the session
          data was cleared when the tab closed.
        </p>
        <Button as={Link} to="/investments" variant="outline-success">
          Back to Investments
        </Button>
      </section>
    )
  }

  const basis = costBasis(investment)
  const sharesHeld = totalShares(investment)
  const value = currentValue(investment)
  const change = gain(investment)
  const events = valueSeries(investment)
  const contributions = buys(investment).length - 1

  const unitLabel = PERIOD_UNITS.find((u) => u.value === unit)
  const final = projection.length > 0 ? projection[projection.length - 1] : null
  const projectedChange = final ? final.value - value : 0

  return (
    <section>
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h1 className="mb-0">{investment.name}</h1>
          <div className="text-secondary">
            {fmtShares(sharesHeld)} shares · first purchased {investment.date}
            {contributions > 0 &&
              ` · ${contributions} later ${contributions === 1 ? 'addition' : 'additions'}`}
          </div>
        </div>
        <Button as={Link} to="/investments" variant="outline-secondary">
          ← Back to Investments
        </Button>
      </div>

      {/* Where the investment stands today */}
      <Row className="g-3 mb-4">
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Total Invested</div>
              <div className="fs-5 fw-bold">{fmt(basis)}</div>
              <div className="text-secondary small">
                {fmtPerShare(perShare(basis, sharesHeld))} avg / share
              </div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Current Value</div>
              <div className="fs-5 fw-bold">{fmt(value)}</div>
              <div className="text-secondary small">as of {latestEvent(investment).date}</div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">Gain / Loss</div>
              <div className={`fs-5 fw-bold ${signClass(change)}`}>{fmt(change)}</div>
              <div className={`small ${signClass(change)}`}>
                {change >= 0 ? '+' : ''}
                {gainPct(investment).toFixed(2)}%
              </div>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <div className="text-secondary small">
                Projected {final ? `(${periodsNum} ${unitLabel.label.toLowerCase()})` : ''}
              </div>
              <div className="fs-5 fw-bold">{final ? fmt(final.value) : '—'}</div>
              {final && (
                <div className={`small ${signClass(projectedChange)}`}>
                  {projectedChange >= 0 ? '+' : ''}
                  {fmt(projectedChange)} from today
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Projection controls */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3">
            Project Future Outcomes
          </Card.Title>
          <Row className="g-3 align-items-end">
            <Col xs={12} md="auto">
              <Form.Label htmlFor="projection-rate">Change per period</Form.Label>
              <InputGroup>
                <Form.Control
                  id="projection-rate"
                  type="number"
                  step="0.1"
                  value={rate}
                  onChange={(e) => setRate(e.target.value)}
                  isInvalid={!validRate}
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
              <Form.Text>Negative values project a decline.</Form.Text>
            </Col>

            <Col xs={6} md="auto">
              <Form.Label htmlFor="projection-unit">Time period</Form.Label>
              <Form.Select
                id="projection-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              >
                {PERIOD_UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </Form.Select>
            </Col>

            <Col xs={6} md="auto">
              <Form.Label htmlFor="projection-periods">
                Number of {unitLabel.label.toLowerCase()}
              </Form.Label>
              <Form.Control
                id="projection-periods"
                type="number"
                min="1"
                max={MAX_PERIODS}
                step="1"
                value={periods}
                onChange={(e) => setPeriods(e.target.value)}
                isInvalid={!validPeriods}
              />
              <Form.Text>1–{MAX_PERIODS}</Form.Text>
            </Col>

            <Col xs={12} md>
              <div className="text-secondary">
                {validRate && validPeriods ? (
                  <>
                    Compounding <strong>{rateNum}%</strong> per {unitLabel.each} for{' '}
                    <strong>{periodsNum}</strong> {unitLabel.label.toLowerCase()}, starting
                    from {fmt(value)}.
                  </>
                ) : (
                  'Enter a rate and a whole number of periods to see a projection.'
                )}
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Recorded history + projection on one axis */}
      <Card className="mb-4">
        <Card.Body>
          <Card.Title as="h2" className="h5 mb-3">
            Recorded Value &amp; Projection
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
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Recorded"
                  stroke="#198754"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#198754' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="projected"
                  name="Projected"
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
        {/* Every event, kept on update so history is never lost */}
        <Col xs={12} lg={6}>
          <Card className="h-100">
            <Card.Body>
              <Card.Title as="h2" className="h5 mb-3">
                History
              </Card.Title>
              <Table striped bordered hover responsive size="sm" className="mb-0">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Event</th>
                    <th className="text-end">Value</th>
                    <th className="text-end">Per Share</th>
                    <th className="text-end">vs. Invested</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((h, i) => {
                    // Compare against the basis and share count in force that day,
                    // not today's, so historical rows read correctly.
                    const basisThen = basisAsOf(investment, h.date)
                    const sharesThen = sharesAsOf(investment, h.date)
                    const delta = h.value - basisThen
                    return (
                      <tr key={`${h.date}-${h.kind}-${i}`}>
                        <td>{h.date}</td>
                        <td>
                          {h.kind === 'buy' ? (
                            <>
                              <Badge bg="dark">
                                {h.note === 'Initial purchase' ? 'Purchase' : 'Added'}
                              </Badge>{' '}
                              <span className="text-secondary">
                                {fmt(h.payment)} · {fmtShares(h.shares)} sh
                              </span>
                            </>
                          ) : (
                            <Badge bg="primary">Valuation</Badge>
                          )}
                        </td>
                        <td className="text-end">{fmt(h.value)}</td>
                        <td className="text-end">{fmtPerShare(perShare(h.value, sharesThen))}</td>
                        <td className={`text-end ${signClass(delta)}`}>{fmt(delta)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>

        {/* Projected values, period by period */}
        <Col xs={12} lg={6}>
          <Card className="h-100">
            <Card.Body>
              <Card.Title as="h2" className="h5 mb-3">
                Projected Values
              </Card.Title>
              {projection.length === 0 ? (
                <p className="text-muted fst-italic mb-0">
                  Adjust the controls above to generate a projection.
                </p>
              ) : (
                <div style={{ maxHeight: 320, overflowY: 'auto' }}>
                  <Table striped bordered hover responsive size="sm" className="mb-0">
                    <thead>
                      <tr>
                        <th>{unitLabel.each}</th>
                        <th>Date</th>
                        <th className="text-end">Value</th>
                        <th className="text-end">Per Share</th>
                        <th className="text-end">Change</th>
                      </tr>
                    </thead>
                    <tbody>
                      {projection.map((p) => {
                        const delta = p.value - value
                        return (
                          <tr key={p.period}>
                            <td>{p.period}</td>
                            <td>{p.date}</td>
                            <td className="text-end">{fmt(p.value)}</td>
                            <td className="text-end">
                              {fmtPerShare(perShare(p.value, sharesHeld))}
                            </td>
                            <td className={`text-end ${signClass(delta)}`}>{fmt(delta)}</td>
                          </tr>
                        )
                      })}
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

export default InvestmentDetail
