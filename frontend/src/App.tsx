import { BrowserRouter, Route, Routes } from 'react-router-dom'
import Header from './components/Header'
import { SearchPage } from './pages/Search/SearchPage'
import { BacktestsPage } from './pages/Backtests/BacktestsPage'

function App() {
  return (
    <BrowserRouter>
      <Header />
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/courses/:courseCode" element={<BacktestsPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
