// Import/export of the whole app's data as a three-tab .xlsx workbook — one tab
// per page (Budget, Investments, Loans).
//
// The sheets are meant to be readable and editable by hand in Excel, so each row
// is one thing that happened rather than a dump of the internal shape:
//
//   Budget       one row per entry — Category, Type, Date, Amount
//   Investments  one row per event — Purchase / Addition / Valuation
//   Loans        one row per event — Opened / Payment
//
// Building the rows (buildSheets) and reading them back (parseSheets) are pure
// and hold no reference to the browser, so the round trip can be tested directly.
// Only downloadWorkbook/readWorkbook touch the DOM.
//
// Dates are written as real Excel date cells at UTC midnight. write-excel-file
// converts a Date with `getTime() / msPerDay` and read-excel-file parses serials
// back to UTC midnight, so a UTC-anchored date survives the round trip in any
// timezone — whereas a local-midnight Date would shift a day either side of UTC.

import { normalizeInvestment } from './investments.js'
import { normalizeLoan } from './loans.js'

export const SHEET_NAMES = {
  budget: 'Budget',
  investments: 'Investments',
  loans: 'Loans',
}

// Excel number formats. APR carries a literal "%" rather than a true percent
// format, because the value is stored in percent units (6 means 6%) and a real
// percent format would render that as 600%.
const MONEY = '"$"#,##0.00'
const SHARES = '#,##0.00'
const PERCENT = '0.00"%"'
const DATE = 'yyyy-mm-dd'

// Days from the Excel epoch (1900-01-01) to the Unix epoch, including the 19
// leap days — the same constant both xlsx libraries use.
const EXCEL_EPOCH_OFFSET = 70 * 365 + 19
const MS_PER_DAY = 24 * 60 * 60 * 1000

// ---- Cell helpers ----

const header = (value) => ({ value, fontWeight: 'bold', type: String })

// An absent value is written as an empty cell rather than a typed cell holding
// null, which is what the writer expects for "nothing here".
const text = (value) => (value ? { type: String, value: String(value) } : null)

const numeric = (value, format) =>
  typeof value === 'number' && Number.isFinite(value)
    ? { type: Number, value, format }
    : null

const money = (value) => numeric(value, MONEY)

const dateCell = (iso) => (iso ? { type: Date, value: isoToUTCDate(iso), format: DATE } : null)

// ---- Date conversion ----

function isoToUTCDate(iso) {
  const [y, m, d] = String(iso).split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

const utcDateToISO = (date) => date.toISOString().slice(0, 10)

const serialToDate = (serial) => new Date((serial - EXCEL_EPOCH_OFFSET) * MS_PER_DAY)

// ---- Building the workbook ----

function budgetRows(categories, entries) {
  const typeOf = new Map(categories.map((c) => [c.name, c.type]))
  const rows = [
    [header('Category'), header('Type'), header('Date'), header('Amount')],
  ]

  for (const entry of entries) {
    // Fall back to the amount's sign for an entry whose category was removed.
    const type = typeOf.get(entry.category) ?? (entry.amount < 0 ? 'spend' : 'income')
    rows.push([
      text(entry.category),
      text(type === 'income' ? 'Income' : 'Spend'),
      dateCell(entry.date),
      money(entry.amount),
    ])
  }

  // A category with no entries would otherwise vanish, so give it a row of its
  // own with no date or amount — which is also how parseSheets reads it back.
  const used = new Set(entries.map((e) => e.category))
  for (const category of categories) {
    if (!used.has(category.name)) {
      rows.push([
        text(category.name),
        text(category.type === 'income' ? 'Income' : 'Spend'),
        null,
        null,
      ])
    }
  }

  return rows
}

function investmentRows(investments) {
  const rows = [
    [
      header('Investment'),
      header('Event'),
      header('Date'),
      header('Payment'),
      header('Shares'),
      header('Value'),
    ],
  ]

  for (const inv of investments) {
    let seenBuy = false
    for (const event of inv.history) {
      const isBuy = event.kind === 'buy'
      rows.push([
        text(inv.name),
        text(isBuy ? (seenBuy ? 'Addition' : 'Purchase') : 'Valuation'),
        dateCell(event.date),
        isBuy ? money(event.payment) : null,
        isBuy ? numeric(event.shares, SHARES) : null,
        isBuy ? null : money(event.value),
      ])
      if (isBuy) seenBuy = true
    }
  }

  return rows
}

function loanRows(loans) {
  const rows = [
    [
      header('Loan'),
      header('APR (%)'),
      header('Event'),
      header('Date'),
      header('Amount'),
      header('Down Payment'),
    ],
  ]

  for (const loan of loans) {
    for (const event of loan.history) {
      const opened = event.kind === 'origination'
      rows.push([
        text(loan.name),
        // Repeated on every row of the loan so a row reads on its own.
        numeric(loan.apr, PERCENT),
        text(opened ? 'Opened' : 'Payment'),
        dateCell(event.date),
        money(event.amount),
        opened ? money(event.downPayment) : null,
      ])
    }
  }

  return rows
}

// The sheet descriptors write-excel-file takes for a multi-sheet workbook.
export function buildSheets({ categories = [], entries = [], investments = [], loans = [] }) {
  return [
    {
      sheet: SHEET_NAMES.budget,
      data: budgetRows(categories, entries),
      columns: [{ width: 22 }, { width: 12 }, { width: 14 }, { width: 14 }],
      stickyRowsCount: 1,
    },
    {
      sheet: SHEET_NAMES.investments,
      data: investmentRows(investments),
      columns: [
        { width: 22 },
        { width: 12 },
        { width: 14 },
        { width: 14 },
        { width: 12 },
        { width: 14 },
      ],
      stickyRowsCount: 1,
    },
    {
      sheet: SHEET_NAMES.loans,
      data: loanRows(loans),
      columns: [
        { width: 22 },
        { width: 10 },
        { width: 12 },
        { width: 14 },
        { width: 14 },
        { width: 16 },
      ],
      stickyRowsCount: 1,
    },
  ]
}

export function workbookFileName(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `personal-finance-${y}-${m}-${d}.xlsx`
}

// ---- Reading the workbook ----

// Header names are matched on letters and digits only, so "APR (%)" and "Down
// Payment" still line up if the user retitles or reorders the columns.
const headerKey = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

function headerIndex(row) {
  const index = new Map()
  row.forEach((cell, i) => {
    const key = headerKey(cell)
    if (key && !index.has(key)) index.set(key, i)
  })
  return index
}

const cellText = (value) => (value === null || value === undefined ? '' : String(value).trim())

// Tolerant of a cell the user retyped as text, including "$1,234.56".
function cellNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const cleaned = cellText(value).replace(/[$,\s%]/g, '')
  if (cleaned === '') return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

// Accepts a real date cell, an ISO string, or a bare serial number left behind
// when a date column loses its formatting.
function cellDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : utcDateToISO(value)
  if (typeof value === 'number') {
    const date = serialToDate(value)
    return Number.isNaN(date.getTime()) ? null : utcDateToISO(date)
  }
  const raw = cellText(value)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
  return null
}

