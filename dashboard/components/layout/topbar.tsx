'use client'

import { Button, Tabs } from '@heroui/react'
import { HamburgerMenu, Moon, Sun } from '@solar-icons/react'
import { useTheme } from '@/components/layout/theme'
import { cn } from '@/lib/utils'

export type DashboardViewId = 'overview' | 'audit' | 'history' | 'aggregate'

export const TOPBAR_VIEWS: { id: DashboardViewId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'audit', label: 'Audit & Ablasi' },
  { id: 'history', label: 'Riwayat & CSV' },
  { id: 'aggregate', label: 'Semua Room' },
]

export function BubbleMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <g transform="rotate(-26 50 50)">
        <path
          d="M27.4 13.8H71.8C78.4 13.8 83.8 19.2 83.8 25.8V33.2H15.4V25.8C15.4 19.2 20.8 13.8 27.4 13.8Z"
          fill="currentColor"
        />
        <rect x="2.9" y="39.2" width="49.3" height="19.4" rx="4.5" fill="currentColor" />
        <path
          d="M16 66.2H84.6V73.6C84.6 80.2 79.2 85.6 72.6 85.6H28C21.4 85.6 16 80.2 16 73.6V66.2Z"
          fill="currentColor"
        />
      </g>
    </svg>
  )
}

interface TopbarProps {
  activeView: DashboardViewId
  onSelectView: (view: DashboardViewId) => void
  payoutGross: number
  onChangePayout: (payout: number) => void
  onOpenMobileMenu: () => void
}

export function Topbar({
  activeView,
  onSelectView,
  payoutGross,
  onChangePayout,
  onOpenMobileMenu,
}: TopbarProps) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <header className="fixed top-0 left-0 right-0 z-50 py-4">
      <div className="max-w-6xl mx-auto px-4">
        <nav
          aria-label="Navigasi utama"
          className="relative flex items-center h-12 px-3 rounded-full border border-foreground/[0.09] bg-surface/70 backdrop-blur-xl backdrop-saturate-150 shadow-[var(--topbar-shadow)]"
        >
          <Button
            isIconOnly
            aria-label="Buka menu navigasi"
            variant="ghost"
            size="sm"
            className="sm:hidden mr-1"
            onPress={onOpenMobileMenu}
          >
            <HamburgerMenu size={16} color="currentColor" />
          </Button>

          <button
            type="button"
            onClick={() => onSelectView('overview')}
            className="flex items-center gap-2.5 pl-1 shrink-0 cursor-pointer"
          >
            <BubbleMark className="w-4 h-4 text-foreground" />
            <span
              className="text-sm text-foreground/85"
              style={{ letterSpacing: '-0.1px', fontWeight: 600 }}
            >
              Bubble Telemetry
            </span>
          </button>

          <div className="mx-3.5 w-px h-4 hidden sm:block bg-foreground/[0.15] shrink-0" />

          <div className="hidden sm:flex items-center gap-0.5">
            {TOPBAR_VIEWS.map((link) => {
              const active = activeView === link.id
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onSelectView(link.id)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all duration-150 cursor-pointer',
                    active
                      ? 'text-foreground/90 bg-foreground/[0.1]'
                      : 'text-foreground/45 hover:text-foreground/75 hover:bg-foreground/[0.05]',
                  )}
                >
                  {link.label}
                </button>
              )
            })}
          </div>

          <div className="ml-auto flex items-center gap-2 shrink-0">
            <Tabs
              selectedKey={String(payoutGross)}
              onSelectionChange={(k) => onChangePayout(Number(k))}
            >
              <Tabs.ListContainer>
                <Tabs.List
                  aria-label="Payout 1 angka"
                  className="w-fit *:h-6 *:w-fit *:px-2.5 *:text-xs *:font-normal *:data-[selected=true]:text-accent-foreground"
                >
                  <Tabs.Tab id="12">
                    12x
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="11.5">
                    11.5x
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                  <Tabs.Tab id="11">
                    11x
                    <Tabs.Indicator className="bg-accent" />
                  </Tabs.Tab>
                </Tabs.List>
              </Tabs.ListContainer>
            </Tabs>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'}
              title={isDark ? 'Tema Terang' : 'Tema Gelap'}
              className="w-8 h-8 rounded-full inline-flex items-center justify-center text-foreground/70 hover:text-foreground hover:bg-foreground/[0.08] transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun size={16} color="currentColor" weight="Bold" />
              ) : (
                <Moon size={16} color="currentColor" weight="Bold" />
              )}
            </button>
          </div>
        </nav>
      </div>
    </header>
  )
}
