'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import Link from 'next/link'
import { Clock, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react'

interface SharedProfile {
  id: string
  name: string
  gender?: string
  age: number
  height: string
  maritalStatus: string
  motherTongue: string
  languages: string[]
  education: string
  degree?: string
  profession: string
  sector?: string
  city: string
  nativeDistrict: string
  country: string
  introduction: string
  verified: boolean
  verificationLabel: string
  initials: string
  family: {
    familyType?: string
    familyValues?: string
    familyLocation?: string
    familySummary?: string
    familyCustoms?: string
  } | null
  cultural: {
    community?: string
    maithiliFluency?: string
    ancestralRegion?: string
    culturalInterests?: string[]
    gotra?: string
    mool?: string
  } | null
}

export default function SharedProfilePage() {
  const params = useParams<{ token: string }>()
  const token = params?.token || ''
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<SharedProfile | null>(null)
  const [expiresAt, setExpiresAt] = useState<string>('')
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!token) {
      setError(true)
      setLoading(false)
      return
    }
    let cancelled = false
    fetch(`/api/share/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled) return
        if (data?.ok && data.profile) {
          setProfile(data.profile)
          setExpiresAt(data.expiresAt)
        } else {
          setError(true)
        }
      })
      .catch(() => {
        if (!cancelled) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  if (loading) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#FAF8F5', padding: 24 }}>
        <p style={{ color: '#163B30', fontSize: 15 }}>Loading shared profile…</p>
      </main>
    )
  }

  if (error || !profile) {
    return (
      <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#FAF8F5', padding: 24 }}>
        <div style={{ maxWidth: 460, width: '100%', background: '#fff', borderRadius: 16, padding: 32, border: '1px solid #E8E1D5', textAlign: 'center' }}>
          <LockKeyhole size={28} color="#8C2D19" style={{ margin: '0 auto 12px' }} />
          <h1 style={{ fontSize: 22, color: '#163B30', margin: '0 0 10px' }}>Shared Link Unavailable</h1>
          <p style={{ fontSize: 14, color: '#4A5568', lineHeight: 1.6, margin: '0 0 20px' }}>
            This private family share link is invalid, has expired, or has been revoked by the member.
          </p>
          <Link href="/" style={{ display: 'inline-block', padding: '10px 20px', borderRadius: 10, background: '#163B30', color: '#fff', textDecoration: 'none', fontSize: 14 }}>
            Visit Mithila Milan
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main style={{ minHeight: '100vh', background: '#FAF8F5', padding: '32px 16px' }}>
      <div style={{ maxWidth: 680, margin: '0 auto', background: '#fff', borderRadius: 18, overflow: 'hidden', border: '1px solid #E8E1D5' }}>
        <header style={{ background: '#163B30', color: '#FAF8F5', padding: '22px 28px', borderBottom: '3px solid #C9A227', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, fontFamily: 'Georgia, serif' }}>Mithila Milan</div>
            <div style={{ fontSize: 12, color: '#D8C9A3' }}>Private Family-Shared Biodata Summary</div>
          </div>
          {expiresAt && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, background: 'rgba(255,255,255,0.12)', padding: '6px 12px', borderRadius: 999 }}>
              <Clock size={14} /> Expires {new Date(expiresAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
            </div>
          )}
        </header>

        <div style={{ padding: 28 }}>
          {/* Photo-free neutral placeholder avatar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 22, flexWrap: 'wrap' }}>
            <div
              aria-label="Placeholder avatar"
              style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #1B4D3E 0%, #0B241D 100%)',
                color: '#FAF8F5',
                display: 'grid',
                placeItems: 'center',
                fontSize: 22,
                fontWeight: 700,
                border: '2px solid #C9A227',
              }}
            >
              {profile.initials || <UserRound size={26} />}
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: 24, color: '#163B30', fontFamily: 'Georgia, serif' }}>{profile.name}</h1>
              <p style={{ margin: '4px 0 0', fontSize: 14, color: '#4A5568' }}>
                {profile.age} yrs &middot; {profile.height} &middot; {profile.maritalStatus} &middot; {profile.id}
              </p>
              {profile.verified && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6, fontSize: 12, color: '#163B30', fontWeight: 600 }}>
                  <ShieldCheck size={14} /> {profile.verificationLabel}
                </span>
              )}
            </div>
          </div>

          <div style={{ padding: 12, borderRadius: 10, background: '#F5F0E6', fontSize: 12, color: '#4A5568', marginBottom: 22, lineHeight: 1.5 }}>
            <strong>Privacy Notice:</strong> Photographs, phone numbers, email addresses, and exact home addresses are excluded from shared links. Please respect the member&apos;s privacy and do not screenshot or forward this page.
          </div>

          <section style={{ marginBottom: 22 }}>
            <h2 style={{ fontSize: 15, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#8C2D19', margin: '0 0 10px' }}>Overview</h2>
            <p style={{ margin: '0 0 14px', fontSize: 15, lineHeight: 1.6, color: '#2D3748' }}>{profile.introduction}</p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 14 }}>
              <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Current City</strong>{profile.city}, {profile.country}</div>
              <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Native District</strong>{profile.nativeDistrict}</div>
              <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Education</strong>{profile.degree || profile.education}</div>
              <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Profession</strong>{profile.profession} ({profile.sector})</div>
              <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Mother Tongue</strong>{profile.motherTongue}</div>
            </div>
          </section>

          {profile.family && (
            <section style={{ marginBottom: 22, paddingTop: 18, borderTop: '1px solid #EDE7DC' }}>
              <h2 style={{ fontSize: 15, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#8C2D19', margin: '0 0 10px' }}>Family Context</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 14 }}>
                {profile.family.familyType && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Family Type</strong>{profile.family.familyType}</div>}
                {profile.family.familyLocation && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Family Location</strong>{profile.family.familyLocation}</div>}
                {profile.family.familyValues && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Family Values</strong>{profile.family.familyValues}</div>}
              </div>
              {profile.family.familySummary && <p style={{ margin: '12px 0 0', fontSize: 14, color: '#2D3748', lineHeight: 1.6 }}>{profile.family.familySummary}</p>}
              {profile.family.familyCustoms && <p style={{ margin: '8px 0 0', fontSize: 14, color: '#2D3748', lineHeight: 1.6 }}><strong>Traditions:</strong> {profile.family.familyCustoms}</p>}
            </section>
          )}

          {profile.cultural && (
            <section style={{ paddingTop: 18, borderTop: '1px solid #EDE7DC' }}>
              <h2 style={{ fontSize: 15, textTransform: 'uppercase', letterSpacing: '0.06em', color: '#8C2D19', margin: '0 0 10px' }}>Cultural Roots</h2>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, fontSize: 14 }}>
                {profile.cultural.community && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Community</strong>{profile.cultural.community}</div>}
                {profile.cultural.maithiliFluency && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Maithili Fluency</strong>{profile.cultural.maithiliFluency}</div>}
                {profile.cultural.ancestralRegion && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Ancestral Region</strong>{profile.cultural.ancestralRegion}</div>}
                {profile.cultural.gotra && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Gotra</strong>{profile.cultural.gotra}</div>}
                {profile.cultural.mool && <div><strong style={{ color: '#5A6572', display: 'block', fontSize: 12 }}>Mool</strong>{profile.cultural.mool}</div>}
              </div>
              {profile.cultural.culturalInterests && profile.cultural.culturalInterests.length > 0 && (
                <p style={{ margin: '10px 0 0', fontSize: 14, color: '#2D3748' }}>
                  <strong>Cultural Interests:</strong> {profile.cultural.culturalInterests.join(', ')}
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
