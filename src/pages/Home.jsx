import { Row, Col, Card, Button } from 'react-bootstrap'
import { Link } from 'react-router-dom'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { useFinance } from '../context/FinanceContext.jsx'
import { fmt, signClass, parseLocalDate } from '../finance.js'

const sections = [
  { to: '/budget', title: 'Budget', text: 'Plan your income and expenses.' },
  { to: '/investments', title: 'Investments', text: 'Monitor your portfolio and growth.' },
  { to: '/loans', title: 'Loans', text: 'Keep tabs on what you owe.' },
]

// Cumulative total value at the end of each of the last `months` months.
function buildHistory(entries, months = 6) {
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
    })
  }
  return points
}

function Home() {
  const { entries } = useFinance()
  const balance = entries.reduce((sum, e) => sum + e.amount, 0)
  const history = buildHistory(entries, 6)

  return (
    <section>
      <h1>Welcome to Your Personal Finance Dashboard</h1>
      <p className="text-secondary">
        Track your budget, investments, and loans all in one place. Use the menu
        above to navigate between sections.
      </p>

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
                  formatter={(value) => [fmt(value), 'Total value']}
                  labelStyle={{ color: '#212529' }}
                />
                <Line
                  type="monotone"
                  dataKey="total"
                  name="Total value"
                  stroke="#198754"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#198754' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card.Body>
      </Card>

      <Row className="g-3">
        {sections.map((s) => (
          <Col key={s.to} sm={6} md={4}>
            <Card as={Link} to={s.to} className="h-100 text-decoration-none">
              <Card.Body>
                <Card.Title className="text-success">{s.title}</Card.Title>
                <Card.Text className="text-secondary">{s.text}</Card.Text>
              </Card.Body>
            </Card>
          </Col>
        ))}
      </Row>
    </section>
  )
}

export default Home
