'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ToastProvider } from '@heroui/react'

export type ThemePref = 'dark' | 'light'

interface ThemeContextValue {
  theme: ThemePref
  setTheme: (next: ThemePref) => void
  toggleTheme: () => void
}

const ThemeCtx = createContext<ThemeContextValue>({
  theme: 'dark',
  setTheme: () => {},
  toggleTheme: () => {},
})

function applyTheme(next: ThemePref) {
  if (typeof document === 'undefined') return
  const el = document.documentElement
  el.classList.remove('light', 'dark')
  el.classList.add(next)
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemePref>('dark')

  useEffect(() => {
    try {
      const saved = localStorage.getItem('bubble_theme')
      const resolved: ThemePref = saved === 'light' ? 'light' : 'dark'
      setThemeState(resolved)
      applyTheme(resolved)
    } catch {
      applyTheme('dark')
    }
  }, [])

  const setTheme = useCallback((next: ThemePref) => {
    setThemeState(next)
    applyTheme(next)
    try {
      localStorage.setItem('bubble_theme', next)
    } catch {}
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark')
  }, [theme, setTheme])

  const value = useMemo(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme])

  return (
    <ThemeCtx.Provider value={value}>
      <ToastProvider className="z-[400]" />
      {children}
    </ThemeCtx.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeCtx)
}
