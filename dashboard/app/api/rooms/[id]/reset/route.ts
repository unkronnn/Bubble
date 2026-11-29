import { NextResponse } from 'next/server'
import { readRoom, sanitizeRoomId, writeRoomSpins } from '@/lib/csv-store'

export const dynamic = 'force-dynamic'

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await ctx.params
    const id = sanitizeRoomId(decodeURIComponent(rawId))
    if (!id) return NextResponse.json({ error: 'ID room tidak valid.' }, { status: 400 })
    const existing = await readRoom(id)
    if (!existing) return NextResponse.json({ error: 'Room tidak ditemukan.' }, { status: 404 })
    const room = await writeRoomSpins(id, [])
    return NextResponse.json({ room })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Gagal mengosongkan room.' },
      { status: 500 },
    )
  }
}
