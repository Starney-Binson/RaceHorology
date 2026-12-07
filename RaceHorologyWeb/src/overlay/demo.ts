// Simulated race for trying out the overlay without RaceHorology (URL parameter "demo").
// Sends the same messages as the WebSocket /api/LiveData: participants start every few seconds, so usually
// several are on track; now and then one does not reach the finish. Results are summed up and grouped by class.

import type { LiveDataHandlers } from '../api/liveData'
import type { LiveDataMessage, OnTrackEntry, Participant, RaceResultEntry } from '../api/types'
import { formatRunningTime } from './raceTime'

const START_INTERVAL_MS = 12000
const RESTART_DELAY_MS = 15000
/** RaceHorology collects result changes for 200 ms before sending the race result */
const RESULT_DELAY_MS = 200
const DNF_PROBABILITY = 0.1

const PEOPLE: [string, string, string, string][] = [
  ['Berger', 'Lena', 'SC Hochfeld', 'W'],
  ['Kofler', 'Marie', 'SV Talblick', 'W'],
  ['Wagner', 'Sophie', 'WSV Bergheim', 'W'],
  ['Huber', 'Anna', 'SC Hochfeld', 'W'],
  ['Lechner', 'Julia', 'SK Seewald', 'W'],
  ['Brandl', 'Emma', 'SV Talblick', 'W'],
  ['Fuchs', 'Hannah', 'WSV Bergheim', 'W'],
  ['Moser', 'Laura', 'SK Seewald', 'W'],
  ['Steiner', 'Lukas', 'SC Hochfeld', 'M'],
  ['Gruber', 'Felix', 'SV Talblick', 'M'],
  ['Hofer', 'Jonas', 'WSV Bergheim', 'M'],
  ['Mayr', 'Paul', 'SK Seewald', 'M'],
  ['Pichler', 'Max', 'SC Hochfeld', 'M'],
  ['Eder', 'Simon', 'SV Talblick', 'M'],
  ['Winkler', 'Tobias', 'WSV Bergheim', 'M'],
  ['Schmid', 'Elias', 'SK Seewald', 'M'],
]

const PARTICIPANTS: Participant[] = PEOPLE.map(([name, firstname, club, sex], i) => ({
  Id: String(100 + i),
  StartNumber: i + 1,
  Name: name,
  Firstname: firstname,
  Sex: sex,
  Year: 2012 + (i % 3),
  Club: club,
  Nation: 'GER',
  Class: sex === 'W' ? 'U14 weiblich' : 'U14 männlich',
  Group: 'Schüler',
}))

/** Result of a run: time in seconds or a result code */
type RunOutcome = number | 'NiZ'

interface DemoRunner {
  participant: Participant
  startedAt: number
  /** Planned run time (s); undefined if the participant does not reach the finish */
  plannedTime?: number
  /** Leaves the track (time, or point of the DNF) after this many seconds */
  leaveAfter: number
  lastSecond: number
}

const randomTime = (base: number) => base + Math.random() * 4

