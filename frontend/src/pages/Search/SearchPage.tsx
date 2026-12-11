import { useState, useEffect, useRef } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { retrieveCourses } from '../../util/api'
import type { CourseResult } from '../../util/api'
import { clearSearchCache, readSearchCache, writeSearchCache } from '../../util/searchCache'
import { useDebouncedCallback } from 'use-debounce'
import { CourseBacktests } from '../../components/quacs/CourseBacktests'
import { CourseCard } from '../../components/quacs/CourseCard'
import { QuacsLayout } from '../../components/quacs/QuacsLayout'
import schools from '../../components/quacs/schools.json'
import { useCourseDescriptions } from '../../components/quacs/useCourseDescriptions'

export function SearchPage() {
  const location = useLocation()
  const code = new URLSearchParams(location.search).get('department')
  const department = schools.flatMap((school) => school.depts).find((entry) => entry.code === code)

  return <CourseSearch key={location.key} department={department} />
}

function CourseSearch({ department }: { department?: { code: string; name: string } }) {
  const location = useLocation()
  const navigate = useNavigate()
  const cacheKey = location.key
  const departmentQuery = department ? `${department.code}-` : ''
  const [initial] = useState(() => readSearchCache(cacheKey))
  const initialQuery = initial.query.trim() || departmentQuery
  const resumeSearch = Boolean(initialQuery && initial.fetchedQuery !== initialQuery)
  const [query, setQuery] = useState(initial.query)
  const [courses, setCourses] = useState<CourseResult[] | null>(initial.courses)
  const descriptions = useCourseDescriptions(Boolean(courses?.length))
  const [busy, setBusy] = useState(resumeSearch)
  const [error, setError] = useState(initial.error)
  const activeRequest = useRef<AbortController | null>(null)
  const search = useDebouncedCallback(async (searchQuery: string, signal: AbortSignal) => {
    try {
      const results = await retrieveCourses(searchQuery, signal)
      if (signal.aborted) return
      const matches = searchQuery === departmentQuery
        ? results.filter((course) => course.code.startsWith(departmentQuery))
        : results
      const sortedResults = matches.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }))
      setCourses(sortedResults)
      writeSearchCache(cacheKey, { fetchedQuery: searchQuery, courses: sortedResults, error: '' })
    } catch {
      if (signal.aborted) return
      const message = 'Could not search courses. Please try again.'
      setCourses(null)
      setError(message)
      writeSearchCache(cacheKey, { fetchedQuery: searchQuery, courses: null, error: message })
    } finally {
      if (!signal.aborted) setBusy(false)
    }
  }, 400)

  useEffect(() => {
    if (resumeSearch) {
      const request = new AbortController()
      activeRequest.current = request
      search(initialQuery, request.signal)
      if (initialQuery === departmentQuery) search.flush()
    }
    return () => {
      search.cancel()
      activeRequest.current?.abort()
    }
  }, [departmentQuery, initialQuery, resumeSearch, search])

  function queueSearch(value: string) {
    activeRequest.current?.abort()
    search.cancel()
    setError('')
    const searchQuery = value.trim() || departmentQuery
    if (!searchQuery) {
      setBusy(false)
      setCourses(null)
      clearSearchCache(cacheKey)
      return
    }

    const request = new AbortController()
    activeRequest.current = request
    setBusy(true)
    writeSearchCache(cacheKey, { query: value, fetchedQuery: '', courses: null, error: '' })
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

  const withBacktests = courses?.filter((course) => course.hasBacktests !== false) ?? []
  const withoutBacktests = courses?.filter((course) => course.hasBacktests === false) ?? []
  const fromDepartments = (location.state as { fromDepartments?: boolean } | null)?.fromDepartments

  return (
    <QuacsLayout
      showDepartments={!department && !query.trim()}
      search={
        <form className="input-group navbar-search" onSubmit={handleSubmit}>
          <input
            id="search-bar"
            type="search"
            value={query}
            onChange={handleQueryChange}
            placeholder="Search Courses"
            aria-label="Search Courses"
            required
          />
        </form>
      }
    >
      {department ? (
        <>
          {fromDepartments ? (
            <button type="button" className="backtests-return" onClick={() => navigate(-1)}>
              Back to departments
            </button>
          ) : (
            <Link to="/" className="backtests-return">Back to departments</Link>
          )}
          <h1 className="department-title">{query.trim() ? 'Search results' : `${department.code}: ${department.name}`}</h1>
        </>
      ) : (
        <h1 className="sr-only">RPI Backtests</h1>
      )}
      {busy && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}

      {!busy && courses?.length === 0 && <p>No matching courses.</p>}
      <div inert={busy}>
        {withBacktests.length > 0 && (
          <section className="course-results">
            <h2>Courses with backtests</h2>
            <div className="card-column">
              {withBacktests.map((item) => (
                <CourseCard key={item.code} code={item.code} name={item.name} description={descriptions[item.code]}>
                  <CourseBacktests courseCode={item.code} />
                  <Link
                    className="course-page-link"
                    to={`/courses/${encodeURIComponent(item.code)}`}
                    state={{ name: item.name, fromResults: true }}
                  >
                    Open course page
                  </Link>
                </CourseCard>
              ))}
            </div>
          </section>
        )}
        {withoutBacktests.length > 0 && (
          <section className="course-results">
            <h2>Courses without backtests</h2>
            <div className="card-column">
              {withoutBacktests.map((item) => (
                <CourseCard
                  key={item.code}
                  code={item.code}
                  name={item.name}
                  description={descriptions[item.code]}
                  unavailable
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </QuacsLayout>
  )
}
