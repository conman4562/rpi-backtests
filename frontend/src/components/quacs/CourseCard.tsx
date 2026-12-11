import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './CourseCard.css'

type CourseCardProps = {
  code: string
  name?: string
  description?: string
  startExpanded?: boolean
  unavailable?: boolean
  children?: ReactNode
}

// QuACS CourseCard.vue measures the inner wrapper and animates the outer height.
export function CourseCard({
  code, name, description, startExpanded = false, unavailable = false, children,
}: CourseCardProps) {
  const cardId = useId()
  const [{ expanded, hasOpened }, setDisclosure] = useState({
    expanded: startExpanded,
    hasOpened: startExpanded,
  })
  const growDiv = useRef<HTMLDivElement>(null)
  const measuringWrapper = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const section = growDiv.current
    const wrapper = measuringWrapper.current
    if (!section || !wrapper) return

    if (!expanded) {
      section.style.height = '0'
      return
    }

    function measure() {
      if (section && wrapper) section.style.height = `${wrapper.clientHeight}px`
    }

    measure()
    // Backtests can arrive after the card starts opening.
    const observer = new ResizeObserver(measure)
    observer.observe(wrapper)
    return () => observer.disconnect()
  }, [expanded])

  return (
    <div className="card course-card">
      <button
        type="button"
        className={`card-header course-card-header${expanded ? ' header_expanded' : ''}`}
        aria-expanded={expanded}
        aria-controls={`${cardId}-sections`}
        aria-labelledby={`${cardId}-title`}
        aria-describedby={description ? `${cardId}-description` : undefined}
        disabled={unavailable}
        onClick={() => setDisclosure((current) => ({ expanded: !current.expanded, hasOpened: true }))}
      >
        <span className="course-title-line">
          <span>
            <svg
              aria-hidden="true"
              className={`open_close_icon${expanded ? ' opened_icon' : ''}`}
              viewBox="0 0 192 512"
            >
              <path fill="currentColor" d="M0 384.662V127.338c0-17.818 21.543-26.741 34.142-14.142l128.662 128.662c7.81 7.81 7.81 20.474 0 28.284L34.142 398.804C21.543 411.404 0 402.48 0 384.662z" />
            </svg>{' '}
            <span className="course-title" id={`${cardId}-title`}>
              <span className="course-code">{code}</span>
              {name && name !== code && `: ${name}`}
            </span>
          </span>
        </span>
        {description && <span className="course-description" id={`${cardId}-description`}>{description}</span>}
      </button>
      <div className="section-grow" id={`${cardId}-sections`} ref={growDiv} inert={!expanded}>
        <div ref={measuringWrapper}>
          <div className={expanded ? 'card-body expanded' : 'card-body'}>
            {hasOpened && children}
          </div>
        </div>
      </div>
    </div>
  )
}
