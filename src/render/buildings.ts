import type { SpriteAssetManager } from '../core/assets';
import { DOCTRINES } from '../data/doctrines';
import {
  getFacilityEvolvedShortName,
  getFacilityEvolvedSpriteId,
  getFacilityTierStats,
} from '../data/facilityUpgrades';
import { getItemDef, type CarryItemId, type ItemCostMap, type ItemId } from '../data/items';
import { getStage1HqDef } from '../data/stages/stage1_snowlot';
import type { FacilityDef } from '../data/stages/types';
import { computeEffectiveTowerStats, TOWER_BRANCH_META } from '../data/towers';
import { getFacilityWorldPos } from '../sim/facilityPos';
import {
  getEffectiveSectorCost,
  getSectorPadWorldPos,
  TILE_SIZE,
} from '../sim/grid';
import { getBonfireUpgradeCost, type FrozenSurvivorState } from '../sim/primitive';
import { getTotalItemCount } from '../sim/stack';
import {
  canUpgradeFacilityEra,
  getFacilityRepairCost,
  getPlayerToolTier,
  getRemainingCost,
  isFacilityOperated,
  isFacilityUnlockedNow,
  isHqUpgradeReadyToShow,
  isSectorVisibleNow,
} from '../sim/state';
import type {
  FacilityState,
  GameState,
  ObstacleState,
  ResourceNodeState,
  RivalCampState,
} from '../sim/types';
import { drawItemIconWorld } from './characters';
import { drawAnimatedCharacterSprite, drawManagedSprite, roundRectPath } from './spriteRenderer';

function computeCostProgress(cost: Readonly<ItemCostMap>, paid: Readonly<Partial<Record<ItemId, number>>>): number {
  let total = 0;
  let done = 0;
  for (const [k, req] of Object.entries(cost)) {
    if (typeof req !== 'number' || req <= 0) continue;
    total += req;
    done += Math.min(req, paid[k as ItemId] ?? 0);
  }
  return total > 0 ? done / total : 1;
}

function getAvailableItemCount(state: Readonly<GameState>, itemId: ItemId): number {
  if (itemId === 'cash') return state.inventory.cash;
  return getTotalItemCount(state.inventory, state.player.carriedStack, itemId as CarryItemId);
}

export function drawConstructionPads(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>
): void {
  const pulse = 1 + Math.sin(state.time * 4.2) * 0.03;

  // Adjacent locked territory sectors (strictly guided: East sector at Step 4, all at Step 7+)
  for (const sector of state.grid.sectors) {
    if (!isSectorVisibleNow(state, sector)) continue;
    const cost = getEffectiveSectorCost(state.grid, sector);
    const paid = state.grid.sectorPaid[sector.id] ?? {};
    const rem = getRemainingCost(cost, paid);
    const progress = computeCostProgress(cost, paid);
    const pad = getSectorPadWorldPos(state.grid, sector);
    drawSinglePad(
      ctx,
      state,
      pad.x,
      pad.y,
      `🔒 ${sector.name}`,
      rem,
      progress,
      pulse,
      '#0284c7',
      'sector'
    );
  }

  // Unlocked unbuilt facility pads + Damaged facility repair pads
  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    const pos = getFacilityWorldPos(state, def);
    if (fs.built) {
      if (fs.damaged) {
        const repairCost = getFacilityRepairCost(def);
        const rem = getRemainingCost(repairCost, fs.repairPaid);
        const progress = computeCostProgress(repairCost, fs.repairPaid);
        const shortName = getFacilityEvolvedShortName(def, fs.eraTier);
        drawSinglePad(ctx, state, pos.padX, pos.padY, `🔧 修復:${shortName}`, rem, progress, pulse, '#ea580c', 'facility');
      }
      continue;
    }
    if (!isFacilityUnlockedNow(state, def)) continue;
    const rem = getRemainingCost(def.cost, fs.paid);
    const progress = computeCostProgress(def.cost, fs.paid);
    drawSinglePad(ctx, state, pos.padX, pos.padY, def.shortName, rem, progress, pulse, def.color, 'facility');
  }

  // Era 1 Bonfire Upgrade Pad (Lv 1 -> Lv 5, unmistakable label from Step 6+)
  if (
    state.hqLevel === 1 &&
    state.primitive.tutorialStep >= 6 &&
    state.primitive.bonfireLevel < 5
  ) {
    const bonfireCost = getBonfireUpgradeCost(state.primitive.bonfireLevel);
    if (bonfireCost) {
      const rem = getRemainingCost(bonfireCost, state.primitive.bonfirePaid);
      const progress = computeCostProgress(bonfireCost, state.primitive.bonfirePaid);
      const nextLv = state.primitive.bonfireLevel + 1;
      drawSinglePad(
        ctx,
        state,
        state.stage.hqPadX,
        state.stage.hqPadY,
        nextLv === 2 ? '🔥 焚き火 Lv.2（ここに立つ）' : `🔥 焚き火 Lv.${nextLv}`,
        rem,
        progress,
        pulse,
        '#f97316',
        'hq'
      );
    }
  } else if (state.eraBoss.phase === 'retreated') {
    const remEmpty = {};
    drawSinglePad(
      ctx,
      state,
      state.stage.hqPadX,
      state.stage.hqPadY,
      '⚔️ 時代ボスへ再挑戦',
      remEmpty,
      1,
      pulse,
      '#ef4444',
      'hq'
    );
  } else if (isHqUpgradeReadyToShow(state)) {
    // HQ Era Upgrade Pad (Era 1..5 -> Next Era; Era 6 -> Crown Monument Victory!)
    const hqDef = getStage1HqDef(state.hqLevel);
    const isMonument = state.hqLevel >= state.stage.hqEras.length;
    const nextDef = isMonument ? hqDef : getStage1HqDef((state.hqLevel + 1) as typeof state.hqLevel);
    const rem = getRemainingCost(hqDef.upgradeCost, state.hqPaid);
    const progress = computeCostProgress(hqDef.upgradeCost, state.hqPaid);
    drawSinglePad(
      ctx,
      state,
      state.stage.hqPadX,
      state.stage.hqPadY,
      isMonument
        ? '👑 王冠モニュメント（帝国完成）'
        : `👑 Era ${nextDef.level} ${nextDef.eraName}`,
      rem,
      progress,
      pulse,
      '#eab308',
      'hq'
    );
  }
}

