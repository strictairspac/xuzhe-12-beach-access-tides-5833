export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot; windows?: PracticeWindow[] }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

/** 可练区间：以 08:00 为起点的分钟坐标，半开区间 [start, end)。 */
export type PracticeWindow = { start: number; end: number }
/** 一程坡道占用：去程（下滩）或回程（上滩）。 */
export type RampLeg = { kind: 'out' | 'back'; start: number; end: number; minutes: number }
/** 一组共用坡道的完整往返预约（聚合根，整体写入、整体替换）。 */
export type Booking = {
  id: string
  runId: string
  runScenario: string
  groupId: string
  groupName: string
  rampId: string
  rampName: string
  window: PracticeWindow
  outMinutes: number
  backMinutes: number
  stayMinutes: number
  /** 去程开始时刻（分钟坐标）。 */
  start: number
  out: RampLeg
  back: RampLeg
  createdAt: string
  updatedAt: string
  version: number
}
export type BookingInput = {
  runId: string
  runScenario: string
  groupId: string
  window: PracticeWindow
  outMinutes: number
  backMinutes: number
  stayMinutes: number
}
export type CandidateSlot = {
  start: number
  out: RampLeg
  staySpan: PracticeWindow
  back: RampLeg
}
export type BookingConflict = {
  bookingId: string
  groupName: string
  ranges: { kind: 'out' | 'back'; start: number; end: number }[]
  message: string
}
export type CandidateSearch = {
  slots: CandidateSlot[]
  conflicts: BookingConflict[]
  message: string
}
export type BookOutcome =
  | { ok: true; booking: Booking }
  | { ok: false; error: string; conflicts: BookingConflict[] }
export type State = { items: Item[]; runs: Snapshot[]; handoffs: Handoff[]; bookings: Booking[]; role: Role }
