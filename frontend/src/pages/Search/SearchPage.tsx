import { useState, useEffect } from 'react'
import type { ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { retrieveCourses } from '../../util/api'
import type { CourseResult } from '../../util/api'
import { clearSearchCache, readSearchCache, writeSearchCache } from '../../util/searchCache'
import { useDebounce } from 'use-debounce'

export function SearchPage() {
  const navigate = useNavigate()
  const initial = readSearchCache()
  const [query, setQuery] = useState(initial.query)
  const [courses, setCourses] = useState<CourseResult[] | null>(initial.courses)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(initial.error)
  const [debouncedQuery] = useDebounce(query, 1000)

  useEffect(() => {
    let cancelled = false
    const searchQuery = debouncedQuery.trim()
    if (!searchQuery) return

    const cached = readSearchCache()
    if (cached.fetchedQuery === searchQuery && (cached.courses !== null || cached.error)) {
      setBusy(false)
      return
    }

    async function fetchCourses() {
      try {
        const results = await retrieveCourses(searchQuery)
        if (cancelled) return
        const sortedResults = results.sort((a, b) => a.code.localeCompare(b.code))
        setCourses(sortedResults)
        setError('')
        writeSearchCache({
          fetchedQuery: searchQuery,
          courses: sortedResults,
          error: '',
        })
      } catch {
        if (cancelled) return
        const message = 'Could not search courses. Please try again.'
        setError(message)
        writeSearchCache({
          fetchedQuery: searchQuery,
          courses: null,
          error: message,
        })
      } finally {
        if (!cancelled) setBusy(false)
      }
    }

    fetchCourses()

    return () => {
      cancelled = true
    }
  }, [debouncedQuery])

  function handleQueryChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value
    if (value === query) return
    setQuery(value)
    if (!value.trim()) {
      setBusy(false)
      setError('')
      setCourses(null)
      clearSearchCache()
      return
    }
    setBusy(true)
    setError('')
    writeSearchCache({ query: value, fetchedQuery: '', courses: null, error: '' })
  }

  function navigateToBacktests(selectedCourse: CourseResult) {
    writeSearchCache({ query, courses, error })
    navigate(`/courses/${encodeURIComponent(selectedCourse.code)}`, {
      state: { name: selectedCourse.name },
    })
  }

  return (
    <main>
      <h1>RPI Backtests</h1>
      <form>
        <label htmlFor="course-search">Course code or name</label>{' '}
        <input
          id="course-search"
          type="search"
          value={query}
          onChange={handleQueryChange}
          placeholder="CSCI-1100"
          required
        />
      </form>

      {busy && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}

      {courses && (
        <section>
          <h2>Courses</h2>
          {courses.length === 0 ? (
            <p>No matching courses.</p>
          ) : (
            <ul>
              {courses.map((item) => (
                <li key={item.code}>
                  <button onClick={() => navigateToBacktests(item)} disabled={busy}>
                    {item.code}
                    {item.name !== item.code && ` — ${item.name}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  )
}
