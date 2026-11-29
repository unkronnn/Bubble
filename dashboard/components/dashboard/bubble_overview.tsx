'use client'

import { useMemo, useState } from 'react'
import { Button, Card, Chip, Input, Switch, Tabs } from '@heroui/react'
import {
  AddCircle,
  AltArrowDown,
  AltArrowUp,
  ChartSquare,
  ClipboardText,
  CupStar,
  Devices,
  DownloadMinimalistic,
  GraphNewUp,
  Restart,
} from '@solar-icons/react'
import { Area, AreaChart } from '@/components/charts/area-chart'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { BarXAxis } from '@/components/charts/bar-x-axis'
import { Grid } from '@/components/charts/grid'
import { PieCenter } from '@/components/charts/pie-center'
import { PieChart } from '@/components/charts/pie-chart'
import { PieSlice } from '@/components/charts/pie-slice'
import { PieTooltip } from '@/components/charts/pie-tooltip'
import { ChartTooltip } from '@/components/charts/tooltip'
import { XAxis } from '@/components/charts/x-axis'
import { ALL_SLOTS, NUMBERS, type RoomAnalysis, type RoomData, type SlotValue } from '@/lib/stats'
import { cn } from '@/lib/utils'

export interface LiveBetSession {
  enabled: boolean
  betPerNumber: number
  coverPiala: boolean
  wins: number
  losses: number
  net: number
}

interface BubbleOverviewProps {
  room: RoomData
  analysis: RoomAnalysis
  payoutGross: number
  busy: boolean
  liveBet: LiveBetSession
  onUpdateLiveBet: (patch: Partial<LiveBetSession>) => void
  onResetLiveBet: () => void
  onRecordSpin: (slot: SlotValue, note?: string) => Promise<void>
  onQuickBulk: (text: string) => Promise<void>
  onUndoSpin: () => Promise<void>
  onOpenBulk: () => void
  onOpenNewRoom: () => void
}

function PieLegend({ items }: { items: { label: string; value: number; color: string }[] }) {
  const total = items.reduce((s, i) => s + i.value, 0)
  return (
    <div className="flex flex-col gap-1.5 mt-3">
      {items.map((item) => (
        <div key={item.label} className="flex items-center gap-2 text-xs">
          <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ background: item.color }} />
          <span className="text-foreground/60 flex-1">{item.label}</span>
          <span className="font-medium text-foreground tabular-nums">{item.value.toLocaleString()}</span>
          <span className="text-foreground/35 w-11 text-right tabular-nums">
            {total > 0 ? `${((item.value / total) * 100).toFixed(1)}%` : '0.0%'}
          </span>
        </div>
      ))}
    </div>
  )
}

function verdictChipColor(tone: RoomAnalysis['verdict']['tone']): 'success' | 'danger' | 'warning' | 'default' {
  if (tone === 'success') return 'success'
  if (tone === 'danger') return 'danger'
  if (tone === 'warning') return 'warning'
  return 'default'
}

function toChartDate(spinIndex: number): Date {
  return new Date(1_735_689_600_000 + spinIndex * 60_000)
}

function formatIdrShort(val: number): string {
  const sign = val > 0 ? '+' : val < 0 ? '-' : ''
  const abs = Math.abs(val)
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(abs % 1_000_000 === 0 ? 0 : 2)}M`
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toFixed(abs % 1_000 === 0 ? 0 : 1)}K`
  return `${sign}${abs.toLocaleString('id-ID')}`
}

