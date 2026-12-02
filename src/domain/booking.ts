import type {
  Booking,
  BookingConflict,
  BookingInput,
  CandidateSearch,
  CandidateSlot,
  PracticeWindow,
  RampLeg,
} from '../core/types'
import { getGroup, SHARED_RAMP } from './groups'

/** 时间坐标零点：所有分钟数都从 08:00 起算，与潮尺演算一致。 */
export const DAY_BASE_MINUTES = 8 * 60

export function clock(minute: number): string {
  const total = DAY_BASE_MINUTES + Math.round(minute)
  const hour = Math.floor(total / 60)
  const minuteOfHour = total % 60
  return `${String(hour).padStart(2, '0')}:${String(minuteOfHour).padStart(2, '0')}`
}

export function spanLabel(span: PracticeWindow): string {
  return `${clock(span.start)}–${clock(span.end)}`
}

export function durationText(minutes: number): string {
  return `${minutes} 分钟`
}

/** 预约表单中的时长必须是正整数分钟，候选时刻按整分钟枚举。 */
export function parseMinutes(raw: string): number | null {
  const value = Number(raw)
  if (raw.trim() === '' || !Number.isFinite(value) || !Number.isInteger(value) || value <= 0) return null
  return value
}

export function validateBookingInput(input: BookingInput): string {
  if (!input.runId) return '请先选择一份演算结果。'
  if (!input.window || !Number.isFinite(input.window.start) || !Number.isFinite(input.window.end) || input.window.end <= input.window.start) {
    return '所选演算结果没有可用的练习区间，请先在工作台复算。'
  }
  for (const [label, value] of [
    ['去程用时', input.outMinutes],
    ['回程用时', input.backMinutes],
    ['滩上停留', input.stayMinutes],
  ] as const) {
    if (!Number.isInteger(value) || value <= 0) return `${label}需要填写正整数分钟。`
    if (value > 300) return `${label}不能超过 300 分钟。`
  }
  return ''
}

export function buildLeg(kind: RampLeg['kind'], start: number, minutes: number): RampLeg {
  return { kind, start, end: start + minutes, minutes }
}

/**
 * 由预约输入和去程起点构造一份完整往返。
 * 时间轴：去程 [start, start+out] → 滩上停留 stay → 回程 [start+out+stay, +back]。
 * 传 existing 时表示换班：同一聚合 id 整体替换并递增版本，绝不只改半程。
 */
export function buildBooking(input: BookingInput, start: number, existing?: Booking): Booking {
  const group = getGroup(input.groupId)
  const out = buildLeg('out', start, input.outMinutes)
  const backStart = start + input.outMinutes + input.stayMinutes
  const back = buildLeg('back', backStart, input.backMinutes)
  const stamp = new Date().toISOString()
  const base: Booking = {
    id: existing?.id ?? crypto.randomUUID(),
    runId: input.runId,
    runScenario: input.runScenario,
    groupId: group.id,
    groupName: group.name,
    rampId: SHARED_RAMP.id,
    rampName: SHARED_RAMP.name,
    window: { ...input.window },
    outMinutes: input.outMinutes,
    backMinutes: input.backMinutes,
    stayMinutes: input.stayMinutes,
    start,
    out,
    back,
    createdAt: existing?.createdAt ?? stamp,
    updatedAt: stamp,
    version: existing ? existing.version + 1 : 1,
  }
  return base
}

/** 半开区间相交判定：首尾相接（a.end === b.start）不算冲突。 */
export function spansOverlap(a: PracticeWindow, b: PracticeWindow): boolean {
  return a.start < b.end && b.start < a.end
}

export function bookingLegs(booking: Booking): RampLeg[] {
  return [booking.out, booking.back]
}

