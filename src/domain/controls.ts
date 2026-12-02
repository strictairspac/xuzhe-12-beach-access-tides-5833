import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'bridge', label: '坡道低端高程', type: 'number', unit: 'cm', min: 0, max: 500 },
  { key: 'clearance', label: '训练留空高度', type: 'number', unit: 'cm', min: 0, max: 100 },
  { key: 'slope', label: '演练坡面坡度', type: 'number', unit: '%', min: 0, max: 25, step: 0.1 },
  { key: 'slopeLimit', label: '训练坡度上限', type: 'number', unit: '%', min: 0, max: 25, step: 0.1 },
  { key: 'open', label: '志愿岗到位', type: 'number', unit: '分钟', min: 0, max: 720 },
  { key: 'close', label: '志愿岗收班', type: 'number', unit: '分钟', min: 0, max: 720 },
  { key: 'buffer', label: '每端交接时间', type: 'number', unit: '分钟', min: 0, max: 60 },
  { key: 'minWindow', label: '最短演练时长', type: 'number', unit: '分钟', min: 1, max: 180 },
  { key: 'maxGap', label: '相邻读数间隔上限', type: 'number', unit: '分钟', min: 1, max: 180 },
]

export const scenarios: Scenario[] = [
  { name: '普通退潮排练', description: '08:20 前部署完毕，使用北滩坡道。', values: { bridge: 70, clearance: 15, slope: 6.5, slopeLimit: 8, open: 20, close: 178, buffer: 8, minWindow: 20, maxGap: 50 } },
  { name: '陆侧设备晚到', description: '10:00 后才能开始志愿岗演练，复核剩余时间。', values: { bridge: 70, clearance: 15, slope: 6.5, slopeLimit: 8, open: 120, close: 178, buffer: 8, minWindow: 20, maxGap: 50 } },
  { name: '临时短坡板', description: '替换后的坡板较陡，保持同一场排练的上限。', values: { bridge: 70, clearance: 15, slope: 9.1, slopeLimit: 8, open: 20, close: 178, buffer: 8, minWindow: 20, maxGap: 50 } },
]
