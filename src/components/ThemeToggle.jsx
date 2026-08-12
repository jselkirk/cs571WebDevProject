import { Form } from 'react-bootstrap'
import { useTheme } from '../ThemeContext.jsx'

// The light/dark switch in the navbar.
//
// A real checkbox with role="switch" and a visible <label>, rather than a
// styled div: that gets keyboard operation, the "switch, on/off" announcement,
// and the state change spoken on toggle for free. The knob slides as well as
// changing colour, so the state isn't carried by hue alone.
function ThemeToggle() {
  const { isDark, setTheme } = useTheme()

  return (
    <Form.Check
      type="switch"
      id="theme-switch"
      role="switch"
      className="text-light mb-0"
      // The label says what the switch turns on, which is what a screen reader
      // reads alongside the on/off state.
      label={
        <span>
          <span aria-hidden="true">{isDark ? '🌙' : '☀️'}</span> Dark mode
        </span>
      }
      checked={isDark}
      onChange={(e) => setTheme(e.currentTarget.checked ? 'dark' : 'light')}
    />
  )
}

export default ThemeToggle
