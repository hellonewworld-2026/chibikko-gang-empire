export type ResourceType = 'wood' | 'cash';

export type FacilityKind =
  | 'shop'
  | 'generator'
  | 'henchman'
  | 'bodyguard'
  | 'turret'
  | 'vault';

export interface FacilityDef {
  id: string;
  name: string;
  shortName: string;
  description: string;
  kind: FacilityKind;
  unlockHqLevel: number;
  x: number;
  y: number;
  padX: number;
  padY: number;
  costWood: number;
  costCash: number;
  color: string;
  accent: string;
  /** Cash produced per service/cycle */
  cashPerCycle?: number;
  /** Wood produced per cycle */
  woodPerCycle?: number;
  /** Seconds per production/customer cycle */
  cycleTime?: number;
  /** Turret range in world px */
  range?: number;
  /** Turret damage */
  damage?: number;
  /** Henchman name */
  npcName?: string;
  npcCapColor?: string;
}

export interface FacilityState {
  id: string;
  built: boolean;
  paidWood: number;
  paidCash: number;
  buildPopAnim: number; // 0..1 spring animation on completion
  cycleTimer: number;
  turretCooldown: number;
  turretAngle: number;
  cashPileX: number;
  cashPileY: number;
  pendingCash: number; // Visual cash stack waiting to be collected
  pendingWood: number; // Visual wood stack waiting to be collected
  flashTimer: number;
}

export interface HqLevelDef {
  level: number;
  title: string;
  bossRankName: string;
  warmRadius: number;
  upgradeWood: number;
  upgradeCash: number;
  roofColor: string;
  wallColor: string;
}

export interface ResourceNode {
  id: string;
  x: number;
  y: number;
  kind: 'crate' | 'timber' | 'golden';
  hp: number;
  maxHp: number;
  respawnTimer: number;
  maxRespawn: number;
  hitShake: number;
  woodYield: number;
  cashYield: number;
  zone: number;
}

export interface GroundPickup {
  id: number;
  type: ResourceType;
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
  type: ResourceType;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  t: number; // 0..1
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
}

export interface Customer {
  id: number;
  x: number;
  y: number;
  targetFacilityId: string;
  state: 'walking_in' | 'buying' | 'walking_out';
  timer: number;
  shirtColor: string;
  hairColor: string;
  facing: number;
  walkPhase: number;
  exitX: number;
  exitY: number;
}

export interface Henchman {
  id: string;
  name: string;
  role: 'hauler' | 'bodyguard';
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  facing: number;
  walkPhase: number;
  swingAnim: number;
  capColor: string;
  carriedWood: number;
  maxCarry: number;
  actionCooldown: number;
  state: 'idle' | 'harvest' | 'collect_cash' | 'return_wood' | 'chase_raider';
  targetNodeId: string | null;
  targetRaiderId: number | null;
}

export interface Raider {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  speed: number;
  facing: number;
  walkPhase: number;
  hitFlash: number;
  knockbackX: number;
  knockbackY: number;
  attackCooldown: number;
  stolenCash: number;
  targetFacilityId: string | null;
  fleeing: boolean;
  hatColor: string;
  isBoss: boolean;
}

export interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  driftX: number;
  phase: number;
}

export interface PlayerUpgrades {
  speed: number;
  carry: number;
  power: number;
  income: number;
}

export interface UpgradeDef {
  key: keyof PlayerUpgrades;
  name: string;
  icon: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  costMult: number;
}

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // -1 left, 1 right
  walkPhase: number;
  swingAnim: number;
  harvestCooldown: number;
  attackCooldown: number;
  payCooldown: number;
  carriedWood: number;
  visualCashStack: number;
  coldFactor: number; // 0 warm .. 1 chilly
  stackSwayX: number;
  stackSwayY: number;
}

export interface InputState {
  keys: Set<string>;
  joyActive: boolean;
  joyOriginX: number;
  joyOriginY: number;
  joyCurrX: number;
  joyCurrY: number;
  joyVecX: number;
  joyVecY: number;
  pointerId: number | null;
}

export interface GameState {
  time: number;
  wood: number;       // Total usable wood (carried + HQ stash)
  stashWood: number;  // Wood deposited in HQ by henchmen / player
  cash: number;
  totalCashEarned: number;
  hqLevel: number;
  hqPaidWood: number;
  hqPaidCash: number;
  hqPopAnim: number;
  victoryShown: boolean;
  endlessMode: boolean;

  player: PlayerState;
  upgrades: PlayerUpgrades;
  facilities: Record<string, FacilityState>;
  nodes: ResourceNode[];
  pickups: GroundPickup[];
  flyingItems: FlyingItem[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  projectiles: Projectile[];
  customers: Customer[];
  henchmen: Henchman[];
  raiders: Raider[];
  snowflakes: Snowflake[];

  // Events & atmosphere
  raidTimer: number;
  raidWave: number;
  raidBannerTimer: number;
  blizzardTimer: number;
  blizzardActiveTimer: number;
  goldenCrateTimer: number;
  screenShake: number;
  payComboPitch: number;
  payComboDecay: number;

  // Camera
  camX: number;
  camY: number;
  camZoom: number;

  // ID counter
  nextEntityId: number;
}
