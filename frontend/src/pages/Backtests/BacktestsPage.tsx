import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { retrieveBacktests, retrieveDownloadUrl, retrievePreviewUrl } from '../../util/api'
import type { BacktestResult } from '../../util/api'

type BacktestsLocationState = {
  name?: string
}

export function BacktestsPage() {
  const { courseCode: courseCodeParam } = useParams()
  const location = useLocation()
  const courseCode = courseCodeParam ? decodeURIComponent(courseCodeParam) : ''
  const courseName = (location.state as BacktestsLocationState | null)?.name

  const [backtests, setBacktests] = useState<BacktestResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!courseCode) {
      setError('Missing course code.')
      setBacktests(null)
      return
    }

    let cancelled = false
    setBusy(true)
    setError('')
    setBacktests(null)

    async function fetchBacktests() {
      try {
        const results = await retrieveBacktests(courseCode)
        if (!cancelled) setBacktests(results)
      } catch {
        if (!cancelled) setError('Could not load backtests for this course. Please try again.')
      } finally {
        if (!cancelled) setBusy(false)
      }
    }

    fetchBacktests()

    return () => {
      cancelled = true
    }
  }, [courseCode])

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

  async function previewPdf(testId: string) {
    setBusy(true)
    setError('')
    try {
      const { url } = await retrievePreviewUrl(testId)
      window.open(url, '_blank', 'noopener,noreferrer')
    } catch {
      setError('Could not preview this PDF. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const heading =
    courseName && courseName !== courseCode
      ? `Backtests for ${courseCode} — ${courseName}`
      : `Backtests for ${courseCode || 'unknown course'}`

  return (
    <main>
      <p>
        <Link to="/">Back</Link>
      </p>
      <h1>{heading}</h1>

      {busy && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}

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
              <button onClick={() => previewPdf(test.id)} disabled={busy}>
                Preview PDF
              </button>{' '}
              <button onClick={() => downloadPdf(test.id)} disabled={busy}>
                Download PDF
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
