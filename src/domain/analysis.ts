import type { Item, Parameters, Result } from '../core/types'
import { below } from './intervals'

const hourMinute = (minute: number) => {
  const fromMidnight = 480 + minute
  return [Math.floor(fromMidnight / 60), fromMidnight % 60].map(value => String(value).padStart(2, '0')).join(':')
}
const safe = (value: unknown) => Math.max(0, Number(value) || 0)

export function evaluate(items: Item[], config: Parameters): Result {
  const threshold = safe(config.bridge) - safe(config.clearance)
  const open = safe(config.open)
  const close = safe(config.close)
  const buffer = safe(config.buffer)
  const minWindow = Math.max(1, safe(config.minWindow))
  const slope = safe(config.slope)
  const allowedSlope = safe(config.slopeLimit)
  const samplesByTime = new Map<number, number>()
  const warnings: Result['findings'] = []
  for (const item of items) {
    const time = Number(item.values.minute)
    const level = Number(item.values.height)
    if (!Number.isFinite(time) || time < 0 || !Number.isFinite(level)) continue
    const previous = samplesByTime.get(time)
    if (previous !== undefined) warnings.push({ id: `repeat-${item.id}`, title: '同一时刻有多个读数', detail: `第 ${time} 分钟使用其中较高的训练水位。`, value: `${Math.max(previous, level)} cm`, tone: 'warn' })
    samplesByTime.set(time, Math.max(previous ?? level, level))
  }
  const samples = [...samplesByTime].map(([time, level]) => ({ time, level })).sort((a, b) => a.time - b.time)
  const waterWindows = below(samples, threshold, Math.max(1, safe(config.maxGap)))
  const clippedWindows = waterWindows.map(span => ({
    start: Math.ceil(Math.max(span.start, open) + buffer),
    end: Math.floor(Math.min(span.end, close) - buffer),
  })).filter(span => span.end - span.start >= minWindow)
  const valid = close > open && slope <= allowedSlope
  const windows = valid ? clippedWindows : []
  if (slope > allowedSlope) warnings.push({ id: 'slope', title: '坡板超出训练坡比', detail: `实测 ${slope}% 超出训练上限 ${allowedSlope}%。`, value: '改用其他坡板', tone: 'warn' })
  if (close <= open) warnings.push({ id: 'schedule', title: '服务时段倒置', detail: '志愿岗收班时刻须晚于到位时刻。', value: '复核排班', tone: 'warn' })
  const findings: Result['findings'] = windows.map((span, index) => ({
    id: `window-${index}`, title: `练习区间 ${index + 1}`, detail: `${hourMinute(span.start)}–${hourMinute(span.end)} · 两端各预留 ${buffer} 分钟`, value: `${span.end - span.start} 分钟`, tone: 'good',
  }))
  const total = windows.reduce((sum, span) => sum + span.end - span.start, 0)
  return {
    headline: samples.length < 2 ? '需补足潮尺读数' : !windows.length ? '暂无符合条件的训练窗口' : windows.length === 1 ? `仅余 ${total} 分钟训练窗口` : `共 ${windows.length} 段训练窗口`,
    summary: `训练水位需 ≤ ${threshold} cm，所有时刻以 08:00 为起点。实际通行由现场值班方核对。`,
    metrics: [
      { label: '训练窗口', value: `${windows.length} 段`, detail: '服务、坡比和训练潮尺条件的交集' },
      { label: '可练总时长', value: `${total} 分钟`, detail: '每端交接留时已扣除' },
      { label: '最低样点', value: samples.length ? `${Math.min(...samples.map(sample => sample.level))} cm` : '—', detail: '采用共用训练基准' },
    ],
    findings: [...warnings, ...findings],
    plot: { title: '各段潮尺与训练净空线', unit: 'cm', variant: 'line', marks: samples.map(sample => ({ label: hourMinute(Math.floor(sample.time)), value: sample.level, limit: threshold })) },
    windows,
  }
}