// A sheet is usable once its header row names every column we need; anything
// else is reported by name rather than silently importing partial data.
function readSheet(sheets, name, required, warnings) {
  const sheet = sheets.find((s) => headerKey(s.sheet) === headerKey(name))
  if (!sheet) {
    warnings.push(`No "${name}" tab found — ${name.toLowerCase()} data will be left unchanged.`)
    return null
  }
  const rows = (sheet.data ?? []).filter((row) => row.some((cell) => cellText(cell) !== ''))
  if (rows.length === 0) {
    warnings.push(`The "${name}" tab is empty — ${name.toLowerCase()} data will be cleared.`)
    return { columns: new Map(), rows: [] }
  }
  const columns = headerIndex(rows[0])
  const missing = required.filter((key) => !columns.has(key))
  if (missing.length > 0) {
    warnings.push(
      `The "${name}" tab is missing the ${missing.join(', ')} column${
        missing.length === 1 ? '' : 's'
      } — ${name.toLowerCase()} data will be left unchanged.`,
    )
    return null
  }
  return { columns, rows: rows.slice(1) }
}

function parseBudget(sheets, warnings) {
  const sheet = readSheet(sheets, SHEET_NAMES.budget, ['category'], warnings)
  if (!sheet) return null

  const at = (row, key) => (sheet.columns.has(key) ? row[sheet.columns.get(key)] : null)
  const categories = []
  const seen = new Map()
  const entries = []

  sheet.rows.forEach((row, i) => {
    const name = cellText(at(row, 'category'))
    if (name === '') {
      warnings.push(`Budget row ${i + 2}: no category — row skipped.`)
      return
    }

    const date = cellDate(at(row, 'date'))
    const amount = cellNumber(at(row, 'amount'))
    // Fall back to the amount's sign when the Type cell is missing or unfamiliar.
    const declared = cellText(at(row, 'type')).toLowerCase()
    let type
    if (declared.startsWith('income')) type = 'income'
    else if (declared.startsWith('spend')) type = 'spend'
    else type = (amount ?? 0) < 0 ? 'spend' : 'income'

    if (!seen.has(name)) {
      seen.set(name, type)
      categories.push({ name, type })
    }

    // A row with no date and no amount just declares the category.
    if (date === null && amount === null) return
    if (date === null) {
      warnings.push(`Budget row ${i + 2}: unreadable date — row skipped.`)
      return
    }
    if (amount === null) {
      warnings.push(`Budget row ${i + 2}: unreadable amount — row skipped.`)
      return
    }

    // The app stores spend negative and income positive, so re-apply that here
    // instead of trusting whatever sign the sheet carries.
    const signed = seen.get(name) === 'spend' ? -Math.abs(amount) : Math.abs(amount)
    entries.push({
      id: `${date}-${name}-${entries.length}`,
      category: name,
      date,
      amount: signed,
    })
  })

  return { categories, entries }
}

