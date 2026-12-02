import type { AllyId, EnemyArchetype } from '../characters';
import type { DoctrinePerkTier, EmpirePath } from '../doctrines';
import type { CarryItemId, CarryItemYieldMap, ItemCostMap } from '../items';
import type { EraLevel, ToolTier } from '../tools';

export type { EraLevel };

export const FACILITY_IDS = [
  // Era 1 — Primitive Stone Age (10 facilities)
  'straw_tent_1',
  'branch_camp',
  'straw_tent_2',
  'stone_quarry',
  'hunter_lodge',
  'cooking_hearth',
  'stone_workshop',
  'tannery',
  'watch_tower',
  'ancestral_totem',
  // Era 2 — Ancient Era (6 facilities)
  'wood_shed',
  'henchman_1',
  'lemonade_stand',
  'turret_west',
  'henchman_2',
  'scrap_smithy',
  // Era 3 — Medieval Era (6 facilities)
  'pizza_stand',
  'arcade_corner',
  'bodyguard_post',
  'soda_factory',
  'turret_east',
  'henchman_3',
  // Era 4 — Early Modern / Industrial Era (4 facilities)
  'gold_vault',
  'scrap_recycler',
  'neon_arcade_plaza',
  'cryo_extractor',
  // Era 5 — Modern Era (3 facilities)
  'cryo_refinery',
  'cyber_data_center',
  'laser_turret_north',
  // Era 6 — Near-Future Era (3 facilities)
  'quantum_fabricator',
  'neo_stock_exchange',
  'orbital_beacon',
] as const;

export type FacilityId = (typeof FACILITY_IDS)[number];

export type FacilityKind =
  | 'shop'
  | 'generator'
  | 'housing'
  | 'hearth'
  | 'workshop'
  | 'tannery'
  | 'totem'
  | 'henchman'
  | 'bodyguard'
  | 'turret'
  | 'vault';

export interface HqEraDef {
  readonly level: EraLevel;
  readonly eraName: string;
  readonly title: string;
  readonly bossRankName: string;
  readonly warmRadius: number;
  readonly spriteId: `hq_era${EraLevel}`;
  readonly upgradeCost: ItemCostMap;
  readonly triggersDoctrineTier: DoctrinePerkTier | null;
  readonly roofColor: string;
  readonly wallColor: string;
  readonly eraHeadline?: string;
  readonly eraBossQuote?: string;
  readonly eraCapabilitySummary?: string;
}

export interface FacilityDef {
  readonly id: FacilityId;
  readonly name: string;
  readonly shortName: string;
  readonly description: string;
  readonly kind: FacilityKind;
  readonly spriteId: string;
  readonly unlockHqLevel: EraLevel;
  /** Minimum Era 1 chapter required before this plot appears (0..4, default 0) */
  readonly minChapter?: 0 | 1 | 2 | 3 | 4;
  /** Minimum guided tutorial step required before this plot appears (0..7) */
  readonly minTutorialStep?: number;
  /** Grid footprint width/height in 64px tiles */
  readonly tileW?: number;
  readonly tileH?: number;
  readonly x: number;
  readonly y: number;
  readonly padX: number;
  readonly padY: number;
  readonly cost: ItemCostMap;
  readonly color: string;
  readonly accent: string;
  readonly doctrineAffinity: EmpirePath;
  readonly doctrineScorePoints: number;
  readonly cashPerCycle?: number;
  readonly woodPerCycle?: number;
  readonly stonePerCycle?: number;
  readonly meatPerCycle?: number;
  readonly furPerCycle?: number;
  readonly scrapPerCycle?: number;
  readonly icePerCycle?: number;
  readonly globalIncomeBonus?: number;
  readonly globalAutoSpeedMult?: number;
  readonly popCapBonus?: number;
  readonly coldResistBonus?: number;
  readonly heatRadiusTiles?: number;
  readonly cycleTime?: number;
  readonly range?: number;
  readonly damage?: number;
  readonly allyId?: AllyId;
  readonly npcName?: string;
  readonly npcCapColor?: string;
}

export const RESOURCE_NODE_KINDS = [
  'fallen_branch',
  'stone_outcrop',
  'beast_den',
  'crate',
  'timber',
  'iron_container',
  'gold_container',
  'golden_bonus',
] as const;
export type ResourceNodeKind = (typeof RESOURCE_NODE_KINDS)[number];

