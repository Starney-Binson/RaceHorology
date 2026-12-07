import type { ReactNode } from 'react'
import type { Participant } from '../api/types'

interface LowerThirdProps {
  participant: Participant
  /** Time box: the running clock or the finish time */
  time: ReactNode
  /** Rank and difference after the finish */
  result?: ReactNode
  /** Additional line below, e.g. the result of the previous run */
  info?: ReactNode
}

/** Bar at the bottom left with start number, name, club and time */
export default function LowerThird({ participant: p, time, result, info }: LowerThirdProps) {
  const origin = [p.Club, p.Nation].filter(Boolean).join(' · ')
  return (
    <div className="rh-ov-lowerthird">
      <div className="rh-ov-bar">
        <div className="rh-ov-bib">{p.StartNumber || ''}</div>
        <div className="rh-ov-person">
          <div className="rh-ov-name">
            <span className="rh-ov-lastname">{p.Name}</span> {p.Firstname}
          </div>
          {origin && <div className="rh-ov-origin">{origin}</div>}
        </div>
        <div className="rh-ov-time">{time}</div>
        {result}
      </div>
      {info && <div className="rh-ov-info">{info}</div>}
    </div>
  )
}
