export const EMPIRE_PATHS = ['commerce', 'combat', 'industry', 'science', 'culture'] as const;
export type EmpirePath = (typeof EMPIRE_PATHS)[number];

export type DoctrinePerkTier = 1 | 2 | 3;

/** HQ levels at which the 5-Doctrine Selection Modal triggers */
export const DOCTRINE_CHOICE_HQ_LEVELS = [2, 4, 6] as const;

/** Deterministic tie-break priority when empire.scores are equal */
export const DOCTRINE_TIEBREAK_ORDER: readonly EmpirePath[] = EMPIRE_PATHS;

export interface DoctrineBonusModifiers {
  readonly shopIncomeMult: number;
  readonly customerSpeedMult: number;
  readonly bossTimeIncomeMult: number;
  readonly surplusSellMult: number;
  readonly combatAttackMult: number;
  readonly maxHpMult: number;
  readonly turretDamageMult: number;
  readonly turretRangeMult: number;
  readonly enemyDropMult: number;
  readonly carryCapacityMult: number;
  readonly harvestSpeedMult: number;
  readonly obstacleClearMult: number;
  readonly warmRadiusMult: number;
  readonly generatorYieldMult: number;
  readonly nodeRespawnMult: number;
  readonly techCostMult: number;
  readonly coldResistBonus: number;
  readonly toolEfficiencyMult: number;
  readonly feverGainMult: number;
  readonly crewSpeedMult: number;
  readonly auraHpRegenPerSec: number;
  readonly auraWarmthRegenPerSec: number;
  readonly mobTipChance: number;
  readonly mobTipCashMult: number;
}

export interface DoctrinePerkDef {
  readonly tier: DoctrinePerkTier;
  readonly unlockHqLevel: 2 | 4 | 6;
  readonly name: string;
  readonly description: string;
  readonly scorePoints: number;
  readonly bonusDelta: Partial<DoctrineBonusModifiers>;
}

export interface DoctrineDef {
  readonly id: EmpirePath;
  readonly name: string;
  readonly shortName: string;
  readonly icon: string;
  readonly spriteId: `doctrine_${EmpirePath}`;
  readonly themeColor: string;
  readonly accentColor: string;
  readonly nightGlowColor: string;
  readonly secondaryGlowColor: string;
  readonly pavingColor: string;
  readonly decorSummary: string;
  readonly tierTitles: readonly [string, string, string];
  /** Full signature bonus active when this path is dominantPath */
  readonly dominantBonus: Partial<DoctrineBonusModifiers>;
  readonly perks: readonly [DoctrinePerkDef, DoctrinePerkDef, DoctrinePerkDef];
}

export const NEUTRAL_DOCTRINE_BONUSES: DoctrineBonusModifiers = {
  shopIncomeMult: 1,
  customerSpeedMult: 1,
  bossTimeIncomeMult: 1,
  surplusSellMult: 1,
  combatAttackMult: 1,
  maxHpMult: 1,
  turretDamageMult: 1,
  turretRangeMult: 1,
  enemyDropMult: 1,
  carryCapacityMult: 1,
  harvestSpeedMult: 1,
  obstacleClearMult: 1,
  warmRadiusMult: 1,
  generatorYieldMult: 1,
  nodeRespawnMult: 1,
  techCostMult: 1,
  coldResistBonus: 0,
  toolEfficiencyMult: 1,
  feverGainMult: 1,
  crewSpeedMult: 1,
  auraHpRegenPerSec: 0,
  auraWarmthRegenPerSec: 0,
  mobTipChance: 0,
  mobTipCashMult: 0,
};

