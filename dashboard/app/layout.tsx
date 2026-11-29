import type { Metadata } from 'next'
import { GeistMono } from 'geist/font/mono'
import { ThemeProvider } from '@/components/layout/theme'
import './globals.css'

const THEME_BOOT_SCRIPT = `!function(){try{var e=document.documentElement,p=localStorage.getItem("bubble_theme"),d="light"!==p;e.classList.remove("light","dark");e.classList.add(d?"dark":"light")}catch(t){}}()`

export const metadata: Metadata = {
  title: 'Bubble Telemetry Dashboard',
  description: 'Dashboard pencatatan spin dan audit statistik probabilitas 13 slot.',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`dark ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
          href="/fonts/SF/web/SF-Pro-Text-Regular.woff2"
        />
        <link
          rel="preload"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
          href="/fonts/SF/web/SF-Pro-Text-Medium.woff2"
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} suppressHydrationWarning />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
