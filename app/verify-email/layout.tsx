import type { Metadata } from 'next'
import { createNoIndexMetadata } from '@/lib/seo'

export const metadata: Metadata = createNoIndexMetadata(
  'Verify Email',
  'Confirm your email address for Mithila Milan.'
)

export default function VerifyEmailLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children
}
