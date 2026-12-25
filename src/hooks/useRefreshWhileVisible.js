import { useEffect } from 'react'

// Calls `refresh` when the tab becomes visible again and every 60 seconds
// while it is, for as long as `key` is set (an event id; a new one
// re-subscribes). Play Hub's own site refetches on focus, and its Pusher
// channel doesn't push match results (no message on a match completing,
// Worlds 2026 round 1), hence the timer. `refresh` is read when the hook
// subscribes: it must stay correct from an old render (functional updates).
export function useRefreshWhileVisible(key, refresh) {
  useEffect(() => {
    if (!key) return
    function handleVisibility() {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    const id = setInterval(handleVisibility, 60000)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      clearInterval(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
}
