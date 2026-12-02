import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'minute', label: '距 08:00', type: 'number', unit: '分钟', min: 0, max: 720 },
  { key: 'height', label: '共用基准潮尺', type: 'number', unit: 'cm', min: -300, max: 500, step: 0.1 },
]

export const seedRecords: Item[] = [
  { id: 'T-00', name: '08:00 外湾读数', group: '退潮段', values: { minute: 0, height: 105 }, note: '模拟表第一个定时读数。' },
  { id: 'T-30', name: '08:30 滩桥读数', group: '退潮段', values: { minute: 30, height: 74 }, note: '同一训练零点。' },
  { id: 'T-60', name: '09:00 北滩读数', group: '退潮段', values: { minute: 60, height: 42 }, note: '用于估计最早潮位达线时刻。' },
  { id: 'T-90', name: '09:30 北滩读数', group: '平潮段', values: { minute: 90, height: 34 }, note: '读数接近本表低位。' },
  { id: 'T-135', name: '10:15 滩桥读数', group: '回涨段', values: { minute: 135, height: 41 }, note: '下一次涨潮前的对比点。' },
  { id: 'T-170', name: '10:50 滩桥读数', group: '回涨段', values: { minute: 170, height: 58 }, note: '里侧训练桥面净空进入临界区。' },
  { id: 'T-195', name: '11:15 外湾读数', group: '回涨段', values: { minute: 195, height: 88 }, note: '结束训练前最后一个有读数的时刻。' },
]
