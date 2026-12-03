import type { ItemCostMap, ItemId } from './items';
import type { EraLevel, FacilityDef, FacilityId } from './stages/types';

export interface FacilityTierName {
  readonly name: string;
  readonly shortName: string;
}

export interface FacilityTierStats {
  readonly eraTier: EraLevel;
  readonly delta: number;
  readonly maxHp: number;
  readonly cashPerCycle: number;
  readonly globalIncomeBonus: number;
  readonly woodPerCycle: number;
  readonly stonePerCycle: number;
  readonly meatPerCycle: number;
  readonly furPerCycle: number;
  readonly scrapPerCycle: number;
  readonly icePerCycle: number;
  readonly secondaryCashPerCycle: number;
  readonly cycleTime: number;
  readonly range: number;
  readonly damage: number;
  readonly heatRadiusTiles: number;
  readonly hearthAutoSpeedBonus: number;
  readonly coldResistBonus: number;
  readonly housingCrewAuraBonus: number;
  readonly postAllySpeedBonus: number;
  readonly postAllyCombatBonus: number;
  readonly workshopHarvestBonus: number;
  readonly totemFeverGainBonus: number;
  readonly operatorCycleMult: number;
}

const EVOLVED_NAMES: Readonly<Record<FacilityId, Partial<Record<EraLevel, FacilityTierName>>>> = {
  // ================= Era 1 Facilities (evolve Era 1 -> 6) =================
  straw_tent_1: {
    1: { name: '竪穴わらテント①', shortName: 'わらテント①' },
    2: { name: '石造りの長屋①', shortName: '石造長屋①' },
    3: { name: '城下レンガ宿舎①', shortName: 'レンガ宿舎①' },
    4: { name: '近代アパート①', shortName: '近代アパート①' },
    5: { name: '現代マンション①', shortName: '現代マンション①' },
    6: { name: '軌道レジデンス①', shortName: '軌道レジデンス①' },
  },
  straw_tent_2: {
    1: { name: '竪穴わらテント②', shortName: 'わらテント②' },
    2: { name: '石造りの長屋②', shortName: '石造長屋②' },
    3: { name: '城下レンガ宿舎②', shortName: 'レンガ宿舎②' },
    4: { name: '近代アパート②', shortName: '近代アパート②' },
    5: { name: '現代マンション②', shortName: '現代マンション②' },
    6: { name: '軌道レジデンス②', shortName: '軌道レジデンス②' },
  },
  branch_camp: {
    1: { name: '枝拾い小屋', shortName: '枝拾い小屋' },
    2: { name: '古代伐採キャンプ', shortName: '伐採キャンプ' },
    3: { name: '城下木材ギルド', shortName: '木材ギルド' },
    4: { name: '蒸気製材工場', shortName: '蒸気製材所' },
    5: { name: '自動バイオ林業棟', shortName: 'バイオ林業棟' },
    6: { name: '軌道セルロース合成塔', shortName: 'セルロース塔' },
  },
  stone_quarry: {
    1: { name: '石切り場', shortName: '石切り場' },
    2: { name: '古代大理石採掘場', shortName: '大理石採掘場' },
    3: { name: '城塞石工＆採鉄坑', shortName: '石工・採鉄坑' },
    4: { name: '蒸気削岩クォーリー', shortName: '蒸気クォーリー' },
    5: { name: '重機鉱山＆精鉱所', shortName: '重機精鉱所' },
    6: { name: 'ナノセラミック掘削塔', shortName: 'ナノ掘削塔' },
  },
  stone_workshop: {
    1: { name: '石器工房', shortName: '石器工房' },
    2: { name: '青銅工具アトリエ', shortName: '青銅アトリエ' },
    3: { name: '中世マイスター工房', shortName: 'マイスター工房' },
    4: { name: '近代精密機械工場', shortName: '精密機械工場' },
    5: { name: 'ハイテク技術研究所', shortName: 'ハイテク研' },
    6: { name: '量子アーセナル研究所', shortName: '量子アーセナル' },
  },
  hunter_lodge: {
    1: { name: '狩猟小屋', shortName: '狩猟小屋' },
    2: { name: '古代牧畜＆狩猟館', shortName: '古代狩猟館' },
    3: { name: '領主の鷹狩り荘園', shortName: '鷹狩り荘園' },
    4: { name: '近代食肉＆毛皮商会', shortName: '食肉毛皮商会' },
    5: { name: '現代コールドフード社', shortName: 'フード物流社' },
    6: { name: '生体プロテイン合成館', shortName: '生体フード館' },
  },
  cooking_hearth: {
    1: { name: '調理の炉', shortName: '調理の炉' },
    2: { name: '石窯の大厨房', shortName: '石窯大厨房' },
    3: { name: '城下大食堂＆囲炉裏', shortName: '城下大食堂' },
    4: { name: '蒸気ボイラー食堂', shortName: '蒸気食堂' },
    5: { name: '現代セントラルキッチン', shortName: '現代キッチン' },
    6: { name: '熱核グルメ供給炉', shortName: '熱核グルメ炉' },
  },
  tannery: {
    1: { name: '毛皮なめし場', shortName: '毛皮なめし場' },
    2: { name: '古代織物＆防寒工房', shortName: '古代織物工房' },
    3: { name: '城下仕立て屋ギルド', shortName: '仕立てギルド' },
    4: { name: '蒸気紡績＆外套工場', shortName: '蒸気紡績工場' },
    5: { name: '現代サーマルウェア社', shortName: 'サーマル社' },
    6: { name: 'ナノ断熱スーツ製造棟', shortName: 'ナノ断熱棟' },
  },
  watch_tower: {
    1: { name: '木組み見張りやぐら', shortName: '見張りやぐら' },
    2: { name: '青銅哨戒タワー', shortName: '青銅哨戒塔' },
    3: { name: '石積み城門やぐら', shortName: '石積み城門塔' },
    4: { name: '近代ガトリング砲塔', shortName: 'ガトリング塔' },
    5: { name: '現代レーダー防衛塔', shortName: 'レーダー防衛塔' },
    6: { name: 'プラズマ監視センチネル', shortName: 'プラズマ監視塔' },
  },
  ancestral_totem: {
    1: { name: '祖霊のトーテム', shortName: '祖霊トーテム' },
    2: { name: '古代神殿オベリスク', shortName: '神殿オベリスク' },
    3: { name: '騎士団の凱旋碑', shortName: '騎士凱旋碑' },
    4: { name: '文明開化・時計記念塔', shortName: '時計記念塔' },
    5: { name: 'ネオン帝国モニュメント', shortName: 'ネオン記念碑' },
    6: { name: 'ホログラム帝王聖碑', shortName: '帝王ホロ聖碑' },
  },

  // ================= Era 2 Facilities (evolve Era 2 -> 6) =================
  lemonade_stand: {
    2: { name: 'アゴラ朝市・物々交換市', shortName: 'アゴラ朝市' },
    3: { name: '城下大市場バザール', shortName: '城下バザール' },
    4: { name: '近代アーケード商店街', shortName: '近代商店街' },
    5: { name: '現代ショッピングモール', shortName: '現代モール' },
    6: { name: '軌道ホログラム市場', shortName: '軌道ホロ市場' },
  },
  wood_shed: {
    2: { name: '高床木工所（アゴラ製材所）', shortName: '高床木工所' },
    3: { name: '城下水車製材所', shortName: '水車製材所' },
    4: { name: '蒸気大型木材プラント', shortName: '蒸気木材工場' },
    5: { name: '現代オート資材デポ', shortName: '現代資材デポ' },
    6: { name: 'ナノカーボン資材廠', shortName: 'ナノ資材廠' },
  },
  henchman_1: {
    2: { name: '交易使の宿舎①「ポチ」', shortName: '交易使ポチ' },
    3: { name: '従者隊舎①「ポチ」', shortName: '従者ポチ隊舎' },
    4: { name: '近代商務寮①「ポチ」', shortName: '商務寮ポチ' },
    5: { name: '現代オペレーション室①', shortName: '運用室ポチ' },
    6: { name: '軌道コマンドハブ①', shortName: '軌道ハブポチ' },
  },
  turret_west: {
    2: { name: '古代バリスタ弓やぐら（西）', shortName: '弓やぐら西' },
    3: { name: '中世弩砲バスティオン（西）', shortName: '弩砲塔・西' },
    4: { name: '近代蒸気カノン砲台（西）', shortName: '蒸気砲台西' },
    5: { name: '現代自動迎撃タレット（西）', shortName: '迎撃砲台西' },
    6: { name: '量子レールガン塔（西）', shortName: 'レールガン西' },
  },
  scrap_smithy: {
    2: { name: '古代青銅＆たたら製鉄炉', shortName: '青銅製鉄炉' },
    3: { name: '中世大鍛冶＆鋼鉄炉', shortName: '中世大鍛冶炉' },
    4: { name: '近代ベッセマー高炉', shortName: '近代高炉' },
    5: { name: '現代アーク電気製鋼所', shortName: '電気製鋼所' },
    6: { name: 'プラズマ合金精錬炉', shortName: 'プラズマ精錬炉' },
  },
  henchman_2: {
    2: { name: '鍛冶職人の長屋②「タマ」', shortName: '職人タマ' },
    3: { name: 'ギルド工匠館②「タマ」', shortName: '工匠タマ館' },
    4: { name: '近代技師舎②「タマ」', shortName: '技師舎タマ' },
    5: { name: '現代エンジニア棟②', shortName: '技術棟タマ' },
    6: { name: '軌道ロボティクス室②', shortName: 'ロボ室タマ' },
  },

  // ================= Era 3 Facilities (evolve Era 3 -> 6) =================
  pizza_stand: {
    3: { name: '城下石窯ベーカリー＆茶屋', shortName: '石窯茶屋' },
    4: { name: 'ハイカラ洋食レストラン', shortName: 'ハイカラ洋食' },
    5: { name: '現代グルメダイニング', shortName: '現代ダイニング' },
    6: { name: 'スカイラウンジ美食塔', shortName: 'スカイ美食塔' },
  },
  bodyguard_post: {
    3: { name: '近衛騎士＆侍詰所「ゴリさん」', shortName: '近衛ゴリさん' },
    4: { name: '近代憲兵司令部「ゴリさん」', shortName: '憲兵ゴリ本部' },
    5: { name: '現代特務警護室「ゴリさん」', shortName: '特務ゴリ室' },
    6: { name: 'サイバー親衛隊司令塔', shortName: '親衛ゴリ塔' },
  },
  arcade_corner: {
    3: { name: '中世タバーン＆城下寄席', shortName: '城下タバーン' },
    4: { name: '近代大劇場＆演芸ホール', shortName: '近代大劇場' },
    5: { name: 'ネオンゲーム＆娯楽ビル', shortName: 'ネオン娯楽ビル' },
    6: { name: 'VRホログラム娯楽ドーム', shortName: 'VR娯楽ドーム' },
  },
  turret_east: {
    3: { name: '城塞トレビュシェット塔（東）', shortName: '投石砲台東' },
    4: { name: '近代榴弾砲要塞（東）', shortName: '榴弾砲台東' },
    5: { name: '現代ミサイル迎撃塔（東）', shortName: 'ミサイル台東' },
    6: { name: 'イオンキャノン防衛塔（東）', shortName: 'イオン砲台東' },
  },
  soda_factory: {
    3: { name: '水車ギルド＆からくり工房', shortName: '水車工房' },
    4: { name: '近代蒸気ボトル＆工芸廠', shortName: '蒸気工芸廠' },
    5: { name: '現代オートメーション工場', shortName: '現代オート工場' },
    6: { name: 'ゼロGハイブランド工房', shortName: '軌道ブランド廠' },
  },
  henchman_3: {
    3: { name: '隠密参謀の屋敷③「クロ」', shortName: '参謀クロ' },
    4: { name: '近代諜報局③「クロ」', shortName: '諜報局クロ' },
    5: { name: '現代サイバー情報室③', shortName: '情報室クロ' },
    6: { name: '量子戦術AIコア③', shortName: '戦術AIクロ' },
  },

  // ================= Era 4 Facilities (evolve Era 4 -> 6) =================
  scrap_recycler: {
    4: { name: '赤レンガ蒸気製鉄所', shortName: '蒸気製鉄所' },
    5: { name: '現代オートリサイクル廠', shortName: 'オート再生廠' },
    6: { name: '分子分解＆再合成炉', shortName: '分子再合成炉' },
  },
  neon_arcade_plaza: {
    4: { name: 'ガス灯ハイカラ百貨店', shortName: 'ハイカラ百貨' },
    5: { name: '現代グランドデパート', shortName: '現代デパート' },
    6: { name: 'ネオ帝国メガプラザ', shortName: 'ネオメガプラザ' },
  },
  cryo_extractor: {
    4: { name: '近代製氷＆氷晶採掘プラント', shortName: '氷晶プラント' },
    5: { name: '現代深層クライオ掘削棟', shortName: '深層掘削棟' },
    6: { name: 'ゼロポイント氷晶抽出塔', shortName: 'ゼロ点抽出塔' },
  },
  gold_vault: {
    4: { name: '赤レンガ帝国銀行＆大金庫', shortName: '帝国銀行' },
    5: { name: '現代中央ゴールド金庫塔', shortName: '中央ゴールド庫' },
    6: { name: '量子ブロックチェーン金庫', shortName: '量子大金庫' },
  },

  // ================= Era 5 Facilities (evolve Era 5 -> 6) =================
  cryo_refinery: {
    5: { name: '現代超電導クライオ精製工場', shortName: 'クライオ工場' },
    6: { name: '軌道超電導ナノ精製塔', shortName: '軌道クライオ塔' },
  },
  laser_turret_north: {
    5: { name: '現代オート監視レーザー砲台（北）', shortName: 'レーザー砲台' },
    6: { name: 'ハイパー・ガンマ防衛塔（北）', shortName: 'ガンマ防衛塔' },
  },
  cyber_data_center: {
    5: { name: 'ネオン歓楽街＆金融データビル', shortName: '金融データビル' },
    6: { name: '量子クラウド帝国中枢塔', shortName: '量子データ塔' },
  },

  // ================= Era 6 Facilities (max Era 6) =================
  quantum_fabricator: {
    6: { name: '量子ナノ物質合成ファクトリー', shortName: '量子合成工場' },
  },
  neo_stock_exchange: {
    6: { name: 'ホログラム軌道証券取引所', shortName: '軌道取引所' },
  },
  orbital_beacon: {
    6: { name: '極寒征服・人工太陽オービタル砲', shortName: '人工太陽砲' },
  },
};

