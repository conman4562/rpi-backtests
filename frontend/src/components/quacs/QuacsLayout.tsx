<<<<<<< Updated upstream
import { useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import logo from '../../assets/rpi-backtests-logo.png'
=======
import { useEffect, useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router-dom'
import logo from '../../assets/rpi-backtests-logo.png'
import { retrieveDepartmentsWithBacktests } from '../../util/api'
>>>>>>> Stashed changes
import schools from './schools.json'
import './QuacsLayout.css'

type QuacsLayoutProps = {
  search?: ReactNode
  showDepartments?: boolean
  children: ReactNode
}

// QuACS App.vue and Home.vue markup adapted to React and the Backtests search.
export function QuacsLayout({ search, showDepartments, children }: QuacsLayoutProps) {
  const [navOpen, setNavOpen] = useState(false)
<<<<<<< Updated upstream
=======
  const [availableDepartments, setAvailableDepartments] = useState<Set<string> | null>(null)
>>>>>>> Stashed changes
  const { key } = useLocation()
  const navigationType = useNavigationType()

  useLayoutEffect(() => {
    if (navigationType === 'PUSH') window.scrollTo(0, 0)
  }, [key, navigationType])

<<<<<<< Updated upstream
=======
  useEffect(() => {
    if (!showDepartments) return

    const request = new AbortController()
    retrieveDepartmentsWithBacktests(request.signal)
      .then((codes) => {
        if (!request.signal.aborted) setAvailableDepartments(new Set(codes))
      })
      .catch(() => {
        // Unavailable data does not mean the department has no backtests.
      })
    return () => request.abort()
  }, [showDepartments])

>>>>>>> Stashed changes
  return (
    <div className="quacs-home">
      <div className="quacs-wrapper">
        <nav className="navbar navbar-expand-xl navbar-light bg-light" aria-label="Site navigation">
          <Link className="navbar-brand" to="/">
            <img src={logo} alt="RPI Backtests Home" />
          </Link>
          <button
            className="navbar-toggler"
            type="button"
            aria-controls="nav-collapse"
            aria-expanded={navOpen}
            aria-label="Project links"
            onClick={() => setNavOpen(!navOpen)}
          >
            <span className="navbar-toggler-icon" />
          </button>
          {search}
          <div className={navOpen ? 'navbar-collapse collapse show' : 'navbar-collapse collapse'} id="nav-collapse">
            <ul className="navbar-nav ml-auto">
              <li className="nav-text">
                <a className="nav-link" href="https://github.com/conman4562/rpi-backtests">GitHub</a>
              </li>
              <li className="nav-text">
                <a className="nav-link" href="https://discord.gg/DpxvnX3nY2">Discord</a>
              </li>
            </ul>
          </div>
        </nav>
        {/* Notice below the navbar, ported from QuACS UnofficialScheduleWarning.vue and its
            placement in App.vue (quacs/quacs@a198156); the text and mailto link are Backtests'. */}
        <div className="row unofficial-warning-row" style={{ paddingTop: '1rem' }}>
          <div className="col-lg-1" />
          <div className="col-lg">
            <div className="unofficial-schedule-warning">
              Professors, please email <a href="mailto:kostic@rpi.edu">kostic@rpi.edu</a> with any copyright or
              takedown requests.
            </div>
          </div>
          <div className="col-lg-1" />
        </div>
        <main className="container-fluid quacs-content">
          <div className="row">
            <div className="col-lg-1" />
            <div className="col-lg">
              {children}
              {showDepartments && (
                <div className="department-cards card-columns">
                  {schools.map((school) => (
                    <section className="card" key={school.name}>
                      <div className="card-header" role="heading" aria-level={2}>{school.name}</div>
                      <div className="card-body">
<<<<<<< Updated upstream
                        {school.depts.map((department) => (
                          <div key={department.code}>
                            <Link
                              className="nav-link department-link"
                              to={{ pathname: '/', search: `?department=${department.code}` }}
                              state={{ fromDepartments: true }}
                            >
                              <span className="department-code">{department.code}</span>
                              {' '}{department.name}
                            </Link>
                          </div>
                        ))}
=======
                        {school.depts.map((department) => {
                          const unavailable = availableDepartments?.has(department.code) === false
                          return (
                            <div key={department.code}>
                              <Link
                                className="nav-link department-link"
                                to={{ pathname: '/', search: `?department=${department.code}` }}
                                state={{ fromDepartments: true }}
                              >
                                <span className={unavailable ? 'department-code unavailable' : 'department-code'}>
                                  {department.code}
                                </span>
                                {' '}{department.name}
                                {unavailable && <span className="sr-only"> (no approved backtests)</span>}
                              </Link>
                            </div>
                          )
                        })}
>>>>>>> Stashed changes
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
            <div className="col-lg-1" />
          </div>
        </main>
      </div>
      <footer className="footer">
        <div className="footer-links">
          <a href="https://discord.gg/DpxvnX3nY2">Discord</a>
          <a href="https://github.com/conman4562/rpi-backtests">GitHub</a>
        </div>
        <div>Layout by <a className="quacs-credit" href="https://quacs.org">QuACS</a></div>
        <div className="footer-copyright">RPI Backtests</div>
      </footer>
    </div>
  )
}
