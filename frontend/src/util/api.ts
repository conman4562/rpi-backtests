export type CourseResult = {
  code: string
  name: string
  hasBacktests?: boolean
}

export type BacktestResult = {
  id: string
  testType: string | null
  state: string
  professor: string | null
  semester: string | null
  year: number | null
}

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api${path}`, { signal })
  if (!response.ok) throw new Error(`Request failed (${response.status})`)
  return response.json()
}

export function retrieveBacktests(courseCode: string) {
  return request<BacktestResult[]>(`/courses/${encodeURIComponent(courseCode)}/backtests`)
}

export function retrieveDownloadUrl(testId: string) {
  const params = new URLSearchParams({ testId })
  return request<{ url: string }>(`/backtests/files/download?${params}`)
}

export function retrievePreviewUrl(testId: string) {
  const params = new URLSearchParams({ testId })
  return request<{ url: string }>(`/backtests/files/preview?${params}`)
}

export function retrieveCourses(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ query })
  return request<CourseResult[]>(`/courses?${params}`, signal)
}
<<<<<<< Updated upstream
=======

export function retrieveDepartmentsWithBacktests(signal: AbortSignal) {
  return request<string[]>('/courses?availability=departments', signal)
}
>>>>>>> Stashed changes
