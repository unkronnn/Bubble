import { NextResponse } from 'next/server'
import { normalizeSlotToken, readRoom, sanitizeRoomId, writeRoomSpins, type SlotValue } from '@/lib/csv-store'

export const dynamic = 'force-dynamic'

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await ctx.params
    const id = sanitizeRoomId(decodeURIComponent(rawId))
    if (!id) return NextResponse.json({ error: 'ID room tidak valid.' }, { status: 400 })
    const existing = await readRoom(id)
    if (!existing) return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 })

    const body = (await req.json().catch(() => ({}))) as { text?: string; replace?: boolean }
    const tokens = String(body.text ?? '').split(/[\s,;]+/).filter(Boolean)
    const parsedItems: { slot: SlotValue; note: string }[] = []
    const ignored: string[] = []
    for (const tok of tokens) {
      const parsed = normalizeSlotToken(tok)
      if (parsed) parsedItems.push(parsed)
      else ignored.push(tok)
    }
    if (parsedItems.length === 0) {
      return NextResponse.json({ error: 'Tidak ada angka valid (1-12 atau piala) yang ditemukan.' }, { status: 400 })
    }
    const nextRows = body.replace ? parsedItems : [...existing.spins, ...parsedItems]
    const room = await writeRoomSpins(id, nextRows)
    return NextResponse.json({ added: parsedItems.length, ignored, room })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal menambahkan bulk spin.' },
      { status: 500 },
    )
  }
}
