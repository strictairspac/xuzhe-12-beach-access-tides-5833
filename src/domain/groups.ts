/** 共用坡道与预约小组（演示模型）。所有小组同用北滩坡道，坡道占用时段互斥。 */
export type SharedRamp = { id: string; name: string; location: string }
export type BookingGroup = { id: string; name: string; rampId: string; note: string }

export const SHARED_RAMP: SharedRamp = {
  id: 'north-beach-ramp',
  name: '北滩共用坡道',
  location: '北滩 · 模拟滩桥无障碍坡道',
}

export const BOOKING_GROUPS: BookingGroup[] = [
  { id: 'weiwan-edu', name: '苇湾自然教育组', rampId: SHARED_RAMP.id, note: '本次模拟排练牵头组' },
  { id: 'fengyuan-family', name: '风鸢亲子体验组', rampId: SHARED_RAMP.id, note: '亲子家庭往返体验' },
  { id: 'tantu-birdwatch', name: '滩涂观鸟志愿组', rampId: SHARED_RAMP.id, note: '早间滩涂观察班次' },
  { id: 'wuzhang-coach', name: '无障碍陪练小组', rampId: SHARED_RAMP.id, note: '坡道志愿岗一对一陪练' },
]

export function getGroup(id: string): BookingGroup {
  return BOOKING_GROUPS.find(group => group.id === id) ?? BOOKING_GROUPS[0]
}