function conflictMessage(booking: Booking, ranges: BookingConflict['ranges']): string {
  const describe = (leg: RampLeg) => `${leg.kind === 'out' ? '去程' : '回程'} ${clock(leg.start)}–${clock(leg.end)}`
  const own = bookingLegs(booking).map(describe).join('、')
  const hit = ranges.map(range => `${range.kind === 'out' ? '去程' : '回程'} ${clock(range.start)}–${clock(range.end)}`).join('、')
  return `与「${booking.groupName}」已预约的往返（${own}）在坡道时段重叠（冲突段：${hit}）。共用坡道同一时刻只能服务一组。`
}

/** 找出若干坡道占用区间与既有预约的冲突；换班时排除被修改的那条预约自身。 */
export function findConflicts(legs: RampLeg[], bookings: Booking[], excludeBookingId?: string): BookingConflict[] {
  const conflicts: BookingConflict[] = []
  for (const booking of bookings) {
    if (booking.id === excludeBookingId) continue
    const ownLegs = bookingLegs(booking)
    const ranges: BookingConflict['ranges'] = []
    for (const leg of legs) {
      if (ownLegs.some(other => spansOverlap(leg, other))) {
        ranges.push({ kind: leg.kind, start: leg.start, end: leg.end })
      }
    }
    if (ranges.length) {
      conflicts.push({ bookingId: booking.id, groupName: booking.groupName, ranges, message: conflictMessage(booking, ranges) })
    }
  }
  return conflicts
}

/**
 * 枚举仍可预约的往返候选。
 * 候选按去程起点逐分钟扫描；每个候选都保证两程完整落在所选可练区间内，
 * 且两程之间至少留出填写的滩上停留时间（此处按恰好停留枚举，更长停留可后移起点）。
 */
export function searchCandidates(input: BookingInput, bookings: Booking[], excludeBookingId?: string): CandidateSearch {
  const invalid = validateBookingInput(input)
  if (invalid) return { slots: [], conflicts: [], message: invalid }
  const { window, outMinutes, backMinutes, stayMinutes } = input
  const required = outMinutes + stayMinutes + backMinutes
  const windowLength = window.end - window.start
  if (windowLength < required) {
    return {
      slots: [],
      conflicts: [],
      message: `两程用时与滩上停留合计需要 ${required} 分钟（去程 ${outMinutes} + 停留 ${stayMinutes} + 回程 ${backMinutes}），所选可练区间 ${spanLabel(window)} 仅 ${windowLength} 分钟，无法容纳完整往返；请调短用时/停留，或选择更长的练习区间。`,
    }
  }
  const slots: CandidateSlot[] = []
  const blockedBookingIds = new Set<string>()
  for (let start = window.start; start + required <= window.end; start += 1) {
    const out = buildLeg('out', start, outMinutes)
    const back = buildLeg('back', start + outMinutes + stayMinutes, backMinutes)
    const conflicts = findConflicts([out, back], bookings, excludeBookingId)
    if (!conflicts.length) {
      slots.push({ start, out, staySpan: { start: out.end, end: back.start }, back })
    } else {
      for (const conflict of conflicts) blockedBookingIds.add(conflict.bookingId)
    }
  }
  if (!slots.length) {
    const blockers = bookings.filter(booking => blockedBookingIds.has(booking.id))
    const conflicts = blockers.map(booking => ({
      bookingId: booking.id,
      groupName: booking.groupName,
      ranges: [],
      message: `所选区间内的候选时刻都与「${booking.groupName}」等小组的坡道占用冲突。`,
    }))
    return {
      slots: [],
      conflicts,
      message: '该区间内逐分钟扫描后没有仍可预约的往返：每个候选起点都会撞上已预约的坡道时段。请调整用时/停留，或换一段练习区间。',
    }
  }
  return { slots, conflicts: [], message: '' }
}

/** 汇总事务提交时的冲突，用于页面标明冲突来源。 */
export function summarizeConflicts(conflicts: BookingConflict[]): string {
  if (!conflicts.length) return '该时段已被占用，请重新选择候选往返。'
  return conflicts.map(conflict => conflict.message).join(' ')
}