// Both detail sheets are one-row-per-event, so they group the same way: walk the
// rows in order and collect them under the name in the first column.
function groupByName(sheet, key) {
  const groups = new Map()
  sheet.rows.forEach((row, i) => {
    const name = cellText(sheet.columns.has(key) ? row[sheet.columns.get(key)] : null)
    if (name === '') return
    if (!groups.has(name)) groups.set(name, [])
    // Keep the sheet row number for warnings the user can act on.
    groups.get(name).push({ row, line: i + 2 })
  })
  return groups
}

function newId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `${prefix}-${Math.random().toString(36).slice(2)}`
}

function parseInvestments(sheets, warnings) {
  const sheet = readSheet(
    sheets,
    SHEET_NAMES.investments,
    ['investment', 'event', 'date'],
    warnings,
  )
  if (!sheet) return null

  const at = (row, key) => (sheet.columns.has(key) ? row[sheet.columns.get(key)] : null)
  const investments = []

  for (const [name, rows] of groupByName(sheet, 'investment')) {
    const history = []
    for (const { row, line } of rows) {
      const date = cellDate(at(row, 'date'))
      if (date === null) {
        warnings.push(`Investments row ${line}: unreadable date — row skipped.`)
        continue
      }
      const event = cellText(at(row, 'event')).toLowerCase()
      if (event.includes('valuation') || event.includes('value')) {
        const value = cellNumber(at(row, 'value'))
        if (value === null) {
          warnings.push(`Investments row ${line}: valuation has no value — row skipped.`)
          continue
        }
        history.push({ date, kind: 'valuation', value })
      } else if (event.includes('purchase') || event.includes('addition') || event.includes('buy')) {
        history.push({
          date,
          kind: 'buy',
          payment: cellNumber(at(row, 'payment')) ?? 0,
          shares: cellNumber(at(row, 'shares')) ?? 0,
        })
      } else {
        warnings.push(
          `Investments row ${line}: "${cellText(at(row, 'event'))}" is not a Purchase, ` +
            'Addition, or Valuation — row skipped.',
        )
      }
    }

    if (!history.some((h) => h.kind === 'buy')) {
      warnings.push(`Investment "${name}" has no purchase row — skipped.`)
      continue
    }

    const investment = normalizeInvestment({ id: newId('inv'), name, history })
    // The detail page labels the earliest buy from this note.
    const first = investment.history.find((h) => h.kind === 'buy')
    first.note = 'Initial purchase'
    investments.push(investment)
  }

  return investments
}

function parseLoans(sheets, warnings) {
  const sheet = readSheet(sheets, SHEET_NAMES.loans, ['loan', 'event', 'date'], warnings)
  if (!sheet) return null

  const at = (row, key) => (sheet.columns.has(key) ? row[sheet.columns.get(key)] : null)
  const loans = []

  for (const [name, rows] of groupByName(sheet, 'loan')) {
    const history = []
    let apr = null
    for (const { row, line } of rows) {
      // Written on every row, so take the first one that reads as a number.
      if (apr === null) apr = cellNumber(at(row, 'apr'))

      const date = cellDate(at(row, 'date'))
      if (date === null) {
        warnings.push(`Loans row ${line}: unreadable date — row skipped.`)
        continue
      }
      const amount = cellNumber(at(row, 'amount'))
      if (amount === null) {
        warnings.push(`Loans row ${line}: unreadable amount — row skipped.`)
        continue
      }
      const event = cellText(at(row, 'event')).toLowerCase()
      if (event.includes('open') || event.includes('origination')) {
        history.push({
          date,
          kind: 'origination',
          amount,
          downPayment: cellNumber(at(row, 'downpayment')) ?? 0,
          note: 'Loan opened',
        })
      } else if (event.includes('payment')) {
        history.push({ date, kind: 'payment', amount })
      } else {
        warnings.push(
          `Loans row ${line}: "${cellText(at(row, 'event'))}" is not Opened or Payment — ` +
            'row skipped.',
        )
      }
    }

    if (!history.some((h) => h.kind === 'origination')) {
      warnings.push(`Loan "${name}" has no Opened row — skipped.`)
      continue
    }

    loans.push(normalizeLoan({ id: newId('loan'), name, apr: apr ?? 0, history }))
  }

  return loans
}

// Read every tab we recognize. A tab that can't be read leaves its slice `null`,
// which the caller treats as "keep what's already there" rather than wiping it.
export function parseSheets(sheets) {
  const warnings = []
  const budget = parseBudget(sheets, warnings)
  return {
    categories: budget?.categories ?? null,
    entries: budget?.entries ?? null,
    investments: parseInvestments(sheets, warnings),
    loans: parseLoans(sheets, warnings),
    warnings,
  }
}

// ---- Browser entry points ----

// The xlsx libraries are only pulled in when the user actually imports or
// exports, which keeps them out of the initial page load.
export async function downloadWorkbook(data, fileName = workbookFileName()) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(buildSheets(data)).toFile(fileName)
}

export async function readWorkbook(file) {
  const { default: readExcelFile } = await import('read-excel-file/browser')
  return parseSheets(await readExcelFile(file))
}
