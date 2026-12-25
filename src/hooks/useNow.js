import { useEffect, useState } from 'react'

// The wall clock as state, re-read every `intervalMs`: what a countdown to a
// timestamp on a row renders against.
export function useNow(intervalMs) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
