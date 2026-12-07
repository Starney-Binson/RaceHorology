// State of the overlay, derived purely from the messages of the WebSocket /api/LiveData and the time.
// No React and no browser API in here: every function gets the current time ("now", milliseconds,
// e.g. performance.now()) passed in, which keeps the logic deterministic and testable.

import type { ConnectionStatus } from '../api/liveData'
import { findEntry } from '../api/results'
import type { LiveDataMessage, OnTrackEntry, Participant, RaceResultEntry, RaceResultList } from '../api/types'
import { parseRaceTime } from './raceTime'
import type { OverlaySettings } from './settings'

/** A participant on track; the running time is computed locally from zeroAt */
export interface Runner {
  participant: Participant
  /** Point in time (ms) at which the run time of the participant was 0 */
  zeroAt: number
  /** Point in time (ms) since when the participant is missing in the on-track list of the server */
  missingSince?: number
}

/** A participant who left the track (finished, DNF, ...) */
export interface Finish {
  participant: Participant
  /** Point in time (ms) of the finish */
  at: number
  /** Locally measured run time (s) at the finish; shown until the official time arrives */
  localTime?: number
}

export type Display =
  | { kind: 'idle' }
  | { kind: 'running'; startNumber: number }
  | { kind: 'finish'; finish: Finish }

export interface OverlayModel {
  status: ConnectionStatus
  /** Index (counted from 0) of the run currently timed */
  currentRun: number
  raceResult: RaceResultList | null
  /** Participants on track, the one who started first comes first */
  runners: Runner[]
  /** Finishes of participants not shown at that time; shown once their official time arrived */
  pending: Finish[]
  display: Display
  /** Point in time (ms) of the last update */
  now: number
}

export type OverlayInput =
  | { kind: 'message'; message: LiveDataMessage; now: number }
  | { kind: 'status'; status: ConnectionStatus; now: number }
  | { kind: 'tick'; now: number }

/** The server sends the run time of participants on track only in whole seconds, and up to one second old */
const ONTRACK_RESOLUTION_S = 2
/** Allowed deviation of the local clock beyond that before it is corrected (network latency) */
const CLOCK_TOLERANCE_S = 0.25
/** Time a participant may be missing in the on-track list before he is removed (the finish event follows) */
const MISSING_GRACE_MS = 3000
/** Time a pending finish waits for its official time */
const PENDING_TIMEOUT_MS = 5000

export const initialModel: OverlayModel = {
  status: 'connecting',
  currentRun: 0,
  raceResult: null,
  runners: [],
  pending: [],
  display: { kind: 'idle' },
  now: 0,
}

/** Local run time (s) of a participant on track */
export function runningTime(runner: Runner, now: number): number {
  return (now - runner.zeroAt) / 1000
}

/** The entry of a participant in the race result together with its group */
export function raceResultEntry(model: OverlayModel, p: Participant): { group: string; entry: RaceResultEntry } | undefined {
  const found = findEntry(model.raceResult?.data, p)
  return found ? { group: found[0], entry: found[1] } : undefined
}

/** Official result of the current run: the time in seconds, or the result code / text if there is no valid time */
export function officialRunResult(model: OverlayModel, p: Participant): { time?: number; text: string } | undefined {
  const entry = raceResultEntry(model, p)?.entry
  const run = entry?.Runtimes[model.currentRun]
  if (!entry || (!run?.Runtime && !entry.DisqualText))
    return undefined
  const text = run?.Runtime || entry.DisqualText || ''
  return { time: parseRaceTime(run?.Runtime), text }
}

function byStart(a: Runner, b: Runner) {
  return a.zeroAt - b.zeroAt
}

function onStarted(model: OverlayModel, p: Participant, now: number): OverlayModel {
  if (model.runners.some((r) => r.participant.StartNumber === p.StartNumber))
    return model
  return { ...model, runners: [...model.runners, { participant: p, zeroAt: now }].sort(byStart) }
}

/**
 * Takes over the on-track list of the server: adds participants not known yet and corrects the local clock
 * if it deviates from the run time of the server. Participants missing in the list are only marked, the finish
 * event that removes them may arrive after the list.
 */
