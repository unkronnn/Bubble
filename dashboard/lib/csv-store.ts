import fs from 'node:fs/promises'
import path from 'node:path'

export type SlotValue = number | 'piala'

export interface SpinRow {
  spin: number
  slot: SlotValue
  note: string
}

export interface RoomData {
  id: string
  file: string
  label: string
  updatedAt: string
  spins: SpinRow[]
}

const DATA_DIR = path.resolve(process.cwd(), '..')
const VALID_SLOTS = new Set(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', 'piala'])

export function getDataDir(): string {
  return DATA_DIR
}

export function sanitizeRoomId(raw: unknown): string | null {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.csv$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
  if (!cleaned || cleaned.length > 64) return null
  return cleaned
}

export function formatRoomLabel(id: string): string {
  const known: Record<string, string> = {
    room1_history: 'Room 1 (Sesi 1)',
    room1_session2: 'Room 1 (Sesi 2)',
    room2_history: 'Room 2',
  }
  if (known[id]) return known[id]
  return id
    .replace(/_history$/i, '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase())
}

export function csvPathFor(id: string): string {
  return path.join(DATA_DIR, `${id}.csv`)
}

export function parseCsv(text: string): SpinRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  if (lines.length === 0) return []
  const start = lines[0].toLowerCase().startsWith('spin,') ? 1 : 0
  const rows: SpinRow[] = []
  for (let i = start; i < lines.length; i += 1) {
    const parts = lines[i].split(',')
    if (parts.length < 2) continue
    const rawSlot = (parts[1] ?? '').trim().toLowerCase()
    if (!VALID_SLOTS.has(rawSlot)) continue
    const note = parts.slice(2).join(',').trim()
    rows.push({
      spin: rows.length + 1,
      slot: rawSlot === 'piala' ? 'piala' : Number(rawSlot),
      note,
    })
  }
  return rows
}

export function serializeCsv(rows: { slot: SlotValue; note?: string }[]): string {
  const header = 'spin,slot,note'
  const body = rows.map((row, idx) => {
    const safeNote = String(row.note ?? '').replace(/[\r\n,]+/g, '_').trim()
    return `${idx + 1},${row.slot},${safeNote}`
  })
  return `${[header, ...body].join('\n')}\n`
}

export function normalizeSlotToken(token: unknown): { slot: SlotValue; note: string } | null {
  const cleaned = String(token ?? '').trim().toLowerCase()
  if (!cleaned) return null
  if (cleaned === 'p' || cleaned === 'piala' || cleaned === 'trophy') {
    return { slot: 'piala', note: '' }
  }
  const pialaWrapped = cleaned.match(/^(\d{1,2})\s*\(([^)]+)\)$/)
  if (pialaWrapped && VALID_SLOTS.has(pialaWrapped[1])) {
    return { slot: Number(pialaWrapped[1]), note: pialaWrapped[2].trim().replace(/\s+/g, '_') }
  }
  const pialaFirst = cleaned.match(/^piala\s*\((\d{1,2})\)$/)
  if (pialaFirst && VALID_SLOTS.has(pialaFirst[1])) {
    return { slot: Number(pialaFirst[1]), note: 'hasil_piala' }
  }
  if (VALID_SLOTS.has(cleaned)) {
    return { slot: cleaned === 'piala' ? 'piala' : Number(cleaned), note: '' }
  }
  return null
}

export async function listRooms(): Promise<RoomData[]> {
  const entries = await fs.readdir(DATA_DIR, { withFileTypes: true })
  const csvFiles = entries
    .filter((e) => e.isFile() && e.name.toLowerCase().endsWith('.csv'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b))

  const rooms: RoomData[] = []
  for (const file of csvFiles) {
    const id = sanitizeRoomId(file)
    if (!id) continue
    const fullPath = path.join(DATA_DIR, file)
    const [content, stat] = await Promise.all([
      fs.readFile(fullPath, 'utf8'),
      fs.stat(fullPath),
    ])
    rooms.push({
      id,
      file,
      label: formatRoomLabel(id),
      updatedAt: stat.mtime.toISOString(),
      spins: parseCsv(content),
    })
  }
  return rooms
}

export async function readRoom(id: string): Promise<RoomData | null> {
  const target = csvPathFor(id)
  try {
    const [content, stat] = await Promise.all([
      fs.readFile(target, 'utf8'),
      fs.stat(target),
    ])
    return {
      id,
      file: `${id}.csv`,
      label: formatRoomLabel(id),
      updatedAt: stat.mtime.toISOString(),
      spins: parseCsv(content),
    }
  } catch {
    return null
  }
}

export async function writeRoomSpins(id: string, rows: { slot: SlotValue; note?: string }[]): Promise<RoomData> {
  const target = csvPathFor(id)
  await fs.writeFile(target, serializeCsv(rows), 'utf8')
  const stat = await fs.stat(target)
  return {
    id,
    file: `${id}.csv`,
    label: formatRoomLabel(id),
    updatedAt: stat.mtime.toISOString(),
    spins: rows.map((r, i) => ({ spin: i + 1, slot: r.slot, note: r.note ?? '' })),
  }
}
