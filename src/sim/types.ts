import type { SfxId } from '../core/audio';
import type { MoveVector } from '../core/input';
import type { SavedEmpirePerk } from '../core/save';
import type { AllyId, EnemyArchetype, MobArchetype } from '../data/characters';
import type { DoctrinePerkTier, EmpirePath } from '../data/doctrines';
import type { EraBossId } from '../data/eraBosses';
import type { WorldEventId } from '../data/events';
import type { CarryItemId, ItemId, ItemInventory } from '../data/items';
import type {
  EraLevel,
  FacilityId,
  ObstacleKind,
  ResourceNodeKind,
  StageDef,
} from '../data/stages/types';
import type { TechId } from '../data/techTree';
import type { ToolTier } from '../data/tools';
import type { TowerBranch, TowerLevel } from '../data/towers';
import type { UpgradeLevels } from '../data/upgrades';
import type { TerritoryGridState } from './grid';
import type { PrimitiveProgressState } from './primitive';

export interface FacilityState {
  id: FacilityId;
  built: boolean;
  eraTier: EraLevel;
  towerBranch: TowerBranch | null;
  towerLevel: TowerLevel;
  muzzleFlashTimer: number;
  paid: Partial<Record<ItemId, number>>;
  hp: number;
  maxHp: number;
  damaged: boolean;
  repairPaid: Partial<Record<ItemId, number>>;
  underAttackTimer: number;
  buildPopAnim: number;
  cycleTimer: number;
  turretCooldown: number;
  turretAngle: number;
  cashPileX: number;
  cashPileY: number;
  pendingCash: number;
  pendingWood: number;
  pendingStone: number;
  pendingMeat: number;
  pendingFur: number;
  pendingScrap: number;
  pendingIce: number;
  flashTimer: number;
}

export interface ResourceNodeState {
  id: string;
  x: number;
  y: number;
  kind: ResourceNodeKind;
  zone: 1 | 2 | 3 | 4;
  hp: number;
  maxHp: number;
  respawnTimer: number;
  maxRespawn: number;
  hitShake: number;
  requiredTier: ToolTier;
  lockedWarnTimer: number;
}

export interface ObstacleState {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  zone: 1 | 2 | 3 | 4;
  radius: number;
  hp: number;
  maxHp: number;
  requiredTier: ToolTier;
  cleared: boolean;
  hitShake: number;
  lockedWarnTimer: number;
}

export interface RivalCampState {
  id: string;
  zone: 2 | 3 | 4;
  x: number;
  y: number;
  cleared: boolean;
  respawnTimer: number;
  spawnedOnce: boolean;
}

export interface GroundPickup {
  id: number;
  type: ItemId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  amount: number;
  life: number;
  magnetizedBy?: 'player' | string;
}

export interface FlyingItem {
  id: number;
  type: ItemId;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number;
  duration: number;
  arcHeight: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'rect' | 'star' | 'smoke';
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface Projectile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number;
  damage: number;
  color: string;
  radius: number;
  life: number;
  branch?: TowerBranch | null;
  splashRadius?: number;
  slowRatio?: number;
  slowDuration?: number;
}

export interface Customer {
  id: number;
  archetype: MobArchetype;
  x: number;
  y: number;
  targetFacilityId: FacilityId;
  state: 'walking_in' | 'buying' | 'walking_out';
  timer: number;
  shirtColor: string;
  hairColor: string;
  facing: number;
  facingVisual: number;
  moveAngle: number;
  walkPhase: number;
  exitX: number;
  exitY: number;
}

export type CrewAssignment =
  | { readonly kind: 'gather' }
  | { readonly kind: 'defend' }
  | { readonly kind: 'operate'; readonly facilityId: FacilityId }
  | { readonly kind: 'build_facility'; readonly facilityId: FacilityId }
  | { readonly kind: 'develop_hq' };

export interface Henchman {
  id: string;
  allyId: AllyId;
  name: string;
  role: 'hauler' | 'bodyguard';
  assignment: CrewAssignment;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  facing: number;
  facingVisual: number;
  moveAngle: number;
  walkPhase: number;
  swingAnim: number;
  capColor: string;
  carriedStack: CarryItemId[];
  maxCarry: number;
  actionCooldown: number;
  state:
    | 'idle'
    | 'harvest'
    | 'collect_cash'
    | 'collect_hut'
    | 'operate_facility'
    | 'stoke_fire'
    | 'build_assist'
    | 'return_wood'
    | 'chase_raider';
  targetNodeId: string | null;
  targetRaiderId: number | null;
}

export interface Raider {
  id: number;
  archetype: EnemyArchetype;
  campId: string | null;
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  attackDamage: number;
  attackRange: number;
  attackInterval: number;
  speed: number;
  facing: number;
  facingVisual: number;
  moveAngle: number;
  walkPhase: number;
  hitFlash: number;
  knockbackX: number;
  knockbackY: number;
  attackCooldown: number;
  stolenCash: number;
  targetFacilityId: FacilityId | null;
  fleeing: boolean;
  hatColor: string;
  isBoss: boolean;
  eraBossId?: EraBossId;
  isEraBossEscort?: boolean;
  slowTimer: number;
  slowRatio: number;
  abilityCooldown: number;
  telegraphTimer: number;
  telegraphMax: number;
  telegraphX: number;
  telegraphY: number;
  telegraphRadius: number;
  phase2Triggered?: boolean;
}

