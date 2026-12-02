import type { Booking, PracticeWindow } from '../../core/types'
import { clock } from '../../domain/booking'

type Props = {
  window: PracticeWindow | null
  bookings: Booking[]
  conflictIds?: Set<string>
  editingId?: string | null
}

/** 坡道时间轴：可练区间为底轨，每条预约画出去程占用、滩上停留（虚段）与回程占用。 */
export default function RampTimeline({ window, bookings, conflictIds, editingId }: Props) {
  const points: number[] = [0]
  if (window) points.push(window.start, window.end)
  for (const booking of bookings) points.push(booking.out.start, booking.back.end)
  let lo = Math.floor(Math.min(...points) - 12)
  let hi = Math.ceil(Math.max(...points) + 12)
  if (hi - lo < 90) {
    const center = (lo + hi) / 2
    lo = Math.floor(center - 45)
    hi = Math.ceil(center + 45)
  }
  const span = hi - lo
  const percent = (minute: number) => ((minute - lo) / span) * 100
  const ticks = Array.from({ length: 7 }, (_, index) => lo + (span * index) / 6)

  return <div className="ramp-timeline" data-testid="ramp-timeline" aria-label="共用坡道时段图">
    <div className="tl-axis" aria-hidden="true">
      {ticks.map((tick, index) => <span key={index} style={{ left: percent(tick) + '%' }}>{clock(tick)}</span>)}
    </div>
    <div className="tl-row tl-window-row">
      <span className="tl-label">可练区间</span>
      <div className="tl-track">
        {window && <div className="tl-window" data-testid="timeline-window"
          style={{ left: percent(window.start) + '%', width: Math.max(1.5, percent(window.end) - percent(window.start)) + '%' }}
          title={`可练区间 ${clock(window.start)}–${clock(window.end)}`}>
          <span>{clock(window.start)}–{clock(window.end)}</span>
        </div>}
      </div>
    </div>
    {bookings.length === 0 && <div className="tl-empty">尚无预约，查找候选往返后在此显示坡道占用。</div>}
    {bookings.map(booking => {
      const conflict = conflictIds?.has(booking.id)
      const editing = booking.id === editingId
      return <div key={booking.id}
        className={'tl-row tl-booking-row' + (conflict ? ' is-conflict' : '') + (editing ? ' is-editing' : '')}
        data-testid="timeline-booking" data-booking-id={booking.id}
        title={`${booking.groupName}：去程 ${clock(booking.out.start)}–${clock(booking.out.end)}，停留 ${booking.stayMinutes} 分钟，回程 ${clock(booking.back.start)}–${clock(booking.back.end)}`}>
        <span className="tl-label">{booking.groupName}</span>
        <div className="tl-track">
          <div className="tl-stay-ghost" aria-hidden="true"
            style={{ left: percent(booking.out.end) + '%', width: Math.max(0.6, percent(booking.back.start) - percent(booking.out.end)) + '%' }} />
          <div className="tl-leg tl-out" data-testid="timeline-leg" data-kind="out"
            style={{ left: percent(booking.out.start) + '%', width: Math.max(0.8, percent(booking.out.end) - percent(booking.out.start)) + '%' }}>
            <span>去</span>
          </div>
          <div className="tl-leg tl-back" data-testid="timeline-leg" data-kind="back"
            style={{ left: percent(booking.back.start) + '%', width: Math.max(0.8, percent(booking.back.end) - percent(booking.back.start)) + '%' }}>
            <span>回</span>
          </div>
        </div>
      </div>
    })}
    <ul className="tl-legend" aria-hidden="true">
      <li><i className="legend-window" />可练区间</li>
      <li><i className="legend-out" />去程坡道占用</li>
      <li><i className="legend-stay" />滩上停留（坡道空闲）</li>
      <li><i className="legend-back" />回程坡道占用</li>
    </ul>
  </div>
}