/**
 * Curated sprite evolution mapping using all 8 previously-unused Blender facility sprites
 * plus higher-era sprites already registered in public/assets/sprites/manifest.json.
 * ZERO ctx.filter usage!
 */
const EVOLVED_SPRITES: Readonly<Partial<Record<FacilityId, Partial<Record<EraLevel, string>>>>> = {
  // Era 1 facilities stepping into higher-era architecture sprites
  branch_camp: {
    2: 'facility_timber_hall',
    4: 'facility_wood_shed',
    5: 'facility_wood_shed',
    6: 'facility_quantum_fab',
  },
  stone_quarry: {
    3: 'facility_bronze_smithy',
    4: 'facility_steam_foundry',
    5: 'facility_cryo_refinery',
    6: 'facility_quantum_fab',
  },
  watch_tower: {
    2: 'facility_wooden_watchtower',
    3: 'facility_trebuchet_tower',
    4: 'facility_turret_west',
    5: 'facility_laser_turret',
    6: 'facility_orbital_beacon',
  },
  // Era 2-4 facilities leveraging all 8 unused modern/industrial Blender sprites!
  lemonade_stand: {
    4: 'facility_brick_emporium',
    5: 'facility_lemonade_stand',
    6: 'facility_neo_exchange',
  },
  wood_shed: {
    4: 'facility_wood_shed',
    5: 'facility_wood_shed',
    6: 'facility_quantum_fab',
  },
  turret_west: {
    3: 'facility_trebuchet_tower',
    4: 'facility_turret_west',
    5: 'facility_laser_turret',
    6: 'facility_orbital_beacon',
  },
  pizza_stand: {
    4: 'facility_pizza_stand',
    5: 'facility_pizza_stand',
    6: 'facility_neo_exchange',
  },
  arcade_corner: {
    4: 'facility_brick_emporium',
    5: 'facility_arcade_corner',
    6: 'facility_data_center',
  },
  turret_east: {
    4: 'facility_turret_east',
    5: 'facility_laser_turret',
    6: 'facility_orbital_beacon',
  },
  soda_factory: {
    4: 'facility_soda_factory',
    5: 'facility_soda_factory',
    6: 'facility_quantum_fab',
  },
  gold_vault: {
    5: 'facility_gold_vault',
    6: 'facility_neo_exchange',
  },
  scrap_smithy: {
    4: 'facility_steam_foundry',
    5: 'facility_cryo_refinery',
    6: 'facility_quantum_fab',
  },
  scrap_recycler: {
    5: 'facility_cryo_refinery',
    6: 'facility_quantum_fab',
  },
  neon_arcade_plaza: {
    5: 'facility_data_center',
    6: 'facility_neo_exchange',
  },
  cryo_extractor: {
    5: 'facility_cryo_refinery',
    6: 'facility_quantum_fab',
  },
};

