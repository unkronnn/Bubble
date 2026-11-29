import fs from 'node:fs/promises'
import { NextResponse } from 'next/server'
import { csvPathFor, sanitizeRoomId } from '@/lib/csv-store'

export const dynamic = 'force-dynamic'

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id: rawId } = await ctx.params
    const id = sanitizeRoomId(decodeURIComponent(rawId))
    if (!id) return NextResponse.json({ error: 'ID room tidak valid.' }, { status: 400 })
    const csvText = await fs.readFile(csvPathFor(id), 'utf8')
    return new NextResponse(csvText, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${id}.csv"`,
      },
    })
  } catch {
    return NextResponse.json({ error: 'CSV tidak ditemukan.' }, { status: 404 })
  }
}
