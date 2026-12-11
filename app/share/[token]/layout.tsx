import type { Metadata } from 'next'
import { NOINDEX_ROBOTS } from '@/lib/seo'

// Intentionally generic: no personal data or OpenGraph profile metadata.
export const metadata: Metadata = {
  title: 'Shared Matrimonial Profile | Mithila Milan',
  description: 'Private family-shared profile summary on Mithila Milan.',
  robots: NOINDEX_ROBOTS,
}

export default function ShareLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
