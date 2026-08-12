// Chart palette, shared by every Recharts view. Recharts takes its colours as
// JS props rather than CSS, so the theme has to be resolved here rather than
// left to a custom property — call `chartTheme(theme)` with the value from
// useTheme().
//
// Both sets come from the Okabe-Ito colour-blind-safe palette: the light set
// uses its darker members, the dark set its lighter ones. Each pair was checked
// for contrast against its own background (4.5:1 for text, 3:1 for a line) and
// for separation under simulated deuteranopia, protanopia, and tritanopia.
// Green/red was rejected in both themes — the two collapse to one hue for the
// most common deficiencies.
//
// Hue is only half of it: the second series is always dashed, so the chart
// still reads in greyscale. Keep in sync with the --fin-series-* custom
// properties in a11y.css, which style the matching legend swatches.

// Blue / vermillion. Separation under CVD: 182-225.
const LIGHT = {
  series: {
    primary: { color: '#0072B2', dash: undefined },
    secondary: { color: '#D55E00', dash: '6 4' },
  },
  text: '#495057',
  axisLine: '#adb5bd',
  grid: '#dee2e6',
  tooltip: { backgroundColor: '#ffffff', border: '1px solid #adb5bd', borderRadius: '0.375rem' },
  tooltipText: '#212529',
}

// Sky blue / orange, the same two hues lightened for a dark surface.
// Separation under CVD: 168-195.
const DARK = {
  series: {
    primary: { color: '#56B4E9', dash: undefined },
    secondary: { color: '#E69F00', dash: '6 4' },
  },
  text: '#adb5bd',
  axisLine: '#6c757d',
  grid: '#495057',
  tooltip: { backgroundColor: '#2b3035', border: '1px solid #6c757d', borderRadius: '0.375rem' },
  tooltipText: '#dee2e6',
}

// Axis tick styling is derived so every chart in the app matches.
const withTick = (theme) => ({ ...theme, tick: { fill: theme.text, fontSize: 12 } })

const RESOLVED = { light: withTick(LIGHT), dark: withTick(DARK) }

export const chartTheme = (mode) => RESOLVED[mode] ?? RESOLVED.light