export function getFacilityEvolvedName(def: Readonly<FacilityDef>, eraTier: EraLevel): string {
  const map = EVOLVED_NAMES[def.id];
  if (map) {
    for (let t = eraTier; t >= 1; t--) {
      const entry = map[t as EraLevel];
      if (entry) return entry.name;
    }
  }
  return def.name;
}

export function getFacilityEvolvedShortName(def: Readonly<FacilityDef>, eraTier: EraLevel): string {
  const map = EVOLVED_NAMES[def.id];
  if (map) {
    for (let t = eraTier; t >= 1; t--) {
      const entry = map[t as EraLevel];
      if (entry) return entry.shortName;
    }
  }
  return def.shortName;
}

export function getFacilityEvolvedSpriteId(def: Readonly<FacilityDef>, eraTier: EraLevel): string {
  if (eraTier <= def.unlockHqLevel) return def.spriteId;
  const map = EVOLVED_SPRITES[def.id];
  if (map) {
    for (let t = eraTier; t >= def.unlockHqLevel + 1; t--) {
      const candidate = map[t as EraLevel];
      if (candidate) return candidate;
    }
  }
  return def.spriteId;
}

/**
 * Era-appropriate upgrade cost to evolve a built facility from `targetTier - 1` -> `targetTier`.
 * Ensures wood, stone, fur, meat, scrap, ice, and cash all remain valuable across Eras 2..6.
 */
