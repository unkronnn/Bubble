'use client'

import { useMemo, useState } from 'react'
import { Button, Card, Chip, Input, Table, Tabs } from '@heroui/react'
import {
  ClipboardText,
  DownloadMinimalistic,
  History,
  TrashBinTrash,
} from '@solar-icons/react'
import type { RoomAnalysis, RoomData } from '@/lib/stats'

interface HistoryViewProps {
  room: RoomData
  analysis: RoomAnalysis
  payoutGross: number
  onOpenBulk: () => void
  onOpenReset: () => void
}

export function HistoryView({
  room,
  analysis,
  payoutGross,
  onOpenBulk,
  onOpenReset,
}: HistoryViewProps) {
  const [filter, setFilter] = useState<'all' | 'selective' | 'hit' | 'miss' | 'piala'>('all')
  const [search, setSearch] = useState('')

  const stepMap = useMemo(
    () => new Map(analysis.walkLocked.steps.map((st) => [st.spin, st])),
    [analysis.walkLocked.steps],
  )

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...room.spins].reverse().filter((row) => {
      const st = stepMap.get(row.spin)
      if (filter === 'selective' && !(st && st.selectivePlayed)) return false
      if (filter === 'hit' && !(st && st.hit)) return false
      if (filter === 'miss' && !(st && !st.hit)) return false
      if (filter === 'piala' && row.slot !== 'piala' && !row.note.includes('piala')) return false
      if (q) {
        const hay = `#${row.spin} ${row.slot} ${row.note} ${st ? st.picks.join(' ') : ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [room.spins, stepMap, filter, search])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <History size={18} color="currentColor" className="text-foreground/50" />
          <h1 className="text-base font-medium text-foreground/85" style={{ letterSpacing: '-0.3px' }}>
            Riwayat &amp; CSV: {room.label}
          </h1>
          <Chip size="sm" variant="soft" className="font-geist-mono">
            {room.file}
          </Chip>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onPress={onOpenBulk}>
            <ClipboardText size={14} color="currentColor" weight="Bold" />
            <span>Paste Spin</span>
          </Button>
          <a
            href={`/api/rooms/${encodeURIComponent(room.id)}/export`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-default text-foreground/85 hover:bg-default/80 transition-colors"
          >
            <DownloadMinimalistic size={14} color="currentColor" weight="Bold" />
            <span>Download CSV</span>
          </a>
          <Button
            size="sm"
            variant="danger-soft"
            isDisabled={room.spins.length === 0}
            onPress={onOpenReset}
          >
            <TrashBinTrash size={14} color="currentColor" weight="Bold" />
            <span>Kosongkan</span>
          </Button>
        </div>
      </div>

      <Card>
        <Card.Header>
          <div className="flex flex-wrap items-center justify-between w-full gap-3">
            <Tabs
              selectedKey={filter}
              onSelectionChange={(k) => setFilter(k as typeof filter)}
            >
              <Tabs.ListContainer>
                <Tabs.List
                  aria-label="Filter riwayat spin"
                  className="w-fit *:h-6 *:w-fit *:px-3 *:text-xs *:font-normal *:data-[selected=true]:text-accent-foreground"
                >
                  <Tabs.Tab id="all">
                    Semua
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="selective">
                    Selektif (MAIN)
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="hit">
                    {analysis.coverPiala ? 'Kena (Top-5 + Piala)' : 'Kena Top-5'}
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="miss">
                    Meleset
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="piala">
                    Piala
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
            </Tabs>

            <div className="w-full sm:w-56">
              <Input
                aria-label="Cari spin atau catatan"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari angka / catatan..."
                fullWidth
              />
            </div>
          </div>
        </Card.Header>

        <Card.Content>
          {rows.length === 0 ? (
            <p className="text-xs text-foreground/45 py-8 text-center">
              Tidak ada baris yang cocok dengan filter saat ini.
            </p>
          ) : (
            <Table aria-label="Tabel riwayat spin">
              <Table.ScrollContainer>
                <Table.Content>
                  <Table.Header>
                    <Table.Column id="spin" isRowHeader>Spin</Table.Column>
                    <Table.Column id="slot">Hasil</Table.Column>
                    <Table.Column id="pred">Prediksi Top-5</Table.Column>
                    <Table.Column id="gate">Gate / Mass</Table.Column>
                    <Table.Column id="eval">Evaluasi</Table.Column>
                    <Table.Column id="delta">Delta ({payoutGross}x)</Table.Column>
                    <Table.Column id="note">Catatan</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {rows.map((row) => {
                      const st = stepMap.get(row.spin)
                      const isPiala = row.slot === 'piala'
                      const isOdd = typeof row.slot === 'number' && row.slot % 2 === 1
                      return (
                        <Table.Row key={row.spin} id={String(row.spin)}>
                          <Table.Cell className="font-geist-mono text-xs tabular-nums">
                            #{row.spin}
                          </Table.Cell>
                          <Table.Cell>
                            <Chip
                              size="sm"
                              variant="soft"
                              color={
                                isPiala
                                  ? analysis.coverPiala
                                    ? 'success'
                                    : 'warning'
                                  : isOdd
                                    ? 'danger'
                                    : 'default'
                              }
                              className="tabular-nums"
                            >
                              {isPiala ? 'Piala' : row.slot}
                            </Chip>
                          </Table.Cell>
                          <Table.Cell className="font-geist-mono text-xs text-foreground/80">
                            {st ? `${st.picks.join(', ')}${analysis.coverPiala ? ' + P' : ''}` : 'Warmup (1-15)'}
                          </Table.Cell>
                          <Table.Cell>
                            {st ? (
                              <Chip
                                size="sm"
                                variant="soft"
                                color={st.selectivePlayed ? 'accent' : 'default'}
                                className="tabular-nums"
                              >
                                {st.selectivePlayed ? 'MAIN' : 'SKIP'}{' '}
                                {((st.coveredMass ?? st.top5Mass ?? 0) * 100).toFixed(0)}%
                              </Chip>
                            ) : (
                              <span className="text-xs text-foreground/35">Warmup</span>
                            )}
                          </Table.Cell>
                          <Table.Cell>
                            {st ? (
                              <Chip size="sm" variant="soft" color={st.hit ? 'success' : 'danger'}>
                                {st.hitPiala ? 'Kena Piala' : st.hit ? 'Kena' : 'Meleset'}
                              </Chip>
                            ) : isPiala && analysis.coverPiala ? (
                              <Chip size="sm" variant="soft" color="success">
                                Kena Piala
                              </Chip>
                            ) : (
                              <Chip size="sm" variant="soft">
                                Awal
                              </Chip>
                            )}
                          </Table.Cell>
                          <Table.Cell
                            className={`tabular-nums text-xs font-medium ${
                              st ? (st.delta >= 0 ? 'text-emerald-400' : 'text-red-400') : 'text-foreground/45'
                            }`}
                          >
                            {st ? `${st.delta >= 0 ? `+${st.delta}` : st.delta} unit` : '0'}
                          </Table.Cell>
                          <Table.Cell className="font-geist-mono text-xs text-foreground/55">
                            {row.note || ''}
                          </Table.Cell>
                        </Table.Row>
                      )
                    })}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          )}
        </Card.Content>
      </Card>
    </div>
  )
}
