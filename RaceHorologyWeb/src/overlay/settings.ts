/**
 * Settings of the overlay, given as URL parameters, e.g. /overlay/?hold=10&delay=300
 * (so they can be set in the OBS browser source without rebuilding).
 */
export interface OverlaySettings {
  /** Seconds the result of a finished participant stays visible */
  hold: number
  /** Seconds after the finish until the ranking panel appears */
  panelDelay: number
  /** Seconds a participant without valid time (DNF, DSQ, ...) stays visible */
  outHold: number
  /** Milliseconds all data is delayed, to match the latency of the camera feed */
  delay: number
  /**
   * Which participant is shown if several are on track:
   * 'finish' = the one who started first (arrives next, camera at the finish),
   * 'start' = the one who started last (camera at the start)
   */
  focus: 'finish' | 'start'
  /** Number of ranks shown before and after the finished participant in the ranking panel */
  neighbours: number
  /** Scaling of the whole overlay (layout is designed for 1920x1080) */
  scale: number
  /** Simulates a race instead of connecting to RaceHorology: 0 = off, otherwise the run to simulate (1 or 2) */
  demo: number
}

function numberParam(params: URLSearchParams, name: string, fallback: number, min: number, max: number): number {
  const value = Number(params.get(name))
  if (params.get(name) === null || !Number.isFinite(value))
    return fallback
  return Math.min(max, Math.max(min, value))
}

export function readSettings(search: string = window.location.search): OverlaySettings {
  const params = new URLSearchParams(search)
  return {
    hold: numberParam(params, 'hold', 8, 1, 120),
    panelDelay: numberParam(params, 'panelDelay', 2, 0, 60),
    outHold: numberParam(params, 'outHold', 4, 1, 60),
    delay: numberParam(params, 'delay', 0, 0, 10000),
    focus: params.get('focus') === 'start' ? 'start' : 'finish',
    neighbours: Math.round(numberParam(params, 'neighbours', 2, 1, 5)),
    scale: numberParam(params, 'scale', 1, 0.25, 4),
    // "?demo" simulates the 1st run, "?demo=2" the 2nd run
    demo: params.has('demo') ? (params.get('demo') === '2' ? 2 : 1) : 0,
  }
}
