'use client'

import { Analytics } from '@vercel/analytics/next'
import { usePathname } from 'next/navigation'

/**
 * Prevents third-party analytics from receiving secret `/share/[token]` URLs.
 */
export function AnalyticsGate() {
  const pathname = usePathname()
  if (pathname?.startsWith('/share')) return null
  return <Analytics />
}
