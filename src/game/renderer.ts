import {
  FACILITIES,
  HQ_LEVELS,
  HQ_PAD_X,
  HQ_PAD_Y,
  HQ_X,
  HQ_Y,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  getFacilityDef,
  getHqDef,
} from './config';
import {
  getNextObjective,
  getPlayerMaxCarry,
  getWarmRadius,
  isHqUpgradeReadyToShow,
} from './state';
import type {
  Customer,
  FacilityDef,
  FacilityState,
  GameState,
  Henchman,
  InputState,
  Raider,
  ResourceNode,
} from './types';

interface Renderable {
  y: number;
  draw: (ctx: CanvasRenderingContext2D) => void;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: GameState,
  input: InputState
): void {
  ctx.save();

  // Compute responsive camera zoom so mobile & desktop both see plenty of the turf
  const minDim = Math.min(width, height);
  const zoom = Math.max(0.72, Math.min(1.18, minDim / 640));
  state.camZoom = zoom;

  // Screen shake offset
  const shakeX = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 1.4 : 0;
  const shakeY = state.screenShake > 0 ? (Math.random() - 0.5) * state.screenShake * 1.4 : 0;

  // Base winter sky/snow fill
  ctx.fillStyle = '#d9e8f6';
  ctx.fillRect(0, 0, width, height);

  // Apply world camera transform
  ctx.save();
  ctx.translate(width / 2 + shakeX, height / 2 + shakeY);
  ctx.scale(zoom, zoom);
  ctx.translate(-state.camX, -state.camY);

  drawWorldGround(ctx, state);
  drawConstructionPads(ctx, state);

  // Collect all Y-sorted 2.5D entities
  const renderables: Renderable[] = [];

  // Perimeter snow pines
  drawPerimeterTrees(renderables);

  // Central HQ
  renderables.push({
    y: HQ_Y + 20,
    draw: (c) => drawHq(c, state),
  });

  // Resource nodes
  for (const node of state.nodes) {
    if (node.respawnTimer > 0) {
      drawRespawningStump(ctx, node);
      continue;
    }
    renderables.push({
      y: node.y + 10,
      draw: (c) => drawResourceNode(c, node, state.time),
    });
  }

  // Built facilities + their cash/wood piles
  for (const def of FACILITIES) {
    const fs = state.facilities[def.id];
    if (!fs.built) continue;
    renderables.push({
      y: def.y + 20,
      draw: (c) => drawFacilityBuilding(c, def, fs, state.time),
    });
    if (fs.pendingCash >= 1 || fs.pendingWood >= 1) {
      renderables.push({
        y: fs.cashPileY + 12,
        draw: (c) => drawFacilityPile(c, fs, state.time),
      });
    }
  }

  // Ground pickups
  for (const pk of state.pickups) {
    renderables.push({
      y: pk.y,
      draw: (c) => drawCashBundle(c, pk.x, pk.y - 4 + Math.sin(state.time * 6 + pk.id) * 3, 1.1),
    });
  }

  // Customers
  for (const cust of state.customers) {
    renderables.push({
      y: cust.y,
      draw: (c) => drawCustomer(c, cust),
    });
  }

  // Henchmen
  for (const h of state.henchmen) {
    renderables.push({
      y: h.y,
      draw: (c) => drawHenchman(c, h),
    });
  }

  // Raiders
  for (const r of state.raiders) {
    renderables.push({
      y: r.y,
      draw: (c) => drawRaider(c, r),
    });
  }

  // Player Boss!
  renderables.push({
    y: state.player.y,
    draw: (c) => drawPlayerBoss(c, state),
  });

  // Sort back-to-front by Y
  renderables.sort((a, b) => a.y - b.y);
  for (const item of renderables) {
    item.draw(ctx);
  }

  // Projectiles
  for (const pr of state.projectiles) {
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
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
    if (f.type === 'wood') {
      drawWoodPlank(ctx, x, y, 0.95);
    } else {
      drawCashBundle(ctx, x, y, 0.95);
    }
  }

  // Particles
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

  // Guidance arrow around player pointing to next objective
  drawGuidanceArrow(ctx, state);

  // Floating combat / resource texts
  for (const ft of state.floatingTexts) {
    const alpha = Math.min(1, (1 - ft.life / ft.maxLife) * 1.6);
    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `900 ${Math.round(15 * ft.scale)}px "Hiragino Kaku Gothic ProN", "Noto Sans JP", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }

  // Falling snowflakes (world space)
  ctx.save();
  const isBlizzard = state.blizzardActiveTimer > 0;
  ctx.fillStyle = isBlizzard ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.72)';
  for (const s of state.snowflakes) {
    const distHq = Math.hypot(s.x - HQ_X, s.y - HQ_Y);
    if (distHq < getWarmRadius(state) * 0.72 && !isBlizzard) continue; // Snow melts over warm center!
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r * (isBlizzard ? 1.25 : 1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore(); // End world camera transform

  // Cold vignette overlay during blizzard or deep in snow
  if (state.player.coldFactor > 0.25 || state.blizzardActiveTimer > 0) {
    const intensity = Math.max(
      state.player.coldFactor * 0.28,
      state.blizzardActiveTimer > 0 ? 0.22 : 0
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
    vig.addColorStop(1, `rgba(125, 211, 252, ${intensity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  // Floating Virtual Joystick (screen space)
  if (input.joyActive) {
    drawJoystick(ctx, input);
  }

  ctx.restore();
}

function drawWorldGround(ctx: CanvasRenderingContext2D, state: GameState): void {
  // Subtle snowy mounds
  ctx.fillStyle = '#e8f2fc';
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  ctx.fillStyle = '#d3e5f6';
  const mounds = [
    [320, 310, 170, 75],
    [1620, 290, 200, 82],
    [350, 1210, 190, 80],
    [1640, 1200, 210, 86],
    [1010, 210, 230, 70],
    [1010, 1320, 240, 72],
  ];
  for (const [mx, my, rx, ry] of mounds) {
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Alley wooden border fence
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  roundRectPath(ctx, 110, 110, WORLD_WIDTH - 220, WORLD_HEIGHT - 220, 32);
  ctx.stroke();

  // Warm Melted Sanctuary Circle (signature Whiteout Survival contrast!)
  const warmR = getWarmRadius(state);

  // Soft snow-slush outer edge
  const slushGrad = ctx.createRadialGradient(HQ_X, HQ_Y, warmR * 0.85, HQ_X, HQ_Y, warmR + 36);
  slushGrad.addColorStop(0, 'rgba(214, 195, 165, 0.95)');
  slushGrad.addColorStop(0.7, 'rgba(191, 219, 254, 0.65)');
  slushGrad.addColorStop(1, 'rgba(232, 242, 252, 0)');
  ctx.fillStyle = slushGrad;
  ctx.beginPath();
  ctx.arc(HQ_X, HQ_Y, warmR + 36, 0, Math.PI * 2);
  ctx.fill();

  // Warm urban alley cobblestone turf
  const turfGrad = ctx.createRadialGradient(HQ_X, HQ_Y, 20, HQ_X, HQ_Y, warmR);
  if (state.hqLevel >= 5) {
    turfGrad.addColorStop(0, '#fef3c7');
    turfGrad.addColorStop(0.5, '#f3d9a4');
    turfGrad.addColorStop(1, '#d9b98b');
  } else {
    turfGrad.addColorStop(0, '#f4e3c5');
    turfGrad.addColorStop(0.65, '#dfc8a4');
    turfGrad.addColorStop(1, '#c9b292');
  }
  ctx.fillStyle = turfGrad;
  ctx.beginPath();
  ctx.arc(HQ_X, HQ_Y, warmR, 0, Math.PI * 2);
  ctx.fill();

  // Subtle decorative brick rings inside warm territory
  ctx.strokeStyle = 'rgba(146, 112, 72, 0.16)';
  ctx.lineWidth = 2;
  for (let r = 135; r < warmR - 25; r += 115) {
    ctx.beginPath();
    ctx.arc(HQ_X, HQ_Y, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Warm turf glowing border line + string lantern dots at higher levels
  ctx.strokeStyle = state.hqLevel >= 5 ? 'rgba(245, 158, 11, 0.7)' : 'rgba(251, 146, 60, 0.52)';
  ctx.lineWidth = 4;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.arc(HQ_X, HQ_Y, warmR - 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Cute festive warm border bulbs
  const bulbCount = 12 + state.hqLevel * 4;
  for (let i = 0; i < bulbCount; i++) {
    const a = (i / bulbCount) * Math.PI * 2 + state.time * 0.03;
    const bx = HQ_X + Math.cos(a) * (warmR - 4);
    const by = HQ_Y + Math.sin(a) * (warmR - 4);
    const glow = 0.65 + 0.35 * Math.sin(state.time * 4 + i);
    ctx.fillStyle = `rgba(253, 224, 71, ${glow})`;
    ctx.beginPath();
    ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm firelight aura right around HQ
  const fireAura = ctx.createRadialGradient(HQ_X, HQ_Y, 10, HQ_X, HQ_Y, 150 + state.hqLevel * 22);
  fireAura.addColorStop(0, 'rgba(251, 146, 60, 0.34)');
  fireAura.addColorStop(1, 'rgba(251, 146, 60, 0)');
  ctx.fillStyle = fireAura;
  ctx.beginPath();
  ctx.arc(HQ_X, HQ_Y, 150 + state.hqLevel * 22, 0, Math.PI * 2);
  ctx.fill();
}

function drawPerimeterTrees(renderables: Renderable[]): void {
  const spots: Array<[number, number]> = [
    [220, 220], [410, 195], [640, 200], [1360, 205], [1600, 215], [1790, 240],
    [195, 520], [185, 860], [210, 1180], [440, 1300], [1560, 1295],
    [1790, 560], [1805, 920], [1775, 1220],
  ];
  for (const [tx, ty] of spots) {
    renderables.push({
      y: ty + 16,
      draw: (c) => {
        // Contact shadow
        c.fillStyle = 'rgba(30, 58, 138, 0.14)';
        c.beginPath();
        c.ellipse(tx, ty + 14, 24, 10, 0, 0, Math.PI * 2);
        c.fill();
        // Trunk
        c.fillStyle = '#78350f';
        c.fillRect(tx - 5, ty - 4, 10, 18);
        // Pine layers with snow caps
        for (let layer = 0; layer < 2; layer++) {
          const ly = ty - 6 - layer * 18;
          const w = 26 - layer * 5;
          c.fillStyle = '#166534';
          c.beginPath();
          c.moveTo(tx, ly - 26);
          c.lineTo(tx - w, ly + 4);
          c.lineTo(tx + w, ly + 4);
          c.closePath();
          c.fill();
          // Snow top
          c.fillStyle = '#f8fafc';
          c.beginPath();
          c.moveTo(tx, ly - 26);
          c.lineTo(tx - w * 0.55, ly - 10);
          c.lineTo(tx, ly - 14);
          c.lineTo(tx + w * 0.55, ly - 10);
          c.closePath();
          c.fill();
        }
      },
    });
  }
}

function drawConstructionPads(ctx: CanvasRenderingContext2D, state: GameState): void {
  // Facility pads
  for (const def of FACILITIES) {
    const fs = state.facilities[def.id];
    if (fs.built || def.unlockHqLevel > state.hqLevel) continue;

    const totalCost = def.costWood + def.costCash;
    const paid = fs.paidWood + fs.paidCash;
    const progress = totalCost > 0 ? paid / totalCost : 0;
    const remW = Math.max(0, def.costWood - fs.paidWood);
    const remC = Math.max(0, def.costCash - fs.paidCash);
    const canPayNow = (remW > 0 && state.wood > 0) || (remC > 0 && state.cash > 0);

    drawSinglePad(
      ctx,
      def.padX,
      def.padY,
      def.shortName,
      remW,
      remC,
      progress,
      canPayNow,
      false,
      state.time
    );
  }

  // HQ Upgrade Pad
  if (isHqUpgradeReadyToShow(state)) {
    const hqDef = getHqDef(state.hqLevel);
    const nextDef = getHqDef(state.hqLevel + 1);
    const total = hqDef.upgradeWood + hqDef.upgradeCash;
    const paid = state.hqPaidWood + state.hqPaidCash;
    const progress = total > 0 ? paid / total : 0;
    const remW = Math.max(0, hqDef.upgradeWood - state.hqPaidWood);
    const remC = Math.max(0, hqDef.upgradeCash - state.hqPaidCash);
    const canPayNow = (remW > 0 && state.wood > 0) || (remC > 0 && state.cash > 0);

    drawSinglePad(
      ctx,
      HQ_PAD_X,
      HQ_PAD_Y,
      `👑 ${nextDef.title}`,
      remW,
      remC,
      progress,
      canPayNow,
      true,
      state.time
    );
  }
}

function drawSinglePad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  remW: number,
  remC: number,
  progress: number,
  canPayNow: boolean,
  isHq: boolean,
  time: number
): void {
  ctx.save();
  const pulse = 1 + Math.sin(time * 4.5) * 0.04;
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);

  const w = isHq ? 128 : 108;
  const h = 64;

  // Base pad shadow & fill
  ctx.fillStyle = isHq ? 'rgba(254, 240, 138, 0.28)' : 'rgba(255, 255, 255, 0.35)';
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 16);
  ctx.fill();

  // Dashed blueprint outline
  ctx.strokeStyle = canPayNow ? '#16a34a' : isHq ? '#d97706' : '#0f172a';
  ctx.lineWidth = canPayNow ? 3.5 : 2.5;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Progress bar inside bottom of pad
  if (progress > 0) {
    ctx.fillStyle = 'rgba(22, 163, 74, 0.35)';
    roundRectPath(ctx, -w / 2 + 4, -h / 2 + 4, (w - 8) * Math.min(1, progress), h - 8, 12);
    ctx.fill();
  }

  // Label
  ctx.font = '800 12px "Hiragino Kaku Gothic ProN", "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.strokeText(label, 0, -9);
  ctx.fillStyle = isHq ? '#fef08a' : '#ffffff';
  ctx.fillText(label, 0, -9);

  // Cost badges
  const parts: string[] = [];
  if (remW > 0) parts.push(`🪵${remW}`);
  if (remC > 0) parts.push(`💵${remC}`);
  const costStr = parts.join(' ');
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.strokeText(costStr, 0, 14);
  ctx.fillStyle = canPayNow ? '#86efac' : '#fde68a';
  ctx.fillText(costStr, 0, 14);

  ctx.restore();
}

function drawHq(ctx: CanvasRenderingContext2D, state: GameState): void {
  const lv = state.hqLevel;
  const def = getHqDef(lv);
  const popScale = 1 + Math.sin(state.hqPopAnim * Math.PI) * 0.22;

  ctx.save();
  ctx.translate(HQ_X, HQ_Y);
  ctx.scale(popScale, popScale);

  // Contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 46 + lv * 10, 20 + lv * 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (lv === 1) {
    // Lv.1: ドラム缶の焚き火 (Oil Drum Bonfire + Cardboard sign)
    // Oil drum body
    ctx.fillStyle = '#9a3412';
    roundRectPath(ctx, -22, -26, 44, 48, 8);
    ctx.fill();
    ctx.strokeStyle = '#431407';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Metal ribs
    ctx.fillStyle = '#7c2d12';
    ctx.fillRect(-23, -10, 46, 5);
    ctx.fillRect(-23, 6, 46, 5);

    // Top rim
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.ellipse(0, -24, 21, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flickering flames
    const fl = Math.sin(state.time * 14) * 4;
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-15, -24);
    ctx.quadraticCurveTo(-8, -56 + fl, 0, -64 - fl);
    ctx.quadraticCurveTo(10, -54 - fl, 15, -24);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.moveTo(-8, -24);
    ctx.quadraticCurveTo(0, -48 - fl, 8, -24);
    ctx.closePath();
    ctx.fill();

    // Cute crooked cardboard sign
    ctx.save();
    ctx.translate(36, 4);
    ctx.rotate(0.12);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2, -4, 4, 24);
    ctx.fillStyle = '#d6a46c';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -20, -24, 40, 22, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.font = '900 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('アジト', 0, -10);
    ctx.restore();
  } else if (lv === 2) {
    // Lv.2: 秘密の木造アジト (Wooden Secret Hideout)
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -44, -36, 88, 58, 6);
    ctx.fill();
    ctx.stroke();

    // Plank lines
    ctx.strokeStyle = 'rgba(69,26,3,0.35)';
    ctx.lineWidth = 1.5;
    for (let x = -30; x <= 30; x += 15) {
      ctx.beginPath();
      ctx.moveTo(x, -34);
      ctx.lineTo(x, 20);
      ctx.stroke();
    }

    // Glowing cozy window & door
    ctx.fillStyle = '#78350f';
    roundRectPath(ctx, -12, -8, 24, 30, 4);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-34, -22, 16, 14);
    ctx.fillRect(18, -22, 16, 14);

    // Pitched red roof
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-54, -32);
    ctx.lineTo(0, -68);
    ctx.lineTo(54, -32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Little flag on roof
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(0, -88);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(0, -88);
    ctx.lineTo(22, -81 + Math.sin(state.time * 6) * 2);
    ctx.lineTo(0, -74);
    ctx.closePath();
    ctx.fill();
  } else if (lv === 3) {
    // Lv.3: レンガのクラブハウス
    ctx.fillStyle = '#b91c1c';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -56, -50, 112, 74, 8);
    ctx.fill();
    ctx.stroke();

    // Roof parapet
    ctx.fillStyle = '#7f1d1d';
    roundRectPath(ctx, -60, -60, 120, 16, 5);
    ctx.fill();
    ctx.stroke();

    // Striped awning
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#fef2f2' : '#dc2626';
      ctx.fillRect(-48 + i * 16, -12, 16, 12);
    }

    // Warm windows
    ctx.fillStyle = '#fef08a';
    roundRectPath(ctx, -44, -40, 22, 18, 4);
    ctx.fill();
    roundRectPath(ctx, 22, -40, 22, 18, 4);
    ctx.fill();

    // Door
    ctx.fillStyle = '#451a03';
    roundRectPath(ctx, -14, 0, 28, 24, 5);
    ctx.fill();

    // Signboard
    ctx.fillStyle = '#1e293b';
    roundRectPath(ctx, -34, -78, 68, 20, 6);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GANG CLUB', 0, -64);
  } else if (lv === 4) {
    // Lv.4: ちびっこギャング洋館
    // Red carpet
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-16, 16, 32, 34);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, 16, 32, 34);

    // Cream stucco mansion body
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -68, -62, 136, 86, 8);
    ctx.fill();
    ctx.stroke();

    // Pillars
    ctx.fillStyle = '#fffbeb';
    for (const px of [-54, -24, 24, 54]) {
      ctx.fillRect(px - 5, -52, 10, 72);
    }

    // Grand crimson roof
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(-78, -58);
    ctx.lineTo(-42, -92);
    ctx.lineTo(42, -92);
    ctx.lineTo(78, -58);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing arched windows
    ctx.fillStyle = '#fde047';
    for (const wx of [-40, 0, 40]) {
      roundRectPath(ctx, wx - 10, -46, 20, 22, 8);
      ctx.fill();
    }
    // Grand door
    ctx.fillStyle = '#78350f';
    roundRectPath(ctx, -14, -10, 28, 34, 6);
    ctx.fill();
  } else {
    // Lv.5: 黄金のちびっこ帝国タワー (Golden Empire Tower!)
    // Golden red carpet
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-20, 18, 40, 42);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.strokeRect(-20, 18, 40, 42);

    // Celebratory subtle light beams behind tower
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#fde047';
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.rotate(dir * (0.28 + Math.sin(state.time * 2) * 0.14));
      ctx.beginPath();
      ctx.moveTo(0, -100);
      ctx.lineTo(-26, -240);
      ctx.lineTo(26, -240);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Base tier
    const goldGrad = ctx.createLinearGradient(-72, -110, 72, 24);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.5, '#f59e0b');
    goldGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -74, -56, 148, 82, 10);
    ctx.fill();
    ctx.stroke();

    // Upper tower tier
    roundRectPath(ctx, -46, -116, 92, 66, 8);
    ctx.fill();
    ctx.stroke();

    // Windows
    ctx.fillStyle = '#fffbeb';
    for (let r = 0; r < 2; r++) {
      for (const wx of [-26, 0, 26]) {
        roundRectPath(ctx, wx - 7, -104 + r * 24, 14, 16, 4);
        ctx.fill();
      }
    }

    // Giant Golden Crown on top!
    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-28, -116);
    ctx.lineTo(-34, -148);
    ctx.lineTo(-14, -132);
    ctx.lineTo(0, -156);
    ctx.lineTo(14, -132);
    ctx.lineTo(34, -148);
    ctx.lineTo(28, -116);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ruby gem on crown
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -128, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // HQ Level Badge floating cleanly underneath/above
  const badgeY = lv >= 5 ? -168 : lv === 4 ? -102 : lv === 3 ? -86 : lv === 2 ? -96 : -72;
  ctx.font = '900 12px "Hiragino Kaku Gothic ProN", "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  const titleText = `Lv.${lv} ${def.title}`;
  ctx.strokeText(titleText, 0, badgeY);
  ctx.fillStyle = '#fef08a';
  ctx.fillText(titleText, 0, badgeY);

  ctx.restore();
}

