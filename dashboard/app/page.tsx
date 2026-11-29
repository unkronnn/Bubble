'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button, Card, Skeleton, toast } from '@heroui/react'
import { AddCircle, DangerCircle, Restart } from '@solar-icons/react'
import { AggregateView } from '@/components/dashboard/aggregate_view'
import { AuditView } from '@/components/dashboard/audit_view'
import { BubbleOverview, type LiveBetSession } from '@/components/dashboard/bubble_overview'
import { HistoryView } from '@/components/dashboard/history_view'
import { BulkPasteModal, NewRoomModal, ResetRoomModal } from '@/components/dashboard/room_modals'
import { Sidebar } from '@/components/layout/sidebar'
import { Topbar, type DashboardViewId } from '@/components/layout/topbar'
import {
  analyzeRoom,
  runPermutationAudit,
  type PermutationAuditResult,
  type RoomData,
  type SlotValue,
} from '@/lib/stats'

export default function DashboardPage() {
  const [rooms, setRooms] = useState<RoomData[]>([])
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<DashboardViewId>('overview')
  const [payoutGross, setPayoutGross] = useState<number>(12)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [mobileOpen, setMobileOpen] = useState(false)
  const [newRoomOpen, setNewRoomOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [permCache, setPermCache] = useState<Record<string, PermutationAuditResult>>({})
  const [liveBet, setLiveBet] = useState<LiveBetSession>({
    enabled: false,
    betPerNumber: 100_000,
    coverPiala: true,
    wins: 0,
    losses: 0,
    net: 0,
  })

  const loadRooms = useCallback(async (preserveSelection = true) => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/rooms', { cache: 'no-store' })
      const data = (await res.json()) as { rooms?: RoomData[]; error?: string }
      if (!res.ok) throw new Error(data.error ?? 'Gagal memuat daftar CSV.')
      const nextRooms = data.rooms ?? []
      setRooms(nextRooms)
      setActiveRoomId((prev) => {
        if (preserveSelection && prev && nextRooms.some((r) => r.id === prev)) return prev
        const pref = nextRooms.find((r) => r.id === 'room1_history') ?? nextRooms[0]
        return pref ? pref.id : null
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke API lokal.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRooms(false)
  }, [loadRooms])

  const activeRoom = useMemo(
    () => rooms.find((r) => r.id === activeRoomId) ?? rooms[0] ?? null,
    [rooms, activeRoomId],
  )

  const analysis = useMemo(
    () => (activeRoom ? analyzeRoom(activeRoom.spins, payoutGross, 15, liveBet.coverPiala) : null),
    [activeRoom, payoutGross, liveBet.coverPiala],
  )

  const replaceRoomInState = useCallback((updated: RoomData) => {
    setRooms((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)))
  }, [])

  const handleRecordSpin = useCallback(
    async (slot: SlotValue, note = '') => {
      if (!activeRoom || busy) return
      const currentPicks = analysis?.nextPick.picks ?? []
      setBusy(true)
      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/spins`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slot, note }),
        })
        const data = (await res.json()) as { room?: RoomData; error?: string }
        if (!res.ok || !data.room) throw new Error(data.error ?? 'Gagal mencatat spin.')
        replaceRoomInState(data.room)
        const wonNumber = typeof slot === 'number' && currentPicks.includes(slot)
        const wonPiala = slot === 'piala' && liveBet.coverPiala
        if (liveBet.enabled && currentPicks.length === 5) {
          const stakeSlots = liveBet.coverPiala ? 6 : 5
          const totalCost = stakeSlots * liveBet.betPerNumber
          let pecahHits = 0
          if (slot === 'piala' && note.startsWith('pecah_')) {
            const pecahNums = note
              .replace('pecah_', '')
              .split('_')
              .map(Number)
              .filter((x) => Number.isInteger(x))
            pecahHits = pecahNums.filter((n) => currentPicks.includes(n)).length
          }
          const grossReturn = wonNumber
            ? liveBet.betPerNumber * payoutGross
            : wonPiala
              ? liveBet.betPerNumber * 12 + pecahHits * liveBet.betPerNumber * payoutGross
              : 0
          const delta = grossReturn - totalCost
          setLiveBet((prev) => ({
            ...prev,
            wins: prev.wins + (delta > 0 ? 1 : 0),
            losses: prev.losses + (delta <= 0 ? 1 : 0),
            net: prev.net + delta,
          }))
        }
        const label = slot === 'piala' ? (note ? `Piala (${note.replace('pecah_', '').replace(/_/g, ', ')})` : 'Piala') : `Angka ${slot}`
        if (wonPiala) {
          toast.success(`KENA PIALA! Spin #${data.room.spins.length}: ${label}`)
        } else if (wonNumber) {
          toast.success(`KENA Top-5! Spin #${data.room.spins.length}: ${label}`)
        } else {
          toast(`Spin #${data.room.spins.length}: ${label}`)
        }
      } catch (err) {
        toast.danger(err instanceof Error ? err.message : 'Gagal menyimpan spin.')
      } finally {
        setBusy(false)
      }
    },
    [activeRoom, analysis, busy, liveBet.enabled, liveBet.coverPiala, liveBet.betPerNumber, payoutGross, replaceRoomInState],
  )

  const handleUndoSpin = useCallback(async () => {
    if (!activeRoom || activeRoom.spins.length === 0 || busy) return
    setBusy(true)
    try {
      const res = await fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/spins`, {
        method: 'DELETE',
      })
      const data = (await res.json()) as {
        room?: RoomData
        removed?: { spin: number; slot: SlotValue }
        error?: string
      }
      if (!res.ok || !data.room) throw new Error(data.error ?? 'Gagal membatalkan spin.')
      replaceRoomInState(data.room)
      toast(`Spin #${data.removed?.spin ?? ''} (${data.removed?.slot ?? ''}) dibatalkan`)
    } catch (err) {
      toast.danger(err instanceof Error ? err.message : 'Gagal undo spin.')
    } finally {
      setBusy(false)
    }
  }, [activeRoom, busy, replaceRoomInState])

  const handleCreateRoom = useCallback(async (name: string, seed: string) => {
    const res = await fetch('/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, seed }),
    })
    const data = (await res.json()) as { room?: RoomData; rooms?: RoomData[]; error?: string }
    if (!res.ok || !data.room) throw new Error(data.error ?? 'Gagal membuat room.')
    setRooms(data.rooms ?? [])
    setActiveRoomId(data.room.id)
    setActiveView('overview')
    toast.success(`Room "${data.room.label}" dibuat (${data.room.spins.length} spin)`)
  }, [])

  const handleBulkPaste = useCallback(
    async (text: string, replace: boolean) => {
      if (!activeRoom) return
      const res = await fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, replace }),
      })
      const data = (await res.json()) as { room?: RoomData; added?: number; error?: string }
      if (!res.ok || !data.room) throw new Error(data.error ?? 'Gagal menyimpan bulk spin.')
      replaceRoomInState(data.room)
      toast.success(`${data.added ?? 0} spin ditambahkan ke ${activeRoom.file}`)
    },
    [activeRoom, replaceRoomInState],
  )

  const handleResetRoom = useCallback(async () => {
    if (!activeRoom) return
    const res = await fetch(`/api/rooms/${encodeURIComponent(activeRoom.id)}/reset`, {
      method: 'POST',
    })
    const data = (await res.json()) as { room?: RoomData; error?: string }
    if (!res.ok || !data.room) throw new Error(data.error ?? 'Gagal mengosongkan CSV.')
    replaceRoomInState(data.room)
    toast(`Riwayat ${activeRoom.file} dikosongkan`)
  }, [activeRoom, replaceRoomInState])

  const handleRunPermutation = useCallback(() => {
    if (!activeRoom) return
    const key = `${activeRoom.id}:${activeRoom.spins.length}`
    const result = runPermutationAudit(
      activeRoom.spins.map((s) => s.slot),
      15,
      2500,
    )
    setPermCache((prev) => ({ ...prev, [key]: result }))
    toast.success(`Uji permutasi selesai (Lag-1 MI p = ${result.pMi.toFixed(3)})`)
  }, [activeRoom])

  // Keyboard shortcuts on Overview
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName ?? ''
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      if (activeView !== 'overview' || newRoomOpen || bulkOpen || resetOpen || mobileOpen) return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault()
        handleRecordSpin(Number(e.key))
      } else if (e.key === '0') {
        e.preventDefault()
        handleRecordSpin(10)
      } else if (e.key === '-') {
        e.preventDefault()
        handleRecordSpin(11)
      } else if (e.key === '=') {
        e.preventDefault()
        handleRecordSpin(12)
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault()
        handleRecordSpin('piala')
      } else if (e.key === 'Backspace' || e.key === 'z' || e.key === 'Z') {
        e.preventDefault()
        handleUndoSpin()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeView, newRoomOpen, bulkOpen, resetOpen, mobileOpen, handleRecordSpin, handleUndoSpin])

  const permKey = activeRoom ? `${activeRoom.id}:${activeRoom.spins.length}` : ''

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Topbar
        activeView={activeView}
        onSelectView={setActiveView}
        payoutGross={payoutGross}
        onChangePayout={setPayoutGross}
        onOpenMobileMenu={() => setMobileOpen(true)}
      />

      {/* Exact Lua Aegis (dashboard)/layout.tsx shell */}
      <div className="max-w-6xl mx-auto px-4 pt-20 pb-16 flex gap-7 items-start">
        <Sidebar
          rooms={rooms}
          activeRoom={activeRoom}
          activeView={activeView}
          onSelectView={setActiveView}
          onSelectRoom={(id) => {
            setActiveRoomId(id)
            if (activeView === 'aggregate') setActiveView('overview')
          }}
          onOpenNewRoom={() => setNewRoomOpen(true)}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />

        <main className="flex-1 min-w-0">
          {loading ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Skeleton className="h-6 w-44 rounded-lg" />
                <Skeleton className="h-8 w-36 rounded-full" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <Card key={i}>
                    <Card.Content className="space-y-2.5 p-3">
                      <Skeleton className="h-3.5 w-24 rounded" />
                      <Skeleton className="h-8 w-16 rounded-md" />
                      <Skeleton className="h-5 w-full rounded" />
                    </Card.Content>
                  </Card>
                ))}
              </div>
              <Card>
                <Card.Content className="p-4">
                  <Skeleton className="h-[240px] w-full rounded-xl" />
                </Card.Content>
              </Card>
            </div>
          ) : error ? (
            <Card>
              <Card.Content className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                <DangerCircle size={28} color="currentColor" className="text-danger" />
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">Gagal memuat data room</p>
                  <p className="text-xs text-foreground/50">{error}</p>
                </div>
                <Button size="sm" variant="secondary" onPress={() => loadRooms(true)}>
                  <Restart size={14} color="currentColor" weight="Bold" />
                  <span>Coba Lagi</span>
                </Button>
              </Card.Content>
            </Card>
          ) : rooms.length === 0 || !activeRoom || !analysis ? (
            <Card>
              <Card.Content className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <p className="text-sm font-medium text-foreground">Belum ada CSV room di folder Bubble</p>
                <p className="text-xs text-foreground/50 max-w-sm">
                  Buat room pertama untuk mulai mencatat spin dan melihat grafik distribusi 13 slot secara langsung.
                </p>
                <Button size="sm" variant="primary" onPress={() => setNewRoomOpen(true)}>
                  <AddCircle size={15} color="currentColor" weight="Bold" />
                  <span>Buat Room Pertama</span>
                </Button>
              </Card.Content>
            </Card>
          ) : activeView === 'aggregate' ? (
            <AggregateView
              rooms={rooms}
              payoutGross={payoutGross}
              onJumpRoom={(id) => {
                setActiveRoomId(id)
                setActiveView('overview')
              }}
              onOpenNewRoom={() => setNewRoomOpen(true)}
            />
          ) : activeView === 'audit' ? (
            <AuditView
              room={activeRoom}
              analysis={analysis}
              payoutGross={payoutGross}
              permResult={permCache[permKey] ?? null}
              onRunPermutation={handleRunPermutation}
            />
          ) : activeView === 'history' ? (
            <HistoryView
              room={activeRoom}
              analysis={analysis}
              payoutGross={payoutGross}
              onOpenBulk={() => setBulkOpen(true)}
              onOpenReset={() => setResetOpen(true)}
            />
          ) : (
            <BubbleOverview
              room={activeRoom}
              analysis={analysis}
              payoutGross={payoutGross}
              busy={busy}
              liveBet={liveBet}
              onUpdateLiveBet={(patch) => setLiveBet((prev) => ({ ...prev, ...patch }))}
              onResetLiveBet={() => setLiveBet((prev) => ({ ...prev, wins: 0, losses: 0, net: 0 }))}
              onRecordSpin={handleRecordSpin}
              onQuickBulk={(text) => handleBulkPaste(text, false)}
              onUndoSpin={handleUndoSpin}
              onOpenBulk={() => setBulkOpen(true)}
              onOpenNewRoom={() => setNewRoomOpen(true)}
            />
          )}
        </main>
      </div>

      <NewRoomModal
        isOpen={newRoomOpen}
        onClose={() => setNewRoomOpen(false)}
        onSubmit={handleCreateRoom}
      />
      <BulkPasteModal
        isOpen={bulkOpen}
        room={activeRoom}
        onClose={() => setBulkOpen(false)}
        onSubmit={handleBulkPaste}
      />
      <ResetRoomModal
        isOpen={resetOpen}
        room={activeRoom}
        onClose={() => setResetOpen(false)}
        onConfirm={handleResetRoom}
      />
    </div>
  )
}
