// Conversion between the time strings of the server and seconds.
// The server formats race times as e.g. "31,02", "1:02,48" or "1:02:03,45" (comma as decimal separator,
// see Utilities.ToRaceTimeString), the live run time of participants on track as "mm:ss".
// Instead of a time a run can also carry a result code such as "DSQ" or "NiZ".

/** Parses a time string of the server to seconds; undefined if it is no time (empty, result code, ...) */
export function parseRaceTime(text: string | null | undefined): number | undefined {
  if (!text)
    return undefined
  const match = /^(?:(\d+):)?(?:(\d+):)?(\d+)(?:[,.](\d+))?$/.exec(text.trim())
  if (!match)
    return undefined
  const [, a, b, s, frac] = match
  // With two colons the first part are hours, with one colon minutes
  const hours = b !== undefined ? Number(a) : 0
  const minutes = b !== undefined ? Number(b) : a !== undefined ? Number(a) : 0
  const fraction = frac ? Number(frac) / 10 ** frac.length : 0
  return hours * 3600 + minutes * 60 + Number(s) + fraction
}

/**
 * Formats a running time for the clock, truncated (never rounded up, like a timing device)
 * @param decimals number of decimals, e.g. 1 for tenths
 */
export function formatRunningTime(seconds: number, decimals: number): string {
  const factor = 10 ** decimals
  const total = Math.floor(Math.max(0, seconds) * factor + 1e-6)
  const whole = Math.floor(total / factor)
  const minutes = Math.floor(whole / 60)
  const secs = whole % 60
  const fraction = decimals > 0 ? ',' + String(total % factor).padStart(decimals, '0') : ''
  return minutes > 0 ? `${minutes}:${String(secs).padStart(2, '0')}${fraction}` : `${secs}${fraction}`
}