export function BubbleOverview({
  room,
  analysis,
  payoutGross,
  busy,
  liveBet,
  onUpdateLiveBet,
  onResetLiveBet,
  onRecordSpin,
  onQuickBulk,
  onUndoSpin,
  onOpenBulk,
  onOpenNewRoom,
}: BubbleOverviewProps) {
  const [chartTab, setChartTab] = useState<'pnl' | 'selective' | 'rolling'>('pnl')
  const [donutTab, setDonutTab] = useState<'range' | 'parity'>('range')
  const [pialaOpen, setPialaOpen] = useState(false)
  const [pialaNums, setPialaNums] = useState<number[]>([])
  const [quickInput, setQuickInput] = useState('')
  const [inputErr, setInputErr] = useState<string | null>(null)

  const ens = analysis.ensemble
  const picks = ens.picks
  const wf = analysis.walkLocked
  const wfSel = analysis.walkSelective
  const recent15 = room.spins.slice(-15)
  const stepMap = useMemo(() => new Map(wf.steps.map((s) => [s.spin, s])), [wf.steps])

  const { sparkTop5, sparkAcc, sparkSlots, sparkSelPnl } = useMemo(() => {
    const mk = (vals: number[]) => {
      const padded = vals.length >= 2 ? vals : [0, vals[0] ?? 0]
      return padded.map((v, i) => ({ date: toChartDate(i), v }))
    }
    const top5Series: number[] = []
    let hitTop = 0
    room.spins.forEach((r, idx) => {
      if (typeof r.slot === 'number' && analysis.top5FreqNums.includes(r.slot)) hitTop += 1
      top5Series.push((hitTop / (idx + 1)) * 100)
    })
    return {
      sparkTop5: mk(top5Series.slice(-20)),
      sparkAcc: mk(wf.steps.slice(-20).map((s) => s.rollingRate)),
      sparkSlots: mk(NUMBERS.map((n) => Number(((ens.slotProbs[String(n)] ?? 0) * 100).toFixed(2)))),
      sparkSelPnl: mk(wf.steps.slice(-20).map((s) => s.selectiveCumNet ?? 0)),
    }
  }, [room.spins, analysis.top5FreqNums, ens.slotProbs, wf.steps])

  const areaData = useMemo(
    () =>
      wf.steps.map((s) => ({
        date: toChartDate(s.spin),
        spin: s.spin,
        pnl: s.cumNet,
        selectivePnl: s.selectiveCumNet ?? 0,
        rolling: Number(s.rollingRate.toFixed(1)),
        actual: String(s.actual),
        hit: s.hit,
        hitPiala: Boolean(s.hitPiala),
        delta: s.delta,
        selectivePlayed: Boolean(s.selectivePlayed),
        coveredMassPct: Number(((s.coveredMass ?? s.top5Mass ?? 0) * 100).toFixed(1)),
        picksText: s.picks.join(', '),
      })),
    [wf.steps],
  )

  const barData = useMemo(
    () =>
      ALL_SLOTS.map((s) => {
        const key = String(s)
        const count = analysis.counts[key] ?? 0
        const isTop5 = typeof s === 'number' && picks.includes(s)
        return {
          label: s === 'piala' ? 'P' : key,
          top5: isTop5 ? count : 0,
          other: s !== 'piala' && !isTop5 ? count : 0,
          piala: s === 'piala' ? count : 0,
          total: count,
          expected: Number((analysis.n / 13).toFixed(1)),
          probPct: Number(((ens.slotProbs[key] ?? 0) * 100).toFixed(1)),
        }
      }),
    [analysis.counts, analysis.n, ens.slotProbs, picks],
  )

  const pieData = useMemo(() => {
    if (analysis.splits.numericTotal === 0) return []
    if (donutTab === 'range') {
      return [
        { label: 'Besar (7-12)', value: analysis.splits.highCount, color: '#3b82f6' },
        { label: 'Kecil (1-6)', value: analysis.splits.lowCount, color: '#06b6d4' },
      ]
    }
    return [
      { label: 'Genap (DOUBLE)', value: analysis.splits.evenCount, color: '#3b82f6' },
      { label: 'Ganjil (SINGLE)', value: analysis.splits.oddCount, color: '#f43f5e' },
    ]
  }, [analysis.splits, donutTab])

  const accDelta = wf.total > 0 ? wf.rate * 100 - analysis.breakEvenRate : null

  const statCards = [
    {
      label: 'Total Spin',
      value: String(analysis.n),
      spark: sparkTop5,
      color: '#3b82f6',
      badge: `${analysis.counts.piala ?? 0} piala`,
      trend: null as number | null,
      accent: true,
    },
    {
      label: 'Akurasi Hedge v4',
      value: wf.total > 0 ? `${(wf.rate * 100).toFixed(1)}%` : '0.0%',
      spark: sparkAcc,
      color: '#10b981',
      badge: null as string | null,
      trend: accDelta,
      accent: false,
    },
    {
      label: 'Dual-Skill (G / 15s)',
      value: `${ens.logLossSkill >= 0 ? '+' : ''}${ens.logLossSkill.toFixed(1)}%`,
      spark: sparkSlots,
      color: ens.logLossSkill > 0 && ens.recentLogLossSkill > 0 ? '#10b981' : '#f59e0b',
      badge: `15s ${ens.recentLogLossSkill >= 0 ? '+' : ''}${ens.recentLogLossSkill.toFixed(1)}%`,
      trend: null as number | null,
      accent: false,
    },
    {
      label: `Net Selektif (${payoutGross}x)`,
      value: wfSel.cumNet >= 0 ? `+${wfSel.cumNet}` : String(wfSel.cumNet),
      spark: sparkSelPnl,
      color: wfSel.cumNet >= 0 ? '#3b82f6' : '#ef4444',
      badge: `${wfSel.hits}/${wfSel.total} (skip ${ens.selective.skipped})`,
      trend: null as number | null,
      accent: false,
    },
  ]

  const togglePialaNum = (n: number) => {
    setPialaNums((prev) =>
      prev.includes(n) ? prev.filter((x) => x !== n) : [...prev, n].sort((a, b) => a - b),
    )
  }

  const submitPialaPecah = async () => {
    const note = pialaNums.length > 0 ? `pecah_${pialaNums.join('_')}` : ''
    await onRecordSpin('piala', note)
    setPialaNums([])
    setPialaOpen(false)
  }

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setInputErr(null)
    const raw = quickInput.trim()
    if (!raw) return
    const tokens = raw.split(/[\s,;]+/).filter(Boolean)
    if (tokens.length === 1) {
      const tok = tokens[0].toLowerCase()
      if (tok === 'p' || tok === 'piala') {
        await onRecordSpin('piala')
        setQuickInput('')
        return
      }
      const n = Number(tok)
      if (Number.isInteger(n) && n >= 1 && n <= 12) {
        await onRecordSpin(n)
        setQuickInput('')
        return
      }
      setInputErr('Masukkan angka 1 sampai 12, "piala", atau beberapa angka dipisah koma/spasi.')
      return
    }
    try {
      await onQuickBulk(raw)
      setQuickInput('')
    } catch (err) {
      setInputErr(err instanceof Error ? err.message : 'Format angka tidak valid.')
    }
  }

  const lastSlotLabel =
    analysis.nextPick.lastSlot === null
      ? 'Belum ada spin'
      : analysis.nextPick.lastSlot === 'piala'
        ? 'Pasca-Piala'
        : `Pasca-${analysis.nextPick.lastSlot}`

  const totalStakePerSpin = liveBet.betPerNumber * (liveBet.coverPiala ? 6 : 5)

  return (
    <div className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <GraphNewUp size={18} color="currentColor" className="text-foreground/50 shrink-0" />
          <h1
            className="text-base font-medium text-foreground/85 truncate"
            style={{ letterSpacing: '-0.3px' }}
          >
            {room.label}
          </h1>
          <Chip variant="soft" size="sm" color={verdictChipColor(analysis.verdict.tone)}>
            {analysis.verdict.label}
          </Chip>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" onPress={onOpenBulk}>
            <ClipboardText size={14} color="currentColor" weight="Bold" />
            <span>Paste 15 Spin</span>
          </Button>
          <a
            href={`/api/rooms/${encodeURIComponent(room.id)}/export`}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium bg-default text-foreground/85 hover:bg-default/80 transition-colors"
          >
            <DownloadMinimalistic size={14} color="currentColor" weight="Bold" />
            <span>Export CSV</span>
          </a>
          <Button size="sm" variant="primary" onPress={onOpenNewRoom}>
            <AddCircle size={14} color="currentColor" weight="Bold" />
            <span>Room Baru</span>
          </Button>
        </div>
      </div>

      {/* TOP PRIORITY: Live Input Angka (2/3) + Top-5 & Filter Room (1/3) — visible immediately without scrolling */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 border-blue-500/20">
          <Card.Header>
            <div className="flex flex-wrap items-center justify-between w-full gap-3">
              <div>
                <Card.Title style={{ letterSpacing: '-0.3px' }}>Input Angka Keluar</Card.Title>
                <Card.Description className="mt-0.5">
                  Ketik angka lalu tekan Enter, atau klik langsung tombol 1 sampai 12 / Piala di bawah
                </Card.Description>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant={pialaOpen ? 'primary' : 'secondary'}
                  onPress={() => setPialaOpen((v) => !v)}
                >
                  <CupStar size={14} color="currentColor" weight="Bold" />
                  <span>Piala Pecah</span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  isDisabled={room.spins.length === 0 || busy}
                  onPress={onUndoSpin}
                >
                  <Restart size={14} color="currentColor" weight="Bold" />
                  <span>Undo (#{room.spins.length})</span>
                </Button>
              </div>
            </div>
          </Card.Header>

          <Card.Content className="space-y-4">
            {/* Direct Text Number Input + Enter */}
            <form onSubmit={handleQuickSubmit} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Input
                  aria-label="Input angka spin keluar"
                  value={quickInput}
                  onChange={(e) => {
                    setQuickInput(e.target.value)
                    if (inputErr) setInputErr(null)
                  }}
                  placeholder="Ketik angka (misal: 10, piala, atau 10 8 12) lalu Enter..."
                  fullWidth
                  className="font-geist-mono text-sm"
                />
                <Button type="submit" variant="primary" isDisabled={busy || !quickInput.trim()} className="shrink-0">
                  Input
                </Button>
              </div>
              {inputErr && <p className="text-xs text-danger px-1">{inputErr}</p>}
            </form>

            {/* 1-Click 13-slot keypad */}
            <div className="grid grid-cols-4 sm:grid-cols-7 xl:grid-cols-13 gap-1.5">
              {NUMBERS.map((n) => {
                const isOdd = n % 2 === 1
                const isTop = picks.includes(n)
                const probPct = ((ens.slotProbs[String(n)] ?? 0) * 100).toFixed(1)
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={busy}
                    onClick={() => onRecordSpin(n)}
                    aria-label={`Catat angka ${n}`}
                    title={`Angka ${n} | Posterior Hedge v4: ${probPct}% (${analysis.counts[String(n)] ?? 0}x)`}
                    className={cn(
                      'h-12 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all duration-150 cursor-pointer active:scale-95 disabled:opacity-50',
                      isTop
                        ? 'border-blue-500/55 bg-blue-500/15 text-foreground hover:bg-blue-500/25'
                        : 'border-foreground/[0.08] bg-foreground/[0.03] text-foreground/85 hover:bg-foreground/[0.07] hover:border-foreground/[0.15]',
                    )}
                  >
                    <span className="text-sm font-semibold tabular-nums leading-none">{n}</span>
                    <span
                      aria-hidden="true"
                      className={cn('w-1.5 h-1.5 rounded-full', isOdd ? 'bg-red-500' : 'bg-foreground/35')}
                    />
                  </button>
                )
              })}
              <button
                type="button"
                disabled={busy}
                onClick={() => onRecordSpin('piala')}
                aria-label="Catat slot Piala"
                title={`Slot Piala (${analysis.coverPiala ? 'Selalu Pasang = Menang' : 'Tidak dipasang'}) | Posterior Hedge v4: ${(ens.pialaProb * 100).toFixed(1)}% (${analysis.counts.piala ?? 0}x)`}
                className={cn(
                  'h-12 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-all duration-150 cursor-pointer active:scale-95 disabled:opacity-50',
                  analysis.coverPiala
                    ? 'border-emerald-500/55 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25'
                    : 'border-amber-500/35 bg-amber-500/12 text-amber-400 hover:bg-amber-500/20',
                )}
              >
                <CupStar size={16} color="currentColor" weight="Bold" />
                <span className="text-[10px] font-medium leading-none">Piala</span>
              </button>
            </div>

            {/* Inline Piala Pecah selector */}
            {pialaOpen && (
              <div className="p-3 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-400">
                    Pilih angka yang keluar di dalam Piala (pecah):
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onPress={() => {
                        setPialaOpen(false)
                        setPialaNums([])
                      }}
                    >
                      Batal
                    </Button>
                    <Button size="sm" variant="primary" isDisabled={busy} onPress={submitPialaPecah}>
                      Simpan Piala ({pialaNums.length} angka)
                    </Button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {NUMBERS.map((n) => {
                    const selected = pialaNums.includes(n)
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => togglePialaNum(n)}
                        className={cn(
                          'h-8 min-w-9 px-2.5 rounded-full text-xs font-medium tabular-nums border transition-colors cursor-pointer',
                          selected
                            ? 'bg-accent text-accent-foreground border-accent'
                            : 'bg-foreground/[0.04] text-foreground/75 border-foreground/[0.1] hover:bg-foreground/[0.08]',
                        )}
                      >
                        {n}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Mode Main Live (Bet Tracker) */}
            <div className="pt-3 border-t border-foreground/[0.06] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Switch
                  isSelected={liveBet.enabled}
                  onChange={(checked) => onUpdateLiveBet({ enabled: checked })}
                >
                  <Switch.Control>
                    <Switch.Thumb />
                  </Switch.Control>
                  <Switch.Content>
                    <span className="text-xs font-medium text-foreground/85">
                      Mode Pasang Live (hitung profit/rugi sesi)
                    </span>
                  </Switch.Content>
                </Switch>

                {liveBet.enabled && (
                  <div className="flex items-center gap-2 text-xs">
                    <Chip
                      size="sm"
                      variant="soft"
                      color={liveBet.net > 0 ? 'success' : liveBet.net < 0 ? 'danger' : 'default'}
                      className="tabular-nums font-medium"
                    >
                      Net Sesi: {formatIdrShort(liveBet.net)} ({liveBet.wins}W / {liveBet.losses}L)
                    </Chip>
                    <Button size="sm" variant="ghost" onPress={onResetLiveBet}>
                      Reset Sesi
                    </Button>
                  </div>
                )}
              </div>

              {liveBet.enabled && (
                <div className="flex flex-wrap items-center gap-2.5 p-2.5 rounded-2xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-xs text-foreground/55">Bet / angka:</span>
                  {[10_000, 50_000, 100_000, 250_000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => onUpdateLiveBet({ betPerNumber: amt })}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-xs font-medium tabular-nums border transition-colors cursor-pointer',
                        liveBet.betPerNumber === amt
                          ? 'bg-accent text-accent-foreground border-accent'
                          : 'bg-foreground/[0.04] text-foreground/70 border-foreground/[0.08] hover:text-foreground',
                      )}
                    >
                      {formatIdrShort(amt).replace('+', '')}
                    </button>
                  ))}
                  <div className="ml-auto flex items-center gap-3">
                    <Switch
                      isSelected={liveBet.coverPiala}
                      onChange={(checked) => onUpdateLiveBet({ coverPiala: checked })}
                    >
                      <Switch.Control>
                        <Switch.Thumb />
                      </Switch.Control>
                      <Switch.Content>
                        <span className="text-xs text-foreground/75">Tutup Piala</span>
                      </Switch.Content>
                    </Switch>
                    <span className="text-xs text-foreground/50 tabular-nums">
                      Total/spin: <strong className="text-foreground">{formatIdrShort(totalStakePerSpin).replace('+', '')}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Recent 15-spin strip */}
            <div className="pt-3 border-t border-foreground/[0.06]">
              <div className="flex items-center justify-between text-xs text-foreground/45 mb-2">
                <span>15 Spin Terakhir (kiri lama, kanan terbaru)</span>
                <span className="tabular-nums font-geist-mono">
                  {room.spins.length > 0
                    ? `Terakhir #${room.spins.length}: ${room.spins[room.spins.length - 1].slot}`
                    : 'Kosong'}
                </span>
              </div>
              {recent15.length === 0 ? (
                <p className="text-xs text-foreground/35 py-1">
                  Belum ada spin di room ini. Ketik angka di atas atau klik Paste 15 Spin.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {recent15.map((r, i) => {
                    const isNewest = i === recent15.length - 1
                    const st = stepMap.get(r.spin)
                    const isPiala = r.slot === 'piala'
                    const isOdd = typeof r.slot === 'number' && r.slot % 2 === 1
                    return (
                      <span
                        key={r.spin}
                        title={
                          st
                            ? `Spin #${r.spin}: ${r.slot}${r.note ? ` (${r.note})` : ''} | ${st.hitPiala ? 'Kena Piala' : st.hit ? 'Kena' : 'Meleset'} (${st.delta >= 0 ? `+${st.delta}` : st.delta}u) | Gate: ${st.selectivePlayed ? 'MAIN' : 'SKIP'}`
                            : isPiala && analysis.coverPiala
                              ? `Spin #${r.spin}: Piala${r.note ? ` (${r.note})` : ''} | Kena Piala (Selalu Pasang)`
                              : r.note
                                ? `Spin #${r.spin}: ${r.slot} (${r.note})`
                                : `Spin #${r.spin}: ${r.slot}`
                        }
                        className={cn(
                          'relative w-8 h-8 rounded-xl border inline-flex items-center justify-center text-xs font-semibold tabular-nums',
                          isPiala
                            ? analysis.coverPiala
                              ? 'bg-emerald-500/18 border-emerald-500/50 text-emerald-400'
                              : 'bg-amber-500/15 border-amber-500/35 text-amber-400'
                            : isOdd
                              ? 'bg-red-500/12 border-red-500/30 text-foreground'
                              : 'bg-foreground/[0.04] border-foreground/[0.1] text-foreground/85',
                          isNewest && 'ring-1 ring-blue-500 border-blue-500',
                        )}
                      >
                        {isPiala ? <CupStar size={14} color="currentColor" weight="Bold" /> : r.slot}
                        {(st || (isPiala && analysis.coverPiala)) && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              'absolute -bottom-1 w-1.5 h-1.5 rounded-full',
                              st ? (st.hit ? 'bg-emerald-400' : 'bg-red-400') : 'bg-emerald-400',
                            )}
                          />
                        )}
                      </span>
                    )
                  })}
                </div>
              )}
            </div>
          </Card.Content>
        </Card>

        {/* Top-5 + Piala Hedge v3 Posterior + 4-Point Selective Gate Card */}
        <Card>
          <Card.Header>
            <div className="flex items-start justify-between w-full gap-2">
              <div>
                <Card.Title style={{ letterSpacing: '-0.3px' }}>
                  {analysis.coverPiala ? 'Top-5 + Piala (Hedge v4.3)' : 'Top-5 Hedge v4.3 & Gate'}
                </Card.Title>
                <Card.Description className="mt-0.5">
                  Posterior 7 expert ({lastSlotLabel}) + {analysis.coverPiala ? 'Piala = Menang' : 'auto-skip'}
                </Card.Description>
              </div>
              <Chip
                size="sm"
                variant="soft"
                color={ens.selective.shouldPlay ? 'success' : analysis.n < 25 ? 'warning' : 'danger'}
                className="shrink-0"
              >
                {ens.selective.shouldPlay ? 'MAIN' : analysis.n < 25 ? 'PANTAU' : 'SKIP'}
              </Chip>
            </div>
          </Card.Header>
          <Card.Content className="space-y-3">
            {picks.length === 0 ? (
              <p className="text-xs text-foreground/40">Catat minimal 1 spin untuk menyusun 5 angka.</p>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {picks.map((num, idx) => {
                    const prob = (ens.slotProbs[String(num)] ?? 0) * 100
                    return (
                      <div
                        key={num}
                        title={`Angka ${num}: Posterior ${prob.toFixed(1)}% | Keluar ${analysis.counts[String(num)] ?? 0}x`}
                        className={cn(
                          'w-12 h-12 rounded-2xl border flex flex-col items-center justify-center',
                          idx === 0
                            ? 'border-blue-500/60 bg-blue-500/15'
                            : num % 2 === 1
                              ? 'border-red-500/35 bg-red-500/10'
                              : 'border-foreground/[0.1] bg-foreground/[0.04]',
                        )}
                      >
                        <span className="text-sm font-semibold tabular-nums leading-none text-foreground">
                          {num}
                        </span>
                        <span className="text-[10px] tabular-nums text-foreground/55 mt-0.5">
                          {prob.toFixed(1)}%
                        </span>
                      </div>
                    )
                  })}
                  {analysis.coverPiala && (
                    <div
                      title={`Piala selalu dipasang (dihitung menang) | Posterior ${(ens.pialaProb * 100).toFixed(1)}% | Keluar ${analysis.counts.piala ?? 0}x`}
                      className="w-12 h-12 rounded-2xl border border-emerald-500/55 bg-emerald-500/15 text-emerald-400 flex flex-col items-center justify-center"
                    >
                      <CupStar size={15} color="currentColor" weight="Bold" />
                      <span className="text-[10px] font-medium tabular-nums mt-0.5">
                        {(ens.pialaProb * 100).toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Calibrated Mass, EV, Kelly & Piala Cover Status */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-lg bg-foreground/[0.04] border border-foreground/[0.07] text-foreground/75 tabular-nums">
                    {analysis.coverPiala ? 'Mass 5+Piala:' : 'Mass Top-5:'}{' '}
                    <strong className="text-foreground">{(ens.coveredMass * 100).toFixed(1)}%</strong>
                    <span className="text-foreground/40"> / {analysis.breakEvenRate.toFixed(1)}%</span>
                  </span>
                  <span
                    className={cn(
                      'px-2 py-0.5 rounded-lg border tabular-nums font-medium',
                      ens.expectedEvPct >= 0
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-400'
                        : 'bg-foreground/[0.04] border-foreground/[0.07] text-foreground/55',
                    )}
                  >
                    EV {ens.expectedEvPct >= 0 ? '+' : ''}
                    {ens.expectedEvPct.toFixed(1)}%
                  </span>
                  {ens.selective.shouldPlay && ens.kellyFractionPct > 0 && (
                    <span className="px-2 py-0.5 rounded-lg bg-blue-500/10 border border-blue-500/25 text-blue-400 tabular-nums font-medium">
                      1/4-Kelly {ens.kellyFractionPct.toFixed(1)}%
                    </span>
                  )}
                  {analysis.coverPiala ? (
                    <Chip size="sm" variant="soft" color="success" className="tabular-nums">
                      Piala = Menang (6 slot)
                    </Chip>
                  ) : ens.suggestCoverPiala ? (
                    <Chip size="sm" variant="soft" color="warning" className="tabular-nums">
                      Saran Tutup Piala ({(ens.pialaProb * 100).toFixed(1)}%)
                    </Chip>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-foreground/45">
                  <span className="truncate">
                    Expert utama:{' '}
                    <strong className="text-foreground/80 font-medium">{ens.dominantExpert.label}</strong>
                  </span>
                  <span className="font-geist-mono tabular-nums text-foreground/65 shrink-0">
                    {(ens.dominantExpert.weight * 100).toFixed(0)}% · Agr {ens.consensusPct.toFixed(0)}%
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-foreground/45">
                  <span className="truncate">
                    Sektor panas roda:{' '}
                    <strong className="font-geist-mono text-foreground/80 font-medium">
                      [{ens.hotSector.slots.map((s) => (s === 'piala' ? 'P' : s)).join(', ')}]
                    </strong>{' '}
                    ({(ens.hotSector.mass * 100).toFixed(1)}%)
                  </span>
                  {ens.pecahSignals > 0 && (
                    <span className="font-geist-mono tabular-nums text-emerald-400 shrink-0">
                      +{ens.pecahSignals} pecah
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-foreground/45 truncate">
                  Histori {lastSlotLabel}:{' '}
                  <span className="font-geist-mono text-foreground/75">
                    {ens.afterLast.length > 0 ? ens.afterLast.slice(-8).join(', ') : 'Belum ada'}
                  </span>
                </p>
              </div>
            )}

            <div className="space-y-1.5 pt-2 border-t border-foreground/[0.06] text-xs">
              {ens.selective.reasons.map((reason) => (
                <div key={reason.label} className="flex items-center justify-between gap-2 py-0.5">
                  <span className="flex items-center gap-2 text-foreground/70 min-w-0 truncate">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-full shrink-0',
                        reason.pass
                          ? 'bg-emerald-400'
                          : analysis.n >= 25
                            ? 'bg-red-400'
                            : 'bg-foreground/25',
                      )}
                    />
                    <span className="truncate">{reason.label}</span>
                  </span>
                  <span className="font-medium tabular-nums text-foreground shrink-0 text-[11px]">
                    {reason.detail}
                  </span>
                </div>
              ))}
            </div>

            {ens.shouldSwitchRoom && (
              <div className="p-2.5 rounded-2xl border border-red-500/30 bg-red-500/[0.08] flex items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-red-400">Saran: Pindah Room</div>
                  <p className="text-[11px] text-foreground/65 mt-0.5 leading-snug">
                    {analysis.n} spin tanpa sinyal kuat (Uniform {(ens.uniformWeight * 100).toFixed(0)}%, Skill{' '}
                    {ens.logLossSkill.toFixed(1)}%). Sebaiknya cari room baru.
                  </p>
                </div>
                <Button size="sm" variant="danger-soft" onPress={onOpenNewRoom} className="shrink-0">
                  Room Baru
                </Button>
              </div>
            )}

            <p className="text-[11.5px] leading-relaxed text-foreground/50">{analysis.verdict.summary}</p>
          </Card.Content>
        </Card>
      </div>

      {/* 4 Stat Cards (Lua Aegis Overview style) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {statCards.map((card) => (
          <Card key={card.label} className={cn('relative overflow-hidden', card.accent && 'border-blue-500/20')}>
            <Card.Content className="p-0">
              <div className="flex flex-col gap-1.5 px-3 pt-3 pb-2">
                <span className="text-sm text-foreground/40">{card.label}</span>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[2rem] font-medium tracking-tight leading-none text-foreground tabular-nums">
                    {card.value}
                  </span>
                  {card.trend !== null ? (
                    <span
                      className={cn(
                        'inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[11px] font-medium shrink-0 tabular-nums',
                        card.trend >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400',
                      )}
                    >
                      {card.trend >= 0 ? (
                        <AltArrowUp size={11} color="currentColor" weight="Bold" />
                      ) : (
                        <AltArrowDown size={11} color="currentColor" weight="Bold" />
                      )}
                      {Math.abs(card.trend).toFixed(1)}%
                    </span>
                  ) : card.badge ? (
                    <span className="px-1.5 py-0.5 rounded-md text-[11px] font-medium bg-foreground/[0.06] text-foreground/60 shrink-0 tabular-nums">
                      {card.badge}
                    </span>
                  ) : null}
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

      {/* Main Full-Width bklit AreaChart Card */}
      <Card>
        <Card.Header>
          <div className="flex items-start justify-between w-full gap-3 flex-wrap">
            <div>
              <Card.Title style={{ letterSpacing: '-0.3px' }}>
                {chartTab === 'pnl'
                  ? 'Kurva Simulasi Bankroll (Semua Spin)'
                  : chartTab === 'selective'
                    ? 'Kurva Bankroll Selektif (Auto-Skip)'
                    : 'Akurasi Rolling 10 Spin'}
              </Card.Title>
              <Card.Description className="mt-0.5">
                {chartTab === 'pnl'
                  ? `Hedge v4 walk-forward setelah spin #15 (${payoutGross}x gross, impas ${analysis.breakEvenRate.toFixed(1)}%)`
                  : chartTab === 'selective'
                    ? `Hanya pasang saat lolos 4 syarat Dual-Skill Auto-Skip (main ${wfSel.total}, skip ${ens.selective.skipped})`
                    : `Pantau penurunan fase secara langsung terhadap garis impas ${analysis.breakEvenRate.toFixed(1)}%`}
              </Card.Description>
            </div>
            <div className="shrink-0">
              <Tabs
                selectedKey={chartTab}
                onSelectionChange={(k) => setChartTab(k as 'pnl' | 'selective' | 'rolling')}
              >
                <Tabs.ListContainer>
                  <Tabs.List
                    aria-label="Tipe grafik walk-forward"
                    className="w-fit *:h-6 *:w-fit *:px-3 *:text-sm *:font-normal *:data-[selected=true]:text-accent-foreground"
                  >
                    <Tabs.Tab id="pnl">
                      Semua Spin
                      <Tabs.Indicator className="bg-accent" />
                    </Tabs.Tab>
                    <Tabs.Tab id="selective">
                      Selektif (Auto-Skip)
                      <Tabs.Indicator className="bg-accent" />
                    </Tabs.Tab>
                    <Tabs.Tab id="rolling">
                      Rolling 10 Spin
                      <Tabs.Indicator className="bg-accent" />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            </div>
          </div>
        </Card.Header>

        {areaData.length < 2 ? (
          <div className="flex flex-col items-center justify-center gap-2 text-center min-h-[220px] px-4 pb-6">
            <ChartSquare size={22} color="currentColor" className="text-foreground/25" />
            <span className="text-xs font-medium text-foreground/55">
              Belum cukup spin untuk grafik walk-forward
            </span>
            <span className="text-[11px] text-foreground/35 max-w-[260px]">
              Grafik otomatis terisi setelah melewati 15 spin warmup awal (minimal 17 spin).
            </span>
          </div>
        ) : (
          <div>
            <div className="px-2 pt-1">
              <AreaChart
                data={areaData}
                xDataKey="date"
                margin={{ top: 12, right: 14, bottom: 30, left: 14 }}
                className="h-[250px]"
                style={{ aspectRatio: 'auto' }}
                animationDuration={650}
              >
                <Grid horizontal vertical={false} />
                <XAxis
                  numTicks={5}
                  tickFormat={(d: Date) => {
                    const spinNum = Math.round((d.getTime() - 1_735_689_600_000) / 60_000)
                    return `#${spinNum}`
                  }}
                />
                {chartTab === 'pnl' ? (
                  <Area dataKey="pnl" fill="#3b82f6" stroke="#3b82f6" strokeWidth={2} />
                ) : chartTab === 'selective' ? (
                  <Area dataKey="selectivePnl" fill="#10b981" stroke="#10b981" strokeWidth={2} />
                ) : (
                  <Area dataKey="rolling" fill="#06b6d4" stroke="#06b6d4" strokeWidth={2} />
                )}
                <ChartTooltip
                  showDots
                  content={({ point }) => {
                    const spin = Number(point.spin ?? 0)
                    const actual = String(point.actual ?? '')
                    const hit = Boolean(point.hit)
                    const hitPiala = Boolean(point.hitPiala)
                    const delta = Number(point.delta ?? 0)
                    const pnl = Number(point.pnl ?? 0)
                    const selectivePnl = Number(point.selectivePnl ?? 0)
                    const selectivePlayed = Boolean(point.selectivePlayed)
                    const coveredMassPct = Number(point.coveredMassPct ?? 0)
                    const rolling = Number(point.rolling ?? 0)
                    const picksText = String(point.picksText ?? '')
                    return (
                      <div className="px-3 py-2.5 text-xs min-w-[205px]">
                        <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-foreground/[0.08]">
                          <span className="font-medium text-chart-tooltip-foreground">Spin #{spin}</span>
                          <span className="text-chart-tooltip-muted">Keluar: {actual}</span>
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-chart-tooltip-muted">Hasil / Gate</span>
                            <span className={cn('font-medium tabular-nums', hit ? 'text-emerald-400' : 'text-red-400')}>
                              {hitPiala
                                ? `Kena Piala (+${delta})`
                                : hit
                                  ? `Kena (+${delta})`
                                  : `Meleset (${delta})`}{' '}
                              · {selectivePlayed ? 'MAIN' : 'SKIP'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-chart-tooltip-muted">Net Semua / Selektif</span>
                            <span className="font-medium text-chart-tooltip-foreground tabular-nums">
                              {pnl >= 0 ? `+${pnl}` : pnl} / {selectivePnl >= 0 ? `+${selectivePnl}` : selectivePnl}u
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4">
                            <span className="text-chart-tooltip-muted">
                              {analysis.coverPiala ? 'Mass 5+Piala' : 'Mass Top-5'} / Rolling
                            </span>
                            <span className="font-medium text-chart-tooltip-foreground tabular-nums">
                              {coveredMassPct.toFixed(1)}% / {rolling.toFixed(1)}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 pt-1 border-t border-foreground/[0.08] mt-1">
                            <span className="text-chart-tooltip-muted">Pasang</span>
                            <span className="font-geist-mono text-chart-tooltip-foreground">
                              {picksText}
                              {analysis.coverPiala ? ' + Piala' : ''}
                            </span>
                          </div>
                        </div>
                      </div>
                    )
                  }}
                />
              </AreaChart>
            </div>
            <div className="px-5 pb-4 pt-1 flex flex-wrap items-center gap-4 text-xs text-foreground/45">
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{
                    background:
                      chartTab === 'pnl' ? '#3b82f6' : chartTab === 'selective' ? '#10b981' : '#06b6d4',
                  }}
                />
                {chartTab === 'pnl'
                  ? 'Net Semua Spin (unit)'
                  : chartTab === 'selective'
                    ? 'Net Selektif Auto-Skip (unit)'
                    : 'Akurasi Rolling 10 Spin (%)'}
              </span>
              <span className="tabular-nums">
                Semua: <strong className="text-foreground font-medium">{wf.hits}/{wf.total} ({wf.cumNet >= 0 ? `+${wf.cumNet}` : wf.cumNet}u)</strong>
              </span>
              <span className="tabular-nums">
                Selektif: <strong className="text-foreground font-medium">{wfSel.hits}/{wfSel.total} ({wfSel.cumNet >= 0 ? `+${wfSel.cumNet}` : wfSel.cumNet}u)</strong>
              </span>
              <span className="tabular-nums">
                Impas: <strong className="text-foreground font-medium">{analysis.breakEvenRate.toFixed(1)}%</strong>
              </span>
            </div>
          </div>
        )}
      </Card>

      {/* Row 1: 13-Slot BarChart (2/3) + Board Split PieChart (1/3) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <Card.Header>
            <div className="flex items-center justify-between w-full gap-3 flex-wrap">
              <div>
                <Card.Title style={{ letterSpacing: '-0.3px' }}>Distribusi 13 Slot</Card.Title>
                <Card.Description className="mt-0.5">
                  Ekspektasi acak seragam: {(analysis.n / 13).toFixed(1)}x per slot (P Top-5 acak: {(analysis.pTop5 * 100).toFixed(1)}%)
                </Card.Description>
              </div>
              <Chip variant="soft" size="sm" className="tabular-nums">
                Top-5: {(analysis.top5Share * 100).toFixed(1)}%
              </Chip>
            </div>
          </Card.Header>
          <Card.Content>
            {analysis.n === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 text-center min-h-[220px]">
                <ChartSquare size={22} color="currentColor" className="text-foreground/25" />
                <span className="text-xs font-medium text-foreground/55">Belum ada distribusi slot</span>
                <span className="text-[11px] text-foreground/35">Masukkan spin pertama lewat input di atas.</span>
              </div>
            ) : (
              <>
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
                  <Bar dataKey="piala" fill={analysis.coverPiala ? '#10b981' : '#f59e0b'} />
                  <BarXAxis />
                  <ChartTooltip
                    showCrosshair={false}
                    showDots={false}
                    showDatePill={false}
                    rows={(p) => [
                      {
                        color:
                          Number(p.piala) > 0
                            ? analysis.coverPiala
                              ? '#10b981'
                              : '#f59e0b'
                            : Number(p.top5) > 0
                              ? '#3b82f6'
                              : '#06b6d4',
                        label: p.label === 'P' ? 'Slot Piala' : `Angka ${p.label}`,
                        value: Number(p.total),
                      },
                      {
                        color: '#10b981',
                        label: 'Posterior Hedge v4 (%)',
                        value: Number(p.probPct ?? 0),
                      },
                      {
                        color: '#6b7280',
                        label: 'Ekspektasi Acak',
                        value: Number(p.expected),
                      },
                    ]}
                  />
                </BarChart>
                <div className="flex flex-wrap items-center gap-5 mt-3 px-1 text-xs text-foreground/50">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[2px] bg-blue-500" />
                    Top-5 Aktif
                    <span className="text-foreground font-medium ml-0.5 tabular-nums">{analysis.top5Sum}</span>
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-[2px] bg-cyan-500" />
                    Angka Lain
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        'w-2 h-2 rounded-[2px]',
                        analysis.coverPiala ? 'bg-emerald-500' : 'bg-amber-500',
                      )}
                    />
                    {analysis.coverPiala ? 'Piala (Selalu Pasang)' : 'Piala'}
                    <span className="text-foreground font-medium ml-0.5 tabular-nums">
                      {analysis.counts.piala ?? 0}
                    </span>
                  </span>
                </div>
              </>
            )}
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <div className="flex items-start justify-between w-full gap-2">
              <div>
                <Card.Title style={{ letterSpacing: '-0.3px' }}>Komposisi Papan</Card.Title>
                <Card.Description className="mt-0.5 tabular-nums">
                  {donutTab === 'range'
                    ? `p = ${analysis.splits.pHigh.toFixed(4)}`
                    : `p = ${analysis.splits.pEven.toFixed(4)}`}
                </Card.Description>
              </div>
              <Tabs selectedKey={donutTab} onSelectionChange={(k) => setDonutTab(k as 'range' | 'parity')}>
                <Tabs.ListContainer>
                  <Tabs.List
                    aria-label="Tipe komposisi"
                    className="w-fit *:h-6 *:w-fit *:px-2 *:text-xs *:font-normal *:data-[selected=true]:text-accent-foreground"
                  >
                    <Tabs.Tab id="range">
                      7-12
                      <Tabs.Indicator className="bg-accent" />
                    </Tabs.Tab>
                    <Tabs.Tab id="parity">
                      Genap
                      <Tabs.Indicator className="bg-accent" />
                    </Tabs.Tab>
                  </Tabs.List>
                </Tabs.ListContainer>
              </Tabs>
            </div>
          </Card.Header>
          <Card.Content>
            {pieData.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 text-center min-h-[180px]">
                <Devices size={22} color="currentColor" className="text-foreground/25" />
                <span className="text-xs font-medium text-foreground/55">Belum ada angka keluar</span>
                <span className="text-[11px] text-foreground/35">Muncul setelah angka 1 sampai 12 tercatat.</span>
              </div>
            ) : (
              <>
                <div className="flex justify-center py-1">
                  <PieChart
                    data={pieData}
                    size={180}
                    innerRadius={54}
                    cornerRadius={2}
                    padAngle={0.02}
                  >
                    {pieData.map((item, idx) => (
                      <PieSlice key={item.label} index={idx} />
                    ))}
                    <PieCenter defaultLabel="Angka" />
                    <PieTooltip valueLabel="Spin" />
                  </PieChart>
                </div>
                <PieLegend items={pieData} />
              </>
            )}
          </Card.Content>
        </Card>
      </div>
    </div>
  )
}
