import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import logo from '../assets/rpi-backtests-logo.png'
import './Header.css'

function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <Link to="/" className="brand">
        <img src={logo} alt="RPI Backtests" className="brand-logo" />
      </Link>
      <nav className="header-actions" aria-label="Project links">
        <a href="https://github.com/conman4562/rpi-backtests">GitHub</a>
        <a href="https://discord.gg/DpxvnX3nY2">Discord</a>
        {children}
      </nav>
    </header>
  )
}

export default Header
