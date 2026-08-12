import { useEffect, useRef } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import { Container } from 'react-bootstrap'
import Navbar from './components/Navbar.jsx'
import Home from './pages/Home.jsx'
import Budget from './pages/Budget.jsx'
import Investments from './pages/Investments.jsx'
import InvestmentDetail from './pages/InvestmentDetail.jsx'
import Loans from './pages/Loans.jsx'
import LoanDetail from './pages/LoanDetail.jsx'

function App() {
  const { pathname } = useLocation()
  const main = useRef(null)
  const firstRender = useRef(true)

  // On a client-side navigation the browser leaves focus where it was, which
  // strands keyboard and screen-reader users in the old page's navbar. Moving
  // focus to <main> puts them at the top of the new content — skipped on the
  // very first render, where the browser's own focus is already correct.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    main.current?.focus()
  }, [pathname])

  return (
    <>
      {/* First thing in the tab order: a way past the nav to the page itself */}
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      {/* Navbar sits outside <Routes>, so it stays fixed while the page content swaps */}
      <Navbar />

      {/* Pages write their name here via usePageTitle, so a navigation is
          announced without hijacking whatever the user is reading. */}
      <div id="route-announcer" aria-live="polite" role="status" className="visually-hidden" />

      <Container as="main" id="main-content" ref={main} tabIndex={-1} className="py-4">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/budget" element={<Budget />} />
          <Route path="/investments" element={<Investments />} />
          {/* Per-investment projection page, reached from the Project button */}
          <Route path="/investments/:id" element={<InvestmentDetail />} />
          <Route path="/loans" element={<Loans />} />
          {/* Per-loan payoff projection, reached from the Project button */}
          <Route path="/loans/:id" element={<LoanDetail />} />
        </Routes>
      </Container>
    </>
  )
}

export default App
