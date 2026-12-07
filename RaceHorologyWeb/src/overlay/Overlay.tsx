import type { CSSProperties, ReactNode } from 'react'
import type { Participant } from '../api/types'
import Clock from './Clock'
import LowerThird from './LowerThird'
import type { Finish, OverlayModel } from './overlayModel'
import RankingPanel from './RankingPanel'
import type { OverlaySettings } from './settings'
import { useOverlay } from './useOverlay'
import { finishView, previousRunInfo, type RankingView, rankingView } from './view'

const position = (pos: number | undefined) => (pos ? ` (${pos}.)` : '')

interface Scene {
  participant: Participant
  time: ReactNode
  result?: ReactNode
  info?: ReactNode
  ranking?: RankingView
}

/** Participant on track: running clock, below it the result of the previous run */
function runningScene(model: OverlayModel, startNumber: number): Scene | undefined {
  const runner = model.runners.find((r) => r.participant.StartNumber === startNumber)
  if (!runner)
    return undefined
  const previous = previousRunInfo(model, runner.participant)
  return {
    participant: runner.participant,
    time: <Clock runner={runner} />,
    info: previous && `${model.currentRun}. Lauf ${previous.runTime}${position(previous.position)}`,
  }
}

/** Participant in the finish: time, rank and difference, after a moment the ranking around him */
function finishScene(model: OverlayModel, finish: Finish, settings: OverlaySettings): Scene {
  const view = finishView(model, finish)
  const participant = finish.participant

  if (view.out)
    return { participant, time: <span className="rh-ov-out">{view.out}</span> }

  const leader = view.position === 1
  const result = view.position !== undefined && (
    <>
      <div className={'rh-ov-rank' + (leader ? ' rh-ov-leader' : '')}>{view.position}</div>
      {!leader && view.diff && <div className="rh-ov-diff">+{view.diff}</div>}
    </>
  )

  // From the 2nd run on the total time is the main information, the time of the run is shown below
  const info = view.totalTime && `${model.currentRun + 1}. Lauf ${view.runTime}${position(view.runPosition)}`
  const showRanking = view.position !== undefined && model.now - finish.at >= settings.panelDelay * 1000

  return {
    participant,
    time: <span className={'rh-ov-final' + (view.official ? '' : ' rh-ov-unofficial')}>{view.totalTime ?? view.runTime}</span>,
    result,
    info,
    ranking: showRanking ? rankingView(model, participant, settings.neighbours) : undefined,
  }
}

export default function Overlay({ settings }: { settings: OverlaySettings }) {
  const model = useOverlay(settings)
  const { display } = model

  const scene =
    display.kind === 'running'
      ? runningScene(model, display.startNumber)
      : display.kind === 'finish'
        ? finishScene(model, display.finish, settings)
        : undefined

  const style = { '--rh-ov-scale': settings.scale } as CSSProperties
  return (
    <div className="rh-overlay" style={style}>
      {scene && (
        // Keyed by the participant: the bar slides in for a new participant, but stays when he finishes
        <div className="rh-ov-stack" key={scene.participant.StartNumber}>
          {scene.ranking && (
            <RankingPanel ranking={scene.ranking} title={model.currentRun > 0 ? `Gesamt nach ${model.currentRun + 1}. Lauf` : 'Zwischenstand'} />
          )}
          <LowerThird participant={scene.participant} time={scene.time} result={scene.result} info={scene.info} />
        </div>
      )}
    </div>
  )
}