export const DOCTRINES: Readonly<Record<EmpirePath, DoctrineDef>> = {
  commerce: {
    id: 'commerce',
    name: '商業・ネオン歓楽帝国',
    shortName: '商業帝国',
    icon: '💰',
    spriteId: 'doctrine_commerce',
    themeColor: '#f59e0b',
    accentColor: '#fde047',
    nightGlowColor: '#fbbf24',
    secondaryGlowColor: '#ec4899',
    pavingColor: '#eab308',
    decorSummary: 'ネオン看板・黄金カーペット舗装・カラフル提灯・老若男女モブ大行列',
    tierTitles: ['古代アゴラの商人王', '赤レンガ商業街の覇者', '黄金軌道商業皇帝'],
    dominantBonus: {
      shopIncomeMult: 1.35,
      customerSpeedMult: 1.35,
      bossTimeIncomeMult: 1.35,
      surplusSellMult: 1.5,
    },
    perks: [
      {
        tier: 1,
        unlockHqLevel: 2,
        name: 'アゴラ交易の商才',
        description: '店舗収益+12%・来客スピード+15%',
        scorePoints: 35,
        bonusDelta: { shopIncomeMult: 1.12, customerSpeedMult: 1.15 },
      },
      {
        tier: 2,
        unlockHqLevel: 4,
        name: '赤レンガ商業街の覇者',
        description: '店舗収益+24%・ボスタイム収益+25%・氷採集ボーナス+35%',
        scorePoints: 55,
        bonusDelta: { shopIncomeMult: 1.24, bossTimeIncomeMult: 1.25, surplusSellMult: 1.35 },
      },
      {
        tier: 3,
        unlockHqLevel: 6,
        name: '黄金軌道商業メガポリス奥義',
        description: '店舗収益+35%・来客速度+35%・ボスタイム収益+35%・氷ボーナス+50%',
        scorePoints: 80,
        bonusDelta: {
          shopIncomeMult: 1.35,
          customerSpeedMult: 1.35,
          bossTimeIncomeMult: 1.35,
          surplusSellMult: 1.5,
        },
      },
    ],
  },
  combat: {
    id: 'combat',
    name: '武闘・鉄血要塞帝国',
    shortName: '武闘帝国',
    icon: '⚔️',
    spriteId: 'doctrine_combat',
    themeColor: '#dc2626',
    accentColor: '#fca5a5',
    nightGlowColor: '#ef4444',
    secondaryGlowColor: '#991b1b',
    pavingColor: '#64748b',
    decorSummary: '装甲鉄門・真紅の軍旗・監視塔＆赤サーチライト・防衛バリケード',
    tierTitles: ['青銅の盾将軍', '鉄血要塞の総督', '無敵の武闘皇帝'],
    dominantBonus: {
      combatAttackMult: 1.4,
      maxHpMult: 1.4,
      turretDamageMult: 1.35,
      turretRangeMult: 1.25,
      enemyDropMult: 2.0,
    },
    perks: [
      {
        tier: 1,
        unlockHqLevel: 2,
        name: '青銅の盾と防人の掟',
        description: '攻撃力+15%・最大HP+15%・敵撃破ドロップ1.35倍',
        scorePoints: 35,
        bonusDelta: { combatAttackMult: 1.15, maxHpMult: 1.15, enemyDropMult: 1.35 },
      },
      {
        tier: 2,
        unlockHqLevel: 4,
        name: '鉄血要塞と近代砲列網',
        description: '攻撃力+28%・砲台火力+25%・砲台射程+18%・敵ドロップ1.65倍',
        scorePoints: 55,
        bonusDelta: {
          combatAttackMult: 1.28,
          turretDamageMult: 1.25,
          turretRangeMult: 1.18,
          enemyDropMult: 1.65,
        },
      },
      {
        tier: 3,
        unlockHqLevel: 6,
        name: 'パワード鉄血覇王の軍団奥義',
        description: '攻撃力+40%・最大HP+40%・砲台火力+35%・射程+25%・敵ドロップ2倍',
        scorePoints: 80,
        bonusDelta: {
          combatAttackMult: 1.4,
          maxHpMult: 1.4,
          turretDamageMult: 1.35,
          turretRangeMult: 1.25,
          enemyDropMult: 2.0,
        },
      },
    ],
  },
  industry: {
    id: 'industry',
    name: '工業・重機開拓帝国',
    shortName: '工業帝国',
    icon: '⚙️',
    spriteId: 'doctrine_industry',
    themeColor: '#ea580c',
    accentColor: '#fdba74',
    nightGlowColor: '#f97316',
    secondaryGlowColor: '#f59e0b',
    pavingColor: '#78716c',
    decorSummary: '蒸気煙突・暖房パイプ網・資材クレーン・オレンジ作業投光器',
    tierTitles: ['古代土木の大棟梁', '蒸気工業の覇者', '超重機ナノ開拓皇帝'],
    dominantBonus: {
      carryCapacityMult: 1.3,
      harvestSpeedMult: 1.3,
      obstacleClearMult: 1.3,
      warmRadiusMult: 1.3,
      generatorYieldMult: 1.35,
      nodeRespawnMult: 0.75,
    },
    perks: [
      {
        tier: 1,
        unlockHqLevel: 2,
        name: '古代土木と石柱建築術',
        description: '採集収穫量+12%・採集速度+12%・暖房圏+10%',
        scorePoints: 35,
        bonusDelta: { carryCapacityMult: 1.12, harvestSpeedMult: 1.12, warmRadiusMult: 1.1 },
      },
      {
        tier: 2,
        unlockHqLevel: 4,
        name: '蒸気機関と自動工場網',
        description: '障害物撤去+22%・暖房圏+20%・自動生産+25%・資源復活-15%',
        scorePoints: 55,
        bonusDelta: {
          obstacleClearMult: 1.22,
          warmRadiusMult: 1.2,
          generatorYieldMult: 1.25,
          nodeRespawnMult: 0.85,
        },
      },
      {
        tier: 3,
        unlockHqLevel: 6,
        name: '超重機ナノ開拓マスタリー奥義',
        description: '収穫量/採集/開拓/暖房+30%・自動生産+35%・資源復活-25%',
        scorePoints: 80,
        bonusDelta: {
          carryCapacityMult: 1.3,
          harvestSpeedMult: 1.3,
          obstacleClearMult: 1.3,
          warmRadiusMult: 1.3,
          generatorYieldMult: 1.35,
          nodeRespawnMult: 0.75,
        },
      },
    ],
  },
  science: {
    id: 'science',
    name: '科学・近未来電脳帝国',
    shortName: '科学帝国',
    icon: '🔬',
    spriteId: 'doctrine_science',
    themeColor: '#06b6d4',
    accentColor: '#67e8f9',
    nightGlowColor: '#22d3ee',
    secondaryGlowColor: '#3b82f6',
    pavingColor: '#0e7490',
    decorSummary: 'シアン発光ホログラム・プラズマリング・エネルギー導線・研究ドーム',
    tierTitles: ['発明キッズ博士', 'ハイテク電脳参謀', '近未来ネオ科学皇帝'],
    dominantBonus: {
      techCostMult: 0.75,
      coldResistBonus: 0.2,
      toolEfficiencyMult: 1.3,
      feverGainMult: 1.4,
    },
    perks: [
      {
        tier: 1,
        unlockHqLevel: 2,
        name: '簡易ラボ研究割引',
        description: '技術研究コスト-10%・道具効率+12%・フィーバー蓄積+15%',
        scorePoints: 35,
        bonusDelta: { techCostMult: 0.9, toolEfficiencyMult: 1.12, feverGainMult: 1.15 },
      },
      {
        tier: 2,
        unlockHqLevel: 4,
        name: 'シアン防寒ホロシールド',
        description: '技術コスト-18%・防寒耐性+12%・道具効率+22%・フィーバー+28%',
        scorePoints: 55,
        bonusDelta: {
          techCostMult: 0.82,
          coldResistBonus: 0.12,
          toolEfficiencyMult: 1.22,
          feverGainMult: 1.28,
        },
      },
      {
        tier: 3,
        unlockHqLevel: 6,
        name: '電脳ネオ科学特区奥義',
        description: '技術研究コスト-25%・防寒耐性+20%・道具効率+30%・フィーバー+40%',
        scorePoints: 80,
        bonusDelta: {
          techCostMult: 0.75,
          coldResistBonus: 0.2,
          toolEfficiencyMult: 1.3,
          feverGainMult: 1.4,
        },
      },
    ],
  },
  culture: {
    id: 'culture',
    name: '文化・カリスマ人情帝国',
    shortName: '文化帝国',
    icon: '👑',
    spriteId: 'doctrine_culture',
    themeColor: '#a855f7',
    accentColor: '#f5d0fe',
    nightGlowColor: '#e879f9',
    secondaryGlowColor: '#fde047',
    pavingColor: '#c084fc',
    decorSummary: '黄金のボス像・フェス提灯・星空イルミネーション・賑わい広場',
    tierTitles: ['街の人気者ボス', '人情カリスマ大親分', '伝説の文化祭皇帝'],
    dominantBonus: {
      crewSpeedMult: 1.35,
      auraHpRegenPerSec: 3.5,
      auraWarmthRegenPerSec: 6.0,
      mobTipChance: 0.35,
      mobTipCashMult: 0.5,
    },
    perks: [
      {
        tier: 1,
        unlockHqLevel: 2,
        name: '下町のおひねり文化',
        description: '子分速度+12%・オーラ体温回復+2.5/s・モブ投げ銭18%',
        scorePoints: 35,
        bonusDelta: {
          crewSpeedMult: 1.12,
          auraWarmthRegenPerSec: 2.5,
          mobTipChance: 0.18,
          mobTipCashMult: 0.35,
        },
      },
      {
        tier: 2,
        unlockHqLevel: 4,
        name: '星空フェスティバル広場',
        description: '子分速度+24%・オーラHP/体温回復・モブ投げ銭28%',
        scorePoints: 55,
        bonusDelta: {
          crewSpeedMult: 1.24,
          auraHpRegenPerSec: 2.0,
          auraWarmthRegenPerSec: 4.5,
          mobTipChance: 0.28,
          mobTipCashMult: 0.45,
        },
      },
      {
        tier: 3,
        unlockHqLevel: 6,
        name: '黄金ボス像カリスマ奥義',
        description: '子分速度+35%・オーラHP+3.5/s & 体温+6/s・モブ投げ銭35%',
        scorePoints: 80,
        bonusDelta: {
          crewSpeedMult: 1.35,
          auraHpRegenPerSec: 3.5,
          auraWarmthRegenPerSec: 6.0,
          mobTipChance: 0.35,
          mobTipCashMult: 0.5,
        },
      },
    ],
  },
};

export const DOCTRINE_LIST: readonly DoctrineDef[] = EMPIRE_PATHS.map((path) => DOCTRINES[path]);

const EMPIRE_PATH_SET: ReadonlySet<string> = new Set(EMPIRE_PATHS);

export function getDoctrineDef(path: EmpirePath): DoctrineDef {
  return DOCTRINES[path];
}

export function isEmpirePath(value: unknown): value is EmpirePath {
  return typeof value === 'string' && EMPIRE_PATH_SET.has(value);
}

export function createEmptyEmpireScores(): Record<EmpirePath, number> {
  return {
    commerce: 0,
    combat: 0,
    industry: 0,
    science: 0,
    culture: 0,
  };
}
