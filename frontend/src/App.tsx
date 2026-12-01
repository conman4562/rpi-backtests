import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { SearchPage } from './pages/Search/SearchPage'
import { BacktestsPage } from './pages/Backtests/BacktestsPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<SearchPage />} />
        <Route path="/courses/:courseCode" element={<BacktestsPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
