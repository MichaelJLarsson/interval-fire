/**
 * Seeds (or clears) sample workout history in the iOS Simulator's AsyncStorage.
 *
 * Usage:
 *   npm run seed            # seed the booted simulator(s)
 *   npm run seed -- clear   # remove all history
 *
 * Writes straight into the app's RCTAsyncLocalStorage_V1 folder, so the app is
 * terminated first (it caches storage in memory) and must be reopened after.
 * Mirrors generateMockRecords() in src/store/historyStore.ts. No dependencies.
 */

import { execFileSync } from 'child_process'
import { createHash } from 'crypto'
import * as fs from 'fs'
import * as path from 'path'

const BUNDLE_ID = 'com.intervalfire.app'
const HISTORY_KEY = 'interval-fire-history'
const INLINE_LIMIT = 1024 // RN AsyncStorage stores longer values in a separate file

type WorkoutType = 'hiit' | 'running' | 'cardio' | 'strength'
interface Template {
  name: string
  type: WorkoutType
  durationSecs: number
  rounds: number
  kcal: number
}

function generateRecords() {
  const now = new Date()
  const recent: Template[] = [
    { name: 'Tabata Blast', type: 'hiit', durationSecs: 1440, rounds: 12, kcal: 312 },
    { name: 'Morning Cardio', type: 'cardio', durationSecs: 1800, rounds: 8, kcal: 245 },
    { name: 'Sprint Intervals', type: 'running', durationSecs: 2100, rounds: 10, kcal: 380 },
    { name: 'Power Circuit', type: 'strength', durationSecs: 2400, rounds: 15, kcal: 420 },
    { name: 'Quick HIIT', type: 'hiit', durationSecs: 900, rounds: 6, kcal: 165 },
    { name: 'Endurance Run', type: 'running', durationSecs: 3000, rounds: 10, kcal: 490 },
  ]
  const older: Template[] = [
    { name: 'Tabata Blast', type: 'hiit', durationSecs: 1380, rounds: 12, kcal: 298 },
    { name: 'Power Circuit', type: 'strength', durationSecs: 2700, rounds: 18, kcal: 465 },
    { name: 'Sprint Intervals', type: 'running', durationSecs: 2400, rounds: 10, kcal: 410 },
  ]

  const make = (id: string, t: Template, daysAgo: number, hour: number, minute: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() - daysAgo)
    date.setHours(hour, minute, 0, 0)
    return {
      id,
      name: t.name,
      type: t.type,
      completedAt: date.getTime(),
      durationSecs: t.durationSecs,
      roundsCompleted: t.rounds,
      kcalBurned: t.kcal,
    }
  }

  // Last 7 days, skipping 4 days ago for variety
  const records = [0, 1, 2, 3, 5, 6].map((daysAgo, i) =>
    make(`mock-${i}`, recent[i % recent.length], daysAgo, 7 + i, 30),
  )
  for (let week = 1; week <= 3; week++) {
    older.forEach((t, j) => records.push(make(`mock-old-${week}-${j}`, t, week * 7 + j, 8, 0)))
  }
  return records.sort((a, b) => b.completedAt - a.completedAt)
}

function simctl(...args: string[]): string {
  return execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' }).trim()
}

function writeHistory(storageDir: string, value: string | null) {
  const manifestPath = path.join(storageDir, 'manifest.json')
  const manifest: Record<string, string | null> = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : {}
  const valueFile = path.join(storageDir, createHash('md5').update(HISTORY_KEY).digest('hex'))
  fs.rmSync(valueFile, { force: true })

  if (value === null) {
    delete manifest[HISTORY_KEY]
  } else if (value.length > INLINE_LIMIT) {
    manifest[HISTORY_KEY] = null
    fs.writeFileSync(valueFile, value)
  } else {
    manifest[HISTORY_KEY] = value
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest))
}

const clear = process.argv[2] === 'clear'
const value = clear ? null : JSON.stringify({ state: { records: generateRecords() }, version: 0 })

const booted = simctl('list', 'devices', 'booted')
  .split('\n')
  .map((line) => line.match(/\(([0-9A-F-]{36})\) \(Booted\)/)?.[1])
  .filter((udid): udid is string => Boolean(udid))

if (booted.length === 0) {
  console.error('No booted iOS simulator found.')
  process.exit(1)
}

for (const udid of booted) {
  let container: string
  try {
    container = simctl('get_app_container', udid, BUNDLE_ID, 'data')
  } catch {
    console.log(`${udid}: ${BUNDLE_ID} not installed, skipping`)
    continue
  }
  try {
    simctl('terminate', udid, BUNDLE_ID)
  } catch {
    // not running
  }
  const storageDir = path.join(
    container,
    'Library/Application Support',
    BUNDLE_ID,
    'RCTAsyncLocalStorage_V1',
  )
  fs.mkdirSync(storageDir, { recursive: true })
  writeHistory(storageDir, value)
  console.log(`${udid}: ${clear ? 'cleared history' : 'seeded sample history'}`)
}
console.log('Reopen the app to see the change.')
