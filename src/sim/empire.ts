import {
  DOCTRINE_TIEBREAK_ORDER,
  DOCTRINES,
  NEUTRAL_DOCTRINE_BONUSES,
  type DoctrineBonusModifiers,
  type DoctrinePerkTier,
  type EmpirePath,
} from '../data/doctrines';
import type { EmpireState } from './types';

export function resolveDominantPath(scores: Readonly<Record<EmpirePath, number>>): EmpirePath | null {
  let bestPath: EmpirePath | null = null;
  let bestScore = 0;
  for (const path of DOCTRINE_TIEBREAK_ORDER) {
    const score = scores[path];
    if (score > bestScore) {
      bestScore = score;
      bestPath = path;
    }
  }
  return bestPath;
}

export function addEmpireScore(empire: EmpireState, path: EmpirePath, points: number): void {
  if (!Number.isFinite(points) || points <= 0) return;
  empire.scores[path] += points;
  empire.dominantPath = resolveDominantPath(empire.scores);
}

export function chooseDoctrinePerk(
  empire: EmpireState,
  tier: DoctrinePerkTier,
  path: EmpirePath
): boolean {
  if (empire.chosenPerks.some((p) => p.tier === tier)) {
    return false;
  }
  const perkDef = DOCTRINES[path].perks[tier - 1];
  empire.chosenPerks.push({ tier, path });
  empire.scores[path] += perkDef.scorePoints;
  empire.dominantPath = resolveDominantPath(empire.scores);
  if (empire.pendingDoctrineTier === tier) {
    empire.pendingDoctrineTier = null;
  }
  return true;
}

function mergeDelta(
  acc: Record<keyof DoctrineBonusModifiers, number>,
  delta: Partial<DoctrineBonusModifiers>
): void {
  for (const [k, rawVal] of Object.entries(delta)) {
    if (typeof rawVal !== 'number') continue;
    const key = k as keyof DoctrineBonusModifiers;
    if (key.endsWith('Mult')) {
      // Take stronger deviation from 1.0 (supports both >1 buffs and <1 cost/respawn reductions)
      if (rawVal < 1) {
        acc[key] = Math.min(acc[key], rawVal);
      } else {
        acc[key] = Math.max(acc[key], rawVal);
      }
    } else {
      acc[key] = Math.max(acc[key], rawVal);
    }
  }
}

export function computeDoctrineModifiers(empire: Readonly<EmpireState>): DoctrineBonusModifiers {
  const acc: Record<keyof DoctrineBonusModifiers, number> = { ...NEUTRAL_DOCTRINE_BONUSES };

  // Apply chosen perks (takes strongest value per modifier across chosen tiers/paths)
  for (const perk of empire.chosenPerks) {
    const def = DOCTRINES[perk.path].perks[perk.tier - 1];
    if (def) {
      mergeDelta(acc, def.bonusDelta);
    }
  }

  // Apply modest signature alignment bonus when a dominant path is established (>= 30 pts)
  const dominant = resolveDominantPath(empire.scores);
  if (dominant && empire.scores[dominant] >= 30) {
    const domDef = DOCTRINES[dominant];
    // Blend 35% of signature bonus even before tier 3 perk so building investments feel impactful
    for (const [k, rawVal] of Object.entries(domDef.dominantBonus)) {
      if (typeof rawVal !== 'number') continue;
      const key = k as keyof DoctrineBonusModifiers;
      if (key.endsWith('Mult')) {
        const blended = 1 + (rawVal - 1) * 0.35;
        if (blended < 1) acc[key] = Math.min(acc[key], blended);
        else acc[key] = Math.max(acc[key], blended);
      } else {
        acc[key] = Math.max(acc[key], rawVal * 0.35);
      }
    }
  }

  return acc;
}

export function getEmpireDisplayTitle(empire: Readonly<EmpireState>): string {
  const dom = empire.dominantPath ?? resolveDominantPath(empire.scores);
  if (!dom) return '無所属ちびっこ組';
  const def = DOCTRINES[dom];
  const samePathPerks = empire.chosenPerks.filter((p) => p.path === dom).length;
  const idx = Math.min(2, Math.max(0, samePathPerks > 0 ? samePathPerks - 1 : 0));
  return `${def.icon} ${def.tierTitles[idx]}`;
}
