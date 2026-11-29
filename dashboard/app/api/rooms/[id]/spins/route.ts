import { NextResponse } from 'next/server'
import { normalizeSlotToken, readRoom, sanitizeRoomId, writeRoomSpins } from '@/lib/csv-store'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await ctx.params
    const id = sanitizeRoomId(decodeURIComponent(rawId))
    if (!id) return NextResponse.json({ error: 'ID room tidak valid.' }, { status: 400 })
    const existing = await readRoom(id)
    if (!existing) return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 })

    const body = (await req.json().catch(() => ({}))) as { slot?: unknown; note?: string }
    const parsed = normalizeSlotToken(body.slot)
    if (!parsed) {
      return NextResponse.json({ error: 'Slot harus angka 1 sampai 12 atau piala.' }, { status: 400 })
    }
    const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim() : parsed.note
    const nextRows = [...existing.spins, { slot: parsed.slot, note }]
    const room = await writeRoomSpins(id, nextRows)
    return NextResponse.json({ room })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menyimpan spin.' },
      { status: 500 },
    )
  }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await ctx.params
    const id = sanitizeRoomId(decodeURIComponent(rawId))
    if (!id) return NextResponse.json({ error: 'ID room tidak valid.' }, { status: 400 })
    const existing = await readRoom(id)
    if (!existing) return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 })
    if (existing.spins.length === 0) {
      return NextResponse.json({ error: 'Riwayat sudah kosong.' }, { status: 400 })
    }
    const removed = existing.spins[existing.spins.length - 1]
    const nextRows = existing.spins.slice(0, -1)
    const room = await writeRoomSpins(id, nextRows)
    return NextResponse.json({ removed, room })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal membatalkan spin.' },
      { status: 500 },
    )
  }
}
