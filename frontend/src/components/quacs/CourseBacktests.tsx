import { useEffect, useState } from 'react'
import { retrieveBacktests, retrieveDownloadUrl, retrievePreviewUrl } from '../../util/api'
import type { BacktestResult } from '../../util/api'

export function CourseBacktests({ courseCode }: { courseCode: string }) {
  const [backtests, setBacktests] = useState<BacktestResult[] | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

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

  return (
    <>
      {busy && <p role="status">Loading…</p>}
      {error && <p role="alert">{error}</p>}
      {backtests?.length === 0 && <p>No approved backtests for this course yet.</p>}
      {backtests && backtests.length > 0 && (
        <table className="backtests-table">
          <thead>
            <tr>
              <th scope="col">Backtests</th>
              <th scope="col">PDF</th>
            </tr>
          </thead>
          <tbody>
            {backtests.map((test) => (
              <tr key={test.id}>
                <td>
                  {[
                    test.testType ?? 'Unknown exam type',
                    test.state,
                    test.professor,
                    [test.semester, test.year].filter(Boolean).join(' '),
                  ].filter(Boolean).join(', ')}
                </td>
                <td className="backtest-actions">
                  <button onClick={() => previewPdf(test.id)} disabled={busy}>
                    Preview PDF
                  </button>{' '}
                  <button onClick={() => downloadPdf(test.id)} disabled={busy}>
                    Download PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}