export function getFacilityEraUpgradeCost(
  def: Readonly<FacilityDef>,
  targetTier: EraLevel
): ItemCostMap {
  if (targetTier <= def.unlockHqLevel || targetTier > 6) {
    return {};
  }

  const kindMult =
    def.kind === 'vault'
      ? 1.25
      : def.kind === 'turret'
      ? 1.15
      : def.kind === 'shop' || def.kind === 'generator'
      ? 1.0
      : 0.85;

  const scale = (base: number): number => Math.max(1, Math.round(base * kindMult));
  const needsFur = def.kind === 'housing' || def.kind === 'tannery' || def.kind === 'totem';
  const needsMeat = def.kind === 'hearth' || def.id === 'hunter_lodge';

  const cost: Partial<Record<ItemId, number>> = {};

  if (targetTier === 2) {
    cost.wood = scale(85);
    cost.stone = scale(42);
    cost.cash = scale(320);
    if (needsFur) cost.fur = scale(14);
    if (needsMeat) cost.meat = scale(16);
  } else if (targetTier === 3) {
    cost.stone = scale(75);
    cost.scrap = scale(36);
    cost.cash = scale(1450);
    if (needsFur) cost.fur = scale(20);
    if (needsMeat) cost.meat = scale(22);
  } else if (targetTier === 4) {
    cost.stone = scale(115);
    cost.scrap = scale(140);
    cost.ice = scale(28);
    cost.cash = scale(7800);
  } else if (targetTier === 5) {
    cost.scrap = scale(440);
    cost.ice = scale(180);
    cost.cash = scale(36000);
    if (def.kind === 'generator' || def.kind === 'vault' || def.kind === 'turret') {
      cost.stone = scale(180);
    }
  } else {
    // targetTier === 6
    cost.stone = scale(260);
    cost.scrap = scale(880);
    cost.ice = scale(460);
    cost.cash = scale(95000);
  }

  return cost;
}

