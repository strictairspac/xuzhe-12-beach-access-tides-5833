import type { CandidateSlot } from '../../core/types'
import { Button } from '../../library'
import { clock } from '../../domain/booking'

type Props = {
  slots: CandidateSlot[]
  selectedStart: number | null
  editing: boolean
  busy: boolean
  currentStart?: number
  onSelect: (start: number) => void
  onBook: (slot: CandidateSlot) => void
}

export default function CandidateList({ slots, selectedStart, editing, busy, currentStart, onSelect, onBook }: Props) {
  if (!slots.length) return null
  return <ul className="candidate-list" data-testid="candidate-list" aria-label="仍可预约的往返">
    {slots.map(slot => {
      const isCurrent = currentStart === slot.start
      const selected = selectedStart === slot.start
      return <li key={slot.start}
        className={'candidate-card' + (selected ? ' is-selected' : '')}
        data-testid="candidate-card" data-start={slot.start}>
        <label className="candidate-pick">
          <input type="radio" name="candidate-start" value={slot.start} checked={selected}
            data-testid="candidate-radio"
            onChange={() => onSelect(slot.start)} />
          <span className="candidate-times">
            <strong className="candidate-open">可预约往返 · {clock(slot.start)} 开场{isCurrent && <em className="current-badge">现用时段</em>}</strong>
            <span>去程 {clock(slot.out.start)}–{clock(slot.out.end)}（{slot.out.minutes} 分钟）</span>
            <span>滩上停留 {slot.staySpan.end - slot.staySpan.start} 分钟（{clock(slot.staySpan.start)}–{clock(slot.staySpan.end)}）</span>
            <span>回程 {clock(slot.back.start)}–{clock(slot.back.end)}（{slot.back.minutes} 分钟）</span>
          </span>
        </label>
        <Button primary disabled={busy}
          data-testid={editing ? 'reschedule-candidate' : 'book-candidate'}
          data-start={slot.start}
          onClick={() => onBook(slot)}>
          {editing ? '换班到此时段' : '预约此往返'}
        </Button>
      </li>
    })}
  </ul>
}
