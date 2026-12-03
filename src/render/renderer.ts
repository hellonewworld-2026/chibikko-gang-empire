import type { SpriteAssetManager } from '../core/assets';
import type { JoystickVisualState } from '../core/input';
import type { GameSettings } from '../core/settings';
import { getStage1FacilityDef } from '../data/stages/stage1_snowlot';
import type { FacilityId } from '../data/stages/types';
import { getFacilityWorldPos } from '../sim/facilityPos';
import { canPlaceFootprint, TILE_SIZE, tileToWorldCenter } from '../sim/grid';
import { isSurvivorVisible, isWorldPosRevealed } from '../sim/primitive';
import { getNextObjective, getOccupiedRectsExcluding, getWarmRadius } from '../sim/state';
import type { GameState } from '../sim/types';
import {
  drawConstructionPads,
  drawEnvSnowPine,
  drawFacilityBuilding,
  drawFacilityPile,
  drawFrozenSurvivor,
  drawHq,
  drawObstacle,
  drawResourceNode,
  drawRivalCamp,
} from './buildings';
import {
  drawCaravanWagon,
  drawCustomer,
  drawHenchman,
  drawItemIconWorld,
  drawPlayerBoss,
  drawRaider,
  drawWildAnimal,
} from './characters';
import { GroundCache } from './groundCache';
import { DayNightLightMap } from './lighting';

interface Renderable {
  y: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

export function screenToWorld(
  clientX: number,
  clientY: number,
  rect: Readonly<DOMRect>,
  viewWidth: number,
  viewHeight: number,
  state: Readonly<Pick<GameState, 'camX' | 'camY' | 'camZoom'>>
): { x: number; y: number } {
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const zoom = state.camZoom || 1;
  return {
    x: state.camX + (sx - viewWidth / 2) / zoom,
    y: state.camY + (sy - viewHeight / 2) / zoom,
  };
}

export class GameRenderer {
  private readonly groundCache = new GroundCache();
  private readonly lightMap = new DayNightLightMap();

  public resetCaches(): void {
    this.groundCache.invalidate();
    this.lightMap.invalidate();
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    state: GameState,
    joystick: JoystickVisualState,
    assets: SpriteAssetManager,
    settings?: Readonly<GameSettings>,
    dpr = 1,
    selectedFacilityId: FacilityId | null = null
  ): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2) return;
    const safeDpr = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
    // Always re-anchor the root canvas transform every frame so mobile Chrome / fullscreen resets never clip overlays
    ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.save();

    const minDim = Math.min(width, height);
    const zoom = Math.max(0.68, Math.min(1.06, minDim / 700));
    state.camZoom = zoom;

    const allowShake = settings ? settings.screenShake : true;
    const shakeX = allowShake && state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 1.4 : 0;
    const shakeY = allowShake && state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 1.4 : 0;

    ctx.fillStyle = '#d4e6f6';
    ctx.fillRect(0, 0, width, height);

    const halfWorldW = width / (2 * zoom);
    const halfWorldH = height / (2 * zoom);
    const viewBounds = {
      minX: state.camX - halfWorldW,
      minY: state.camY - halfWorldH,
      maxX: state.camX + halfWorldW,
      maxY: state.camY + halfWorldH,
    };

    // World space transform
    ctx.save();
    ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
    ctx.scale(zoom, zoom);
    ctx.translate(-state.camX, -state.camY);

    this.groundCache.draw(ctx, state, viewBounds);
    if (state.relocatingFacilityId) {
      drawRelocationOverlay(ctx, state);
    }
    drawConstructionPads(ctx, state);

    // Collect Y-sorted 2.5D entities
    const renderables: Renderable[] = [];

    // Perimeter snow pines
    for (const prop of state.stage.envProps) {
      renderables.push({
        y: prop.y,
        draw: (c) => drawEnvSnowPine(c, assets, prop.x, prop.y, prop.scale),
      });
    }

    // Rival camps (hidden under fog of snow until nearby in Era 1)
    for (const camp of state.rivalCamps) {
      if (!isWorldPosRevealed(state, camp.x, camp.y)) continue;
      renderables.push({
        y: camp.y + 8,
        draw: (c) => drawRivalCamp(c, assets, camp, state),
      });
    }

