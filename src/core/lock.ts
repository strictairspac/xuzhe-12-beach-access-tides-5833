/**
 * 跨标签页互斥锁。
 * 优先使用 Web Locks（同源标签页共享锁管理器，Chromium/Playwright 均支持）；
 * 不可用时退化为 localStorage 抢占锁（同步检查+写入，配合过期接管）。
 * 预约提交事务必须在锁内「重读最新存储 → 校验冲突 → 单次原子写入」，
 * 这样两个标签页同时提交同一时段也只会有一个成功。
 */

const LOCK_PREFIX = 'xuzhe-12-beach-access-tides:lock:'
const FALLBACK_TTL_MS = 8000
const ACQUIRE_WAIT_MS = 25

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

function hasWebLocks(): boolean {
  return typeof navigator !== 'undefined'
    && typeof navigator.locks !== 'undefined'
    && typeof navigator.locks.request === 'function'
}

async function withLocalStorageLock<T>(name: string, task: () => Promise<T> | T): Promise<T> {
  const key = LOCK_PREFIX + name
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  const acquire = (): boolean => {
    let raw: string | null = null
    try { raw = localStorage.getItem(key) } catch { raw = null }
    if (raw) {
      try {
        const holder = JSON.parse(raw) as { token?: string; until?: number }
        if (holder.until && holder.until > Date.now()) return false
      } catch {
        // 损坏的锁记录直接接管
      }
    }
    try {
      // 检查与写入在同一个同步任务内完成，其他标签页的同步块不会插入。
      localStorage.setItem(key, JSON.stringify({ token, until: Date.now() + FALLBACK_TTL_MS }))
    } catch {
      return false
    }
    return true
  }
  while (!acquire()) await delay(ACQUIRE_WAIT_MS)
  try {
    return await task()
  } finally {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const holder = JSON.parse(raw) as { token?: string }
        if (holder.token === token) localStorage.removeItem(key)
      }
    } catch {
      // 锁释放失败不影响提交结果，TTL 会自动接管。
    }
  }
}

export function withCrossTabLock<T>(name: string, task: () => Promise<T> | T): Promise<T> {
  if (hasWebLocks()) {
    return navigator.locks.request(LOCK_PREFIX + name, { mode: 'exclusive' }, () => task()) as Promise<T>
  }
  return withLocalStorageLock(name, task)
}
