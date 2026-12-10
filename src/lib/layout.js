import { useEffect, useState } from 'react'

// The shell goes two-column at exactly this breakpoint, and so does the CSS.
// Keep this string identical to the landscape panel media query in index.css:
// the screens that hand a section over to the panel ask this hook, and if the
// two ever disagree a section disappears with nothing taking its place.
export const WIDE = '(orientation: landscape) and (min-width: 900px) and (min-height: 500px)'

export function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches)
  useEffect(() => {
    const mq = window.matchMedia(WIDE)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    // The first paint reads the query synchronously, but a rotation that lands
    // between that read and this effect would otherwise be missed.
    on()
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}