    // Central HQ (Stone-age Bonfire -> 6-Era miniature diorama)
    renderables.push({
      y: state.stage.hqY + 20,
      draw: (c) => drawHq(c, assets, state),
    });

    if (state.worldEvent.activeId === 'caravan' && !state.worldEvent.caravanClaimed) {
      renderables.push({
        y: state.worldEvent.caravanY + 12,
        draw: (c) => drawCaravanWagon(c, state),
      });
    }

    // Resource nodes (respect Fog of Snow during Era 1 so starting screen is ultra-clean!)
    for (const node of state.nodes) {
      if (!isWorldPosRevealed(state, node.x, node.y)) continue;
      if (node.respawnTimer > 0) {
        drawResourceNode(ctx, assets, node, state);
      } else {
        renderables.push({
          y: node.y + 10,
          draw: (c) => drawResourceNode(c, assets, node, state),
        });
      }
    }

    // Obstacles (hidden under fog of snow during early Era 1)
    for (const obs of state.obstacles) {
      if (obs.cleared || !isWorldPosRevealed(state, obs.x, obs.y)) continue;
      renderables.push({
        y: obs.y + 12,
        draw: (c) => drawObstacle(c, assets, obs, state),
      });
    }

    const raidsAllowed = state.hqLevel >= 2 || state.primitive.chapter >= 3;
    const activeBaseRaiders = state.raiders.some((r) => r.campId === null && !r.fleeing);
    const tdAlertActive =
      activeBaseRaiders ||
      state.eraBoss.phase === 'warning' ||
      state.eraBoss.phase === 'active' ||
      (raidsAllowed && state.raidTimer > 0 && state.raidTimer <= 10);

    // Built facilities + pending piles
    for (const def of state.stage.facilities) {
      const fs = state.facilities[def.id];
      if (!fs.built) continue;
      const pos = getFacilityWorldPos(state, def);
      const nearFacility = Math.hypot(state.player.x - pos.x, state.player.y - pos.y) < 140;
      const isSelected = def.id === selectedFacilityId;
      renderables.push({
        y: pos.y + 20,
        draw: (c) =>
          drawFacilityBuilding(
            c,
            assets,
            state,
            def,
            fs,
            nearFacility || isSelected,
            tdAlertActive,
            isSelected
          ),
      });
      if (
        fs.pendingCash >= 1 ||
        fs.pendingWood >= 1 ||
        fs.pendingStone >= 1 ||
        fs.pendingMeat >= 1 ||
        fs.pendingFur >= 1 ||
        fs.pendingScrap >= 1 ||
        fs.pendingIce >= 1
      ) {
        renderables.push({
          y: fs.cashPileY + 12,
          draw: (c) => drawFacilityPile(c, assets, fs, state.time, state.hqLevel),
        });
      }
    }

    // Frozen survivors waiting to be thawed & rescued (1 at a time!)
    for (const surv of state.primitive.survivors) {
      if (!isSurvivorVisible(state, surv)) continue;
      renderables.push({
        y: surv.y + 6,
        draw: (c) => drawFrozenSurvivor(c, assets, surv, state.time),
      });
    }

    // Pickups
    for (const pk of state.pickups) {
      renderables.push({
        y: pk.y,
        draw: (c) =>
          drawItemIconWorld(
            c,
            assets,
            pk.type,
            pk.x,
            pk.y - 4 + Math.sin(state.time * 6 + pk.id) * 3,
            1.15,
            state.hqLevel
          ),
      });
    }

    // Customers (all ages & genders)
    for (const cust of state.customers) {
      renderables.push({
        y: cust.y,
        draw: (c) => drawCustomer(c, assets, cust, state.hqLevel),
      });
    }

    // Henchmen & Bodyguard (era-aware sprite upgrades!)
    for (const h of state.henchmen) {
      renderables.push({
        y: h.y,
        draw: (c) => drawHenchman(c, assets, h, state.hqLevel),
      });
    }

    // Raiders (era-aware sprite upgrades!)
    for (const r of state.raiders) {
      renderables.push({
        y: r.y,
        draw: (c) => drawRaider(c, assets, r, state.hqLevel),
      });
    }

