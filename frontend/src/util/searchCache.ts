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
let cacheKey: string | undefined

export function readSearchCache(key: string): SearchCache {
  return key === cacheKey ? cache : emptyCache()
}

export function writeSearchCache(key: string, next: Partial<SearchCache>): void {
  cache = { ...readSearchCache(key), ...next }
  cacheKey = key
}

export function clearSearchCache(key: string): void {
  if (cacheKey === key) {
    cache = emptyCache()
    cacheKey = undefined
  }
}
