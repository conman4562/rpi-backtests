import { useEffect, useState } from 'react'
import catalogUrl from './courseDescriptions.json?url'

type Descriptions = Partial<Record<string, string>>

let catalogRequest: Promise<Descriptions> | undefined

export function useCourseDescriptions(needed = true) {
  const [descriptions, setDescriptions] = useState<Descriptions>({})

  useEffect(() => {
    if (!needed) return

    let active = true
    catalogRequest ??= fetch(catalogUrl)
      .then((response) => {
        if (!response.ok) throw new Error('Could not load course descriptions')
        return response.json() as Promise<Descriptions>
      })
      .catch((error) => {
        catalogRequest = undefined
        throw error
      })
    catalogRequest
      .then((catalog) => {
        if (active) setDescriptions(catalog)
      })
      .catch(() => {
        // Courses stay usable if the optional catalog fails to load.
      })

    return () => { active = false }
  }, [needed])

  return descriptions
}