export type WildlifeSpecies = 'rabbit' | 'boar' | 'wolf' | 'mammoth';

export interface WildAnimal {
  id: number;
  species: WildlifeSpecies;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: number;
  facingVisual: number;
  moveAngle: number;
  walkPhase: number;
  hitFlash: number;
  knockbackX: number;
  knockbackY: number;
  attackCooldown: number;
  wanderTimer: number;
  wanderTargetX: number;
  wanderTargetY: number;
  provokedTimer: number;
}

export interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number;
  facingVisual: number;
  moveAngle: number;
  walkPhase: number;
  swingAnim: number;
  harvestCooldown: number;
  attackCooldown: number;
  payCooldown: number;
  carriedStack: CarryItemId[];
  hp: number;
  maxHp: number;
  warmth: number;
  coldFactor: number;
  hitFlash: number;
  faintRecoverTimer: number;
  stackSwayX: number;
  stackSwayY: number;
  lockedNoticeCooldown: number;
  stepDustTimer: number;
}

export interface FeverState {
  comboCount: number;
  comboTimer: number;
  gauge: number;
  activeTimer: number;
  maxDuration: number;
}

export type DayPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface DayNightState {
  timeSec: number;
  normalized: number;
  phase: DayPhase;
  nightIntensity: number;
  coldMult: number;
}

export interface EmpireState {
  scores: Record<EmpirePath, number>;
  chosenPerks: SavedEmpirePerk[];
  dominantPath: EmpirePath | null;
  pendingDoctrineTier: DoctrinePerkTier | null;
}

export interface ObjectiveHint {
  label: string;
  targetX: number;
  targetY: number;
  kind: 'build' | 'hq' | 'wood' | 'cash' | 'raider' | 'obstacle' | 'tech' | 'done';
}

export type EraBossPhase = 'idle' | 'warning' | 'active' | 'retreated';

export interface EraBossState {
  phase: EraBossPhase;
  era: EraLevel;
  bossId: EraBossId | null;
  warningTimer: number;
  approachAngle: number;
  bossEntityId: number | null;
  maxHp: number;
  hp: number;
}

export interface WorldEventState {
  activeId: WorldEventId | null;
  timer: number;
  maxDuration: number;
  cooldown: number;
  caravanX: number;
  caravanY: number;
  caravanClaimed: boolean;
  prodBoostTimer: number;
  prodBoostMult: number;
}

export interface SimCallbacks {
  onSfx?: (id: SfxId, comboStep?: number) => void;
  onSave?: (state: GameState) => void;
  onVictory?: (state: GameState) => void;
  onDoctrinePrompt?: (tier: DoctrinePerkTier, state: GameState) => void;
  onCaravanInteract?: (state: GameState) => void;
}

export interface GameState {
  stage: StageDef;
  grid: TerritoryGridState;
  primitive: PrimitiveProgressState;
  resourceGuideItemId: ItemId | null;
  time: number;
  inventory: ItemInventory;
  totalCashEarned: number;
  hqLevel: EraLevel;
  hqPaid: Partial<Record<ItemId, number>>;
  hqPopAnim: number;
  victoryShown: boolean;
  endlessMode: boolean;

  player: PlayerState;
  upgrades: UpgradeLevels;
  unlockedTechIds: TechId[];
  empire: EmpireState;
  fever: FeverState;
  dayNight: DayNightState;
  eraBoss: EraBossState;
  worldEvent: WorldEventState;
  relocatingFacilityId: FacilityId | null;

  facilities: Record<FacilityId, FacilityState>;
  nodes: ResourceNodeState[];
  obstacles: ObstacleState[];
  rivalCamps: RivalCampState[];
  pickups: GroundPickup[];
  flyingItems: FlyingItem[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  projectiles: Projectile[];
  customers: Customer[];
  henchmen: Henchman[];
  raiders: Raider[];
  wildlife: WildAnimal[];
  snowflakes: Snowflake[];

  raidTimer: number;
  raidWave: number;
  raidBannerTimer: number;
  raidApproachAngle: number;
  frostWarnCooldown: number;
  wildlifeSpawnTimer: number;
  resourceSpeedMult: number;
  remoteStreamTimer: number;
  droneCooldown: number;
  recruitedCrewCount: number;
  blizzardTimer: number;
  blizzardActiveTimer: number;
  goldenCrateTimer: number;
  screenShake: number;
  payComboPitch: number;
  payComboDecay: number;
  groundCacheDirty: boolean;

  camX: number;
  camY: number;
  camZoom: number;
  nextEntityId: number;
}

export type SimMoveInput = MoveVector;
