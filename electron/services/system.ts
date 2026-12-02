import fs from 'fs'
import os from 'os'
import type { Stats } from '../../shared/types'

type CpuTimes = { idle: number; total: number }
let previous: CpuTimes | null = null

function snapshot(): CpuTimes {
  let idle = 0
  let total = 0
  for (const cpu of os.cpus()) {
    const t = cpu.times
    idle += t.idle
    total += t.idle + t.user + t.nice + t.sys + t.irq
  }
  return { idle, total }
}

export function readStats(): Stats {
  const now = snapshot()
  let cpu = 0
  if (previous && now.total > previous.total) {
    const idle = now.idle - previous.idle
    const total = now.total - previous.total
    cpu = total > 0 ? Math.max(0, Math.min(100, (1 - idle / total) * 100)) : 0
  }
  previous = now
  const ramTotal = os.totalmem()
  const ramUsed = ramTotal - os.freemem()
  let diskTotal = 0
  let diskUsed = 0
  try {
    const root = process.platform === 'win32' ? 'C:\\' : '/'
    const s = fs.statfsSync(root)
    diskTotal = Number(s.blocks) * Number(s.bsize)
    const free = Number(s.bavail) * Number(s.bsize)
    diskUsed = Math.max(0, diskTotal - free)
  } catch {
    /* statfs can fail on some mounts */
  }
  const gb = (n: number) => Math.round((n / 1024 / 1024 / 1024) * 10) / 10
  return {
    cpu: Math.round(cpu),
    ram: ramTotal ? Math.round((ramUsed / ramTotal) * 100) : 0,
    disk: diskTotal ? Math.round((diskUsed / diskTotal) * 100) : 0,
    ramUsedGb: gb(ramUsed),
    ramTotalGb: gb(ramTotal),
    diskUsedGb: gb(diskUsed),
    diskTotalGb: gb(diskTotal),
    uptimeSec: Math.round(os.uptime()),
    hostname: os.hostname(),
    platform: process.platform,
  }
}

export function lanAddresses(): string[] {
  const ips: string[] = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) ips.push(net.address)
    }
  }
  return ips
}
