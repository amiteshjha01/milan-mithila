import type { FieldAccess } from '@/lib/security/privacy'

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase()

/**
 * Deterministic, explainable compatibility brief ("Why You Match").
 *
 * Rules:
 *  - Strictly respects `access`: restricted fields (values, family, cultural) are NEVER read.
 *  - Never uses Gotra, Mool, Kul, Pravara, or community for ranking, filtering, or rejection.
 *  - Produces 2–4 plain-English shared-context statements; never outputs percentages or AI scores.
 */
export function buildCompatibilityBrief(
  viewer: any,
  target: any,
  access: FieldAccess
): string[] {
  const reasons: string[] = []
  if (!target) return reasons

  // 1. Values & Life-Stage Alignment (ONLY when owner's valuesVisibility permits this viewer)
  if (access.values && viewer?.valuesAlignment && target.valuesAlignment) {
    const v = viewer.valuesAlignment
    const t = target.valuesAlignment
    if (v.relocation && t.relocation && (v.relocation === t.relocation || (norm(v.relocation).includes('flexible') && norm(t.relocation).includes('open')))) {
      reasons.push(`Aligned on relocation outlook (${t.relocation})`)
    }
    if (v.livingArrangement && t.livingArrangement && v.livingArrangement === t.livingArrangement) {
      reasons.push(`Shared living arrangement preference (${t.livingArrangement})`)
    }
    if (v.careerPriority && t.careerPriority && v.careerPriority === t.careerPriority) {
      reasons.push(`Aligned on career priorities (${t.careerPriority})`)
    }
    if (v.eldercare && t.eldercare && v.eldercare === t.eldercare) {
      reasons.push(`Shared eldercare perspective (${t.eldercare})`)
    }
    if (
      v.familyPlanning &&
      t.familyPlanning &&
      v.familyPlanning === t.familyPlanning &&
      !norm(t.familyPlanning).includes('prefer not')
    ) {
      reasons.push(`Aligned on family planning (${t.familyPlanning})`)
    }
  }

  // 2. Geography & Mithila Roots (district is a non-lineage, standard profile field)
  if (viewer?.currentCity && target.currentCity && norm(viewer.currentCity) === norm(target.currentCity)) {
    reasons.push(`Both currently based in ${target.currentCity}`)
  }
  if (viewer?.nativeDistrict && target.nativeDistrict && norm(viewer.nativeDistrict) === norm(target.nativeDistrict)) {
    reasons.push(`Shared native district roots (${target.nativeDistrict})`)
  }

  // 3. Language & non-lineage cultural interests
  if (viewer?.motherTongue && target.motherTongue && norm(viewer.motherTongue) === norm(target.motherTongue)) {
    reasons.push(`Both share ${target.motherTongue} as mother tongue`)
  }
  if (
    access.cultural &&
    Array.isArray(viewer?.culturalInterests) &&
    Array.isArray(target.culturalInterests)
  ) {
    const vSet = new Set(viewer.culturalInterests.map(norm).filter(Boolean))
    const shared = target.culturalInterests.find((tag: string) => vSet.has(norm(tag)))
    if (shared) {
      reasons.push(`Shared cultural interest: ${shared}`)
    }
  }

  // 4. Education & life stage
  if (
    viewer?.highestQualification &&
    target.highestQualification &&
    !norm(target.highestQualification).includes('prefer not') &&
    norm(viewer.highestQualification) === norm(target.highestQualification)
  ) {
    reasons.push(`Similar academic background (${target.highestQualification})`)
  }
  if (typeof viewer?.age === 'number' && typeof target.age === 'number' && Math.abs(viewer.age - target.age) <= 4) {
    reasons.push(`Similar life stage (${target.age} yrs)`)
  }

  // 5. Family setup (ONLY when access.family is true)
  if (
    access.family &&
    viewer?.familyType &&
    target.familyType &&
    !norm(target.familyType).includes('prefer not') &&
    norm(viewer.familyType) === norm(target.familyType)
  ) {
    reasons.push(`Similar family setup (${target.familyType})`)
  }

  // Fallback neutral context so cards consistently surface 2–4 helpful points
  if (reasons.length < 2 && target.relocationPreference && !norm(target.relocationPreference).includes('prefer not')) {
    reasons.push(`Relocation: ${target.relocationPreference}`)
  }
  if (reasons.length < 2 && target.profession) {
    reasons.push(`Profession: ${target.profession}`)
  }

  return Array.from(new Set(reasons)).slice(0, 4)
}
