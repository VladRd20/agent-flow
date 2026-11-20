/** Cached `(pointer: coarse)` match (false outside a browser). Shared by the overlay plates and fit-to-view so both agree on "compact". */
let coarseCached: boolean | null = null

export function isCoarsePointer(): boolean {
  if (coarseCached === null) {
    coarseCached = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches
  }
  return coarseCached
}
