// Derives what the overlay shows from the model. Rank, total time and difference are taken as calculated
// by RaceHorology, i.e. according to the race configuration (time combination, grouping).

import type { Participant, RaceResultEntry } from '../api/types'
import { type Finish, officialRunResult, type OverlayModel, raceResultEntry } from './overlayModel'
import { formatRunningTime } from './raceTime'

export interface FinishView {
  /** Time of the current run: the official one or, until it arrives, the locally measured one */
  runTime: string
  official: boolean
  /** Participant has no valid time; the text is the result code or the reason (e.g. "NiZ", "Tor 12") */
  out?: string
  /** Rank and total time according to the race configuration; total time only from the 2nd run on */
  position?: number
  totalTime?: string
  /** Difference to the leader, empty for the leader */
  diff?: string
  /** Rank in the current run (only from the 2nd run on) */
  runPosition?: number
}

export function finishView(model: OverlayModel, finish: Finish): FinishView {
  const official = officialRunResult(model, finish.participant)
  if (!official)
    return { runTime: finish.localTime !== undefined ? formatRunningTime(finish.localTime, 1) : '', official: false }
  if (official.time === undefined)
    return { runTime: '', official: true, out: official.text }

  const entry = raceResultEntry(model, finish.participant)?.entry
  const laterRun = model.currentRun > 0
  return {
    runTime: official.text,
    official: true,
    position: entry?.Position || undefined,
    totalTime: laterRun ? entry?.Totaltime || undefined : undefined,
    diff: entry?.DiffToFirst || undefined,
    runPosition: laterRun ? entry?.Runtimes[model.currentRun]?.Position || undefined : undefined,
  }
}

/** Result of the previous run, shown while the participant is on track in a later run */
export function previousRunInfo(model: OverlayModel, p: Participant): { runTime: string; position?: number } | undefined {
  if (model.currentRun === 0)
    return undefined
  const entry = raceResultEntry(model, p)?.entry
  const run = entry?.Runtimes[model.currentRun - 1]
  return run?.Runtime ? { runTime: run.Runtime, position: run.Position || undefined } : undefined
}

export interface RankingView {
  /** Name of the group (e.g. class) according to the grouping of the race; empty if not grouped */
  group: string
  rows: RaceResultEntry[]
  startNumber: number
}

/**
 * Section of the ranking of the participant's group: the participant with `neighbours` ranks before and after;
 * at the top or the bottom of the list the section keeps its size.
 */
export function rankingView(model: OverlayModel, p: Participant, neighbours: number): RankingView | undefined {
  const found = raceResultEntry(model, p)
  if (!found)
    return undefined
  const ranked = (model.raceResult?.data[found.group] ?? []).filter((e) => e.Position > 0)
  const index = ranked.findIndex((e) => e.StartNumber === p.StartNumber)
  if (index < 0)
    return undefined

  const size = 2 * neighbours + 1
  const first = Math.max(0, Math.min(index - neighbours, ranked.length - size))
  return { group: found.group, rows: ranked.slice(first, first + size), startNumber: p.StartNumber }
}