interface CostSegment {
  readonly icon: string;
  readonly text: string;
  readonly enough: boolean;
}

function drawSinglePad(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>,
  x: number,
  y: number,
  label: string,
  rem: Partial<Record<ItemId, number>>,
  progress: number,
  pulse: number,
  accent: string,
  kind: 'facility' | 'hq' | 'sector'
): void {
  const isHq = kind === 'hq';
  const isSector = kind === 'sector';
  const boxW = (isHq ? TILE_SIZE * 1.35 : TILE_SIZE * 0.92) * pulse;
  const boxH = (isHq ? TILE_SIZE * 1.1 : TILE_SIZE * 0.92) * pulse;

  ctx.save();
  ctx.translate(x, y);

  // Square tile-aligned build/unlock pad
  ctx.fillStyle = isHq
    ? 'rgba(254, 240, 138, 0.30)'
    : isSector
    ? 'rgba(186, 230, 253, 0.42)'
    : 'rgba(255, 255, 255, 0.34)';
  roundRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 8);
  ctx.fill();

  ctx.strokeStyle = isHq ? '#f59e0b' : accent;
  ctx.lineWidth = 2.8;
  ctx.setLineDash([7, 5]);
  roundRectPath(ctx, -boxW / 2, -boxH / 2, boxW, boxH, 8);
  ctx.stroke();
  ctx.setLineDash([]);

  // Bottom progress bar inside square tile when partially paid
  if (progress > 0) {
    const barW = boxW - 10;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    roundRectPath(ctx, -barW / 2, boxH / 2 - 9, barW, 5, 3);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    roundRectPath(ctx, -barW / 2, boxH / 2 - 9, Math.max(4, barW * progress), 5, 3);
    ctx.fill();
  }

  // Build color-coded have/need cost segments (e.g. 🪵 3/8 -> red when short, green when ready)
  const segments: CostSegment[] = [];
  for (const itemId of ['wood', 'stone', 'meat', 'fur', 'scrap', 'ice', 'cash'] as const) {
    const need = rem[itemId];
    if (need && need > 0) {
      const have = getAvailableItemCount(state, itemId);
      segments.push({
        icon: getItemDef(itemId).icon,
        text: `${Math.min(have, need)}/${need}`,
        enough: have >= need,
      });
    }
  }

  ctx.font = '800 11px "Noto Sans JP", system-ui, sans-serif';
  const labelW = ctx.measureText(label).width;
  ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
  let segTotalW = 0;
  const segWidths = segments.map((seg) => {
    const w = ctx.measureText(`${seg.icon}${seg.text}`).width;
    segTotalW += w;
    return w;
  });
  if (segments.length > 1) segTotalW += (segments.length - 1) * 10;

  const cardW = Math.max(94, Math.max(labelW, segTotalW) + 22);
  ctx.fillStyle = isHq
    ? 'rgba(30, 27, 75, 0.90)'
    : isSector
    ? 'rgba(12, 74, 110, 0.88)'
    : 'rgba(15, 23, 42, 0.88)';
  ctx.strokeStyle = isHq ? '#facc15' : isSector ? '#7dd3fc' : 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -cardW / 2, -26, cardW, 40, 9);
  ctx.fill();
  ctx.stroke();

  ctx.font = '800 11px "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = isHq ? '#fef08a' : isSector ? '#e0f2fe' : '#f8fafc';
  ctx.fillText(label, 0, -10);

  if (segments.length === 0) {
    ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
    ctx.fillStyle = '#4ade80';
    ctx.fillText('完成！', 0, 7);
  } else {
    ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'left';
    let curX = -segTotalW / 2;
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      ctx.fillStyle = seg.enough ? '#4ade80' : '#f87171';
      ctx.fillText(`${seg.icon}${seg.text}`, curX, 7);
      curX += segWidths[i] + 10;
    }
  }

  ctx.restore();
}