    // Roaming 3D Wild Animals (Snow Rabbit, Boar, Ice Wolf, Baby Mammoth)
    for (const a of state.wildlife) {
      if (!isWorldPosRevealed(state, a.x, a.y)) continue;
      renderables.push({
        y: a.y,
        draw: (c) => drawWildAnimal(c, assets, a),
      });
    }

    // Player Boss (6-stage PVC figurine)
    renderables.push({
      y: state.player.y,
      draw: (c) => drawPlayerBoss(c, assets, state),
    });

    renderables.sort((a, b) => a.y - b.y);
    for (const item of renderables) {
      item.draw(ctx);
    }

    // Projectiles
    for (const pr of state.projectiles) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(pr.x, pr.y + 16, pr.radius * 0.9, pr.radius * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pr.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Flying parabolic items
    for (const f of state.flyingItems) {
      const t = Math.min(1, f.t);
      const x = f.startX + (f.targetX - f.startX) * t;
      const y = f.startY + (f.targetY - f.startY) * t - Math.sin(t * Math.PI) * f.arcHeight;
      drawItemIconWorld(ctx, assets, f.type, x, y, 1.0, state.hqLevel);
    }

    const allowParticles = settings ? settings.showParticles : true;
    const allowFloatingText = settings ? settings.showFloatingText : true;

    // Particles
    if (allowParticles) {
      for (const pt of state.particles) {
        const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        const py = pt.y - pt.z;
        if (pt.shape === 'rect') {
          ctx.translate(pt.x, py);
          ctx.rotate(pt.life * 8);
          ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size * 0.65);
        } else if (pt.shape === 'star') {
          drawStar(ctx, pt.x, py, 5, pt.size, pt.size * 0.45);
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(pt.x, py, pt.size * (pt.shape === 'smoke' ? 0.8 + pt.life : 1), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Guidance arrow around player
    drawGuidanceArrow(ctx, state);

    // Incoming Tower-Defense wave directional telegraph (10s early warning)
    if (raidsAllowed && !activeBaseRaiders && state.raidTimer > 0 && state.raidTimer <= 10) {
      const ang = state.raidApproachAngle;
      const pulse = 0.72 + Math.sin(state.time * 9) * 0.28;
      const mx = state.stage.hqX + Math.cos(ang) * 320;
      const my = state.stage.hqY + Math.sin(ang) * 240;
      ctx.save();
      ctx.translate(mx, my);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = 'rgba(185, 28, 28, 0.9)';
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 11px "Noto Sans JP", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fef2f2';
      ctx.fillText(`⚠️ ${Math.ceil(state.raidTimer)}s`, 0, 4);
      ctx.restore();
    }

    // Floating combat & resource texts
    if (allowFloatingText) {
      for (const ft of state.floatingTexts) {
        const alpha = Math.min(1, (1 - ft.life / ft.maxLife) * 1.6);
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `900 ${Math.round(14 * ft.scale)}px "Hiragino Kaku Gothic ProN", "Noto Sans JP", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    // Falling snowflakes (melt over warm turf unless blizzard)
    if (allowParticles) {
      ctx.save();
      const isBlizzard = state.blizzardActiveTimer > 0;
      const warmR = getWarmRadius(state);
      ctx.fillStyle = isBlizzard ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.72)';
      for (const s of state.snowflakes) {
        const distHq = Math.hypot(s.x - state.stage.hqX, s.y - state.stage.hqY);
        if (distHq < warmR * 0.72 && !isBlizzard) continue;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * (isBlizzard ? 1.25 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // End world camera transform

    // Screen-space Day/Night lightmap & glowing lanterns/windows/doctrine neons
    this.lightMap.render(ctx, width, height, state);

    // Frostbite / Cold vignette overlay
    if (state.player.coldFactor > 0.25 || state.blizzardActiveTimer > 0 || state.player.warmth < 30) {
      const intensity = Math.max(
        state.player.coldFactor * 0.28,
        state.blizzardActiveTimer > 0 ? 0.22 : 0,
        state.player.warmth < 25 ? 0.42 : 0
      );
      const vig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.28,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      vig.addColorStop(0, 'rgba(186, 230, 253, 0)');
      vig.addColorStop(1, `rgba(56, 189, 248, ${intensity})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);
    }

    // Boss Time fiery golden screen-edge pulse!
    if (state.fever.activeTimer > 0) {
      const pulse = 0.22 + Math.sin(state.time * 12) * 0.08;
      const fvig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.34,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      fvig.addColorStop(0, 'rgba(251, 146, 60, 0)');
      fvig.addColorStop(1, `rgba(249, 115, 22, ${pulse})`);
      ctx.fillStyle = fvig;
      ctx.fillRect(0, 0, width, height);
    } else if (state.worldEvent.activeId === 'aurora') {
      const aPulse = 0.14 + Math.sin(state.time * 3.2) * 0.05;
      const avig = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.36,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.74
      );
      avig.addColorStop(0, 'rgba(52, 211, 153, 0)');
      avig.addColorStop(1, `rgba(16, 185, 129, ${aPulse})`);
      ctx.fillStyle = avig;
      ctx.fillRect(0, 0, width, height);
    }

    // Floating virtual joystick
    if (joystick.active) {
      drawJoystick(ctx, joystick);
    }

    ctx.restore();
  }
}

function drawGuidanceArrow(ctx: CanvasRenderingContext2D, state: Readonly<GameState>): void {
  const obj = getNextObjective(state);
  if (obj.kind === 'done') return;
  const dx = obj.targetX - state.player.x;
  const dy = obj.targetY - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 85) return;

  const ang = Math.atan2(dy, dx);
  const pulse = 44 + Math.sin(state.time * 7) * 5;
  const ax = state.player.x + Math.cos(ang) * pulse;
  const ay = state.player.y - 12 + Math.sin(ang) * pulse;

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle =
    obj.kind === 'raider'
      ? '#ef4444'
      : obj.kind === 'hq'
      ? '#facc15'
      : obj.kind === 'obstacle'
      ? '#38bdf8'
      : '#22c55e';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-8, -8);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerR: number,
  innerR: number
): void {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
}

