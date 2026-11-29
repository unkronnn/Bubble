'use client'

import { useMemo } from 'react'
import { Button, Card, Chip, Table } from '@heroui/react'
import { AddCircle, Layers } from '@solar-icons/react'
import { Area, AreaChart } from '@/components/charts/area-chart'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { BarXAxis } from '@/components/charts/bar-x-axis'
import { Grid } from '@/components/charts/grid'
import { ChartTooltip } from '@/components/charts/tooltip'
import {
  ALL_SLOTS,
  NUMBERS,
  analyzeRoom,
  monteCarloUniformAudit,
  type RoomAnalysis,
  type RoomData,
} from '@/lib/stats'
import { cn } from '@/lib/utils'

interface AggregateViewProps {
  rooms: RoomData[]
  payoutGross: number
  onJumpRoom: (roomId: string) => void
  onOpenNewRoom: () => void
}

function verdictColor(tone: RoomAnalysis['verdict']['tone']): 'success' | 'danger' | 'warning' | 'default' {
  if (tone === 'success') return 'success'
  if (tone === 'danger') return 'danger'
  if (tone === 'warning') return 'warning'
  return 'default'
}

export function AggregateView({
  rooms,
  payoutGross,
  onJumpRoom,
  onOpenNewRoom,
}: AggregateViewProps) {
  const {
    perRoom,
    combinedSlots,
    combinedMc,
    combinedCounts,
    totalHits,
    totalTests,
    totalNet,
    totalSelHits,
    totalSelTests,
    totalSelNet,
  } = useMemo(() => {
    const per = rooms.map((room) => ({
      room,
      analysis: analyzeRoom(room.spins, payoutGross, 15),
    }))
    const all = rooms.flatMap((r) => r.spins.map((s) => s.slot))
    const mc = monteCarloUniformAudit(all, all.length > 0 ? 6000 : 0)
    const cnt: Record<string, number> = {}
    for (const s of ALL_SLOTS) cnt[String(s)] = 0
    for (const s of all) cnt[String(s)] += 1
    const hits = per.reduce((acc, x) => acc + x.analysis.walkLocked.hits, 0)
    const tests = per.reduce((acc, x) => acc + x.analysis.walkLocked.total, 0)
    const net = per.reduce((acc, x) => acc + x.analysis.walkLocked.cumNet, 0)
    const selHits = per.reduce((acc, x) => acc + x.analysis.walkSelective.hits, 0)
    const selTests = per.reduce((acc, x) => acc + x.analysis.walkSelective.total, 0)
    const selNet = per.reduce((acc, x) => acc + x.analysis.walkSelective.cumNet, 0)
    return {
      perRoom: per,
      combinedSlots: all,
      combinedMc: mc,
      combinedCounts: cnt,
      totalHits: hits,
      totalTests: tests,
      totalNet: net,
      totalSelHits: selHits,
      totalSelTests: selTests,
      totalSelNet: selNet,
    }
  }, [rooms, payoutGross])

  const barData = useMemo(
    () =>
      ALL_SLOTS.map((s) => {
        const key = String(s)
        const count = combinedCounts[key] ?? 0
        const isTop = typeof s === 'number' && combinedMc.top5Nums.includes(s)
        return {
          label: s === 'piala' ? 'P' : key,
          top5: isTop ? count : 0,
          other: s !== 'piala' && !isTop ? count : 0,
          piala: s === 'piala' ? count : 0,
          total: count,
          expected: Number((combinedSlots.length / 13).toFixed(1)),
        }
      }),
    [combinedCounts, combinedMc.top5Nums, combinedSlots.length],
  )

  const mkSpark = (vals: number[]) => {
    const safe = vals.length >= 2 ? vals : [0, vals[0] ?? 0]
    return safe.map((v, i) => ({ date: new Date(1_735_689_600_000 + i * 60_000), v }))
  }

  const kpis = [
    {
      label: 'Total Gabungan Spin',
      value: String(combinedSlots.length),
      badge: `${rooms.length} CSV`,
      color: '#3b82f6',
      spark: mkSpark(NUMBERS.map((n) => combinedCounts[String(n)] ?? 0)),
      accent: true,
    },
    {
      label: 'Chi-Square Global',
      value: combinedSlots.length > 0 ? combinedMc.pChi2.toFixed(3) : '1.000',
      badge: combinedMc.pChi2 < 0.05 ? 'Miring' : 'Acak Seragam',
      color: '#f59e0b',
      spark: mkSpark(ALL_SLOTS.map((s) => combinedCounts[String(s)] ?? 0)),
      accent: false,
    },
    {
      label: `Hedge v4 Semua (${payoutGross}x)`,
      value: totalNet >= 0 ? `+${totalNet}` : String(totalNet),
      badge: totalTests > 0 ? `${totalHits}/${totalTests} (${((totalHits / totalTests) * 100).toFixed(1)}%)` : '0/0',
      color: totalNet >= 0 ? '#3b82f6' : '#ef4444',
      spark: mkSpark(perRoom.map((x) => x.analysis.walkLocked.cumNet)),
      accent: false,
    },
    {
      label: `Net Selektif (Auto-Skip)`,
      value: totalSelNet >= 0 ? `+${totalSelNet}` : String(totalSelNet),
      badge:
        totalSelTests > 0
          ? `${totalSelHits}/${totalSelTests} (${((totalSelHits / totalSelTests) * 100).toFixed(1)}%)`
          : '0 main',
      color: totalSelNet >= 0 ? '#10b981' : '#ef4444',
      spark: mkSpark(perRoom.map((x) => x.analysis.walkSelective.cumNet)),
      accent: false,
    },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Layers size={18} color="currentColor" className="text-foreground/50" />
          <h1 className="text-base font-medium text-foreground/85" style={{ letterSpacing: '-0.3px' }}>
            Gabungan Semua Room
          </h1>
        </div>
        <Button size="sm" variant="primary" onPress={onOpenNewRoom}>
          <AddCircle size={14} color="currentColor" weight="Bold" />
          <span>Room Baru</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((card) => (
          <Card key={card.label} className={cn('relative overflow-hidden', card.accent && 'border-blue-500/20')}>
            <Card.Content className="p-0">
              <div className="flex flex-col gap-1.5 px-3 pt-3 pb-2">
                <span className="text-sm text-foreground/40">{card.label}</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[2rem] font-medium tracking-tight leading-none text-foreground tabular-nums">
                    {card.value}
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-foreground/[0.06] text-foreground/60 shrink-0 tabular-nums">
                    {card.badge}
                  </span>
                </div>
              </div>
              <div className="h-6 w-full opacity-70">
                <AreaChart
                  data={card.spark}
                  xDataKey="date"
                  margin={{ top: 2, right: 0, bottom: 2, left: 0 }}
                  className="h-6"
                  style={{ aspectRatio: 'auto' }}
                  animationDuration={500}
                >
                  <Area
                    dataKey="v"
                    fill={card.color}
                    stroke={card.color}
                    strokeWidth={1.75}
                    fadeEdges
                    showHighlight={false}
                  />
                </AreaChart>
              </div>
            </Card.Content>
          </Card>
        ))}
      </div>

      <Card>
        <Card.Header>
          <Card.Title style={{ letterSpacing: '-0.3px' }}>Perbandingan Antar Room</Card.Title>
          <Card.Description className="mt-0.5">
            Klik tombol room untuk langsung membuka keypad dan grafik room tersebut
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <Table aria-label="Tabel perbandingan semua room">
            <Table.ScrollContainer>
              <Table.Content>
                <Table.Header>
                  <Table.Column id="room" isRowHeader>Room</Table.Column>
                  <Table.Column id="spins">Spin</Table.Column>
                  <Table.Column id="skill">Log-Loss Skill / p</Table.Column>
                  <Table.Column id="expert">Expert Dominan</Table.Column>
                  <Table.Column id="wf">Hedge v4 (Semua)</Table.Column>
                  <Table.Column id="sel">Selektif (Auto-Skip)</Table.Column>
                  <Table.Column id="status">Status</Table.Column>
                </Table.Header>
                <Table.Body>
                  {perRoom.map(({ room, analysis }) => {
                    const wf = analysis.walkLocked
                    const sel = analysis.walkSelective
                    const ens = analysis.ensemble
                    return (
                      <Table.Row key={room.id} id={room.id}>
                        <Table.Cell>
                          <Button size="sm" variant="secondary" onPress={() => onJumpRoom(room.id)}>
                            {room.label}
                          </Button>
                        </Table.Cell>
                        <Table.Cell className="tabular-nums">{analysis.n}</Table.Cell>
                        <Table.Cell className="font-geist-mono text-xs tabular-nums">
                          <span className={ens.logLossSkill > 0 ? 'text-emerald-400' : 'text-foreground/70'}>
                            {ens.logLossSkill >= 0 ? '+' : ''}
                            {ens.logLossSkill.toFixed(1)}%
                          </span>
                          <span className="text-foreground/40"> / p={analysis.pChi2.toFixed(2)}</span>
                        </Table.Cell>
                        <Table.Cell className="text-xs text-foreground/80">
                          {ens.dominantExpert.label}{' '}
                          <span className="font-geist-mono text-foreground/45">
                            ({(ens.dominantExpert.weight * 100).toFixed(0)}%)
                          </span>
                        </Table.Cell>
                        <Table.Cell className="tabular-nums text-xs">
                          {wf.total > 0
                            ? `${wf.hits}/${wf.total} (${wf.cumNet >= 0 ? `+${wf.cumNet}` : wf.cumNet}u)`
                            : 'Belum ada'}
                        </Table.Cell>
                        <Table.Cell className="tabular-nums text-xs">
                          {sel.total > 0 ? (
                            <Chip
                              size="sm"
                              variant="soft"
                              color={sel.cumNet >= 0 ? 'success' : 'danger'}
                              className="tabular-nums"
                            >
                              {sel.hits}/{sel.total} ({sel.cumNet >= 0 ? `+${sel.cumNet}` : sel.cumNet}u)
                            </Chip>
                          ) : (
                            <span className="text-foreground/45">Skip semua</span>
                          )}
                        </Table.Cell>
                        <Table.Cell>
                          <Chip size="sm" variant="soft" color={verdictColor(analysis.verdict.tone)}>
                            {analysis.verdict.label}
                          </Chip>
                        </Table.Cell>
                      </Table.Row>
                    )
                  })}
                </Table.Body>
              </Table.Content>
            </Table.ScrollContainer>
          </Table>
        </Card.Content>
      </Card>

      <Card>
        <Card.Header>
          <Card.Title style={{ letterSpacing: '-0.3px' }}>
            Distribusi Global 13 Slot ({combinedSlots.length} Spin)
          </Card.Title>
          <Card.Description className="mt-0.5">
            Ekspektasi acak seragam: {(combinedSlots.length / 13).toFixed(1)}x per slot (Chi2 = {combinedMc.chi2.toFixed(2)}, p = {combinedMc.pChi2.toFixed(3)})
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {combinedSlots.length === 0 ? (
            <p className="text-xs text-foreground/45 py-8 text-center">Belum ada spin di seluruh CSV.</p>
          ) : (
            <BarChart
              data={barData}
              xDataKey="label"
              stacked
              barGap={0.32}
              margin={{ top: 16, right: 8, bottom: 28, left: 8 }}
              aspectRatio="auto"
              className="h-[220px]"
              animationDuration={650}
            >
              <Grid horizontal vertical={false} />
              <Bar dataKey="top5" fill="#3b82f6" />
              <Bar dataKey="other" fill="#06b6d4" />
              <Bar dataKey="piala" fill="#10b981" />
              <BarXAxis />
              <ChartTooltip
                showCrosshair={false}
                showDots={false}
                showDatePill={false}
                rows={(p) => [
                  {
                    color: Number(p.piala) > 0 ? '#10b981' : Number(p.top5) > 0 ? '#3b82f6' : '#06b6d4',
                    label: p.label === 'P' ? 'Slot Piala (Selalu Pasang)' : `Angka ${p.label}`,
                    value: Number(p.total),
                  },
                  { color: '#6b7280', label: 'Ekspektasi Acak', value: Number(p.expected) },
                ]}
              />
            </BarChart>
          )}
        </Card.Content>
      </Card>
    </div>
  )
}
