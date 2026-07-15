import { Navbar as BsNavbar, Nav, Container } from 'react-bootstrap'
import { Link, NavLink } from 'react-router-dom'

// NavLink applies an "active" class on the current route, which Bootstrap's
// .nav-link.active styling picks up automatically — no extra library needed.
const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/budget', label: 'Budget' },
  { to: '/investments', label: 'Investments' },
  { to: '/loans', label: 'Loans' },
]

function Navbar() {
  return (
    <BsNavbar bg="dark" variant="dark" expand="md" sticky="top">
      <Container>
        {/* Brand (icon + title) routes back to the home page */}
        <BsNavbar.Brand as={Link} to="/">
          💰 Personal Finance
        </BsNavbar.Brand>
        <BsNavbar.Toggle aria-controls="main-nav" />
        <BsNavbar.Collapse id="main-nav">
          <Nav className="ms-auto">
            {links.map((link) => (
              <Nav.Link key={link.to} as={NavLink} to={link.to} end={link.end}>
                {link.label}
              </Nav.Link>
            ))}
          </Nav>
        </BsNavbar.Collapse>
      </Container>
    </BsNavbar>
  )
}

export default Navbar
