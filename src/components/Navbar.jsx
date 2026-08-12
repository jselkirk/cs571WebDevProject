import { Navbar as BsNavbar, Nav, Container } from 'react-bootstrap'
import { Link, NavLink } from 'react-router-dom'
import ThemeToggle from './ThemeToggle.jsx'

// NavLink applies an "active" class on the current route, which Bootstrap's
// .nav-link.active styling picks up automatically — no extra library needed.
// It also sets aria-current="page", so the active item is announced rather than
// only shown by the lighter text colour.
const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/budget', label: 'Budget' },
  { to: '/investments', label: 'Investments' },
  { to: '/loans', label: 'Loans' },
]

function Navbar() {
  return (
    <BsNavbar
      bg="dark"
      variant="dark"
      expand="md"
      sticky="top"
      // The bar stays dark in both themes, so its own contents are always
      // light-on-dark; data-bs-theme tells Bootstrap to style the switch inside
      // it that way too. .app-navbar adds the bottom border that keeps it
      // distinct from a dark page.
      data-bs-theme="dark"
      className="app-navbar"
      // Names the <nav> landmark, so "main navigation" shows up in a screen
      // reader's landmark list instead of an unlabelled "navigation".
      aria-label="Main"
    >
      <Container>
        {/* Brand (icon + title) routes back to the home page. The emoji is
            decorative — left in the accessibility tree it reads as "money bag
            Personal Finance". */}
        <BsNavbar.Brand as={Link} to="/">
          <span aria-hidden="true">💰</span> Personal Finance
        </BsNavbar.Brand>
        <BsNavbar.Toggle aria-controls="main-nav" aria-label="Toggle navigation menu" />
        <BsNavbar.Collapse id="main-nav">
          <Nav className="ms-auto align-items-md-center">
            {links.map((link) => (
              <Nav.Link key={link.to} as={NavLink} to={link.to} end={link.end}>
                {link.label}
              </Nav.Link>
            ))}
          </Nav>
          {/* Last in the bar, and last in the tab order after the links */}
          <div className="ms-md-3 mt-2 mt-md-0">
            <ThemeToggle />
          </div>
        </BsNavbar.Collapse>
      </Container>
    </BsNavbar>
  )
}

export default Navbar
