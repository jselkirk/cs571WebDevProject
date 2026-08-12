import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, Row, Col, Form, InputGroup, Button, Table, Badge } from 'react-bootstrap'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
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
import { usePageTitle } from '../usePageTitle.js'
import { chartTheme } from '../palette.js'
import { useTheme } from '../ThemeContext.jsx'
import ChartFigure from '../components/ChartFigure.jsx'
import { Money, SignedMoney, SignedPercent } from '../components/Money.jsx'
import DateText, { spokenDate } from '../components/DateText.jsx'

// Enough periods to be useful without rendering thousands of chart points.
const MAX_PERIODS = 120

function InvestmentDetail() {
  const { id } = useParams()
  const { investments } = useFinance()
  const investment = investments.find((inv) => inv.id === id)
  const chart = chartTheme(useTheme().theme)

  usePageTitle(investment ? investment.name : 'Investment not found')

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

  const chartSummary =
    `Line chart of ${investment.name}. A solid line shows ${events.length} recorded ` +
    `${events.length === 1 ? 'value' : 'values'} from ${spokenDate(events[0].date)} to ` +
    `${spokenDate(events[events.length - 1].date)}, ending at ${fmt(value)}.` +
    (final
      ? ` A dashed line projects forward ${periodsNum} ${unitLabel.label.toLowerCase()} at ` +
        `${rateNum}% per ${unitLabel.each}, ending at ${fmt(final.value)}.`
      : ' No projection is shown.')

  return (
    <section aria-labelledby="page-title">
      <div className="d-flex justify-content-between align-items-start flex-wrap gap-2 mb-3">
        <div>
          <h1 className="mb-0" id="page-title">
            {investment.name}
          </h1>
          <p className="text-secondary mb-0">
            {fmtShares(sharesHeld)} shares · first purchased{' '}
            <DateText value={investment.date} />
            {contributions > 0 &&
              ` · ${contributions} later ${contributions === 1 ? 'addition' : 'additions'}`}
          </p>
        </div>
        <Button as={Link} to="/investments" variant="outline-secondary">
          <span aria-hidden="true">← </span>Back to Investments
        </Button>
      </div>

      {/* Where the investment stands today. Each figure is a small heading plus
          its value, so a screen reader's heading list doubles as a summary. */}
      <h2 className="visually-hidden">Summary</h2>
      <Row className="g-3 mb-4">
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Total Invested</h3>
              <p className="fs-5 fw-bold mb-0">
                <Money value={basis} />
              </p>
              <p className="text-secondary small mb-0">
                {fmtPerShare(perShare(basis, sharesHeld))} average per share
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Current Value</h3>
              <p className="fs-5 fw-bold mb-0">
                <Money value={value} />
              </p>
              <p className="text-secondary small mb-0">
                as of <DateText value={latestEvent(investment).date} />
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">Gain / Loss</h3>
              <p className={`fs-5 fw-bold mb-0 ${signClass(change)}`}>
                <SignedMoney value={change} />
              </p>
              <p className="small mb-0">
                <SignedPercent value={gainPct(investment)} />
              </p>
            </Card.Body>
          </Card>
        </Col>
        <Col xs={6} md={3}>
          <Card className="h-100">
            <Card.Body>
              <h3 className="text-secondary small fw-normal">
                Projected {final ? `(${periodsNum} ${unitLabel.label.toLowerCase()})` : ''}
              </h3>
              <p className="fs-5 fw-bold mb-0">
                {final ? <Money value={final.value} /> : '—'}
              </p>
              {final && (
                <p className="small mb-0">
                  <SignedMoney value={projectedChange} context="from today" />
                  <span aria-hidden="true"> from today</span>
                </p>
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
          {/* Aligned on the top, not the bottom: the hints under the rate and
              period fields make those columns taller, and bottom alignment
              would lift their inputs above the Time period select. */}
          <Row className="g-3 align-items-start">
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
                  // isInvalid only paints a red ring; aria-invalid is what makes
                  // the state audible, and the message below names the fix.
                  aria-invalid={!validRate}
                  aria-describedby="projection-rate-help"
                />
                <InputGroup.Text aria-hidden="true">%</InputGroup.Text>
              </InputGroup>
              <Form.Text
                id="projection-rate-help"
                className={`field-hint${validRate ? '' : ' amount-negative'}`}
              >
                {validRate
                  ? 'Negative values project a decline.'
                  : 'Enter a number. Negative values project a decline.'}
              </Form.Text>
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
                aria-invalid={!validPeriods}
                aria-describedby="projection-periods-help"
              />
              <Form.Text
                id="projection-periods-help"
                className={`field-hint${validPeriods ? '' : ' amount-negative'}`}
              >
                {validPeriods
                  ? `1 to ${MAX_PERIODS}`
                  : `Enter a whole number from 1 to ${MAX_PERIODS}.`}
              </Form.Text>
            </Col>

            <Col xs={12} md>
              {/* No label of its own, so it reserves a label's height to stay
                  level with the inputs beside it */}
              <div className="form-label label-spacer" aria-hidden="true">
                &nbsp;
              </div>
              {/* Restates the controls as a sentence, and updates politely so a
                  screen reader hears the effect of a change */}
              <p className="text-secondary mb-0" aria-live="polite">
                {validRate && validPeriods ? (
                  <>
                    Compounding <strong>{rateNum}%</strong> per {unitLabel.each} for{' '}
                    <strong>{periodsNum}</strong> {unitLabel.label.toLowerCase()}, starting
                    from {fmt(value)}.
                  </>
                ) : (
                  'Enter a rate and a whole number of periods to see a projection.'
                )}
              </p>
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
          <ChartFigure
            height={320}
            description={chartSummary}
            tableCaption={`Recorded and projected value of ${investment.name} by date`}
            columns={[
              { key: 'date', label: 'Date' },
              { key: 'actual', label: 'Recorded', numeric: true },
              { key: 'projected', label: 'Projected', numeric: true },
            ]}
            rows={chartData.map((point, i) => ({
              key: `${point.date}-${i}`,
              cells: [
                <DateText key="date" value={point.date} />,
                point.actual === undefined ? '—' : <Money key="a" value={point.actual} />,
                point.projected === undefined ? '—' : <Money key="p" value={point.projected} />,
              ],
            }))}
          >
            <LineChart data={chartData} margin={{ top: 8, right: 20, bottom: 4, left: 8 }}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={{ stroke: chart.axisLine }}
                tick={chart.tick}
                minTickGap={24}
              />
              <YAxis
                width={80}
                tickFormatter={fmt}
                tickLine={false}
                axisLine={false}
                tick={chart.tick}
              />
              <Tooltip
                formatter={(v, name) => [fmt(v), name]}
                contentStyle={chart.tooltip}
                labelStyle={{ color: chart.tooltipText }}
                itemStyle={{ color: chart.tooltipText }}
              />
              <Legend />
              <Line
                type="monotone"
                dataKey="actual"
                name="Recorded"
                stroke={chart.series.primary.color}
                strokeWidth={2}
                dot={{ r: 3, fill: chart.series.primary.color }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="projected"
                name="Projected"
                stroke={chart.series.secondary.color}
                strokeWidth={2}
                strokeDasharray={chart.series.secondary.dash}
                dot={false}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ChartFigure>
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
                <caption className="visually-hidden">
                  Every recorded purchase and valuation for {investment.name}.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Event</th>
                    <th scope="col" className="text-end">
                      Value
                    </th>
                    <th scope="col" className="text-end">
                      Per Share
                    </th>
                    <th scope="col" className="text-end">
                      vs. Invested
                    </th>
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
                        <th scope="row" className="fw-normal">
                          <DateText value={h.date} />
                        </th>
                        <td>
                          {h.kind === 'buy' ? (
                            <>
                              {/* bg-dark would vanish into a dark page */}
                              <Badge bg={null} className="badge-neutral">
                                {h.note === 'Initial purchase' ? 'Purchase' : 'Added'}
                              </Badge>{' '}
                              <span className="text-secondary">
                                <Money value={h.payment} />
                                <span aria-hidden="true"> · </span>
                                <span className="visually-hidden">, </span>
                                {fmtShares(h.shares)}
                                <span aria-hidden="true"> sh</span>
                                <span className="visually-hidden"> shares</span>
                              </span>
                            </>
                          ) : (
                            <Badge bg="primary">Valuation</Badge>
                          )}
                        </td>
                        <td className="text-end">
                          <Money value={h.value} />
                        </td>
                        <td className="text-end">{fmtPerShare(perShare(h.value, sharesThen))}</td>
                        <td className="text-end">
                          <SignedMoney value={delta} context="against the amount invested" />
                        </td>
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
                <div style={{ maxHeight: 320, overflowY: 'auto' }} tabIndex={0} role="region"
                  aria-label={`Projected values for ${investment.name}, scrollable`}>
                  <Table striped bordered hover responsive size="sm" className="mb-0">
                    <caption className="visually-hidden">
                      Projected value of {investment.name} for each of the next {periodsNum}{' '}
                      {unitLabel.label.toLowerCase()}.
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">{unitLabel.each}</th>
                        <th scope="col">Date</th>
                        <th scope="col" className="text-end">
                          Value
                        </th>
                        <th scope="col" className="text-end">
                          Per Share
                        </th>
                        <th scope="col" className="text-end">
                          Change
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {projection.map((p) => {
                        const delta = p.value - value
                        return (
                          <tr key={p.period}>
                            <th scope="row" className="fw-normal">
                              {p.period}
                            </th>
                            <td>
                              <DateText value={p.date} />
                            </td>
                            <td className="text-end">
                              <Money value={p.value} />
                            </td>
                            <td className="text-end">
                              {fmtPerShare(perShare(p.value, sharesHeld))}
                            </td>
                            <td className="text-end">
                              <SignedMoney value={delta} context="from today" />
                            </td>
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
