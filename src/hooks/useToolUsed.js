import { useEffect, useRef } from 'react'
import { trackUsage } from '../lib/usage'
import { useSupporter } from './useSupporter'

// Sends `tool_used` the first time `when` is true in a mount, and never again
// in that mount. Waits for sign-in state so the event carries the right tier.
export function useToolUsed(tool, action, when) {
  const { isLoading } = useSupporter()
  const sent = useRef(false)
  useEffect(() => {
    if (sent.current || !when || isLoading) return
    sent.current = true
    trackUsage('tool_used', { tool, action })
  }, [tool, action, when, isLoading])
}