export function drawHq(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  state: Readonly<GameState>
): void {
  const { hqX, hqY } = state.stage;
  const hqDef = getStage1HqDef(state.hqLevel);
  const pop = 1 + Math.sin(state.hqPopAnim * Math.PI) * 0.16;
  const domPath = state.hqLevel >= 2 ? state.empire.dominantPath : null;
  const domDef = domPath ? DOCTRINES[domPath] : null;

  ctx.save();
  ctx.translate(hqX, hqY);
  ctx.scale(pop, pop);

  // Empire Doctrine themed ground emblem ring
  if (domDef) {
    const pulse = 1 + Math.sin(state.time * 3.5) * 0.04;
    ctx.strokeStyle = domDef.themeColor;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.ellipse(0, 18, 92 * pulse, 52 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Soft ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 74, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw Nano-Banana 6-Era miniature diorama sprite!
  const drew = drawManagedSprite(ctx, assets, hqDef.spriteId, {
    x: 0,
    y: 22,
    scale: 1,
  });

  if (!drew) {
    ctx.fillStyle = hqDef.wallColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -50, -60, 100, 76, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hqDef.roofColor;
    roundRectPath(ctx, -58, -76, 116, 26, 8);
    ctx.fill();
    ctx.stroke();
  }

  // 5-Path Empire Flanking Decorations around HQ!
  if (domDef) {
    const drewDecorL = drawManagedSprite(ctx, assets, domDef.spriteId, { x: -88, y: 12, scale: 0.72 });
    const drewDecorR = drawManagedSprite(ctx, assets, domDef.spriteId, { x: 88, y: 12, scale: 0.72 });
    if (!drewDecorL || !drewDecorR) {
      for (const side of [-1, 1] as const) {
        const dx = side * 84;
        ctx.save();
        ctx.translate(dx, 10);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-3, -44, 6, 44);
        ctx.fillStyle = domDef.themeColor;
        ctx.strokeStyle = domDef.accentColor;
        ctx.lineWidth = 2;
        if (domPath === 'commerce') {
          roundRectPath(ctx, -18, -56, 36, 22, 6);
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'combat') {
          ctx.beginPath();
          ctx.moveTo(0, -52);
          ctx.lineTo(side * 28, -42);
          ctx.lineTo(0, -30);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'industry') {
          roundRectPath(ctx, -10, -52, 20, 34, 4);
          ctx.fill();
          ctx.stroke();
        } else if (domPath === 'science') {
          ctx.beginPath();
          ctx.arc(0, -44, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // culture: glowing lantern/statue orb
          ctx.beginPath();
          ctx.arc(0, -44, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.font = '700 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(domDef.icon, 0, -39);
        ctx.restore();
      }
    }
  }

  // Era 1 shows Bonfire Lv + live Fuel gauge (plus explicit Lv.2 upgrade hint at Step 6!)
  if (state.hqLevel === 1) {
    const fuel = Math.max(0, Math.min(100, state.primitive.bonfireFuel));
    const low = fuel < 28;
    const isLv2Prompt = state.primitive.tutorialStep === 6 && state.primitive.bonfireLevel === 1;
    const badgeY = -102;
    const labelTxt = isLv2Prompt
      ? '🔥 焚き火 Lv.1（下でLv.2！）'
      : `🔥 焚き火 Lv.${state.primitive.bonfireLevel}`;
    ctx.font = '900 10px "Noto Sans JP", system-ui, sans-serif';
    const tw = Math.max(84, ctx.measureText(labelTxt).width + 18);
    ctx.fillStyle = low
      ? 'rgba(127, 29, 29, 0.88)'
      : isLv2Prompt
      ? 'rgba(154, 52, 18, 0.90)'
      : 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = low ? '#f87171' : isLv2Prompt ? '#fde047' : '#fb923c';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -tw / 2, badgeY, tw, 24, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = low ? '#fecaca' : isLv2Prompt ? '#fef08a' : '#fed7aa';
    ctx.textAlign = 'center';
    ctx.fillText(labelTxt, 0, badgeY + 10.5);

    // Mini fuel bar
    const bw = tw - 12;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRectPath(ctx, -bw / 2, badgeY + 15, bw, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = low ? '#ef4444' : fuel < 55 ? '#f59e0b' : '#4ade80';
    roundRectPath(ctx, -bw / 2, badgeY + 15, Math.max(3, (bw * fuel) / 100), 5, 2.5);
    ctx.fill();
  } else {
    const badgeY = state.hqLevel >= 6 ? -156 : -106;
    const tagText = `Era ${hqDef.level}`;
    ctx.font = '900 10.5px system-ui, sans-serif';
    const tw = 52;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = domDef ? domDef.accentColor : '#facc15';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -tw / 2, badgeY, tw, 18, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.textAlign = 'center';
    ctx.fillText(tagText, 0, badgeY + 12.5);
  }

  ctx.restore();
}

export function drawFrozenSurvivor(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  surv: Readonly<FrozenSurvivorState>,
  time: number
): void {
  const shiver = Math.sin(time * 24 + surv.x) * (1.8 * (1 - surv.thawProgress));
  ctx.save();
  ctx.translate(surv.x + shiver, surv.y);

  // Ice block glow base
  ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  // Draw single front-facing chibi frame cleanly (no ctx.filter — avoids Android Skia GPU artifacts)
  const drew = drawAnimatedCharacterSprite(ctx, assets, surv.allyId, {
    x: 0,
    y: 4,
    scale: 0.95,
    facingVisual: 1,
    moveAngle: Math.PI / 2,
    walkPhase: 0,
    moveRatio: 0,
  });

  if (!drew) {
    ctx.fillStyle = '#93c5fd';
    ctx.beginPath();
    ctx.arc(0, -16, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Translucent crystalline ice shell & diagonal specular glints around survivor
  const iceAlpha = Math.max(0.18, 0.56 * (1 - surv.thawProgress * 0.78));
  ctx.fillStyle = `rgba(125, 211, 252, ${iceAlpha.toFixed(2)})`;
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.94)';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -18, -39, 36, 45, 10);
  ctx.fill();
  ctx.stroke();

  // Crystalline diagonal ice shine lines
  ctx.strokeStyle = `rgba(255, 255, 255, ${(iceAlpha * 1.15).toFixed(2)})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -31);
  ctx.lineTo(-4, -20);
  ctx.moveTo(4, -33);
  ctx.lineTo(12, -23);
  ctx.stroke();

  // Floating help / thaw pill
  const thawing = surv.thawProgress > 0.02;
  const label = thawing ? `🔥 解凍中 ${Math.round(surv.thawProgress * 100)}%` : `🧊 助けて！(${surv.name})`;
  ctx.font = '800 10px "Noto Sans JP", system-ui, sans-serif';
  const tw = Math.max(76, ctx.measureText(label).width + 14);
  ctx.fillStyle = thawing ? 'rgba(154, 52, 18, 0.9)' : 'rgba(12, 74, 110, 0.88)';
  ctx.strokeStyle = thawing ? '#fb923c' : '#7dd3fc';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -tw / 2, -62, tw, thawing ? 22 : 18, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.fillText(label, 0, -49.5);

  if (thawing) {
    const bw = tw - 12;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    roundRectPath(ctx, -bw / 2, -45, bw, 4, 2);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    roundRectPath(ctx, -bw / 2, -45, Math.max(3, bw * surv.thawProgress), 4, 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawEraFoundationAccent(
  ctx: CanvasRenderingContext2D,
  eraTier: number,
  time: number
): void {
  if (eraTier === 2) {
    // Ancient dressed limestone plinth + bronze corners
    ctx.fillStyle = '#d6cfc2';
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -40, 6, 80, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(-37, 8, 6, 10);
    ctx.fillRect(31, 8, 6, 10);
  } else if (eraTier === 3) {
    // Medieval stone parapet + waving royal pennant
    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -42, 6, 84, 15, 5);
    ctx.fill();
    ctx.stroke();
    // Pennant pole on left corner
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-36, 6);
    ctx.lineTo(-36, -34);
    ctx.stroke();
    const wave = Math.sin(time * 4) * 2.5;
    ctx.fillStyle = '#1d4ed8';
    ctx.beginPath();
    ctx.moveTo(-35, -34);
    ctx.lineTo(-17, -29 + wave);
    ctx.lineTo(-35, -24);
    ctx.closePath();
    ctx.fill();
  } else if (eraTier === 4) {
    // Early-Modern red brick foundation + brass steam pipe
    ctx.fillStyle = '#9a3412';
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -43, 6, 86, 15, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fdba74';
    ctx.fillRect(-38, 10, 76, 2.5);
    // Brass steam exhaust pipe
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, 31, -28, 7, 36, 3);
    ctx.fill();
    ctx.stroke();
  } else if (eraTier === 5) {
    // Modern dark titanium pedestal + glowing cyan neon strip
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -44, 5, 88, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    roundRectPath(ctx, -38, 11, 76, 3.5, 2);
    ctx.fill();
  } else if (eraTier >= 6) {
    // Near-Future golden-cyan holographic base rim + orbiting sparkles
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -46, 5, 92, 16, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 13, 47, 15, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 2; i++) {
      const a = time * 2.2 + i * Math.PI;
      const sx = Math.cos(a) * 44;
      const sy = 12 + Math.sin(a) * 13;
      ctx.fillStyle = i === 0 ? '#fde047' : '#67e8f9';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawFacilityBuilding(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  state: Readonly<GameState>,
  def: Readonly<FacilityDef>,
  fs: Readonly<FacilityState>,
  showLabel = false,
  showTurretRange = false,
  isSelected = false
): void {
  const pos = getFacilityWorldPos(state, def);
  const hasOperator = isFacilityOperated(state, def.id);
  const tierStats = getFacilityTierStats(def, fs.eraTier, hasOperator);
  const effectiveTower =
    def.kind === 'turret'
      ? computeEffectiveTowerStats(tierStats, fs.towerBranch, fs.towerLevel)
      : null;
  const time = state.time;
  const pop = 1 + Math.sin(fs.buildPopAnim * Math.PI) * 0.22;

  ctx.save();
  ctx.translate(pos.x, pos.y);

  // Subtle Tower-Defense turret coverage ring during incoming/active raids or selection
  if (def.kind === 'turret' && !fs.damaged && (showTurretRange || isSelected) && effectiveTower && effectiveTower.range > 0) {
    const branchColor = fs.towerBranch ? TOWER_BRANCH_META[fs.towerBranch].color : '#38bdf8';
    ctx.save();
    ctx.fillStyle = fs.towerBranch === 'frost' ? 'rgba(56, 189, 248, 0.08)' : fs.towerBranch === 'sniper' ? 'rgba(244, 63, 94, 0.06)' : fs.towerBranch === 'rapid' ? 'rgba(250, 204, 21, 0.06)' : 'rgba(56, 189, 248, 0.06)';
    ctx.strokeStyle = branchColor;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, effectiveTower.range, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Highlight ring when facility inspect card is open
  if (isSelected) {
    const selPulse = 0.72 + Math.sin(time * 6) * 0.28;
    ctx.save();
    ctx.globalAlpha = selPulse;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 14, 52, 24, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.scale(pop, pop);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 46, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  const prevAlpha = ctx.globalAlpha;
  if (fs.damaged) {
    ctx.globalAlpha = 0.45;
  }

  if (fs.eraTier > def.unlockHqLevel) {
    drawEraFoundationAccent(ctx, fs.eraTier, time);
  }

  const spriteId = getFacilityEvolvedSpriteId(def, fs.eraTier);
  const drew = drawManagedSprite(ctx, assets, spriteId, {
    x: 0,
    y: 16,
    hitFlash: fs.flashTimer > 0.4,
  });

  if (!drew) {
    // Stylized 2.5D miniature fallback per facility kind
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;

    if (def.kind === 'turret') {
      // Watchtower + rotating barrel
      ctx.fillStyle = '#78350f';
      roundRectPath(ctx, -20, -34, 40, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, -34, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.translate(0, -34);
      ctx.rotate(fs.turretAngle);
      ctx.fillStyle = def.accent;
      roundRectPath(ctx, 0, -5, 26, 10, 4);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      // Base body
      ctx.fillStyle = '#f8fafc';
      roundRectPath(ctx, -36, -42, 72, 54, 10);
      ctx.fill();
      ctx.stroke();
      // Roof / Awning
      ctx.fillStyle = def.color;
      roundRectPath(ctx, -42, -56, 84, 24, 9);
      ctx.fill();
      ctx.stroke();
      // Glowing shop window
      ctx.fillStyle = fs.flashTimer > 0 ? '#fef08a' : '#fde047';
      roundRectPath(ctx, -24, -26, 24, 18, 4);
      ctx.fill();
      ctx.stroke();
      // Door
      ctx.fillStyle = def.accent;
      roundRectPath(ctx, 6, -24, 18, 34, 4);
      ctx.fill();
      ctx.stroke();
      // Subtle animated roof puff / shine
      if (def.kind === 'vault' || def.kind === 'shop') {
        const bob = Math.sin(time * 4 + pos.x) * 2.5;
        ctx.font = '700 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(def.kind === 'vault' ? '👑' : '✨', 0, -64 + bob);
      }
    }
  }

  ctx.globalAlpha = prevAlpha;

  // Rotating turret module overlay & branch badge (zero ctx.filter)
  if (def.kind === 'turret' && !fs.damaged) {
    const branch = fs.towerBranch;
    const branchMeta = branch ? TOWER_BRANCH_META[branch] : null;
    ctx.save();
    ctx.translate(0, -34);
    ctx.rotate(fs.turretAngle);
    if (branch === 'rapid') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -6, 24, 4);
      ctx.fillRect(0, 2, 24, 4);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(6, -5, 18, 2.5);
      ctx.fillRect(6, 2.5, 18, 2.5);
    } else if (branch === 'frost') {
      ctx.fillStyle = '#0284c7';
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(24, 0);
      ctx.lineTo(0, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (branch === 'sniper') {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, -3.5, 34, 7);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(10, -1.5, 24, 3);
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(34, 0);
      ctx.lineTo(84, 0);
      ctx.stroke();
    }
    if (fs.muzzleFlashTimer > 0) {
      const mColor = branch === 'frost' ? '#7dd3fc' : branch === 'sniper' ? '#fda4af' : '#fef08a';
      ctx.fillStyle = mColor;
      ctx.beginPath();
      ctx.arc(branch === 'sniper' ? 36 : 26, 0, 7 * (fs.muzzleFlashTimer / 0.22), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (branchMeta) {
      const tLbl = `${branchMeta.icon}Lv${fs.towerLevel}`;
      ctx.font = '900 9px "Noto Sans JP", system-ui, sans-serif';
      const ttw = ctx.measureText(tLbl).width + 8;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = branchMeta.color;
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, -ttw / 2, -74, ttw, 14, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = branchMeta.color;
      ctx.textAlign = 'center';
      ctx.fillText(tLbl, 0, -64);
    }
  }

  // Era Evolution Tier badge (★E2..E6) when upgraded beyond base unlock Era
  if (fs.eraTier > def.unlockHqLevel && !fs.damaged) {
    const tierColors: Record<number, { bg: string; stroke: string; text: string }> = {
      2: { bg: '#451a03', stroke: '#f59e0b', text: '#fde68a' },
      3: { bg: '#1e3a8a', stroke: '#93c5fd', text: '#eff6ff' },
      4: { bg: '#7c2d12', stroke: '#fdba74', text: '#ffedd5' },
      5: { bg: '#0f172a', stroke: '#38bdf8', text: '#bae6fd' },
      6: { bg: '#422006', stroke: '#facc15', text: '#fef08a' },
    };
    const tc = tierColors[fs.eraTier] ?? tierColors[2];
    const badgeLbl = `★E${fs.eraTier}`;
    ctx.font = '900 9.5px "Noto Sans JP", system-ui, sans-serif';
    const btw = ctx.measureText(badgeLbl).width + 8;
    ctx.fillStyle = tc.bg;
    ctx.strokeStyle = tc.stroke;
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, 26 - btw / 2, -60, btw, 15, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tc.text;
    ctx.textAlign = 'center';
    ctx.fillText(badgeLbl, 26, -49.5);
  }

  // Subtle pulsing ⬆️ badge when player can afford an Era Upgrade right now
  if (!fs.damaged && canUpgradeFacilityEra(state, def.id).ok) {
    const upY = -58 + Math.sin(time * 5.2 + pos.x * 0.05) * 2.2;
    ctx.fillStyle = '#15803d';
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, -38, upY, 20, 16, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('⬆️', -28, upY + 11.5);
  }

  // Dedicated operator resident indicator
  if (hasOperator && !fs.damaged) {
    ctx.fillStyle = '#065f46';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(32, 6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 9.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ecfdf5';
    ctx.fillText('🏪', 32, 9.5);
  }

  // Damaged badge or live HP bar when taking raid damage
  if (fs.damaged) {
    ctx.font = '900 10px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const brokenLbl = '💥 破損・要修復';
    const bw = ctx.measureText(brokenLbl).width + 12;
    ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
    ctx.strokeStyle = '#fca5a5';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -bw / 2, -62, bw, 17, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef2f2';
    ctx.fillText(brokenLbl, 0, -49.5);
  } else if (fs.hp < fs.maxHp) {
    const ratio = Math.max(0, Math.min(1, fs.hp / Math.max(1, fs.maxHp)));
    const barW = 54;
    const barY = -58;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    roundRectPath(ctx, -barW / 2 - 1.5, barY - 1.5, barW + 3, 7.5, 3);
    ctx.fill();
    ctx.fillStyle = ratio > 0.55 ? '#4ade80' : ratio > 0.25 ? '#f59e0b' : '#ef4444';
    roundRectPath(ctx, -barW / 2, barY, Math.max(2, barW * ratio), 4.5, 2);
    ctx.fill();

    if (fs.underAttackTimer > 0) {
      const pulse = 0.72 + Math.sin(time * 10) * 0.28;
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.font = '900 9.5px "Noto Sans JP", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 2.6;
      ctx.strokeText('⚔️ 防衛せよ！', 0, barY - 5);
      ctx.fillText('⚔️ 防衛せよ！', 0, barY - 5);
      ctx.restore();
    }
  }

  // Show facility label only when player is nearby or facility is selected
  if (showLabel) {
    const evolvedShort = getFacilityEvolvedShortName(def, fs.eraTier);
    ctx.font = '800 10px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = Math.max(64, ctx.measureText(evolvedShort).width + 12);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundRectPath(ctx, -tw / 2, 18, tw, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(evolvedShort, 0, 29.5);
  }

  ctx.restore();
}

export function drawFacilityPile(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  fs: Readonly<FacilityState>,
  time: number,
  hqLevel = 1
): void {
  ctx.save();
  ctx.translate(fs.cashPileX, fs.cashPileY);
  const bob = Math.sin(time * 5) * 2;

  if (fs.pendingCash >= 1) {
    const stacks = Math.min(8, Math.max(1, Math.ceil(fs.pendingCash / 12)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'cash', (i % 2) * 8 - 4, -i * 4 + bob, 1.0, hqLevel);
    }
    ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    const lbl = `${hqLevel <= 3 ? '🪙' : '💵'}${Math.floor(fs.pendingCash)}`;
    ctx.strokeText(lbl, 0, -stacks * 4 - 8);
    ctx.fillStyle = hqLevel <= 3 ? '#fde047' : '#4ade80';
    ctx.fillText(lbl, 0, -stacks * 4 - 8);
  }

  if (fs.pendingWood >= 1) {
    const stacks = Math.min(6, Math.max(1, Math.ceil(fs.pendingWood / 3)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'wood', 0, -i * 4.5 + bob, 1.0);
    }
  }
  if (fs.pendingStone >= 1) {
    const stacks = Math.min(6, Math.max(1, Math.ceil(fs.pendingStone / 3)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'stone', 0, -i * 4.5 + bob, 1.0);
    }
  }
  if (fs.pendingMeat >= 1) {
    const stacks = Math.min(5, Math.max(1, Math.ceil(fs.pendingMeat / 2)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'meat', -5, -i * 4.5 + bob, 0.95);
    }
  }
  if (fs.pendingFur >= 1) {
    const stacks = Math.min(5, Math.max(1, Math.ceil(fs.pendingFur / 2)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'fur', 6, -i * 4.5 + bob, 0.95);
    }
  }
  if (fs.pendingScrap >= 1) {
    const stacks = Math.min(6, Math.max(1, Math.ceil(fs.pendingScrap / 3)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'scrap', -4, -i * 4.5 + bob, 1.0);
    }
  }
  if (fs.pendingIce >= 1) {
    const stacks = Math.min(6, Math.max(1, Math.ceil(fs.pendingIce / 3)));
    for (let i = 0; i < stacks; i++) {
      drawItemIconWorld(ctx, assets, 'ice', 5, -i * 4.5 + bob, 1.0);
    }
  }

  ctx.restore();
}

export function drawResourceNode(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  node: Readonly<ResourceNodeState>,
  state: Readonly<GameState>
): void {
  const prof = state.stage.nodeProfiles[node.kind];
  const playerTier = getPlayerToolTier(state);
  const locked = playerTier < node.requiredTier;

  ctx.save();
  ctx.translate(node.x, node.y);

  // Respawning stump + slow respawn progress ring
  if (node.respawnTimer > 0) {
    const ratio = 1 - node.respawnTimer / Math.max(1, node.maxRespawn);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.30)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 18, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.font = '800 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#334155';
    ctx.fillText(`${Math.ceil(node.respawnTimer)}s`, 0, 3);
    ctx.restore();
    return;
  }

  const shakeX = node.hitShake > 0 ? Math.sin(state.time * 55) * node.hitShake * 4 : 0;
  ctx.translate(shakeX, 0);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 8, prof.radius * 0.9, prof.radius * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  const drew = drawManagedSprite(ctx, assets, prof.spriteId, {
    x: 0,
    y: 8,
    alpha: locked ? 0.85 : 1,
  });

  if (!drew) {
    ctx.fillStyle = prof.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    const r = prof.radius;
    roundRectPath(ctx, -r * 0.85, -r * 1.15, r * 1.7, r * 1.3, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundRectPath(ctx, -r * 0.72, -r * 1.02, r * 1.44, r * 0.35, 4);
    ctx.fill();
  }

  // Damage bar when partially harvested
  if (node.hp < node.maxHp) {
    const bw = 34;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    roundRectPath(ctx, -bw / 2, -prof.radius - 16, bw, 5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-bw / 2 + 1, -prof.radius - 15, (bw - 2) * (node.hp / node.maxHp), 3);
  }

  // Compact Tool Tier Lock badge (only when player is moderately near or recently warned)
  if (locked) {
    const dPlayer = Math.hypot(state.player.x - node.x, state.player.y - node.y);
    if (dPlayer < 260 || node.lockedWarnTimer > 0) {
      const pulse = node.lockedWarnTimer > 0 ? 1.14 : 1;
      ctx.save();
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(127, 29, 29, 0.84)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -20, -prof.radius - 22, 40, 15, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef2f2';
      ctx.fillText(`🔒T${node.requiredTier}`, 0, -prof.radius - 11.5);
      ctx.restore();
    }
  }

  ctx.restore();
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  obs: Readonly<ObstacleState>,
  state: Readonly<GameState>
): void {
  if (obs.cleared) return;
  const prof = state.stage.obstacleProfiles[obs.kind];
  const locked = getPlayerToolTier(state) < obs.requiredTier;
  const hpRatio = Math.max(0.25, obs.hp / obs.maxHp);
  const shakeX = obs.hitShake > 0 ? Math.sin(state.time * 55) * obs.hitShake * 5 : 0;

  ctx.save();
  ctx.translate(obs.x + shakeX, obs.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.20)';
  ctx.beginPath();
  ctx.ellipse(0, 10, obs.radius * 0.95, obs.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  const scale = 0.72 + hpRatio * 0.28;
  const drew = drawManagedSprite(ctx, assets, prof.spriteId, {
    x: 0,
    y: 12,
    scale,
  });

  if (!drew) {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.fillStyle = prof.color;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    if (obs.kind === 'snow_pile') {
      ctx.beginPath();
      ctx.ellipse(0, 0, obs.radius * 0.95, obs.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (obs.kind === 'rubble') {
      roundRectPath(ctx, -obs.radius * 0.85, -obs.radius * 0.65, obs.radius * 1.7, obs.radius * 1.15, 10);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-obs.radius * 0.85, 8);
      ctx.lineTo(-obs.radius * 0.4, -obs.radius * 0.95);
      ctx.lineTo(0, -obs.radius * 0.35);
      ctx.lineTo(obs.radius * 0.3, -obs.radius * 1.05);
      ctx.lineTo(obs.radius * 0.85, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Show HP bar while clearing, or compact lock pill when nearby
  if (obs.hp < obs.maxHp) {
    const bw = 46;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    roundRectPath(ctx, -bw / 2, -obs.radius - 12, bw, 6.5, 3);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(-bw / 2 + 1, -obs.radius - 11, (bw - 2) * (obs.hp / obs.maxHp), 4.5);
  } else if (locked) {
    const dPlayer = Math.hypot(state.player.x - obs.x, state.player.y - obs.y);
    if (dPlayer < 260 || obs.lockedWarnTimer > 0) {
      ctx.fillStyle = 'rgba(127, 29, 29, 0.84)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.2;
      roundRectPath(ctx, -20, -obs.radius - 14, 40, 15, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 9.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef2f2';
      ctx.fillText(`🔒T${obs.requiredTier}`, 0, -obs.radius - 3.5);
    }
  }

  ctx.restore();
}

export function drawRivalCamp(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  camp: Readonly<RivalCampState>,
  state: Readonly<GameState>
): void {
  const def = state.stage.rivalCamps.find((c) => c.id === camp.id);
  if (!def) return;

  ctx.save();
  ctx.translate(camp.x, camp.y);

  // Subtle territory danger ring
  ctx.strokeStyle = camp.cleared ? 'rgba(34, 197, 94, 0.25)' : 'rgba(239, 68, 68, 0.26)';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, def.aggroRadius * 0.52, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const campSpriteId = state.hqLevel === 1 ? 'env_rival_camp_era1' : def.spriteId;
  const drew = drawManagedSprite(ctx, assets, campSpriteId, {
    x: 0,
    y: 12,
    alpha: camp.cleared ? 0.45 : 1,
  });

  if (!drew) {
    ctx.globalAlpha = camp.cleared ? 0.45 : 1;
    ctx.fillStyle = '#581c87';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-36, 12);
    ctx.lineTo(0, -44);
    ctx.lineTo(36, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Ultra-compact zone badge
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const lbl = camp.cleared ? `✅ ${Math.ceil(camp.respawnTimer)}s` : `⚠️ Z${def.zone}`;
  const tw = Math.max(44, ctx.measureText(lbl).width + 10);
  ctx.fillStyle = camp.cleared ? 'rgba(20, 83, 45, 0.78)' : 'rgba(127, 29, 29, 0.78)';
  roundRectPath(ctx, -tw / 2, 14, tw, 15, 5);
  ctx.fill();
  ctx.fillStyle = '#fef2f2';
  ctx.fillText(lbl, 0, 25);

  ctx.restore();
}

export function drawEnvSnowPine(
  ctx: CanvasRenderingContext2D,
  assets: SpriteAssetManager,
  x: number,
  y: number,
  scale = 1
): void {
  if (drawManagedSprite(ctx, assets, 'env_snow_pine', { x, y, scale })) {
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 22, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350f';
  ctx.fillRect(-5, -10, 10, 16);
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.moveTo(-24, -8);
  ctx.lineTo(0, -48);
  ctx.lineTo(24, -8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(-12, -30);
  ctx.lineTo(0, -48);
  ctx.lineTo(12, -30);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
