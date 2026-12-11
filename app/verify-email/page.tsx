'use client'

import React, { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'

function VerifyEmailContent() {
  const token = useSearchParams().get('token') || ''
  const [status, setStatus] = useState<'verifying' | 'done' | 'error'>(token ? 'verifying' : 'error')
  const [message, setMessage] = useState(
    token ? 'Verifying your email address…' : 'This verification link is missing or invalid.'
  )

  useEffect(() => {
    if (!token) return
    let cancelled = false
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return
        if (data.ok) {
          setStatus('done')
          setMessage(data.message || 'Your email address has been verified.')
        } else {
          setStatus('error')
          setMessage(data.error || 'This verification link is invalid or has expired.')
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error')
          setMessage('Network error. Please try again.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#FAF8F5', padding: 20 }}>
      <div style={{ background: '#fff', maxWidth: 440, width: '100%', padding: 28, borderRadius: 16, border: '1px solid rgba(0,0,0,0.08)' }}>
        <h1 style={{ fontSize: 22, margin: '0 0 10px', color: '#163B30' }}>Email Verification</h1>
        <p role={status === 'error' ? 'alert' : 'status'} style={{ margin: '0 0 18px', color: status === 'error' ? '#b3261e' : '#2D3748', lineHeight: 1.5 }}>
          {message}
        </p>
        {status === 'done' && (
          <Link href="/dashboard" style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 10, background: '#163B30', color: '#fff', textDecoration: 'none' }}>
            Continue to Dashboard
          </Link>
        )}
        {status === 'error' && (
          <Link href="/login" style={{ display: 'inline-block', padding: '10px 18px', borderRadius: 10, background: '#8C2D19', color: '#fff', textDecoration: 'none' }}>
            Go to Sign In
          </Link>
        )}
      </div>
    </main>
  )
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailContent />
    </Suspense>
  )
}
