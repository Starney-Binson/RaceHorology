import type { RankingView } from './view'

/** Section of the ranking around the participant who just finished */
export default function RankingPanel({ ranking, title }: { ranking: RankingView; title: string }) {
  return (
    <div className="rh-ov-ranking">
      <div className="rh-ov-ranking-title">
        {ranking.group && <span className="rh-ov-ranking-group">{ranking.group}</span>}
        <span>{title}</span>
      </div>
      {ranking.rows.map((e) => (
        <div key={e.Id} className={'rh-ov-ranking-row' + (e.StartNumber === ranking.startNumber ? ' rh-ov-current' : '')}>
          <span className="rh-ov-ranking-pos">{e.Position}</span>
          <span className="rh-ov-ranking-name">
            <span className="rh-ov-lastname">{e.Name}</span> {e.Firstname}
          </span>
          <span className="rh-ov-ranking-club">{e.Club}</span>
          <span className="rh-ov-ranking-time">{e.Totaltime}</span>
          <span className="rh-ov-ranking-diff">{e.DiffToFirst ? `+${e.DiffToFirst}` : ''}</span>
        </div>
      ))}
    </div>
  )
}
