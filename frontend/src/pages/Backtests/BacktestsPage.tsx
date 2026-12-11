import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CourseBacktests } from '../../components/quacs/CourseBacktests'
import { CourseCard } from '../../components/quacs/CourseCard'
import { QuacsLayout } from '../../components/quacs/QuacsLayout'
import { useCourseDescriptions } from '../../components/quacs/useCourseDescriptions'
import { retrieveCourses } from '../../util/api'

type BacktestsLocationState = {
  name?: string
  fromResults?: boolean
}

export function BacktestsPage() {
  const { courseCode } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const state = location.state as BacktestsLocationState | null

  return (
    <QuacsLayout>
      {state?.fromResults ? (
        <button type="button" className="backtests-return" onClick={() => navigate(-1)}>Back to results</button>
      ) : (
        <Link to="/" className="backtests-return">Back to departments</Link>
      )}
      {courseCode ? (
        <CourseDetails key={courseCode} courseCode={courseCode} nameFromSearch={state?.name} />
      ) : (
        <p role="alert">Missing course code.</p>
      )}
    </QuacsLayout>
  )
}

function CourseDetails({ courseCode, nameFromSearch }: { courseCode: string; nameFromSearch?: string }) {
  const [nameFromLookup, setNameFromLookup] = useState<string>()
  const courseName = nameFromSearch || nameFromLookup
  const descriptions = useCourseDescriptions()

  useEffect(() => {
    if (nameFromSearch) return

    const lookup = new AbortController()
    retrieveCourses(courseCode, lookup.signal)
      .then((courses) => {
        if (!lookup.signal.aborted) {
          setNameFromLookup(courses.find((course) => course.code === courseCode)?.name)
        }
      })
      .catch(() => {
        // The course code still identifies the card if its title is unavailable.
      })
    return () => lookup.abort()
  }, [courseCode, nameFromSearch])

  return (
    <>
      <h1 className="sr-only">{courseName && courseName !== courseCode ? courseCode + ': ' + courseName : courseCode}</h1>
      <CourseCard code={courseCode} name={courseName} description={descriptions[courseCode]} startExpanded>
        <CourseBacktests courseCode={courseCode} />
      </CourseCard>
    </>
  )
}
