import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Booking, BookingConflict, BookingInput, CandidateSlot, PracticeWindow } from '../core/types'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import SectionHead from '../components/SectionHead'
import RampTimeline from '../components/booking/RampTimeline'
import CandidateList from '../components/booking/CandidateList'
import { BOOKING_GROUPS, SHARED_RAMP, getGroup } from '../domain/groups'
import {
  clock,
  parseMinutes,
  searchCandidates,
  spanLabel,
  validateBookingInput,
} from '../domain/booking'
import { rowTime } from '../core/workspace'

type SearchView = { slots: CandidateSlot[]; note: string; conflicts: BookingConflict[] }
type Feedback = { tone: 'ok' | 'warn'; text: string }

const DEFAULT_OUT = '10'
const DEFAULT_BACK = '10'
const DEFAULT_STAY = '20'

export default function Booking() {
  const [searchParams] = useSearchParams()
  const { runs, bookings, role } = useWorkspace()
  const requestedRunId = searchParams.get('runId') ?? ''

  const [runId, setRunId] = useState(requestedRunId || runs[0]?.id || '')
  const [windowIndex, setWindowIndex] = useState(0)
  const [groupId, setGroupId] = useState(BOOKING_GROUPS[0].id)
  const [outText, setOutText] = useState(DEFAULT_OUT)
  const [backText, setBackText] = useState(DEFAULT_BACK)
  const [stayText, setStayText] = useState(DEFAULT_STAY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [txConflicts, setTxConflicts] = useState<BookingConflict[]>([])
  const [selectedStart, setSelectedStart] = useState<number | null>(null)
  const [searchView, setSearchView] = useState<SearchView>({ slots: [], note: '', conflicts: [] })

  const run = runs.find(item => item.id === runId) ?? runs[0]
  const windows: PracticeWindow[] = useMemo(() => run?.result.windows ?? [], [run])
  const win = windows[Math.min(windowIndex, Math.max(0, windows.length - 1))]
  const readonly = role === 'reader'
  const editingBooking = bookings.find(item => item.id === editingId) ?? null
  const conflictIds = useMemo(() => new Set(txConflicts.map(item => item.bookingId)), [txConflicts])

  useEffect(() => {
    if (requestedRunId && runs.some(item => item.id === requestedRunId)) setRunId(requestedRunId)
  }, [requestedRunId, runs])

  useEffect(() => { setWindowIndex(0) }, [run?.id])

  /** 用给定输入扫描候选；excludeId 用于换班时排除原预约自身。 */
  function compute(input: BookingInput, excludeId?: string | null, sourceBookings: Booking[] = bookings): SearchView {
    const result = searchCandidates(input, sourceBookings, excludeId ?? undefined)
    const view: SearchView = { slots: result.slots, note: result.message, conflicts: result.conflicts }
    setSearchView(view)
    setSelectedStart(result.slots[0]?.start ?? null)
    return view
  }

  /** 从当前表单解析输入。 */
  function formInput(windowOverride?: PracticeWindow): { input?: BookingInput; error?: string } {
    if (!run) return { error: '请先选择一份演算结果。' }
    const targetWindow = windowOverride ?? win
    if (!targetWindow) return { error: '这份演算没有可练区间，无法预约往返。' }
    const outMinutes = parseMinutes(outText)
    const backMinutes = parseMinutes(backText)
    const stayMinutes = parseMinutes(stayText)
    if (outMinutes === null) return { error: '去程用时需要填写正整数分钟。' }
    if (backMinutes === null) return { error: '回程用时需要填写正整数分钟。' }
    if (stayMinutes === null) return { error: '滩上停留需要填写正整数分钟。' }
    const input: BookingInput = {
      runId: run.id,
      runScenario: run.scenario,
      groupId,
      window: targetWindow,
      outMinutes,
      backMinutes,
      stayMinutes,
    }
    const invalid = validateBookingInput(input)
    return invalid ? { error: invalid } : { input }
  }

  // 初次进入、切换演算结果或练习区间时按当前表单扫描一次候选。
  // 候选是一次显式查询：其他标签页写入后看板实时更新，但候选列表保留上次查询结果，
  // 直到再次「查找」或一次提交结束后用最新存储重扫；提交事务在锁内会重新校验，
  // 因此过期候选被提交时仍会得到明确冲突，而不会静默占时段。
  useEffect(() => {
    if (!run || !win) return
    const parsed = formInput()
    if (parsed.input) compute(parsed.input, editingId)
    // 仅在开场依据或区间变化时自动查询；表单文本与预约看板变化由按钮/提交处理。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.id, windowIndex])

  function handleSearch() {
    setTxConflicts([])
    setFeedback(null)
    const parsed = formInput()
    if (parsed.error || !parsed.input) {
      setSearchView({ slots: [], note: parsed.error ?? '请检查填写内容。', conflicts: [] })
      setSelectedStart(null)
      return
    }
    compute(parsed.input, editingId)
  }

  function chooseWindow(index: number) {
    setWindowIndex(index)
    setTxConflicts([])
    setFeedback(null)
  }

  function startEdit(booking: Booking) {
    setTxConflicts([])
    setFeedback(null)
    setConfirmCancelId(null)
    setEditingId(booking.id)
    setRunId(booking.runId)
    const runWindows = runs.find(item => item.id === booking.runId)?.result.windows ?? []
    const index = runWindows.findIndex(item => item.start === booking.window.start && item.end === booking.window.end)
    setWindowIndex(index >= 0 ? index : 0)
    setGroupId(booking.groupId)
    setOutText(String(booking.outMinutes))
    setBackText(String(booking.backMinutes))
    setStayText(String(booking.stayMinutes))
    const input: BookingInput = {
      runId: booking.runId,
      runScenario: booking.runScenario,
      groupId: booking.groupId,
      window: { ...booking.window },
      outMinutes: booking.outMinutes,
      backMinutes: booking.backMinutes,
      stayMinutes: booking.stayMinutes,
    }
    compute(input, booking.id)
    requestAnimationFrame(() => {
      document.getElementById('booking-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function cancelEdit() {
    setEditingId(null)
    setTxConflicts([])
    setFeedback(null)
    setGroupId(BOOKING_GROUPS[0].id)
    setOutText(DEFAULT_OUT)
    setBackText(DEFAULT_BACK)
    setStayText(DEFAULT_STAY)
    if (run && win) {
      compute({
        runId: run.id, runScenario: run.scenario, groupId: BOOKING_GROUPS[0].id,
        window: win, outMinutes: Number(DEFAULT_OUT), backMinutes: Number(DEFAULT_BACK), stayMinutes: Number(DEFAULT_STAY),
      }, null)
    }
  }

  async function submitSlot(slot: CandidateSlot) {
    const parsed = formInput()
    if (parsed.error || !parsed.input) {
      setFeedback({ tone: 'warn', text: parsed.error ?? '请检查填写内容。' })
      return
    }
    setBusy(true)
    setTxConflicts([])
    try {
      const outcome = editingId
        ? await workspace.reschedule(editingId, parsed.input, slot.start)
        : await workspace.book(parsed.input, slot.start)
      if (outcome.ok) {
        const booking = outcome.booking
        setFeedback({
          tone: 'ok',
          text: editingId
            ? `换班成功：${booking.groupName} 的完整往返已改为 ${clock(booking.start)} 开场——去程 ${clock(booking.out.start)}–${clock(booking.out.end)}，滩上停留 ${booking.stayMinutes} 分钟，回程 ${clock(booking.back.start)}–${clock(booking.back.end)}；旧时段已释放。`
            : `预约成功：${booking.groupName} 已锁定 ${clock(booking.start)} 开场的往返——去程 ${clock(booking.out.start)}–${clock(booking.out.end)}，滩上停留 ${booking.stayMinutes} 分钟，回程 ${clock(booking.back.start)}–${clock(booking.back.end)}。`,
        })
        setEditingId(null)
        // 提交成功后用最新存储重扫，刚占用的时段会从候选中消失。
        compute(parsed.input, null, workspace.state().bookings)
      } else {
        setTxConflicts(outcome.conflicts)
        setFeedback({ tone: 'warn', text: outcome.error })
        // 用锁内读到的最新看板重扫，清掉已被其他标签页抢走的候选。
        compute(parsed.input, editingId, workspace.state().bookings)
      }
    } finally {
      setBusy(false)
    }
  }

  async function confirmSelected() {
    if (selectedStart === null) return
    const slot = searchView.slots.find(item => item.start === selectedStart)
    if (slot) await submitSlot(slot)
  }

  async function removeBooking(booking: Booking) {
    const error = await workspace.cancelBooking(booking.id)
    setConfirmCancelId(null)
    if (error) {
      setFeedback({ tone: 'warn', text: error })
    } else {
      if (editingId === booking.id) setEditingId(null)
      setFeedback({ tone: 'ok', text: `已取消「${booking.groupName}」${clock(booking.start)} 开场的往返，坡道时段已释放。` })
    }
  }

  return <main data-testid="booking-page">
    <SectionHead title="坡道往返预约" hint="从工作台选定一份演算结果，把两程用时与滩上停留压进可练区间；共用北滩坡道的所有小组统一避让。">
      <Link className="app-link" to="/workbench">← 回工作台选演算</Link>
    </SectionHead>

    {!run ? <section className="empty">
      还没有演算结果可开场。<Link className="app-link" to="/workbench">前往通行排练窗口复算一份</Link>
    </section> : !win ? <section className="panel booking-no-window" data-testid="booking-no-window">
      <h2>这份演算没有可练区间</h2>
      <p>「{run.scenario}」（{rowTime(run.at)}）的结果中没有满足潮位、服务时段、坡比与最短时长的练习区间，因此无法安排往返。请回工作台选择「普通退潮排练」或调整参数后复算。</p>
      <div className="actions"><Link className="app-button primary app-link-button" to="/workbench">回工作台复算</Link></div>
    </section> : <div className="booking-grid">
      <div className="booking-col">
        <section className="panel">
          <h2>1 · 选演算结果与可练区间</h2>
          <label className="field">
            <span>演算结果（开场依据）</span>
            <select data-testid="run-select" value={run.id} onChange={event => setRunId(event.target.value)}>
              {runs.map(item => <option key={item.id} value={item.id}>{item.scenario} · {rowTime(item.at)} · {item.result.headline}</option>)}
            </select>
          </label>
          <div className="window-options" role="radiogroup" aria-label="可练区间">
            {windows.map((window, index) => <label key={`${window.start}-${window.end}`}
              className={'window-option' + (index === windowIndex ? ' is-active' : '')}
              data-testid="window-option" data-start={window.start} data-end={window.end}>
              <input type="radio" name="practice-window" checked={index === windowIndex} onChange={() => chooseWindow(index)} />
              <span><strong>练习区间 {index + 1} · {spanLabel(window)}</strong><small>共 {window.end - window.start} 分钟，两程都须落在本段内</small></span>
            </label>)}
          </div>
          <p className="ramp-note">共用坡道：<strong>{SHARED_RAMP.name}</strong>（{SHARED_RAMP.location}）。各小组的去程、回程占用统一互斥，首尾相接允许。</p>
        </section>

        <section className="panel" id="booking-form-panel">
          <h2>{editingBooking ? '2 · 调整换班时间' : '2 · 填两程用时与滩上停留'}</h2>
          {editingBooking && <div className="edit-banner" data-testid="edit-banner" role="status">
            正在为「{editingBooking.groupName}」换班：原预约仍按 {clock(editingBooking.start)} 开场的完整时间照常占用坡道，其他小组仍可预约剩余空档；选定新时段并确认后，旧预约才会整体替换。
            <Button className="banner-cancel" onClick={cancelEdit}>取消换班</Button>
          </div>}
          {readonly && <p className="feedback" role="alert">访客身份仅可查看预约与候选，请切换到录入员或复核员后提交。</p>}
          <div className="form-grid">
            <label className="field"><span>预约小组（共用坡道）</span>
              <select data-testid="group-select" value={groupId} onChange={event => setGroupId(event.target.value)}>
                {BOOKING_GROUPS.map(group => <option key={group.id} value={group.id}>{group.name} · {group.note}</option>)}
              </select>
            </label>
            <div className="form-grid compact booking-duration-grid">
              <label className="field"><span>去程用时<small>分钟</small></span>
                <input data-testid="out-minutes" name="outMinutes" type="number" min={1} max={300} step={1} value={outText}
                  onChange={event => setOutText(event.target.value)} />
              </label>
              <label className="field"><span>回程用时<small>分钟</small></span>
                <input data-testid="back-minutes" name="backMinutes" type="number" min={1} max={300} step={1} value={backText}
                  onChange={event => setBackText(event.target.value)} />
              </label>
              <label className="field booking-stay-field"><span>滩上停留时间<small>分钟</small></span>
                <input data-testid="stay-minutes" name="stayMinutes" type="number" min={1} max={300} step={1} value={stayText}
                  onChange={event => setStayText(event.target.value)} />
              </label>
            </div>
            <div className="actions">
              <Button primary data-testid="search-candidates" onClick={handleSearch}>查找仍能预约的往返</Button>
              {editingId && <Button onClick={cancelEdit}>取消换班</Button>}
            </div>
            {feedback && <p className={'feedback booking-feedback ' + feedback.tone} data-testid="booking-feedback" role={feedback.tone === 'warn' ? 'alert' : 'status'}>{feedback.text}</p>}
            {txConflicts.length > 0 && <div className="conflict-box" data-testid="booking-conflict" role="alert">
              <h3>{editingId ? '换班未成：新时段标明冲突' : '预约未成：时段冲突'}</h3>
              <ul>
                {txConflicts.map(conflict => <li key={conflict.bookingId} data-testid="conflict-item" data-booking-id={conflict.bookingId}>
                  <strong>{conflict.groupName}</strong>
                  <span>{conflict.message}</span>
                </li>)}
              </ul>
              <p>完整的{editingId ? '旧预约' : '原预约'}保持不变；请改选其他候选往返后再提交。</p>
            </div>}
          </div>
        </section>

        <section className="panel" data-testid="candidate-panel">
          <div className="candidate-head">
            <h2>3 · 仍能预约的往返</h2>
            <StatusPill tone={searchView.slots.length ? 'good' : 'neutral'}>{searchView.slots.length} 个候选</StatusPill>
          </div>
          <p className="candidate-rule">每个候选都保证：去程与回程各自完整落在 {spanLabel(win)} 内，两程间隔不少于填写的滩上停留，且不与任何小组的坡道占用重叠。</p>
          {searchView.note && <p className="feedback" role="alert" data-testid="candidate-note">{searchView.note}</p>}
          <CandidateList slots={searchView.slots} selectedStart={selectedStart} editing={!!editingId} busy={busy || readonly}
            currentStart={editingBooking?.start}
            onSelect={setSelectedStart} onBook={submitSlot} />
          {searchView.slots.length > 0 && <div className="actions action-row candidate-confirm-row">
            <Button primary data-testid="confirm-selected" disabled={busy || readonly || selectedStart === null} onClick={confirmSelected}>
              {editingId ? '确认把所选时段换给该预约' : '确认预约所选往返'}
            </Button>
            <small>也可以直接点击候选卡片上的{editingId ? '「换班到此时段」' : '「预约此往返」'}。</small>
          </div>}
        </section>
      </div>

      <div className="booking-col">
        <section className="panel" data-testid="ramp-board">
          <div className="candidate-head">
            <h2>共用坡道预约看板</h2>
            <StatusPill tone="good">{bookings.length} 组往返</StatusPill>
          </div>
          <RampTimeline window={win} bookings={bookings} conflictIds={conflictIds} editingId={editingId} />
        </section>

        <section className="panel" data-testid="booking-list-panel">
          <h2>已预约往返</h2>
          {bookings.length === 0 ? <div className="empty" data-testid="booking-empty">还没有预约。填好左侧用时并查找候选即可开场。</div> :
            <ul className="booking-list" data-testid="booking-list">
              {bookings.map(booking => {
                const conflict = conflictIds.has(booking.id)
                const editing = booking.id === editingId
                const group = getGroup(booking.groupId)
                return <li key={booking.id}
                  className={'booking-card' + (conflict ? ' is-conflict' : '') + (editing ? ' is-editing' : '')}
                  data-testid="booking-row" data-booking-id={booking.id}
                  data-conflict={conflict ? 'true' : undefined}>
                  <div className="booking-card-head">
                    <div>
                      <strong className="booking-group">{booking.groupName}</strong>
                      <small>{booking.rampName} · 来源：{booking.runScenario} · v{booking.version}</small>
                    </div>
                    <StatusPill tone={conflict ? 'warn' : editing ? 'warn' : 'good'}>
                      {conflict ? '冲突' : editing ? '换班挑选中·原预约有效' : '已预约'}
                    </StatusPill>
                  </div>
                  <dl className="booking-times">
                    <div><dt>去程 {booking.outMinutes} 分钟</dt><dd>{clock(booking.out.start)}–{clock(booking.out.end)}</dd></div>
                    <div><dt>滩上停留 {booking.stayMinutes} 分钟</dt><dd>{clock(booking.out.end)}–{clock(booking.back.start)}</dd></div>
                    <div><dt>回程 {booking.backMinutes} 分钟</dt><dd>{clock(booking.back.start)}–{clock(booking.back.end)}</dd></div>
                    <div><dt>可练区间</dt><dd>{spanLabel(booking.window)}</dd></div>
                  </dl>
                  <div className="actions booking-card-actions">
                    <Button data-testid="reschedule-button" data-booking-id={booking.id} onClick={() => startEdit(booking)}>换班时间</Button>
                    {confirmCancelId === booking.id
                      ? <span className="cancel-confirm">确认取消该往返？
                          <Button className="danger-button" data-testid="cancel-confirm-button" data-booking-id={booking.id} onClick={() => removeBooking(booking)}>确认取消</Button>
                          <Button onClick={() => setConfirmCancelId(null)}>保留</Button>
                        </span>
                      : <Button data-testid="cancel-booking-button" data-booking-id={booking.id} disabled={readonly} onClick={() => setConfirmCancelId(booking.id)}>取消预约</Button>}
                    {conflict && <span className="conflict-flag" data-testid="row-conflict-flag">与本次提交冲突</span>}
                    <span className="sr-only">{group.name} 使用 {group.rampId} 坡道</span>
                  </div>
                </li>
              })}
            </ul>}
        </section>
      </div>
    </div>}
  </main>
}