function drawJoystick(ctx: CanvasRenderingContext2D, joy: JoystickVisualState): void {
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(joy.originX, joy.originY, joy.maxRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(250, 204, 21, 0.88)';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(joy.knobX, joy.knobY, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawRelocationOverlay(
  ctx: CanvasRenderingContext2D,
  state: Readonly<GameState>
): void {
  const fid = state.relocatingFacilityId;
  if (!fid) return;
  const def = getStage1FacilityDef(fid);
  if (!def) return;

  const w = def.tileW ?? 2;
  const h = def.tileH ?? 2;
  const occupied = getOccupiedRectsExcluding(state, fid);
  const pulse = 0.24 + Math.sin(state.time * 5.2) * 0.08;

  // Draw current facility outline in amber
  const curPos = getFacilityWorldPos(state, def);
  const origin = state.grid.origin;
  const curX = origin.originX + curPos.tx * TILE_SIZE;
  const curY = origin.originY + curPos.ty * TILE_SIZE;

  ctx.save();
  for (const sec of state.grid.sectors) {
    if (!state.grid.unlockedSectorIds.includes(sec.id)) continue;
    const { tx: sx, ty: sy, w: sw, h: sh } = sec.rect;
    for (let ty = sy; ty < sy + sh; ty++) {
      for (let tx = sx; tx < sx + sw; tx++) {
        const res = canPlaceFootprint(state.grid, { tx, ty, w, h }, occupied);
        const cx = tileToWorldCenter(origin, tx, ty);
        const x0 = cx.x - TILE_SIZE * 0.5;
        const y0 = cx.y - TILE_SIZE * 0.5;
        ctx.fillStyle = res.ok
          ? `rgba(34, 197, 94, ${pulse})`
          : `rgba(239, 68, 68, ${pulse * 0.85})`;
        ctx.fillRect(x0 + 2, y0 + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeStyle = res.ok ? 'rgba(74, 222, 128, 0.72)' : 'rgba(248, 113, 113, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x0 + 2, y0 + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      }
    }
  }

  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 3;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(curX, curY, w * TILE_SIZE, h * TILE_SIZE);
  ctx.restore();
}
