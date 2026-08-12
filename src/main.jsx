import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { FinanceProvider } from './context/FinanceContext.jsx'
import { ThemeProvider } from './ThemeContext.jsx'
import 'bootstrap/dist/css/bootstrap.min.css'
// Loaded after Bootstrap so the contrast and focus overrides win.
import './a11y.css'

// HashRouter (rather than BrowserRouter) so client-side routes work on GitHub
// Pages without a server rewrite — refreshing /budget won't 404.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <ThemeProvider>
        <FinanceProvider>
          <App />
        </FinanceProvider>
      </ThemeProvider>
    </HashRouter>
  </React.StrictMode>,
)
