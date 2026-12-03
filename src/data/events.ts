import type { ItemCostMap } from './items';
import type { EraLevel } from './stages/types';

export const WORLD_EVENT_IDS = ['caravan', 'aurora', 'thaw_hunt'] as const;
export type WorldEventId = (typeof WORLD_EVENT_IDS)[number];

export const CARAVAN_CHOICE_IDS = ['materials', 'cash', 'prod_boost'] as const;
export type CaravanChoiceId = (typeof CARAVAN_CHOICE_IDS)[number];

export interface WorldEventDef {
  readonly id: WorldEventId;
  readonly icon: string;
  readonly nameJa: string;
  readonly bannerJa: string;
  readonly durationSec: number;
  readonly accentColor: string;
}

export const WORLD_EVENTS: Readonly<Record<WorldEventId, WorldEventDef>> = {
  caravan: {
    id: 'caravan',
    icon: '🐪',
    nameJa: '交易キャラバン来訪',
    bannerJa: '🐪 交易キャラバンがHQ前に到着！近づくかタップして3択ボーナス受取',
    durationSec: 45,
    accentColor: '#f59e0b',
  },
  aurora: {
    id: 'aurora',
    icon: '🌌',
    nameJa: 'オーロラの夜',
    bannerJa: '🌌 オーロラの夜：フィーバー上昇2倍・全施設生産2倍・寒気軽減！',
    durationSec: 35,
    accentColor: '#34d399',
  },
  thaw_hunt: {
    id: 'thaw_hunt',
    icon: '🦌',
    nameJa: '雪解けの豊猟',
    bannerJa: '🦌 雪解けの豊猟：野生動物急増・採取量1.6倍・移動速度+15%！',
    durationSec: 40,
    accentColor: '#fbbf24',
  },
};

export interface CaravanOptionPreview {
  readonly id: CaravanChoiceId;
  readonly icon: string;
  readonly titleJa: string;
  readonly descJa: string;
  readonly items?: ItemCostMap;
  readonly cash?: number;
  readonly prodBoostSec?: number;
}

export function getCaravanOptionsForEra(era: EraLevel): readonly CaravanOptionPreview[] {
  const scale = Math.pow(2.1, Math.max(0, era - 1));
  const wood = Math.round(28 * scale);
  const stone = Math.round(18 * scale);
  const meat = Math.round(14 * scale);
  const fur = Math.round(10 * scale);
  const scrap = era >= 2 ? Math.round(16 * Math.pow(1.9, era - 2)) : 0;
  const ice = era >= 4 ? Math.round(12 * Math.pow(1.8, era - 4)) : 0;
  const items: ItemCostMap = {
    wood,
    stone,
    meat,
    fur,
    ...(scrap > 0 ? { scrap } : {}),
    ...(ice > 0 ? { ice } : {}),
  };

  const cashBonus = era === 1 ? 0 : Math.round(320 * Math.pow(3.1, era - 2));
  const parts = [
    `🪵${wood}`,
    `🪨${stone}`,
    `🥩${meat}`,
    `🧥${fur}`,
    ...(scrap > 0 ? [`⚙️${scrap}`] : []),
    ...(ice > 0 ? [`🧊${ice}`] : []),
  ];

  return [
    {
      id: 'materials',
      icon: '📦',
      titleJa: '不足資材 大量パック',
      descJa: parts.join(' '),
      items,
    },
    {
      id: 'cash',
      icon: era <= 3 ? '🪙' : '💵',
      titleJa: era === 1 ? '豊穣の肉＆毛皮パック' : '臨時 交易大金ボーナス',
      descJa:
        era === 1
          ? `🥩${meat * 2} 🧥${fur * 2}（原始時代の緊急食料＆防寒セット）`
          : `${era <= 3 ? '🪙' : '💵'} +${cashBonus.toLocaleString()} を即時獲得！`,
      cash: cashBonus,
      items: era === 1 ? { meat: meat * 2, fur: fur * 2 } : undefined,
    },
    {
      id: 'prod_boost',
      icon: '⚡',
      titleJa: '60秒 全施設生産1.8倍',
      descJa: '60秒間、すべての店舗・発電・生産施設の回転＆出力が1.8倍！',
      prodBoostSec: 60,
    },
  ];
}
