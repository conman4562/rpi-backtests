import { useState, useEffect, useRef } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { retrieveCourses } from '../../util/api'
import type { CourseResult } from '../../util/api'
import { clearSearchCache, readSearchCache, writeSearchCache } from '../../util/searchCache'
import { useDebouncedCallback } from 'use-debounce'

export function SearchPage() {
  const navigate = useNavigate()
  const [initial] = useState(readSearchCache)
  const initialQuery = initial.query.trim()
  const resumeSearch = Boolean(initialQuery && initial.fetchedQuery !== initialQuery)
  const [query, setQuery] = useState(initial.query)
  const [courses, setCourses] = useState<CourseResult[] | null>(initial.courses)
  const [busy, setBusy] = useState(resumeSearch)
  const [error, setError] = useState(initial.error)
  const activeRequest = useRef<AbortController | null>(null)
  const search = useDebouncedCallback(async (searchQuery: string, signal: AbortSignal) => {
    try {
      const results = await retrieveCourses(searchQuery, signal)
      if (signal.aborted) return
      const sortedResults = results.sort((a, b) => a.code.localeCompare(b.code))
      setCourses(sortedResults)
      writeSearchCache({ fetchedQuery: searchQuery, courses: sortedResults, error: '' })
    } catch {
      if (signal.aborted) return
      const message = 'Could not search courses. Please try again.'
      setCourses(null)
      setError(message)
      writeSearchCache({ fetchedQuery: searchQuery, courses: null, error: message })
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }, 1000)

  useEffect(() => {
    if (resumeSearch) {
      const request = new AbortController()
      activeRequest.current = request
      search(initialQuery, request.signal)
    }
    return () => {
      search.cancel()
      activeRequest.current?.abort()
    }
  }, [initialQuery, resumeSearch, search])

  function queueSearch(value: string) {
    activeRequest.current?.abort()
    search.cancel()
    setError('')
    const searchQuery = value.trim()
    if (!searchQuery) {
      setBusy(false)
      setCourses(null)
      clearSearchCache()
      return
    }

    const request = new AbortController()
    activeRequest.current = request
    setBusy(true)
    writeSearchCache({ query: value, fetchedQuery: '', courses: null, error: '' })
    search(searchQuery, request.signal)
  }

  function handleQueryChange(event: ChangeEvent<HTMLInputElement>) {
    const value = event.target.value
    if (value === query) return
    setQuery(value)
    queueSearch(value)
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (error) queueSearch(query)
    search.flush()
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
      <form onSubmit={handleSubmit}>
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
