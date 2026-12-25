import { useEffect, useRef, useState } from 'react'

// Measures the rendered pixel width of the chart's own SVG element so the viewBox can be set
// to match it exactly (1 SVG unit = 1 px) — keeps the chart genuinely full-width without the
// non-uniform stretching (or letterboxing) that comes from scaling a fixed-aspect-ratio viewBox
// to fit a container of a different aspect ratio. Returns [ref for the svg, width].
export function useChartWidth(defaultWidth = 1000) {
  const ref = useRef(null)
  const [width, setWidth] = useState(defaultWidth)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect?.width
      if (w) setWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, width]
}
