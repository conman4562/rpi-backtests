import type { CourseResult } from './api'

export type SearchCache = {
  query: string
  fetchedQuery: string
  courses: CourseResult[] | null
  error: string
}

const emptyCache = (): SearchCache => ({
  query: '',
  fetchedQuery: '',
  courses: null,
  error: '',
})

let cache: SearchCache = emptyCache()

export function readSearchCache(): SearchCache {
  return cache
}

export function writeSearchCache(next: Partial<SearchCache>): void {
  cache = { ...cache, ...next }
}

export function clearSearchCache(): void {
  cache = emptyCache()
}
