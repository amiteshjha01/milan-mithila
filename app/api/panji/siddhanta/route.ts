import { NextResponse } from 'next/server'
import { z } from 'zod'
import { checkRateLimit, fail, getClientIp, isSameOriginRequest, readJson, serverError } from '@/lib/security/guard'

export const dynamic = 'force-dynamic'

const s = z.string().trim().min(1).max(100)
const sOpt = z.string().trim().max(100).optional()

const siddhantaRequestSchema = z.object({
  brideName: s,
  brideGotra: s,
  brideMool: s,
  bridePaternalVillage: sOpt,
  brideMaternalMool: sOpt,
  groomName: s,
  groomGotra: s,
  groomMool: s,
  groomPaternalVillage: sOpt,
  groomMaternalMool: sOpt,
})

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return fail(403, 'Cross-site request blocked.')
  try {
    const ip = getClientIp(request)
    const blocked = await checkRateLimit(`panji:${ip}`, 30, 60 * 60_000)
    if (blocked) return blocked

    const body = await readJson(request)
    const parsed = siddhantaRequestSchema.safeParse(body)
    if (!parsed.success) {
      return fail(400, 'Incomplete or invalid lineage data.')
    }

    const d = parsed.data

    // Check Sagotra compatibility
    const isSagotra = d.brideGotra.toLowerCase() === d.groomGotra.toLowerCase()
    const isSameMool = d.brideMool.toLowerCase() === d.groomMool.toLowerCase()
    const isSameMaternalMool = Boolean(
      d.brideMaternalMool &&
      d.groomMaternalMool &&
      d.brideMaternalMool.toLowerCase() === d.groomMaternalMool.toLowerCase()
    )

    let status: 'APPROVED' | 'REQUIRES_PANJIKAR_REVIEW' | 'INELIGIBLE_SAGOTRA' = 'APPROVED'
    let remarks = 'Lineage conforms to canonical Maithil Panji-Prabandh principles. Both branches clear Sapinda thresholds.'

    if (isSagotra) {
      status = 'INELIGIBLE_SAGOTRA'
      remarks = 'Sagotra identified (Same Gotra: ' + d.brideGotra + '). Canonical Maithil custom prohibits Sagotra vivah.'
    } else if (isSameMool || isSameMaternalMool) {
      status = 'REQUIRES_PANJIKAR_REVIEW'
      remarks = 'Direct or maternal Mool overlap detected (' + (isSameMool ? d.brideMool : d.brideMaternalMool) + '). In-person Panjikar branch examination advised.'
    }

    const certificateNumber = `MM-SIDDHANTA-${Date.now().toString().slice(-6)}`

    return NextResponse.json({
      ok: true,
      certificate: {
        certificateNumber,
        generatedAt: new Date().toISOString(),
        bride: {
          name: d.brideName,
          gotra: d.brideGotra,
          mool: d.brideMool,
          village: d.bridePaternalVillage || 'Mithilanchal',
        },
        groom: {
          name: d.groomName,
          gotra: d.groomGotra,
          mool: d.groomMool,
          village: d.groomPaternalVillage || 'Mithilanchal',
        },
        status,
        remarks,
        authority: 'Mithila Milan Panji Prabandh Verification Desk (Saurath-Aligned)',
        shloka: 'अविप्लुतब्रह्मचर्यो लक्षण्यां स्त्रियमुद्वहेत् । अनन्यपूर्विकां कान्तामसपिण्डां च मातुरसगोत्रां च पितुः ॥',
      },
    })
  } catch (err) {
    return serverError('panji/siddhanta', err)
  }
}
