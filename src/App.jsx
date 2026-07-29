import { Routes, Route } from 'react-router-dom'
import { Container } from 'react-bootstrap'
import Navbar from './components/Navbar.jsx'
import Home from './pages/Home.jsx'
import Budget from './pages/Budget.jsx'
import Investments from './pages/Investments.jsx'
import InvestmentDetail from './pages/InvestmentDetail.jsx'
import Loans from './pages/Loans.jsx'
import LoanDetail from './pages/LoanDetail.jsx'

function App() {
  return (
    <>
      {/* Navbar sits outside <Routes>, so it stays fixed while the page content swaps */}
      <Navbar />
      <Container as="main" className="py-4">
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
