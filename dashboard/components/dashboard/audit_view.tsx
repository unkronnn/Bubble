'use client'

import { Button, Card, Chip, Table } from '@heroui/react'
import { Restart, ShieldCheck } from '@solar-icons/react'
import {
  ALL_SLOTS,
  type PermutationAuditResult,
  type RoomAnalysis,
  type RoomData,
} from '@/lib/stats'
import { cn } from '@/lib/utils'

interface AuditViewProps {
  room: RoomData
  analysis: RoomAnalysis
  payoutGross: number
  permResult: PermutationAuditResult | null
  onRunPermutation: () => void
}

export function AuditView({
  room,
  analysis,
  payoutGross,
  permResult,
  onRunPermutation,
}: AuditViewProps) {
  const ens = analysis.ensemble
  const maxWeight = Math.max(...ens.experts.map((e) => e.weight), 0.01)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck size={18} color="currentColor" className="text-foreground/50" />
          <h1 className="text-base font-medium text-foreground/85" style={{ letterSpacing: '-0.3px' }}>
            Audit &amp; Ablasi: {room.label}
          </h1>
        </div>
        <Button
          size="sm"
          variant="primary"
          isDisabled={room.spins.length < 18}
          onPress={onRunPermutation}
        >
          <Restart size={14} color="currentColor" weight="Bold" />
          <span>Jalankan Uji Permutasi (2.500x)</span>
        </Button>
      </div>

      {/* Live 7-Expert Fixed-Share Hedge Weights + Drift Strip */}
      <Card>
        <Card.Header>
          <div className="flex flex-wrap items-start justify-between w-full gap-3">
            <div>
              <Card.Title style={{ letterSpacing: '-0.3px' }}>
                Bobot Live 7 Expert (Fixed-Share Hedge v4.3)
              </Card.Title>
              <Card.Description className="mt-0.5">
                Pembaruan bobot online tiap spin (eta 0.50, share 5%) + Wheel-Sector + Hawkes-v2 + Short-Burst 12-Spin ({ens.pecahSignals} sinyal pecah)
              </Card.Description>
            </div>
            <Chip
              size="sm"
              variant="soft"
              color={ens.drift.alarm ? 'danger' : ens.selective.shouldPlay ? 'success' : 'default'}
            >
              {ens.drift.alarm
                ? 'Alarm Drift Aktif'
                : ens.selective.shouldPlay
                  ? 'Gate Selektif: MAIN'
                  : 'Gate Selektif: SKIP'}
            </Chip>
          </div>
        </Card.Header>
        <Card.Content className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="px-3 py-2.5 rounded-2xl bg-foreground/[0.03] border border-foreground/[0.06]">
              <div className="text-[11px] text-foreground/45">Dual-Skill (Global / 15s)</div>
              <div
                className={cn(
                  'text-base font-semibold tabular-nums mt-0.5',
                  ens.logLossSkill > 0 && ens.recentLogLossSkill > 0 ? 'text-emerald-400' : 'text-foreground',
                )}
              >
                {ens.logLossSkill >= 0 ? '+' : ''}
                {ens.logLossSkill.toFixed(1)}% / {ens.recentLogLossSkill >= 0 ? '+' : ''}
                {ens.recentLogLossSkill.toFixed(1)}%
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-2xl bg-foreground/[0.03] border border-foreground/[0.06]">
              <div className="text-[11px] text-foreground/45">Konsensus / Sektor Panas</div>
              <div className="text-base font-semibold tabular-nums text-foreground mt-0.5">
                {ens.consensusPct.toFixed(0)}% · [{ens.hotSector.slots.map((s) => (s === 'piala' ? 'P' : s)).join(',')}]
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-2xl bg-foreground/[0.03] border border-foreground/[0.06]">
              <div className="text-[11px] text-foreground/45">Page-Hinkley Drift</div>
              <div
                className={cn(
                  'text-base font-semibold tabular-nums mt-0.5',
                  ens.drift.alarm ? 'text-red-400' : 'text-foreground',
                )}
              >
                {ens.drift.phDrop.toFixed(2)} / {ens.drift.threshold.toFixed(1)}
              </div>
            </div>
            <div className="px-3 py-2.5 rounded-2xl bg-foreground/[0.03] border border-foreground/[0.06]">
              <div className="text-[11px] text-foreground/45">Bobot Uniform Anchor</div>
              <div
                className={cn(
                  'text-base font-semibold tabular-nums mt-0.5',
                  ens.uniformWeight >= 0.157 ? 'text-amber-400' : 'text-emerald-400',
                )}
              >
                {(ens.uniformWeight * 100).toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {ens.experts.map((exp, idx) => {
              const isUniform = exp.id === 'uniform'
              const isLeader = !isUniform && idx === 0
              const barPct = Math.max(4, Math.min(100, (exp.weight / maxWeight) * 100))
              return (
                <div
                  key={exp.id}
                  className={cn(
                    'p-3 rounded-2xl border transition-colors',
                    isLeader
                      ? 'bg-blue-500/[0.06] border-blue-500/25'
                      : isUniform
                        ? 'bg-amber-500/[0.04] border-amber-500/20'
                        : 'bg-foreground/[0.025] border-foreground/[0.06]',
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-foreground">{exp.label}</span>
                        {isLeader && (
                          <Chip size="sm" variant="soft" color="accent">
                            Dominan
                          </Chip>
                        )}
                        {isUniform && (
                          <Chip size="sm" variant="soft" color="warning">
                            Jangkar Acak
                          </Chip>
                        )}
                      </div>
                      <p className="text-[11px] text-foreground/45 mt-0.5">{exp.desc}</p>
                    </div>
                    <div className="flex items-center gap-3 text-xs shrink-0">
                      {!isUniform && exp.nextPicks.length > 0 && (
                        <span className="font-geist-mono text-[11px] text-foreground/70 hidden sm:inline">
                          Top-5: {exp.nextPicks.join(', ')}
                        </span>
                      )}
                      {exp.total > 0 && !isUniform && (
                        <span className="tabular-nums text-foreground/65">
                          {exp.hits}/{exp.total} ({(exp.rate * 100).toFixed(1)}%)
                        </span>
                      )}
                      {exp.total > 0 && !isUniform && (
                        <Chip
                          size="sm"
                          variant="soft"
                          color={exp.cumNet >= 0 ? 'success' : 'danger'}
                          className="tabular-nums"
                        >
                          {exp.cumNet >= 0 ? `+${exp.cumNet}` : exp.cumNet}u
                        </Chip>
                      )}
                      <span className="font-geist-mono text-xs font-semibold tabular-nums text-foreground w-12 text-right">
                        {(exp.weight * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-1.5 w-full rounded-full bg-foreground/[0.07] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        isUniform ? 'bg-amber-500' : isLeader ? 'bg-blue-500' : 'bg-cyan-500/80',
                      )}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </Card.Content>
      </Card>

      {/* 10-Strategy Ablation Table */}
      <Card>
        <Card.Header>
          <Card.Title style={{ letterSpacing: '-0.3px' }}>
            Perbandingan 10 Strategi Walk-Forward (Setelah Spin #15)
          </Card.Title>
          <Card.Description className="mt-0.5">
            Evaluasi out-of-sample kausal pada {analysis.walkLocked.total} spin uji (payout {payoutGross}x gross,{' '}
            {analysis.coverPiala ? '5 angka + Piala = 6 slot, Piala dihitung menang' : '5 angka'})
          </Card.Description>
        </Card.Header>
        <Card.Content>
          {analysis.walkLocked.total === 0 ? (
            <p className="text-xs text-foreground/45 py-6 text-center">
              Tambahkan minimal 16 spin di room ini untuk melihat tabel perbandingan strategi.
            </p>
          ) : (
            <Table aria-label="Tabel ablasi 10 strategi">
              <Table.ScrollContainer>
                <Table.Content>
                  <Table.Header>
                    <Table.Column id="strategy" isRowHeader>Strategi</Table.Column>
                    <Table.Column id="score">Skor</Table.Column>
                    <Table.Column id="acc">Akurasi</Table.Column>
                    <Table.Column id="net">Simulasi Net</Table.Column>
                    <Table.Column id="p13">{analysis.coverPiala ? 'p (6/13)' : 'p (5/13)'}</Table.Column>
                    <Table.Column id="p12">p (5/12)</Table.Column>
                  </Table.Header>
                  <Table.Body>
                    {analysis.ablation.map((row) => (
                      <Table.Row key={row.id} id={row.id}>
                        <Table.Cell className="font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span>{row.label}</span>
                            {row.id === 'hedge' && (
                              <Chip size="sm" variant="soft" color="accent">
                                Utama
                              </Chip>
                            )}
                            {row.id === 'hedge_selective' && (
                              <Chip size="sm" variant="soft" color="success">
                                Auto-Skip
                              </Chip>
                            )}
                          </div>
                        </Table.Cell>
                        <Table.Cell className="tabular-nums">
                          {row.hits}/{row.total}
                        </Table.Cell>
                        <Table.Cell className="tabular-nums">
                          {row.total > 0 ? `${(row.rate * 100).toFixed(1)}%` : '0.0%'}
                        </Table.Cell>
                        <Table.Cell>
                          <Chip
                            size="sm"
                            variant="soft"
                            color={row.cumNet >= 0 ? 'success' : 'danger'}
                            className="tabular-nums"
                          >
                            {row.cumNet >= 0 ? `+${row.cumNet}` : row.cumNet} unit
                          </Chip>
                        </Table.Cell>
                        <Table.Cell className="font-geist-mono text-xs tabular-nums text-foreground/75">
                          {row.pBinom13.toFixed(4)}
                        </Table.Cell>
                        <Table.Cell className="font-geist-mono text-xs tabular-nums text-foreground/75">
                          {row.pBinom12.toFixed(4)}
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Content>
              </Table.ScrollContainer>
            </Table>
          )}
        </Card.Content>
      </Card>

      {/* Split-Half & Permutation Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <Card.Header>
            <Card.Title style={{ letterSpacing: '-0.3px' }}>Konsistensi Paruh 1 vs Paruh 2</Card.Title>
            <Card.Description className="mt-0.5">
              Menguji apakah Top-5 angka tetap bertahan di paruh kedua sesi
            </Card.Description>
          </Card.Header>
          <Card.Content>
            {!analysis.splitHalf ? (
              <p className="text-xs text-foreground/45 py-4">
                Butuh minimal 16 spin (saat ini {analysis.n} spin).
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Top-5 Paruh 1 (1-{analysis.splitHalf.mid})</span>
                  <span className="font-geist-mono text-foreground">
                    {analysis.splitHalf.topH1.map((x) => `${x.num}(${x.count})`).join(' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">
                    Top-5 Paruh 2 ({analysis.splitHalf.mid + 1}-{analysis.n})
                  </span>
                  <span className="font-geist-mono text-foreground">
                    {analysis.splitHalf.topH2.map((x) => `${x.num}(${x.count})`).join(' ')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Irisan identik</span>
                  <span className="font-medium text-foreground">
                    {analysis.splitHalf.overlap.length} angka ({analysis.splitHalf.overlap.join(', ') || 'tidak ada'})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Top-5 Paruh 1 tembus di Paruh 2</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {analysis.splitHalf.hitsH1OnH2}/{analysis.splitHalf.secondLen} (p={analysis.splitHalf.pH1OnH2.toFixed(4)})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Runs test (7-12 vs 1-6)</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {analysis.splits.runsZ !== null
                      ? `${analysis.splits.runsCount} runs (z=${analysis.splits.runsZ >= 0 ? '+' : ''}${analysis.splits.runsZ.toFixed(2)})`
                      : 'Belum cukup data'}
                  </span>
                </div>
              </div>
            )}
          </Card.Content>
        </Card>

        <Card>
          <Card.Header>
            <Card.Title style={{ letterSpacing: '-0.3px' }}>Uji Permutasi Urutan (Lag-1 MI)</Card.Title>
            <Card.Description className="mt-0.5">
              Mengacak urutan 2.500x dengan frekuensi tetap untuk memisahkan bias urutan vs bias slot
            </Card.Description>
          </Card.Header>
          <Card.Content>
            {!permResult ? (
              <p className="text-xs text-foreground/45 py-4">
                Klik tombol Jalankan Uji Permutasi di kanan atas untuk mengecek signifikansi lag-1 pada N = {analysis.n}.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Global Lag-1 Mutual Information</span>
                  <span className="font-geist-mono text-foreground">
                    {permResult.obsMi.toFixed(4)} (p={permResult.pMi.toFixed(4)})
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Skor rumus terkunci (urutan asli)</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {permResult.obsLockedHits}/{permResult.totalTests}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">Rata-rata jika urutan diacak</span>
                  <span className="font-medium tabular-nums text-foreground">
                    {permResult.permAvgLocked.toFixed(2)}/{permResult.totalTests}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-foreground/[0.03] border border-foreground/[0.06]">
                  <span className="text-foreground/60">p-value kontribusi urutan murni</span>
                  <Chip
                    size="sm"
                    variant="soft"
                    color={permResult.pOrderLocked < 0.05 ? 'success' : 'default'}
                    className="font-geist-mono"
                  >
                    p={permResult.pOrderLocked.toFixed(4)}
                  </Chip>
                </div>
                <p className="text-[11.5px] leading-relaxed text-foreground/50 pt-1">
                  {permResult.pMi < 0.05
                    ? 'Terdapat indikasi ketergantungan urutan lag-1 pada sampel ini. Tetap verifikasi pada sampel lanjutan.'
                    : 'Urutan lag-1 tidak signifikan (p >= 0.05). Performa terutama berasal dari distribusi frekuensi sesi, bukan urutan A ke B.'}
                </p>
              </div>
            )}
          </Card.Content>
        </Card>
      </div>

      {/* Transitions Table */}
      <Card>
        <Card.Header>
          <Card.Title style={{ letterSpacing: '-0.3px' }}>Ringkasan Transisi Pasca-Slot</Card.Title>
          <Card.Description className="mt-0.5">
            Daftar hasil tepat 1 putaran setelah tiap slot muncul
          </Card.Description>
        </Card.Header>
        <Card.Content>
          <Table aria-label="Tabel transisi pasca-slot">
            <Table.ScrollContainer>
              <Table.Content>
                <Table.Header>
                  <Table.Column id="slot" isRowHeader>Slot</Table.Column>
                  <Table.Column id="freq">Frekuensi</Table.Column>
                  <Table.Column id="trans">1 Spin Berikutnya</Table.Column>
                </Table.Header>
                <Table.Body>
                  {ALL_SLOTS.map((s) => {
                    const key = String(s)
                    const list = analysis.transitionsBySlot[key] ?? []
                    return (
                      <Table.Row key={key} id={key}>
                        <Table.Cell className="font-medium text-foreground">
                          {s === 'piala' ? 'Piala' : `Angka ${s}`}
                        </Table.Cell>
                        <Table.Cell className="tabular-nums">{analysis.counts[key] ?? 0}x</Table.Cell>
                        <Table.Cell className="font-geist-mono text-xs text-foreground/65">
                          {list.length > 0 ? list.join(', ') : 'Belum ada'}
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
    </div>
  )
}