export interface ResourceNodeProfileDef {
  readonly kind: ResourceNodeKind;
  readonly name: string;
  readonly spriteId: string;
  readonly requiredTier: ToolTier;
  readonly maxHp: number;
  readonly respawnSec: number;
  readonly primaryItem: CarryItemId;
  readonly yields: CarryItemYieldMap;
  readonly cashYield: number;
  readonly radius: number;
  readonly color: string;
}

export interface ResourceNodeSpawnDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly kind: Exclude<ResourceNodeKind, 'golden_bonus'>;
  readonly zone: 1 | 2 | 3 | 4;
}

export interface GoldenBonusConfig {
  readonly firstSpawnSec: number;
  readonly intervalSec: number;
  readonly maxRadius: number;
  readonly warmRadiusOffset: number;
  readonly edgeMargin: number;
  readonly hp: number;
  readonly woodYield: number;
  readonly baseCashYield: number;
  readonly cashPerEra: number;
}

export const OBSTACLE_KINDS = ['snow_pile', 'rubble', 'ice_wall'] as const;
export type ObstacleKind = (typeof OBSTACLE_KINDS)[number];

export interface ObstacleProfileDef {
  readonly kind: ObstacleKind;
  readonly name: string;
  readonly spriteId: `obstacle_${ObstacleKind}`;
  readonly requiredTier: ToolTier;
  readonly maxHp: number;
  readonly radius: number;
  readonly rewardItems: CarryItemYieldMap;
  readonly rewardCash: number;
  /** Permanent warm turf bonus added when this obstacle is cleared */
  readonly turfBonusRadius: number;
  readonly color: string;
  readonly accentColor: string;
}

export interface ObstacleDef {
  readonly id: string;
  readonly kind: ObstacleKind;
  readonly x: number;
  readonly y: number;
  readonly zone: 1 | 2 | 3 | 4;
}

export interface RivalCampEnemySpawn {
  readonly archetype: EnemyArchetype;
  readonly count: number;
}

export interface RivalCampDef {
  readonly id: string;
  readonly name: string;
  readonly primitiveName?: string;
  readonly zone: 2 | 3 | 4;
  readonly x: number;
  readonly y: number;
  readonly spriteId: 'env_rival_camp';
  readonly guardRadius: number;
  readonly aggroRadius: number;
  readonly respawnSec: number;
  readonly enemies: readonly RivalCampEnemySpawn[];
  readonly clearBonusCash: number;
  readonly clearBonusItems: CarryItemYieldMap;
  readonly primitiveClearBonusItems?: CarryItemYieldMap;
}

export interface ZoneDef {
  readonly id: 1 | 2 | 3 | 4;
  readonly name: string;
  readonly minDist: number;
  readonly maxDist: number;
  /** Base warmth drained per second outside warmRadius during daytime */
  readonly coldDrainPerSec: number;
  readonly recommendedEra: EraLevel;
}

export interface EnvPropDef {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly spriteId: 'env_snow_pine' | 'env_campfire_prop';
  readonly scale: number;
}

export interface StageDef {
  readonly id: string;
  readonly name: string;
  readonly worldWidth: number;
  readonly worldHeight: number;
  readonly playerBoundsMargin: number;
  readonly hqX: number;
  readonly hqY: number;
  readonly hqColliderRadius: number;
  readonly hqPadX: number;
  readonly hqPadY: number;
  readonly hqPadRadius: number;
  readonly playerSpawnX: number;
  readonly playerSpawnY: number;
  readonly campfireSpriteId: 'env_campfire_prop';
  readonly hqEras: readonly HqEraDef[];
  readonly facilities: readonly FacilityDef[];
  readonly nodeProfiles: Readonly<Record<ResourceNodeKind, ResourceNodeProfileDef>>;
  readonly nodes: readonly ResourceNodeSpawnDef[];
  readonly goldenBonus: GoldenBonusConfig;
  readonly obstacleProfiles: Readonly<Record<ObstacleKind, ObstacleProfileDef>>;
  readonly obstacles: readonly ObstacleDef[];
  readonly rivalCamps: readonly RivalCampDef[];
  readonly zones: readonly ZoneDef[];
  readonly envProps: readonly EnvPropDef[];
}