export function getFacilityTierStats(
  def: Readonly<FacilityDef>,
  eraTier: EraLevel,
  hasOperator = false
): FacilityTierStats {
  const clampedTier = Math.max(def.unlockHqLevel, Math.min(6, eraTier)) as EraLevel;
  const delta = Math.max(0, clampedTier - def.unlockHqLevel);

  const baseMaxHp =
    def.kind === 'turret'
      ? 160 + def.unlockHqLevel * 35
      : 100 + def.unlockHqLevel * 25;
  const maxHp = baseMaxHp + delta * 35;

  const isProdOrShop = def.kind === 'shop' || def.kind === 'vault' || def.kind === 'generator';
  const isTurret = def.kind === 'turret';
  const operatorCycleMult = hasOperator ? (isProdOrShop ? 1.45 : isTurret ? 1.35 : 1.0) : 1.0;
  const auraOpMult = hasOperator && !isProdOrShop && !isTurret ? 1.35 : 1.0;

  // Shop / Vault scaling
  const cashMult = 1 + delta * 0.55 + delta * delta * 0.12;
  const cashPerCycle = def.cashPerCycle ? Math.round(def.cashPerCycle * cashMult) : 0;
  const globalIncomeBonus = def.globalIncomeBonus
    ? def.globalIncomeBonus + delta * 0.04
    : 0;

  // Generator scaling + higher-era secondary yields
  const genMult = 1 + delta * 0.65;
  const woodPerCycle = def.woodPerCycle ? Math.max(1, Math.round(def.woodPerCycle * genMult)) : 0;
  const stonePerCycle = def.stonePerCycle ? Math.max(1, Math.round(def.stonePerCycle * genMult)) : 0;
  const meatPerCycle = def.meatPerCycle ? Math.max(1, Math.round(def.meatPerCycle * genMult)) : 0;
  const furPerCycle = def.furPerCycle ? Math.max(1, Math.round(def.furPerCycle * genMult)) : 0;
  let scrapPerCycle = def.scrapPerCycle ? Math.max(1, Math.round(def.scrapPerCycle * genMult)) : 0;
  const icePerCycle = def.icePerCycle ? Math.max(1, Math.round(def.icePerCycle * genMult)) : 0;
  let secondaryCashPerCycle = 0;

  if (def.id === 'stone_quarry' && clampedTier >= 3) {
    scrapPerCycle += Math.max(1, Math.round((clampedTier - 2) * 1.5));
  }
  if (def.id === 'hunter_lodge' && clampedTier >= 4) {
    secondaryCashPerCycle += (clampedTier - 3) * 36;
  }

  // Turret scaling (+35% fire rate & +35% damage when operated!)
  const baseRange = def.range ?? 0;
  const baseDamage = def.damage ?? 0;
  const baseCycle = def.cycleTime ?? 3;
  const range = isTurret ? baseRange + delta * 26 : baseRange;
  const damage = isTurret
    ? Math.round(baseDamage * (1 + delta * 0.45) * (hasOperator ? 1.35 : 1))
    : baseDamage;
  const cycleTime = isTurret
    ? (baseCycle * Math.max(0.55, 1 - delta * 0.08)) / (hasOperator ? 1.35 : 1)
    : baseCycle;

  // Support / Aura facility scaling (+35% bonus when operated!)
  const heatRadiusTiles = def.heatRadiusTiles
    ? (def.heatRadiusTiles + delta * 0.65) * auraOpMult
    : 0;
  const hearthAutoSpeedBonus =
    def.kind === 'hearth' ? (0.2 + delta * 0.04) * auraOpMult : 0;
  const coldResistBonus =
    def.kind === 'tannery'
      ? ((def.coldResistBonus ?? 0.15) + delta * 0.03) * auraOpMult
      : 0;
  const housingCrewAuraBonus =
    def.kind === 'housing' && clampedTier >= 2
      ? (clampedTier - 1) * 0.04 * auraOpMult
      : 0;
  const postAllySpeedBonus =
    def.kind === 'henchman' || def.kind === 'bodyguard'
      ? delta * 0.1 * auraOpMult
      : 0;
  const postAllyCombatBonus =
    def.kind === 'henchman' || def.kind === 'bodyguard'
      ? delta * 0.15 * auraOpMult
      : 0;
  const workshopHarvestBonus =
    def.kind === 'workshop'
      ? (delta * 0.05 + (hasOperator ? 0.08 : 0)) * (delta > 0 ? auraOpMult : 1)
      : 0;
  const totemFeverGainBonus =
    def.kind === 'totem'
      ? (delta * 0.06 + (hasOperator ? 0.1 : 0)) * (delta > 0 ? auraOpMult : 1)
      : 0;

  return {
    eraTier: clampedTier,
    delta,
    maxHp,
    cashPerCycle,
    globalIncomeBonus,
    woodPerCycle,
    stonePerCycle,
    meatPerCycle,
    furPerCycle,
    scrapPerCycle,
    icePerCycle,
    secondaryCashPerCycle,
    cycleTime,
    range,
    damage,
    heatRadiusTiles,
    hearthAutoSpeedBonus,
    coldResistBonus,
    housingCrewAuraBonus,
    postAllySpeedBonus,
    postAllyCombatBonus,
    workshopHarvestBonus,
    totemFeverGainBonus,
    operatorCycleMult,
  };
}

