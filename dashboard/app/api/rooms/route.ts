import { NextResponse } from 'next/server'
import fs from 'node:fs/promises'
import {
  csvPathFor,
  getDataDir,
  listRooms,
  normalizeSlotToken,
  sanitizeRoomId,
  serializeCsv,
  type SlotValue,
} from '@/lib/csv-store'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const rooms = await listRooms()
    return NextResponse.json({ dataDir: getDataDir(), rooms })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membaca folder CSV.' },
      { status: 500 },
    )
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { name?: string; id?: string; seed?: string }
    const id = sanitizeRoomId(body.name ?? body.id)
    if (!id) {
      return NextResponse.json(
        { error: 'Nama room tidak valid. Gunakan huruf, angka, spasi, atau underscore.' },
        { status: 400 },
      )
    }
    const targetPath = csvPathFor(id)
    try {
      await fs.access(targetPath)
      return NextResponse.json({ error: `Room "${id}" sudah ada.` }, { status: 409 })
    } catch {
      // does not exist yet
    }
    const initialRows: { slot: SlotValue; note?: string }[] = []
    if (typeof body.seed === 'string' && body.seed.trim()) {
      const tokens = body.seed.split(/[\s,;]+/).filter(Boolean)
      for (const tok of tokens) {
        const parsed = normalizeSlotToken(tok)
        if (parsed) initialRows.push(parsed)
      }
    }
    await fs.writeFile(targetPath, serializeCsv(initialRows), 'utf8')
    const rooms = await listRooms()
    const room = rooms.find((r) => r.id === id)
    return NextResponse.json({ room, rooms }, { status: 201 })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membuat room baru.' },
      { status: 500 },
    )
  }
}
