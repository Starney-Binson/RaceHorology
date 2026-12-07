import { useEffect, useRef } from 'react'
import { type Runner, runningTime } from './overlayModel'
import { formatRunningTime } from './raceTime'

/**
 * Running time of a participant on track, in tenths. Updated with every frame directly in the DOM, so React does
 * not have to render the whole overlay 60 times a second.
 */
export default function Clock({ runner }: { runner: Runner }) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      if (ref.current)
        ref.current.textContent = formatRunningTime(runningTime(runner, performance.now()), 1)
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [runner])

  return <span ref={ref} className="rh-ov-clock" />
}
