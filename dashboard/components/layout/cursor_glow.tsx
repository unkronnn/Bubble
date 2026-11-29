'use client'

import type { MouseEvent } from 'react'
import { cn } from '@/lib/utils'

export function on_glow_move(e: MouseEvent<HTMLElement>): void {
  const r = e.currentTarget.getBoundingClientRect()
  e.currentTarget.style.setProperty('--gx', `${e.clientX - r.left}px`)
  e.currentTarget.style.setProperty('--gy', `${e.clientY - r.top}px`)
}

export function CursorGlowLayers({ radius = 'rounded-2xl' }: { radius?: string }) {
  const layer = cn(
    'pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300',
    radius,
  )

  return (
    <>
      <span
        aria-hidden
        className={layer}
        style={{
          padding: '1px',
          background:
            'radial-gradient(140px circle at var(--gx,50%) var(--gy,50%), rgb(var(--glow-rgb, 140 150 255) / 0.55), transparent 65%)',
          WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
          WebkitMaskComposite: 'xor',
          maskComposite: 'exclude',
        }}
      />
      <span
        aria-hidden
        className={layer}
        style={{
          background:
            'radial-gradient(120px circle at var(--gx,50%) var(--gy,50%), rgb(var(--glow-rgb, 140 150 255) / 0.12), transparent 70%)',
        }}
      />
    </>
  )
}
