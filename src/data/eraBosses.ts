import type { ItemCostMap } from './items';
import type { EnemyArchetype } from './characters';
import type { EraLevel } from './stages/types';

export const ERA_BOSS_IDS = [
  'era_boss_2',
  'era_boss_3',
  'era_boss_4',
  'era_boss_5',
  'era_boss_6',
] as const;

export type EraBossId = (typeof ERA_BOSS_IDS)[number];

export interface EraBossDef {
  readonly id: EraBossId;
  readonly targetEra: 2 | 3 | 4 | 5 | 6;
  readonly nameJa: string;
  readonly abilityLabelJa: string;
  readonly warningTextJa: string;
  readonly spriteId: `enemy_${EraBossId}`;
  readonly hp: number;
  readonly attackDamage: number;
  readonly attackRange: number;
  readonly attackInterval: number;
  readonly speed: number;
  readonly escortCount: number;
  readonly escortArchetype: EnemyArchetype;
  readonly telegraphRadius: number;
  readonly telegraphChargeSec: number;
  readonly telegraphCooldownSec: number;
  readonly telegraphDamage: number;
  readonly telegraphColor: string;
  readonly rewardCash: number;
  readonly rewardItems: ItemCostMap;
}

export const ERA_BOSSES: Readonly<Record<EraBossId, EraBossDef>> = {
  era_boss_2: {
    id: 'era_boss_2',
    targetEra: 2,
    nameJa: '古代の青銅将軍',
    abilityLabelJa: '青銅衝撃波',
    warningTextJa: '⚠️ 古代の青銅将軍が防衛戦へ進軍中！',
    spriteId: 'enemy_era_boss_2',
    hp: 580,
    attackDamage: 24,
    attackRange: 58,
    attackInterval: 1.05,
    speed: 88,
    escortCount: 2,
    escortArchetype: 'punk_boy',
    telegraphRadius: 118,
    telegraphChargeSec: 1.9,
    telegraphCooldownSec: 6.2,
    telegraphDamage: 34,
    telegraphColor: '#f59e0b',
    rewardCash: 650,
    rewardItems: { stone: 24, fur: 12 },
  },
  era_boss_3: {
    id: 'era_boss_3',
    targetEra: 3,
    nameJa: '中世の黒騎士団長',
    abilityLabelJa: '黒騎士強襲斬',
    warningTextJa: '⚠️ 中世の黒騎士団長が精鋭騎士を率いて迫る！',
    spriteId: 'enemy_era_boss_3',
    hp: 1350,
    attackDamage: 40,
    attackRange: 64,
    attackInterval: 0.92,
    speed: 108,
    escortCount: 3,
    escortArchetype: 'sukeban',
    telegraphRadius: 128,
    telegraphChargeSec: 1.6,
    telegraphCooldownSec: 5.5,
    telegraphDamage: 52,
    telegraphColor: '#818cf8',
    rewardCash: 2200,
    rewardItems: { scrap: 26, wood: 30 },
  },
  era_boss_4: {
    id: 'era_boss_4',
    targetEra: 4,
    nameJa: '近代の蒸気装甲車',
    abilityLabelJa: '高圧砲撃',
    warningTextJa: '⚠️ 近代の蒸気装甲車が轟音と共に迫撃進軍中！',
    spriteId: 'enemy_era_boss_4',
    hp: 2900,
    attackDamage: 56,
    attackRange: 72,
    attackInterval: 1.1,
    speed: 80,
    escortCount: 3,
    escortArchetype: 'elite_thug',
    telegraphRadius: 145,
    telegraphChargeSec: 1.85,
    telegraphCooldownSec: 5.2,
    telegraphDamage: 74,
    telegraphColor: '#fb923c',
    rewardCash: 6800,
    rewardItems: { scrap: 55, stone: 40 },
  },
  era_boss_5: {
    id: 'era_boss_5',
    targetEra: 5,
    nameJa: '現代の特殊部隊長',
    abilityLabelJa: '戦術爆撃',
    warningTextJa: '⚠️ 現代の特殊部隊長が精鋭強襲隊を投入！',
    spriteId: 'enemy_era_boss_5',
    hp: 5600,
    attackDamage: 78,
    attackRange: 76,
    attackInterval: 0.78,
    speed: 118,
    escortCount: 4,
    escortArchetype: 'elite_thug',
    telegraphRadius: 155,
    telegraphChargeSec: 1.55,
    telegraphCooldownSec: 4.8,
    telegraphDamage: 96,
    telegraphColor: '#38bdf8',
    rewardCash: 18500,
    rewardItems: { scrap: 95, ice: 45 },
  },
  era_boss_6: {
    id: 'era_boss_6',
    targetEra: 6,
    nameJa: '大型メック「ネオ・タイタン」',
    abilityLabelJa: '軌道プラズマ砲',
    warningTextJa: '🚨 最終決戦！大型メック「ネオ・タイタン」起動！',
    spriteId: 'enemy_era_boss_6',
    hp: 10800,
    attackDamage: 105,
    attackRange: 84,
    attackInterval: 0.82,
    speed: 96,
    escortCount: 4,
    escortArchetype: 'elite_thug',
    telegraphRadius: 178,
    telegraphChargeSec: 1.65,
    telegraphCooldownSec: 4.4,
    telegraphDamage: 132,
    telegraphColor: '#f43f5e',
    rewardCash: 50000,
    rewardItems: { scrap: 150, ice: 95 },
  },
};

export const ERA_BOSS_LIST: readonly EraBossDef[] = ERA_BOSS_IDS.map((id) => ERA_BOSSES[id]);

export function getEraBossForEra(era: EraLevel): EraBossDef | null {
  if (era < 2 || era > 6) return null;
  return ERA_BOSSES[`era_boss_${era}` as EraBossId] ?? null;
}

export function getEraBossById(id: EraBossId): EraBossDef {
  return ERA_BOSSES[id];
}
