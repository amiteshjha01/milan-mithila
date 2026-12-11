'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Check, Copy, Eye, Link2, LockKeyhole, Share2, Trash2 } from 'lucide-react'
import { useAuth } from '@/lib/auth-context'

interface ShareLinkItem {
  id: string
  label: string
  scope: 'CARD_ONLY' | 'WITH_FAMILY' | 'WITH_CULTURAL'
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED'
  expiresAt: string
  viewCount: number
  createdAt: string
}

const SCOPE_LABELS: Record<ShareLinkItem['scope'], string> = {
  CARD_ONLY: 'Basic profile card only',
  WITH_FAMILY: 'Basic card + family summary',
  WITH_CULTURAL: 'Basic card + family & cultural roots',
}

export function ShareLinksPanel() {
  const { user } = useAuth()
  const [links, setLinks] = useState<ShareLinkItem[]>([])
  const [loading, setLoading] = useState(false)
  const [creating, setCreating] = useState(false)
  const [label, setLabel] = useState('')
  const [scope, setScope] = useState<ShareLinkItem['scope']>('CARD_ONLY')
  const [expiryHours, setExpiryHours] = useState<24 | 72 | 168>(72)
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const loadLinks = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      const res = await fetch('/api/share-links', { cache: 'no-store' })
      if (res.ok) {
        const data = await res.json()
        if (data.ok) setLinks(data.links || [])
      }
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadLinks()
  }, [loadLinks])

  const handleCreate = async () => {
    setCreating(true)
    setError('')
    setGeneratedUrl(null)
    try {
      const res = await fetch('/api/share-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: label.trim() || undefined,
          scope,
          expiryHours,
        }),
      })
      const data = await res.json()
      if (data.ok && data.shareUrl) {
        setGeneratedUrl(data.shareUrl)
        setLabel('')
        await loadLinks()
      } else {
        setError(data.error || 'Could not create share link.')
      }
    } catch {
      setError('Network error while creating share link.')
    } finally {
      setCreating(false)
    }
  }

  const handleRevoke = async (shareId: string) => {
    try {
      const res = await fetch(`/api/share-links/${shareId}`, { method: 'DELETE' })
      if (res.ok) {
        await loadLinks()
      }
    } catch {
      // ignore
    }
  }

  const copyUrl = async () => {
    if (!generatedUrl) return
    try {
      await navigator.clipboard.writeText(generatedUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      // ignore
    }
  }

  if (!user) {
    return (
      <section style={{ marginTop: 24, padding: 20, borderRadius: 14, border: '1px solid #E8E1D5', background: '#FAF8F5' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#163B30', fontWeight: 700, fontSize: 15 }}>
          <LockKeyhole size={16} /> Private Family Share Links
        </div>
        <p style={{ margin: '8px 0 12px', fontSize: 13, color: '#4A5568' }}>
          Sign in to generate expiring, revocable links for elders and family members.
        </p>
        <Link href="/login" style={{ fontSize: 13, fontWeight: 600, color: '#8C2D19', textDecoration: 'underline' }}>
          Sign in to share privately
        </Link>
      </section>
    )
  }

  const whatsappUrl = generatedUrl
    ? `https://wa.me/?text=${encodeURIComponent(`Namaskar, sharing my Mithila Milan profile summary for family review (expires automatically): ${generatedUrl}`)}`
    : ''

  return (
    <section
      className="no-print"
      style={{
        marginTop: 24,
        padding: 22,
        borderRadius: 14,
        border: '1px solid #E8E1D5',
        background: '#FFFFFF',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#163B30', fontWeight: 700, fontSize: 16 }}>
        <Link2 size={18} color="#8C2D19" /> Consent-Gated Biodata &amp; Elder Share Links
      </div>
      <p style={{ margin: '6px 0 16px', fontSize: 13, color: '#4A5568', lineHeight: 1.5 }}>
        Generate a temporary, revocable link for elders to view your profile summary without creating an account.
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
        <label style={{ fontSize: 13, display: 'grid', gap: 4 }}>
          <span style={{ fontWeight: 600, color: '#163B30' }}>What to share</span>
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as ShareLinkItem['scope'])}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #CBD5E0', fontSize: 13 }}
          >
            <option value="CARD_ONLY">Basic profile card only</option>
            <option value="WITH_FAMILY">Include family summary (if public to members)</option>
            <option value="WITH_CULTURAL">Include family &amp; cultural roots (if public to members)</option>
          </select>
        </label>

        <label style={{ fontSize: 13, display: 'grid', gap: 4 }}>
          <span style={{ fontWeight: 600, color: '#163B30' }}>Link expiry</span>
          <select
            value={expiryHours}
            onChange={(e) => setExpiryHours(Number(e.target.value) as 24 | 72 | 168)}
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #CBD5E0', fontSize: 13 }}
          >
            <option value={24}>24 hours</option>
            <option value={72}>72 hours (Recommended)</option>
            <option value={168}>7 days</option>
          </select>
        </label>

        <label style={{ fontSize: 13, display: 'grid', gap: 4 }}>
          <span style={{ fontWeight: 600, color: '#163B30' }}>Private note (only visible to you)</span>
          <input
            type="text"
            maxLength={80}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Mama ji - Darbhanga"
            style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #CBD5E0', fontSize: 13 }}
          />
        </label>
      </div>

      {/* Exact Pre-Share Preview */}
      <div style={{ padding: 12, borderRadius: 10, background: '#FAF8F5', border: '1px dashed #D6CBB8', marginBottom: 14, fontSize: 12, color: '#2D3748', lineHeight: 1.6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#163B30', marginBottom: 4 }}>
          <Eye size={14} /> Preview of what recipients will see
        </div>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li><strong>Included:</strong> First name/display name, age, height, city, native district, education, profession, and introduction.</li>
          {scope !== 'CARD_ONLY' && <li><strong>Conditional:</strong> Family {scope === 'WITH_CULTURAL' ? 'and cultural ' : ''}details (only if your Settings allow member visibility).</li>}
          <li><strong>Always Excluded:</strong> Photographs (neutral placeholder only), phone number, email address, exact home address, employer, and your private note.</li>
        </ul>
      </div>

      {error && <p role="alert" style={{ color: '#b3261e', fontSize: 13, margin: '0 0 10px' }}>{error}</p>}

      <button
        type="button"
        disabled={creating}
        onClick={handleCreate}
        style={{
          padding: '10px 18px',
          borderRadius: 10,
          border: 0,
          background: '#8C2D19',
          color: '#fff',
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Share2 size={14} /> {creating ? 'Generating…' : 'Generate Private Share Link'}
      </button>

      {generatedUrl && (
        <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: '#F0FDF4', border: '1px solid #BBF7D0' }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#166534', marginBottom: 6 }}>
            Link created (shown once — copy or share now):
          </div>
          <div style={{ fontSize: 12, wordBreak: 'break-all', color: '#1F2937', marginBottom: 10 }}>{generatedUrl}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={copyUrl}
              style={{ padding: '7px 12px', borderRadius: 8, border: '1px solid #166534', background: '#fff', color: '#166534', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? 'Copied' : 'Copy link'}
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{ padding: '7px 12px', borderRadius: 8, background: '#163B30', color: '#fff', fontSize: 12, fontWeight: 600, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              Share via WhatsApp
            </a>
          </div>
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#163B30', marginBottom: 8 }}>
          Your share links {loading ? '(loading…)' : `(${links.length})`}
        </div>
        {links.length === 0 ? (
          <p style={{ fontSize: 12, color: '#64748B', margin: 0 }}>No share links created yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {links.map((item) => (
              <div
                key={item.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #E2E8F0',
                  fontSize: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong style={{ color: '#163B30' }}>{item.label || SCOPE_LABELS[item.scope]}</strong>
                  <div style={{ color: '#64748B', marginTop: 2 }}>
                    {SCOPE_LABELS[item.scope]} &middot; Status: <strong>{item.status}</strong> &middot; Views: {item.viewCount} &middot; Expires {new Date(item.expiresAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
                {item.status === 'ACTIVE' && (
                  <button
                    type="button"
                    onClick={() => handleRevoke(item.id)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 6,
                      border: '1px solid #FCA5A5',
                      background: '#FEF2F2',
                      color: '#991B1B',
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Trash2 size={12} /> Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
