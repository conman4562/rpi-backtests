import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { retrieveDepartmentsWithBacktests } from '../../util/api'
import { QuacsLayout } from './QuacsLayout'

// The layout asks the backend which departments have backtests; never hit the network in tests.
vi.mock('../../util/api', () => ({
  retrieveDepartmentsWithBacktests: vi.fn(),
}))

const NOTICE = 'Professors, please email kostic@rpi.edu with any copyright or takedown requests.'

// QuacsLayout uses React Router hooks, so it has to render inside a router.
function renderLayout(props: { showDepartments?: boolean } = {}) {
  return render(
    <MemoryRouter>
      <QuacsLayout {...props}>
        <p>Page content</p>
      </QuacsLayout>
    </MemoryRouter>,
  )
}

function notice() {
  return document.querySelector<HTMLElement>('.unofficial-schedule-warning')
}

describe('QuacsLayout copyright notice', () => {
  beforeEach(() => {
    vi.mocked(retrieveDepartmentsWithBacktests).mockReset()
    vi.mocked(retrieveDepartmentsWithBacktests).mockResolvedValue([])
  })

  it('shows the takedown notice text', () => {
    renderLayout()
    expect(notice()).toHaveTextContent(NOTICE, { normalizeWhitespace: true })
  })

  it('links the address with mailto', () => {
    renderLayout()
    const link = screen.getByRole('link', { name: 'kostic@rpi.edu' })
    expect(link).toHaveAttribute('href', 'mailto:kostic@rpi.edu')
    expect(notice()).toContainElement(link)
  })

  it('sits below the navbar and above the page content', () => {
    renderLayout()
    const nav = screen.getByRole('navigation', { name: 'Site navigation' })
    const banner = notice()!
    const content = screen.getByText('Page content')
    expect(nav.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(banner.compareDocumentPosition(content) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(nav).not.toContainElement(banner)
    expect(screen.getByRole('main')).not.toContainElement(banner)
  })

  it('keeps the QuACS grid: a centered column between two col-lg-1 spacers', () => {
    renderLayout()
    const row = notice()!.closest<HTMLElement>('.unofficial-warning-row')!
    expect(row).toHaveClass('row')
    const columns = Array.from(row.children).map((column) => column.className)
    expect(columns).toEqual(['col-lg-1', 'col-lg', 'col-lg-1'])
    expect(row).toHaveStyle({ paddingTop: '1rem' })
  })

  it('renders exactly one notice', () => {
    renderLayout()
    expect(document.querySelectorAll('.unofficial-schedule-warning')).toHaveLength(1)
  })

  it('shows the notice on pages without the department list', () => {
    renderLayout({ showDepartments: false })
    expect(notice()).toBeInTheDocument()
    expect(retrieveDepartmentsWithBacktests).not.toHaveBeenCalled()
  })

  it('shows the notice on the department page, even if the department request fails', async () => {
    vi.mocked(retrieveDepartmentsWithBacktests).mockRejectedValue(new Error('offline'))
    renderLayout({ showDepartments: true })
    expect(await screen.findByText('Computer Science', { exact: false })).toBeInTheDocument()
    expect(notice()).toHaveTextContent(NOTICE, { normalizeWhitespace: true })
  })

  it('keeps the QuACS credit in the footer', () => {
    renderLayout()
    expect(screen.getByRole('link', { name: 'QuACS' })).toHaveAttribute('href', 'https://quacs.org')
  })
})