function onOnTrack(model: OverlayModel, entries: OnTrackEntry[], now: number): OverlayModel {
  const runners: Runner[] = entries.map((e) => {
    const serverTime = parseRaceTime(e.Runtime)
    const known = model.runners.find((r) => r.participant.StartNumber === e.StartNumber)
    if (!known)
      return { participant: e, zeroAt: now - (serverTime ?? 0) * 1000 }

    let zeroAt = known.zeroAt
    if (serverTime !== undefined) {
      const local = runningTime(known, now)
      if (local < serverTime - CLOCK_TOLERANCE_S || local > serverTime + ONTRACK_RESOLUTION_S + CLOCK_TOLERANCE_S)
        zeroAt = now - serverTime * 1000
    }
    return { participant: e, zeroAt }
  })

  const missing = model.runners
    .filter((r) => !entries.some((e) => e.StartNumber === r.participant.StartNumber))
    .map((r) => ({ ...r, missingSince: r.missingSince ?? now }))

  return { ...model, runners: [...runners, ...missing].sort(byStart) }
}

function onFinished(model: OverlayModel, p: Participant, now: number): OverlayModel {
  const runner = model.runners.find((r) => r.participant.StartNumber === p.StartNumber)
  const finish: Finish = { participant: p, at: now, localTime: runner && runningTime(runner, now) }
  const runners = model.runners.filter((r) => r !== runner)

  // The participant shown finished: show his result right away
  if (model.display.kind === 'running' && model.display.startNumber === p.StartNumber)
    return { ...model, runners, display: { kind: 'finish', finish } }

  // Someone else finished: show him only once it is clear he has a valid time (no DNF, ...)
  return { ...model, runners, pending: [...model.pending.filter((f) => f.participant.StartNumber !== p.StartNumber), finish] }
}

function onRaceResult(model: OverlayModel, raceResult: RaceResultList, now: number): OverlayModel {
  let next: OverlayModel = { ...model, raceResult }

  // A finish with a valid official time takes over the display, even while another result is shown
  const valid = next.pending.filter((f) => officialRunResult(next, f.participant)?.time !== undefined)
  if (valid.length > 0) {
    const latest = valid[valid.length - 1]
    next = {
      ...next,
      pending: next.pending.filter((f) => !valid.includes(f)),
      display: { kind: 'finish', finish: { ...latest, at: now } },
    }
  }
  return next
}

function onMessage(model: OverlayModel, message: LiveDataMessage, now: number): OverlayModel {
  switch (message.type) {
    case 'currentracerun': {
      const run = Number(message.data.run)
      // Another race or run: everything known so far belongs to the previous one
      return { ...initialModel, status: model.status, raceResult: model.raceResult, currentRun: run > 0 ? run - 1 : 0, now }
    }
    case 'ontrack':
      return onOnTrack(model, message.data, now)
    case 'raceresult':
      return onRaceResult(model, message, now)
    case 'event_participant':
      return message.data.EventType === 'Started'
        ? onStarted(model, message.data.Participant, now)
        : onFinished(model, message.data.Participant, now)
    default:
      return model
  }
}

/** The participant on track to show, depending on the setting "focus" */
function focusedDisplay(runners: Runner[], settings: OverlaySettings): Display {
  if (runners.length === 0)
    return { kind: 'idle' }
  const runner = settings.focus === 'finish' ? runners[0] : runners[runners.length - 1]
  return { kind: 'running', startNumber: runner.participant.StartNumber }
}

/** Seconds the result of a finished participant stays visible */
export function holdTime(model: OverlayModel, finish: Finish, settings: OverlaySettings): number {
  const official = officialRunResult(model, finish.participant)
  return official && official.time === undefined ? settings.outHold : settings.hold
}

/** Advances the display with the time: ends the hold time of a result, switches to the next participant, ... */
function advance(model: OverlayModel, settings: OverlaySettings): OverlayModel {
  const { now } = model
  const runners = model.runners.filter((r) => r.missingSince === undefined || now - r.missingSince < MISSING_GRACE_MS)
  const pending = model.pending.filter((f) => now - f.at < PENDING_TIMEOUT_MS)

  let display = model.display
  if (display.kind === 'finish') {
    if (now - display.finish.at >= holdTime(model, display.finish, settings) * 1000)
      display = focusedDisplay(runners, settings)
  } else {
    display = focusedDisplay(runners, settings)
  }

  return { ...model, runners, pending, display }
}

export function overlayReducer(settings: OverlaySettings) {
  return (model: OverlayModel, input: OverlayInput): OverlayModel => {
    const withTime = { ...model, now: input.now }
    switch (input.kind) {
      case 'status':
        return { ...withTime, status: input.status }
      case 'message':
        return advance(onMessage(withTime, input.message, input.now), settings)
      case 'tick':
        return advance(withTime, settings)
    }
  }
}