/** Human-readable concise performance summary for Inspect Card. */
export function describeFacilityTierPerformance(
  def: Readonly<FacilityDef>,
  stats: Readonly<FacilityTierStats>
): string {
  const parts: string[] = [];
  if (def.kind === 'shop' || def.kind === 'vault') {
    parts.push(`収益 +${stats.cashPerCycle}/回`);
    if (stats.globalIncomeBonus > 0) {
      parts.push(`全施設収益 +${Math.round(stats.globalIncomeBonus * 100)}%`);
    }
  } else if (def.kind === 'generator') {
    const mats: string[] = [];
    if (stats.woodPerCycle > 0) mats.push(`🪵${stats.woodPerCycle}`);
    if (stats.stonePerCycle > 0) mats.push(`🪨${stats.stonePerCycle}`);
    if (stats.meatPerCycle > 0) mats.push(`🥩${stats.meatPerCycle}`);
    if (stats.furPerCycle > 0) mats.push(`🧥${stats.furPerCycle}`);
    if (stats.scrapPerCycle > 0) mats.push(`⛏️${stats.scrapPerCycle}`);
    if (stats.icePerCycle > 0) mats.push(`🧊${stats.icePerCycle}`);
    if (stats.secondaryCashPerCycle > 0) mats.push(`💵${stats.secondaryCashPerCycle}`);
    parts.push(`生産 ${mats.join(' ')} / ${stats.cycleTime.toFixed(1)}s`);
  } else if (def.kind === 'turret') {
    parts.push(`火力 ${stats.damage} / 射程 ${Math.round(stats.range)} / 間隔 ${stats.cycleTime.toFixed(2)}s`);
  } else if (def.kind === 'hearth') {
    parts.push(`暖気 ${stats.heatRadiusTiles.toFixed(1)}マス / 自動速度 +${Math.round(stats.hearthAutoSpeedBonus * 100)}%`);
  } else if (def.kind === 'tannery') {
    parts.push(`全体防寒 +${Math.round(stats.coldResistBonus * 100)}%`);
  } else if (def.kind === 'housing') {
    if (stats.housingCrewAuraBonus > 0) {
      parts.push(`部下作業・移動 +${Math.round(stats.housingCrewAuraBonus * 100)}%`);
    } else {
      parts.push(`Era 1 人口枠 +${def.popCapBonus ?? 1}（Era 2+進化で部下強化オーラ）`);
    }
  } else if (def.kind === 'workshop') {
    parts.push(
      stats.workshopHarvestBonus > 0
        ? `採集パワー +${Math.round(stats.workshopHarvestBonus * 100)}%`
        : 'ボス強化解禁（進化で採集パワーUP）'
    );
  } else if (def.kind === 'totem') {
    parts.push(
      stats.totemFeverGainBonus > 0
        ? `ボスタイム上昇 +${Math.round(stats.totemFeverGainBonus * 100)}%`
        : '帝国文化の礎（進化でフィーバー加速）'
    );
  } else if (def.kind === 'henchman' || def.kind === 'bodyguard') {
    parts.push(
      stats.postAllySpeedBonus > 0
        ? `仲間速度 +${Math.round(stats.postAllySpeedBonus * 100)}% / 戦闘 +${Math.round(stats.postAllyCombatBonus * 100)}%`
        : '専用仲間詰所（進化で仲間性能UP）'
    );
  }
  return parts.join('・');
}
