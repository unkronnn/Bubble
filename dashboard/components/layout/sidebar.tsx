'use client'

import { Button, Chip, Drawer } from '@heroui/react'
import {
  AddCircle,
  FolderWithFiles,
  History,
  Layers,
  ShieldCheck,
  Widget,
} from '@solar-icons/react'
import { CursorGlowLayers, on_glow_move } from '@/components/layout/cursor_glow'
import type { DashboardViewId } from '@/components/layout/topbar'
import type { RoomData } from '@/lib/stats'
import { cn } from '@/lib/utils'

function SubItemConnector({ className }: { className?: string }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M3 2v5.5a2 2 0 0 0 2 2h6.5" />
      <path d="m9 7 3 2.5-3 2.5" />
    </svg>
  )
}

interface SidebarProps {
  rooms: RoomData[]
  activeRoom: RoomData | null
  activeView: DashboardViewId
  onSelectView: (view: DashboardViewId) => void
  onSelectRoom: (roomId: string) => void
  onOpenNewRoom: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

const NAV_ITEMS: {
  id: DashboardViewId
  label: string
  sectionTitle?: string
  icon: () => React.ReactNode
}[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: () => <Widget size={16} color="currentColor" weight="Bold" />,
  },
  {
    id: 'audit',
    label: 'Audit & Ablasi',
    icon: () => <ShieldCheck size={16} color="currentColor" weight="Bold" />,
  },
  {
    id: 'history',
    label: 'Riwayat & CSV',
    icon: () => <History size={16} color="currentColor" weight="Bold" />,
  },
  {
    id: 'aggregate',
    label: 'Semua Room',
    sectionTitle: 'Workspace',
    icon: () => <Layers size={16} color="currentColor" weight="Bold" />,
  },
]

function SidebarContent({
  rooms,
  activeRoom,
  activeView,
  onSelectView,
  onSelectRoom,
  onOpenNewRoom,
  onAfterAction,
}: Omit<SidebarProps, 'mobileOpen' | 'onCloseMobile'> & { onAfterAction?: () => void }) {
  const initials = activeRoom
    ? activeRoom.label.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'BL'
    : 'BL'
  const totalAll = rooms.reduce((s, r) => s + r.spins.length, 0)

  return (
    <div className="flex flex-col gap-0.5">
      {/* Lua Aegis ProfileHero exact anatomy */}
      <div className="flex items-center gap-4 pb-5 mb-1">
        <div className="relative w-16 h-16 shrink-0 rounded-2xl">
          <div
            aria-hidden="true"
            className="absolute inset-0 w-full h-full rounded-2xl bg-gradient-to-br from-blue-500/70 to-cyan-500/50 scale-125 opacity-35 blur-[10px]"
          />
          <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-foreground/[0.06] border border-foreground/[0.08] flex items-center justify-center">
            <span className="text-xl font-semibold text-foreground/85 tracking-tight">
              {initials}
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className="text-[18px] font-medium text-foreground/90 truncate leading-tight"
            style={{ letterSpacing: '-0.25px' }}
          >
            {activeRoom ? activeRoom.label : 'Bubble Lab'}
          </p>
          <div className="flex items-center gap-2 mt-1.5">
            <Chip variant="soft" size="sm" className="shrink-0 tabular-nums">
              {activeRoom ? `${activeRoom.spins.length} spin` : '0 spin'}
            </Chip>
          </div>
        </div>
      </div>

      {/* Primary nav rows with Lua Aegis CursorGlowLayers + green active dot */}
      {NAV_ITEMS.map((item, idx) => {
        const active = activeView === item.id
        return (
          <div key={item.id}>
            {item.sectionTitle && (
              <div className={cn('px-3 pb-1', idx > 0 ? 'pt-5' : 'pt-0')}>
                <span className="text-[12px] font-medium text-foreground/40 tracking-wide">
                  {item.sectionTitle}
                </span>
              </div>
            )}
            <div onMouseMove={on_glow_move} className="group relative block rounded-3xl">
              <Button
                variant={active ? 'secondary' : 'ghost'}
                size="sm"
                onPress={() => {
                  onSelectView(item.id)
                  onAfterAction?.()
                }}
                className={cn(
                  'w-full justify-start font-normal transition-colors duration-200',
                  active ? 'text-foreground' : 'text-foreground/50',
                )}
              >
                {item.icon()}
                <span>{item.label}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'ml-auto w-1.5 h-1.5 rounded-full bg-success shrink-0 transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    active ? 'scale-100 opacity-100' : 'scale-50 opacity-0',
                  )}
                />
              </Button>
              <CursorGlowLayers radius="rounded-3xl" />
            </div>
          </div>
        )
      })}

      {/* Parented Rooms section with Lua Aegis SubItemConnector (└→) */}
      <div className="px-3 pb-1 pt-5 flex items-center justify-between">
        <span className="text-[12px] font-medium text-foreground/40 tracking-wide">
          Rooms ({totalAll})
        </span>
      </div>

      <div onMouseMove={on_glow_move} className="group relative block rounded-3xl">
        <Button
          variant="ghost"
          size="sm"
          onPress={() => {
            onOpenNewRoom()
            onAfterAction?.()
          }}
          className="w-full justify-start font-normal text-foreground/65 hover:text-foreground transition-colors duration-200"
        >
          <FolderWithFiles size={16} color="currentColor" weight="Bold" />
          <span>Data CSV</span>
          <AddCircle size={15} color="currentColor" className="ml-auto text-accent" />
        </Button>
        <CursorGlowLayers radius="rounded-3xl" />
      </div>

      <div className="mt-0.5 space-y-px">
        {rooms.map((room) => {
          const isCurrent = activeRoom?.id === room.id
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                onSelectRoom(room.id)
                onAfterAction?.()
              }}
              className={cn(
                'sidebar-sub-row w-full flex items-center gap-2 pl-5 pr-3 py-1.5 rounded-lg text-[12.5px] font-normal transition-colors cursor-pointer text-left',
                isCurrent
                  ? 'text-foreground/90 bg-foreground/[0.04]'
                  : 'text-foreground/45 hover:text-foreground/75 hover:bg-foreground/[0.03]',
              )}
            >
              <SubItemConnector className={cn('shrink-0', isCurrent ? 'opacity-85' : 'opacity-55')} />
              <span className="truncate flex-1">{room.label}</span>
              <span className="text-[11px] tabular-nums text-foreground/35 shrink-0">
                {room.spins.length}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      <aside className="hidden sm:flex flex-col w-52 shrink-0 sticky top-24 gap-0.5">
        <SidebarContent {...props} />
      </aside>

      <Drawer isOpen={props.mobileOpen} onOpenChange={(open) => !open && props.onCloseMobile()}>
        <Drawer.Backdrop>
          <Drawer.Content placement="left" className="max-w-[280px]">
            <Drawer.Dialog>
              <Drawer.CloseTrigger />
              <Drawer.Header>
                <Drawer.Heading>Navigasi</Drawer.Heading>
              </Drawer.Header>
              <Drawer.Body className="pt-2">
                <SidebarContent {...props} onAfterAction={props.onCloseMobile} />
              </Drawer.Body>
            </Drawer.Dialog>
          </Drawer.Content>
        </Drawer.Backdrop>
      </Drawer>
    </>
  )
}