function drawFacilityBuilding(
  ctx: CanvasRenderingContext2D,
  def: FacilityDef,
  fs: FacilityState,
  time: number
): void {
  const scale = 1 + Math.sin(fs.buildPopAnim * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(def.x, def.y);
  ctx.scale(scale, scale);

  // Contact shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 18, 46, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  if (def.kind === 'turret') {
    // Watchtower base
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -24, -18, 48, 36, 6);
    ctx.fill();
    ctx.stroke();

    // Top deck
    ctx.fillStyle = def.color;
    roundRectPath(ctx, -28, -32, 56, 20, 6);
    ctx.fill();
    ctx.stroke();

    // Rotating cannon / slingshot barrel
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(fs.turretAngle);
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    roundRectPath(ctx, -6, -7, 34, 14, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (def.kind === 'vault') {
    // Golden Vault
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    roundRectPath(ctx, -44, -44, 88, 64, 10);
    ctx.fill();
    ctx.stroke();

    // Vault circular steel door
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, -12, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Spinning lock spokes
    ctx.save();
    ctx.translate(0, -12);
    ctx.rotate(time * 0.8);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
    }
    ctx.restore();
  } else if (def.kind === 'henchman' || def.kind === 'bodyguard') {
    // Mini Henchman/Bodyguard Clubhouse Booth
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -30, -32, 60, 48, 8);
    ctx.fill();
    ctx.stroke();

    // Roof
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(-36, -28);
    ctx.lineTo(0, -52);
    ctx.lineTo(36, -28);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Door
    ctx.fillStyle = '#334155';
    roundRectPath(ctx, -11, -12, 22, 28, 4);
    ctx.fill();

    // Emblem
    ctx.fillStyle = def.accent;
    ctx.beginPath();
    ctx.arc(0, -36, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (def.kind === 'generator') {
    // Scrap Wood Shed
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -38, -28, 76, 44, 6);
    ctx.fill();
    ctx.stroke();

    // Slanted tin roof
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(-44, -26);
    ctx.lineTo(-34, -44);
    ctx.lineTo(44, -40);
    ctx.lineTo(44, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stacked logs preview inside
    for (let i = 0; i < 3; i++) {
      drawWoodPlank(ctx, -12 + i * 12, 2, 0.9);
    }
  } else {
    // Shops (Lemonade, Pizza, Arcade, Soda Factory)
    const isFactory = def.id === 'soda_factory';
    const w = isFactory ? 96 : 78;
    const h = isFactory ? 56 : 48;

    // Chimney on pizza or factory
    if (def.id === 'pizza_stand' || isFactory) {
      ctx.fillStyle = '#7f1d1d';
      ctx.strokeStyle = '#450a0a';
      ctx.lineWidth = 2;
      ctx.fillRect(w / 2 - 22, -h - 24, 14, 30);
      ctx.strokeRect(w / 2 - 22, -h - 24, 14, 30);
      // Rising animated smoke puff
      const puffY = -h - 32 - ((time * 24) % 24);
      const puffAlpha = 1 - ((time * 24) % 24) / 24;
      ctx.fillStyle = `rgba(255,255,255,${puffAlpha * 0.65})`;
      ctx.beginPath();
      ctx.arc(w / 2 - 15 + Math.sin(time * 4) * 4, puffY, 7 + (1 - puffAlpha) * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main counter / booth wall
    ctx.fillStyle = '#fffbeb';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -w / 2, -h + 16, w, h, 8);
    ctx.fill();
    ctx.stroke();

    // Lower front panel
    ctx.fillStyle = def.color;
    roundRectPath(ctx, -w / 2 + 3, -6, w - 6, 20, 4);
    ctx.fill();

    // Striped awning
    const stripes = 5;
    const sw = (w + 10) / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? def.color : '#ffffff';
      roundRectPath(ctx, -w / 2 - 5 + i * sw, -h + 2, sw + 1, 18, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Center cute icon badge on roof
    const icon =
      def.id === 'lemonade_stand'
        ? '🍋'
        : def.id === 'pizza_stand'
        ? '🍕'
        : def.id === 'arcade_corner'
        ? '🕹️'
        : '🏭';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icon, 0, -h - 4);
  }

  // Facility name tag
  ctx.font = '800 11px "Hiragino Kaku Gothic ProN", "Noto Sans JP", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
  ctx.strokeText(def.shortName, 0, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(def.shortName, 0, 32);

  ctx.restore();
}

function drawFacilityPile(ctx: CanvasRenderingContext2D, fs: FacilityState, time: number): void {
  ctx.save();
  ctx.translate(fs.cashPileX, fs.cashPileY);

  // Subtle green/wood collection circle
  ctx.fillStyle = fs.pendingCash >= 1 ? 'rgba(34, 197, 94, 0.24)' : 'rgba(217, 119, 6, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  if (fs.pendingCash >= 1) {
    const stackCount = Math.min(12, Math.max(1, Math.ceil(fs.pendingCash / 6)));
    for (let i = 0; i < stackCount; i++) {
      const col = (i % 2) * 14 - 7;
      const row = Math.floor(i / 2);
      drawCashBundle(ctx, col, -row * 5, 0.95);
    }
    const bob = Math.sin(time * 5) * 3;
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(15,23,42,0.85)';
    const txt = `💵${Math.floor(fs.pendingCash)}`;
    ctx.strokeText(txt, 0, -Math.ceil(stackCount / 2) * 5 - 12 + bob);
    ctx.fillStyle = '#86efac';
    ctx.fillText(txt, 0, -Math.ceil(stackCount / 2) * 5 - 12 + bob);
  } else if (fs.pendingWood >= 1) {
    const stackCount = Math.min(8, Math.floor(fs.pendingWood));
    for (let i = 0; i < stackCount; i++) {
      drawWoodPlank(ctx, ((i % 2) - 0.5) * 10, -Math.floor(i / 2) * 5, 0.95);
    }
  }

  ctx.restore();
}

function drawRespawningStump(ctx: CanvasRenderingContext2D, node: ResourceNode): void {
  ctx.save();
  ctx.translate(node.x, node.y);
  ctx.fillStyle = 'rgba(120, 53, 15, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Respawn radial progress ring
  const prog = 1 - node.respawnTimer / node.maxRespawn;
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 4, 12, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawResourceNode(ctx: CanvasRenderingContext2D, node: ResourceNode, time: number): void {
  ctx.save();
  const shake = node.hitShake > 0 ? Math.sin(time * 55) * node.hitShake * 5 : 0;
  ctx.translate(node.x + shake, node.y);

  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (node.kind === 'golden') {
    // Gleaming Golden Bonus Crate!
    const pulse = 1 + Math.sin(time * 6) * 0.06;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -20, -22, 40, 34, 6);
    ctx.fill();
    ctx.stroke();
    // Lid highlight
    ctx.fillStyle = '#fef08a';
    roundRectPath(ctx, -22, -26, 44, 12, 4);
    ctx.fill();
    ctx.stroke();
    // Lock clasp
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-5, -18, 10, 10);
    ctx.font = '900 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText('✨ BONUS', 0, -32);
  } else if (node.kind === 'timber') {
    // Big stacked timber cargo pile
    drawCrateBox(ctx, -10, -4, 24, 20, '#b45309');
    drawCrateBox(ctx, 10, -2, 22, 18, '#92400e');
    drawCrateBox(ctx, 0, -20, 24, 18, '#d97706');
  } else {
    // Wooden street crate
    drawCrateBox(ctx, 0, -8, 30, 26, '#c27829');
  }

  // Tiny HP bar if damaged
  if (node.hp < node.maxHp) {
    const pct = Math.max(0, node.hp / node.maxHp);
    ctx.fillStyle = 'rgba(15,23,42,0.65)';
    roundRectPath(ctx, -18, -36, 36, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#fbbf24';
    roundRectPath(ctx, -17, -35, 34 * pct, 4, 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawCrateBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 4);
  ctx.fill();
  ctx.stroke();

  // Diagonal plank brace
  ctx.strokeStyle = 'rgba(69,26,3,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 4, -h / 2 + 4);
  ctx.lineTo(w / 2 - 4, h / 2 - 4);
  ctx.stroke();

  // Snow dust on top edge
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  roundRectPath(ctx, -w / 2 + 2, -h / 2 - 1, w - 4, 5, 3);
  ctx.fill();
  ctx.restore();
}

function drawPlayerBoss(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player;
  const lv = state.hqLevel;
  const hop = Math.abs(Math.sin(p.walkPhase)) * 5;
  const tilt = Math.sin(p.walkPhase) * 0.08;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Warm gold aura ring under player so they pop cleanly
  ctx.strokeStyle = lv >= 5 ? 'rgba(250, 204, 21, 0.85)' : 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(0, 6, 20, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 16, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Physical back-stack of carried wood planks! (drawn slightly behind/beside player)
  const backOffsetX = -p.facing * 14;
  const visWood = Math.min(18, p.carriedWood);
  for (let i = 0; i < visWood; i++) {
    const swayMult = (i + 1) * 0.65;
    const sx = backOffsetX + p.stackSwayX * swayMult;
    const sy = -14 - i * 4.2 + p.stackSwayY * swayMult * 0.35 - hop * 0.5;
    drawWoodPlank(ctx, sx, sy, 0.92);
  }

  // Body group with hop & walk tilt
  ctx.save();
  ctx.translate(0, -hop);
  ctx.rotate(tilt);

  // Emperor red cape (Lv.5)
  if (lv >= 5) {
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.lineTo(-18 - p.facing * 6, 2);
    ctx.lineTo(14 - p.facing * 4, 2);
    ctx.lineTo(10, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Tiny legs
  const legSwing = Math.sin(p.walkPhase) * 4;
  ctx.fillStyle = '#1e293b';
  roundRectPath(ctx, -8, -4 + legSwing * 0.4, 6, 10, 3);
  ctx.fill();
  roundRectPath(ctx, 2, -4 - legSwing * 0.4, 6, 10, 3);
  ctx.fill();

  // Torso outfit evolves from 裸一貫 -> Emperor!
  const torsoColor =
    lv === 1
      ? '#f8fafc' // White tank top (裸一貫)
      : lv === 2
      ? '#334155' // Street jacket
      : lv === 3
      ? '#d97706' // Mini trenchcoat
      : lv === 4
      ? '#1f2937' // Pinstripe Mafia suit
      : '#111827'; // Emperor tuxedo

  ctx.fillStyle = torsoColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -11, -24, 22, 22, 7);
  ctx.fill();
  ctx.stroke();

  // Outfit accents
  if (lv === 1) {
    // Bare arms / tank top straps
    ctx.fillStyle = '#fed7aa';
    ctx.fillRect(-13, -21, 4, 11);
    ctx.fillRect(9, -21, 4, 11);
  } else if (lv === 2) {
    // Fluttering red street scarf
    ctx.fillStyle = '#ef4444';
    roundRectPath(ctx, -12, -25, 24, 6, 3);
    ctx.fill();
    ctx.fillRect(-p.facing * 9 - 2, -22, 6, 12);
  } else if (lv === 4 || lv === 5) {
    // Tie & gold chain
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-2, -22, 4, 13);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -18, 6, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }

  // Big cute chibi head
  ctx.fillStyle = p.coldFactor > 0.6 ? '#e0f2fe' : '#ffedd5';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, -34, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute rosy cheeks
  ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
  ctx.beginPath();
  ctx.arc(p.facing * 4 - 5, -31, 2.6, 0, Math.PI * 2);
  ctx.arc(p.facing * 4 + 5, -31, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Eyes / Sunglasses
  if (lv >= 3) {
    // Cool gangster shades!
    ctx.fillStyle = '#0f172a';
    roundRectPath(ctx, p.facing * 2 - 9, -39, 8, 6, 2);
    ctx.fill();
    roundRectPath(ctx, p.facing * 2 + 1, -39, 8, 6, 2);
    ctx.fill();
    ctx.fillRect(p.facing * 2 - 1, -37, 2, 2);
    // White glint
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(p.facing * 2 - 7, -38, 2, 2);
    ctx.fillRect(p.facing * 2 + 3, -38, 2, 2);
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(p.facing * 3 - 4, -35, 2.2, 0, Math.PI * 2);
    ctx.arc(p.facing * 3 + 4, -35, 2.2, 0, Math.PI * 2);
    ctx.fill();
    // Band-aid on cheek for Lv.1 street kid charm!
    if (lv === 1) {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(p.facing * -5 - 3, -32, 6, 3);
    }
  }

  // Headgear per Rank!
  if (lv === 1) {
    // Messy spiky hair
    ctx.fillStyle = '#292524';
    ctx.beginPath();
    ctx.arc(0, -39, 13, Math.PI, Math.PI * 2);
    ctx.fill();
  } else if (lv === 2) {
    // Oversized Newsboy Gangster Cap
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -45, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(p.facing * 8, -42, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (lv === 3 || lv === 4) {
    // Classic Mafia Fedora Hat with red/gold band
    ctx.fillStyle = lv === 4 ? '#1f2937' : '#78350f';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -44, 19, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -11, -56, 22, 13, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = lv === 4 ? '#ef4444' : '#fbbf24';
    ctx.fillRect(-11, -48, 22, 3.5);
  } else {
    // Emperor Golden Crown!
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -44);
    ctx.lineTo(-14, -58);
    ctx.lineTo(-5, -51);
    ctx.lineTo(0, -61);
    ctx.lineTo(5, -51);
    ctx.lineTo(14, -58);
    ctx.lineTo(12, -44);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Toy Bat / Golden Cane Swing
  const swingAngle =
    p.swingAnim > 0
      ? p.facing * (-0.9 + Math.sin(p.swingAnim * Math.PI) * 2.1)
      : p.facing * 0.35;
  ctx.save();
  ctx.translate(p.facing * 11, -16);
  ctx.rotate(swingAngle);
  ctx.fillStyle = lv >= 4 ? '#facc15' : '#d97706';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, -3, -22, 6, 24, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore(); // End hop/tilt body group

  // MAX! carry indicator when full
  if (p.carriedWood >= getPlayerMaxCarry(state)) {
    const bob = Math.sin(state.time * 8) * 3;
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#0f172a';
    ctx.strokeText('MAX! 建設へ', 0, -68 + bob);
    ctx.fillStyle = '#fde047';
    ctx.fillText('MAX! 建設へ', 0, -68 + bob);
  }

  ctx.restore();
}

function drawHenchman(ctx: CanvasRenderingContext2D, h: Henchman): void {
  const hop = Math.abs(Math.sin(h.walkPhase)) * 4;
  const isGuard = h.role === 'bodyguard';
  const scale = isGuard ? 1.08 : 0.88;

  ctx.save();
  ctx.translate(h.x, h.y);
  ctx.scale(scale, scale);

  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 5, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Carried wood stack on back
  for (let i = 0; i < Math.min(8, h.carriedWood); i++) {
    drawWoodPlank(ctx, -h.facing * 12, -12 - i * 4 - hop * 0.4, 0.78);
  }

  ctx.translate(0, -hop);

  // Body
  ctx.fillStyle = isGuard ? '#111827' : h.capColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -10, -22, 20, 20, 6);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.arc(0, -32, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Beanie or Bodyguard shades
  if (isGuard) {
    ctx.fillStyle = '#0f172a';
    roundRectPath(ctx, -9, -36, 18, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#1f2937';
    ctx.beginPath();
    ctx.arc(0, -38, 11, Math.PI, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(h.facing * 2 - 3, -32, 1.8, 0, Math.PI * 2);
    ctx.arc(h.facing * 2 + 3, -32, 1.8, 0, Math.PI * 2);
    ctx.fill();
    // Colored beanie cap
    ctx.fillStyle = h.capColor;
    ctx.beginPath();
    ctx.arc(0, -37, 12.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Name badge
  ctx.font = '800 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(15,23,42,0.8)';
  ctx.strokeText(h.name, 0, -50);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText(h.name, 0, -50);

  ctx.restore();
}

function drawCustomer(ctx: CanvasRenderingContext2D, c: Customer): void {
  const hop = Math.abs(Math.sin(c.walkPhase)) * 3.5;
  ctx.save();
  ctx.translate(c.x, c.y);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 11, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -hop);
  ctx.fillStyle = c.shirtColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, -8, -19, 16, 18, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffedd5';
  ctx.beginPath();
  ctx.arc(0, -28, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = c.hairColor;
  ctx.beginPath();
  ctx.arc(0, -31, 10, Math.PI, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(c.facing * 2 - 3, -28, 1.5, 0, Math.PI * 2);
  ctx.arc(c.facing * 2 + 3, -28, 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawRaider(ctx: CanvasRenderingContext2D, r: Raider): void {
  const hop = Math.abs(Math.sin(r.walkPhase)) * 4;
  const scale = r.isBoss ? 1.25 : 0.96;

  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.scale(scale, scale);

  // Red warning circle underneath
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 5, 16, 7, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.translate(0, -hop);

  // Body
  ctx.fillStyle = r.hitFlash > 0.2 ? '#ffffff' : '#312e81';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  roundRectPath(ctx, -10, -22, 20, 20, 6);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = r.hitFlash > 0.2 ? '#fef2f2' : '#fed7aa';
  ctx.beginPath();
  ctx.arc(0, -32, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Angry eyebrows
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-6, -36);
  ctx.lineTo(-1, -33);
  ctx.moveTo(6, -36);
  ctx.lineTo(1, -33);
  ctx.stroke();

  // Rival knit beanie
  ctx.fillStyle = r.hatColor;
  ctx.beginPath();
  ctx.arc(0, -37, 12.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // HP Bar
  const pct = Math.max(0, r.hp / r.maxHp);
  ctx.fillStyle = 'rgba(15,23,42,0.8)';
  roundRectPath(ctx, -16, -54, 32, 6, 3);
  ctx.fill();
  ctx.fillStyle = '#ef4444';
  roundRectPath(ctx, -15, -53, 30 * pct, 4, 2);
  ctx.fill();

  ctx.restore();
}

function drawWoodPlank(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#451a03';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -11, -4, 22, 8, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-8, -2.5, 16, 2);
  ctx.restore();
}

function drawCashBundle(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = '#22c55e';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, -10, -5, 20, 10, 2.5);
  ctx.fill();
  ctx.stroke();
  // Gold band around bills
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-3, -5, 6, 10);
  ctx.restore();
}

function drawGuidanceArrow(ctx: CanvasRenderingContext2D, state: GameState): void {
  const hint = getNextObjective(state);
  if (hint.kind === 'done') return;

  const dx = hint.targetX - state.player.x;
  const dy = hint.targetY - state.player.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 68) return;

  const ang = Math.atan2(dy, dx);
  const bounce = Math.sin(state.time * 7) * 5;
  const orbitR = 46 + bounce;
  const ax = state.player.x + Math.cos(ang) * orbitR;
  const ay = state.player.y - 10 + Math.sin(ang) * orbitR;

  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.fillStyle = hint.kind === 'raider' ? '#ef4444' : '#facc15';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-7, -8);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 8);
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

function drawJoystick(ctx: CanvasRenderingContext2D, input: InputState): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(input.joyOriginX, input.joyOriginY, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const dx = input.joyCurrX - input.joyOriginX;
  const dy = input.joyCurrY - input.joyOriginY;
  const dist = Math.hypot(dx, dy);
  const maxR = 38;
  const clampedX = dist > maxR ? input.joyOriginX + (dx / dist) * maxR : input.joyCurrX;
  const clampedY = dist > maxR ? input.joyOriginY + (dy / dist) * maxR : input.joyCurrY;

  ctx.fillStyle = 'rgba(250, 204, 21, 0.92)';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(clampedX, clampedY, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// Re-export helpers used only if needed by renderer extensions
export { HQ_LEVELS, getFacilityDef };