/** Run time of a participant on track as sent by RaceHorology: whole seconds, "mm:ss" */
function onTrackTime(seconds: number): string {
  const s = Math.floor(seconds)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/**
 * Starts the simulation
 * @param simulatedRun run to simulate, counted from 1; in the 2nd run the results of the 1st are made up
 * @returns Function that stops the simulation
 */
export function startDemo({ onMessage, onStatus }: LiveDataHandlers, simulatedRun: number): () => void {
  const runs = 2
  let run = 0
  let results = new Map<number, RunOutcome[]>()
  let nextStarter = 0
  let lastStartAt = 0
  let onTrack: DemoRunner[] = []
  const timeouts = new Set<number>()

  const send = (message: LiveDataMessage) => onMessage(message)
  const later = (ms: number, action: () => void) => {
    const t = window.setTimeout(() => {
      timeouts.delete(t)
      action()
    }, ms)
    timeouts.add(t)
  }

  const sendOnTrack = (now: number) => {
    const data: OnTrackEntry[] = [...onTrack].reverse().map((r) => ({
      ...r.participant,
      Runtime: onTrackTime((now - r.startedAt) / 1000),
      DisqualText: null,
    }))
    send({ type: 'ontrack', data })
  }

  const sendOnStart = () => send({ type: 'onstart', data: PARTICIPANTS.slice(nextStarter, nextStarter + 3) })

  const sendRaceResult = () => {
    const groups: Record<string, RaceResultEntry[]> = {}
    for (const cls of new Set(PARTICIPANTS.map((p) => p.Class))) {
      const members = PARTICIPANTS.filter((p) => p.Class === cls)

      // Rank per run
      const runPositions = (r: number) => {
        const timed = members
          .map((p) => ({ p, t: results.get(p.StartNumber)?.[r] }))
          .filter((x): x is { p: Participant; t: number } => typeof x.t === 'number')
          .sort((a, b) => a.t - b.t)
        return new Map(timed.map((x, i) => [x.p.StartNumber, i + 1]))
      }
      const positions = Array.from({ length: runs }, (_, r) => runPositions(r))

      // Total = sum of the runs up to the current one, only if all of them are valid
      const totals = members.map((p) => {
        const outcomes = results.get(p.StartNumber) ?? []
        const done = outcomes.slice(0, run + 1)
        const total = done.length === run + 1 && done.every((o) => typeof o === 'number') ? (done as number[]).reduce((a, b) => a + b, 0) : undefined
        return { p, outcomes, total }
      })
      const ranked = totals.filter((x) => x.total !== undefined).sort((a, b) => a.total! - b.total!)
      const best = ranked[0]?.total
      const unranked = totals.filter((x) => x.total === undefined)

      groups[cls] = [...ranked, ...unranked].map(({ p, outcomes, total }) => {
        const out = outcomes.find((o) => o === 'NiZ')
        return {
          ...p,
          Position: total !== undefined ? ranked.findIndex((x) => x.p === p) + 1 : 0,
          Totaltime: total !== undefined ? formatRunningTime(total, 2) : null,
          DiffToFirst: total !== undefined && best !== undefined && total > best ? formatRunningTime(total - best, 2) : '',
          DisqualText: out ? 'Nicht im Ziel' : null,
          Runtimes: Array.from({ length: runs }, (_, r) => {
            const o = outcomes[r]
            if (o === undefined)
              return {}
            return typeof o === 'number' ? { Runtime: formatRunningTime(o, 2), Position: positions[r].get(p.StartNumber) ?? 0 } : { Runtime: o, Position: 0 }
          }),
          JustModified: false,
        }
      })
    }
    send({ type: 'raceresult', fields: {}, groupby: 'Class', data: groups })
  }

  const restart = (simulatedRun: number) => {
    run = simulatedRun
    results = new Map()
    // In the 2nd run the results of the 1st run are known already
    if (run > 0)
      for (const p of PARTICIPANTS)
        results.set(p.StartNumber, [Math.random() < DNF_PROBABILITY / 2 ? 'NiZ' : randomTime(p.Sex === 'W' ? 31 : 30)])
    nextStarter = 0
    // The first participant starts 2 s after the (re)start
    lastStartAt = performance.now() - START_INTERVAL_MS + 2000
    onTrack = []
    send({ type: 'currentracerun', data: { type: 'Slalom', run: String(run + 1) } })
    sendOnStart()
    sendOnTrack(performance.now())
    sendRaceResult()
  }

  const step = () => {
    const now = performance.now()

    // Start the next participant
    if (nextStarter < PARTICIPANTS.length && now - lastStartAt >= START_INTERVAL_MS) {
      const p = PARTICIPANTS[nextStarter++]
      lastStartAt = now
      // Participants without a time in the 1st run do not start in the 2nd
      if (run === 0 || typeof results.get(p.StartNumber)?.[0] === 'number') {
        const dnf = Math.random() < DNF_PROBABILITY
        const plannedTime = randomTime(p.Sex === 'W' ? 31 : 30)
        onTrack.push({ participant: p, startedAt: now, plannedTime: dnf ? undefined : plannedTime, leaveAfter: dnf ? plannedTime / 2 : plannedTime, lastSecond: 0 })
        send({ type: 'event_participant', data: { EventType: 'Started', Participant: p, RunResult: null } })
        sendOnTrack(now)
      }
      sendOnStart()
    }

    for (const runner of [...onTrack]) {
      const elapsed = (now - runner.startedAt) / 1000

      // Finish (or DNF): first the on-track list, then the event, the race result 200 ms later, as RaceHorology does
      if (elapsed >= runner.leaveAfter) {
        onTrack = onTrack.filter((r) => r !== runner)
        const outcomes = results.get(runner.participant.StartNumber) ?? []
        outcomes[run] = runner.plannedTime ?? 'NiZ'
        results.set(runner.participant.StartNumber, outcomes)
        sendOnTrack(now)
        send({
          type: 'event_participant',
          data: { EventType: 'Finished', Participant: runner.participant, RunResult: { Runtime: formatRunningTime(Math.floor(elapsed), 2), DisqualText: null } },
        })
        later(RESULT_DELAY_MS, sendRaceResult)
        continue
      }

      // The run time of participants on track is sent once a second
      if (Math.floor(elapsed) > runner.lastSecond) {
        runner.lastSecond = Math.floor(elapsed)
        sendOnTrack(now)
      }
    }

    // All through: start over
    if (nextStarter >= PARTICIPANTS.length && onTrack.length === 0 && now - lastStartAt > RESTART_DELAY_MS)
      restart(run)
  }

  onStatus('connected')
  later(0, () => restart(simulatedRun - 1))
  const ticker = window.setInterval(step, 50)

  return () => {
    window.clearInterval(ticker)
    timeouts.forEach((t) => window.clearTimeout(t))
  }
}
