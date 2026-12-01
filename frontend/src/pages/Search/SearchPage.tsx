import { useState } from 'react'
import type { FormEvent } from 'react'
import { retrieveBacktests, retrieveCourses, retrieveDownloadUrl } from '../../util/api'
import type { BacktestResult, CourseResult } from '../../util/api'

export function SearchPage() {
  const [query, setQuery] = useState('')
  const [courses, setCourses] = useState<CourseResult[] | null>(null)
  const [course, setCourse] = useState<CourseResult | null>(null)
  const [backtests, setBacktests] = useState<BacktestResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const searchQuery = query.trim()
    if (!searchQuery || busy) return

    setBusy(true)
    setError('')
    setCourses(null)
    setCourse(null)
    setBacktests(null)
    try {
      setCourses(await retrieveCourses(searchQuery))
    } catch {
      setError('Could not search courses. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function showBacktests(selectedCourse: CourseResult) {
    setBusy(true)
    setError('')
    setCourse(selectedCourse)
    setBacktests(null)
    try {
      setBacktests(await retrieveBacktests(selectedCourse.code))
    } catch {
      setError('Could not load backtests for this course. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function downloadPdf(testId: string) {
    setBusy(true)
    setError('')
    try {
      const { url } = await retrieveDownloadUrl(testId)
      window.location.assign(url)
    } catch {
      setError('Could not download this PDF. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <h1>RPI Backtests</h1>
      <form onSubmit={search}>
        <label htmlFor="course-search">Course code or name</label>{' '}
        <input
          id="course-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="CSCI-1100"
          required
        />{' '}
        <button disabled={busy}>Search</button>
      </form>

      {busy && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}

      {courses && (
        <section>
          <h2>Courses</h2>
          {courses.length === 0 ? <p>No matching courses.</p> : (
            <ul>
              {courses.map((item) => (
                <li key={item.code}>
                  <button onClick={() => showBacktests(item)} disabled={busy}>
                    {item.code}{item.name !== item.code && ` — ${item.name}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {course && (
        <section>
          <h2>Backtests for {course.code}</h2>
          {backtests?.length === 0 && <p>No approved backtests for this course yet.</p>}
          {backtests && backtests.length > 0 && (
            <ul>
              {backtests.map((test) => (
                <li key={test.id}>
                  {[
                    test.testType ?? 'Unknown exam type',
                    test.state,
                    test.professor,
                    [test.semester, test.year].filter(Boolean).join(' '),
                  ].filter(Boolean).join(' · ')}{' '}
                  <button onClick={() => downloadPdf(test.id)} disabled={busy}>Download PDF</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  )
}
