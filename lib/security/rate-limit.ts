import { createHash } from 'node:crypto'
import { connectMongo } from '@/lib/mongodb'
import { MongoRateLimit } from '@/lib/mongodb-models'

/**
 * Distributed MongoDB-backed fixed-window rate limiter for Vercel serverless instances.
 * - Stores only a SHA-256 hash of the rate-limit key (never raw IPs or emails).
 * - Uses atomic MongoDB updates so concurrent requests across instances share one counter.
 * - Production: fails closed (`unavailable: true`) when MongoDB is unreachable or errors;
 *   never silently weakens protection with an instance-local Map.
 * - Development / Test: falls back to an in-memory Map when MongoDB is not configured.
 */
interface Bucket {
  count: number
  resetAt: number
}

const fallbackBuckets = new Map<string, Bucket>()
const MAX_BUCKETS = 50_000

export interface RateLimitResult {
  allowed: boolean
  retryAfterSeconds: number
  unavailable?: boolean
}

function hashKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

function memoryRateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now()
  if (fallbackBuckets.size > MAX_BUCKETS) {
    for (const [k, b] of fallbackBuckets) if (b.resetAt <= now) fallbackBuckets.delete(k)
    if (fallbackBuckets.size > MAX_BUCKETS) fallbackBuckets.clear()
  }
  const bucket = fallbackBuckets.get(key)
  if (!bucket || bucket.resetAt <= now) {
    fallbackBuckets.set(key, { count: 1, resetAt: now + windowMs })
    return { allowed: true, retryAfterSeconds: 0 }
  }
  bucket.count += 1
  if (bucket.count > limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) }
  }
  return { allowed: true, retryAfterSeconds: 0 }
}

function unavailableResult(): RateLimitResult {
  return { allowed: false, retryAfterSeconds: 60, unavailable: true }
}

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const isProd = process.env.NODE_ENV === 'production'
  const conn = await connectMongo()
  if (!conn) {
    return isProd ? unavailableResult() : memoryRateLimit(key, limit, windowMs)
  }

  const now = Date.now()
  const nowDate = new Date(now)
  const nextReset = new Date(now + windowMs)
  const keyHash = hashKey(key)

  try {
    // Reset expired window atomically (only matches if resetAt <= nowDate).
    await MongoRateLimit.updateOne(
      { keyHash, resetAt: { $lte: nowDate } },
      { $set: { count: 0, resetAt: nextReset } }
    )

    let doc: any
    try {
      doc = await MongoRateLimit.findOneAndUpdate(
        { keyHash },
        {
          $inc: { count: 1 },
          $setOnInsert: { resetAt: nextReset },
        },
        { upsert: true, returnDocument: 'after' }
      ).lean()
    } catch (err: any) {
      // Handle concurrent first-insert race (E11000 duplicate key)
      if (err?.code === 11000) {
        doc = await MongoRateLimit.findOneAndUpdate(
          { keyHash },
          { $inc: { count: 1 } },
          { returnDocument: 'after' }
        ).lean()
      } else {
        throw err
      }
    }

    const count = Number(doc?.count ?? 1)
    const resetAtMs = doc?.resetAt ? new Date(doc.resetAt).getTime() : now + windowMs
    if (count > limit) {
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((resetAtMs - now) / 1000)),
      }
    }
    return { allowed: true, retryAfterSeconds: 0 }
  } catch (err) {
    const name = err instanceof Error ? err.name : 'Error'
    console.error(`[rate-limit] MongoDB error: ${name}`)
    return isProd ? unavailableResult() : memoryRateLimit(key, limit, windowMs)
  }
}

export function resetRateLimits() {
  fallbackBuckets.clear()
}
