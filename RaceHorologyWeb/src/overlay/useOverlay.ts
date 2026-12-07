import { useEffect, useMemo, useReducer } from 'react'
import { connectLiveData, type LiveDataHandlers } from '../api/liveData'
import { startDemo } from './demo'
import { initialModel, type OverlayModel, overlayReducer } from './overlayModel'
import type { OverlaySettings } from './settings'

/** Interval in which hold times etc. are checked */
const TICK_MS = 100

/**
 * Feeds the live data (or the demo) into the overlay model. All data is delayed by settings.delay so the
 * overlay matches the camera feed, which arrives in OBS with some latency.
 */
export function useOverlay(settings: OverlaySettings): OverlayModel {
  const reducer = useMemo(() => overlayReducer(settings), [settings])
  const [model, dispatch] = useReducer(reducer, initialModel)

  useEffect(() => {
    const timers = new Set<number>()
    const delayed = (action: () => void) => {
      if (settings.delay <= 0)
        return action()
      const timer = window.setTimeout(() => {
        timers.delete(timer)
        action()
      }, settings.delay)
      timers.add(timer)
    }

    const handlers: LiveDataHandlers = {
      onMessage: (message) => delayed(() => dispatch({ kind: 'message', message, now: performance.now() })),
      onStatus: (status) => dispatch({ kind: 'status', status, now: performance.now() }),
    }
    const disconnect = settings.demo ? startDemo(handlers, settings.demo) : connectLiveData(handlers)
    const ticker = window.setInterval(() => dispatch({ kind: 'tick', now: performance.now() }), TICK_MS)

    return () => {
      disconnect()
      window.clearInterval(ticker)
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [settings])

  return model
}
