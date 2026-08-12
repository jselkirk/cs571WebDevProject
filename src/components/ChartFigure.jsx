import { ResponsiveContainer } from 'recharts'
import { Table } from 'react-bootstrap'

// Wraps a Recharts chart so the data behind it is actually reachable.
//
// Recharts emits a tree of <path>/<g> elements with no text alternative, and a
// screen reader either says nothing or reads out stray tick labels. So the
// chart is exposed as one labelled image carrying a written summary, and the
// same numbers are offered underneath as a real table inside a <details>. The
// disclosure is visible to everyone rather than hidden — reading exact values
// off a line chart is awkward sighted too.
//
// `columns` is [{ key, label, numeric }]; `rows` is [{ key, cells: [...] }],
// where the first cell is the row's header.
function ChartFigure({ description, tableCaption, columns, rows, height = 300, children }) {
  return (
    <figure className="mb-0">
      <div role="img" aria-label={description} style={{ width: '100%', height }}>
        <ResponsiveContainer>{children}</ResponsiveContainer>
      </div>

      <figcaption className="mt-2">
        <details className="chart-data">
          <summary>Show this chart as a table</summary>
          <Table size="sm" bordered responsive className="mt-2 mb-0">
            <caption className="visually-hidden">{tableCaption}</caption>
            <thead>
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className={col.numeric ? 'text-end' : undefined}
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className="fw-normal">
                    {row.cells[0]}
                  </th>
                  {row.cells.slice(1).map((cell, i) => (
                    <td
                      key={columns[i + 1].key}
                      className={columns[i + 1].numeric ? 'text-end' : undefined}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </Table>
        </details>
      </figcaption>
    </figure>
  )
}

export default ChartFigure
