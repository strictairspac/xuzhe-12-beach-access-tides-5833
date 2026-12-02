import { meta } from './workspace'
import type { Booking, State } from './types'

export const stateKey = meta.slug + ':workspace:v1'

function normalizeBookings(value: unknown): Booking[] {
  if (!Array.isArray(value)) return []
  return value.filter((row): row is Booking => {
    const booking = row as Partial<Booking> | null
    return !!booking
      && typeof booking.id === 'string'
      && typeof booking.groupName === 'string'
      && !!booking.out && !!booking.back
      && Number.isFinite(booking.start)
  })
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(stateKey) ?? 'null') as State | null
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    // 旧版本存储没有 bookings 字段时按空预约起步，其余状态原样保留。
    return { ...data, bookings: normalizeBookings((data as Partial<State>).bookings) }
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(stateKey, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
