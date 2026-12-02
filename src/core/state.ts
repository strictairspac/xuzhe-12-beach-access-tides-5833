import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import {
  buildBooking,
  findConflicts,
  summarizeConflicts,
  validateBookingInput,
} from '../domain/booking'
import { readState, stateKey, writeState } from './storage'
import { withCrossTabLock } from './lock'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { BookOutcome, BookingInput, Item, Parameters, Role, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], bookings: [], role: 'operator' }
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  // 其他标签页写入同一存储键时，实时同步内存状态并刷新界面，
  // 让换班挑选期间看到的仍是最新预约看板。
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key !== stateKey) return
      const next = readState()
      if (next) {
        current = next
        notify()
      }
    })
  }

  /** 在跨标签页锁内重读最新状态并执行一次「校验 + 原子写入」。 */
  async function mutateBooking(task: (latest: State) => { next: State | null; outcome: BookOutcome }): Promise<BookOutcome> {
    return withCrossTabLock('ramp-booking', () => {
      const latest = readState() ?? current
      const result = task(latest)
      if (result.next) {
        const error = writeState(result.next)
        if (error) return { ok: false, error, conflicts: [] }
        current = result.next
        notify()
      }
      return result.outcome
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    /** 新预约：锁内按最新预约重新校验目标两程，冲突则整体不写入。 */
    async book(input: BookingInput, start: number): Promise<BookOutcome> {
      if (current.role === 'reader') return { ok: false, error: '访客身份仅可查看预约，请切换为录入员或复核员。', conflicts: [] }
      const inputError = validateBookingInput(input)
      if (inputError) return { ok: false, error: inputError, conflicts: [] }
      return mutateBooking(latest => {
        const booking = buildBooking(input, start)
        const conflicts = findConflicts([booking.out, booking.back], latest.bookings)
        if (conflicts.length) {
          return { next: null, outcome: { ok: false, error: summarizeConflicts(conflicts), conflicts } }
        }
        const next: State = { ...latest, bookings: [...latest.bookings, booking] }
        return { next, outcome: { ok: true, booking } }
      })
    },
    /**
     * 换班：用完整的新往返聚合替换旧预约（同一 id、version+1），单次存储写入。
     * 挑选期间不产生任何待提交状态，原预约始终照常占用；
     * 中断/刷新后存储里只可能是完整的旧预约或完整的新预约。
     */
    async reschedule(bookingId: string, input: BookingInput, start: number): Promise<BookOutcome> {
      if (current.role === 'reader') return { ok: false, error: '访客身份仅可查看预约，请切换为录入员或复核员。', conflicts: [] }
      const inputError = validateBookingInput(input)
      if (inputError) return { ok: false, error: inputError, conflicts: [] }
      return mutateBooking(latest => {
        const existing = latest.bookings.find(booking => booking.id === bookingId)
        if (!existing) {
          return { next: null, outcome: { ok: false, error: '原预约已不存在，可能已在其他标签页被取消或换班。', conflicts: [] } }
        }
        const booking = buildBooking(input, start, existing)
        const conflicts = findConflicts([booking.out, booking.back], latest.bookings, bookingId)
        if (conflicts.length) {
          return { next: null, outcome: { ok: false, error: summarizeConflicts(conflicts), conflicts } }
        }
        const next: State = {
          ...latest,
          bookings: latest.bookings.map(item => item.id === bookingId ? booking : item),
        }
        return { next, outcome: { ok: true, booking } }
      })
    },
    /** 取消预约（两步确认在界面层完成）。 */
    async cancelBooking(bookingId: string): Promise<string> {
      if (current.role === 'reader') return '访客身份仅可查看预约。'
      return withCrossTabLock('ramp-booking', () => {
        const latest = readState() ?? current
        if (!latest.bookings.some(booking => booking.id === bookingId)) return ''
        const next: State = { ...latest, bookings: latest.bookings.filter(booking => booking.id !== bookingId) }
        const error = writeState(next)
        if (error) return error
        current = next
        notify()
        return ''
      })
    },
  }
}

export const workspace = createWorkspace()
