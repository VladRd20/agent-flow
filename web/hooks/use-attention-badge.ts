import { useEffect } from 'react'
import { COLORS } from '@/lib/colors'
import { setAttentionWaiting } from '@/lib/attention-badge'

/** While any agent waits for permission: "(N) Needs permission · " title prefix + favicon dot. Restores on clear/unmount. */
export function useAttentionBadge(waiting: number): void {
  useEffect(() => {
    setAttentionWaiting(waiting, COLORS.waiting_permission)
  }, [waiting])
  useEffect(() => () => setAttentionWaiting(0, COLORS.waiting_permission), [])
}
