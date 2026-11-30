import { sound } from './audio';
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
  getHarvestPower,
  getIncomeMultiplier,
  getPlayerMaxCarry,
  getPlayerSpeed,
  getWarmRadius,
  isHqUpgradeReadyToShow,
  saveGame,
  spawnHenchmanForFacility,
} from './state';
import type {
  GameState,
  InputState,
  Raider,
  ResourceNode,
  ResourceType,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  shape: 'circle' | 'rect' | 'star' | 'smoke' = 'circle',
  speed = 110
): void {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = (0.35 + Math.random() * 0.85) * speed;
    state.particles.push({
      x,
      y,
      z: 8 + Math.random() * 14,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      vz: 80 + Math.random() * 120,
      size: shape === 'smoke' ? 8 + Math.random() * 8 : 3.5 + Math.random() * 4.5,
      color,
      life: 0,
      maxLife: shape === 'smoke' ? 0.9 + Math.random() * 0.5 : 0.45 + Math.random() * 0.45,
      gravity: shape === 'smoke' ? -45 : 380,
      shape,
    });
  }
}

export function spawnFloatingText(
  state: GameState,
  x: number,
  y: number,
  text: string,
  color: string,
  scale = 1
): void {
  state.floatingTexts.push({
    x,
    y,
    text,
    color,
    life: 0,
    maxLife: 1.05,
    scale,
  });
}

function spawnFlyingItem(
  state: GameState,
  type: ResourceType,
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  duration = 0.28
): void {
  state.flyingItems.push({
    id: state.nextEntityId++,
    type,
    startX,
    startY,
    targetX,
    targetY,
    t: 0,
    duration,
    arcHeight: 42 + Math.random() * 24,
  });
}

function syncWoodTotal(state: GameState): void {
  state.wood = state.player.carriedWood + state.stashWood;
}

function consumeOneWood(state: GameState): boolean {
  if (state.player.carriedWood > 0) {
    state.player.carriedWood -= 1;
    syncWoodTotal(state);
    return true;
  }
  if (state.stashWood > 0) {
    state.stashWood -= 1;
    syncWoodTotal(state);
    return true;
  }
  return false;
}

function spawnCelebrationConfetti(state: GameState, x: number, y: number, count = 28): void {
  const palette = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#fef08a', '#fb923c'];
  for (let i = 0; i < count; i++) {
    const col = palette[i % palette.length];
    spawnParticles(state, x, y, col, 1, i % 3 === 0 ? 'star' : 'rect', 180);
  }
}

export function updateSimulation(
  state: GameState,
  input: InputState,
  dt: number,
  onVictory?: () => void
): void {
  const clampedDt = Math.min(dt, 0.05);
  state.time += clampedDt;

  if (state.screenShake > 0) {
    state.screenShake = Math.max(0, state.screenShake - clampedDt * 24);
  }
  if (state.payComboDecay > 0) {
    state.payComboDecay -= clampedDt;
    if (state.payComboDecay <= 0) state.payComboPitch = 0;
  }
  if (state.hqPopAnim > 0) {
    state.hqPopAnim = Math.max(0, state.hqPopAnim - clampedDt * 2.2);
  }
  if (state.raidBannerTimer > 0) {
    state.raidBannerTimer = Math.max(0, state.raidBannerTimer - clampedDt);
  }

  updateWeather(state, clampedDt);
  updatePlayer(state, input, clampedDt, onVictory);
  updateResourceNodes(state, clampedDt);
  updateFacilities(state, clampedDt);
  updateCustomers(state, clampedDt);
  updateHenchmen(state, clampedDt);
  updateRaids(state, clampedDt);
  updateProjectiles(state, clampedDt);
  updatePickups(state, clampedDt);
  updateFlyingItems(state, clampedDt);
  updateParticlesAndTexts(state, clampedDt);

  // Smooth camera follow
  const camLerp = 1 - Math.exp(-7.5 * clampedDt);
  state.camX += (state.player.x - state.camX) * camLerp;
  state.camY += (state.player.y - state.camY) * camLerp;
}

function updateWeather(state: GameState, dt: number): void {
  // Periodic Cold Snap (Blizzard) for Whiteout Survival vibe
  if (state.hqLevel >= 2 && state.hqLevel < 5) {
    if (state.blizzardActiveTimer > 0) {
      state.blizzardActiveTimer -= dt;
    } else {
      state.blizzardTimer -= dt;
      if (state.blizzardTimer <= 0) {
        state.blizzardActiveTimer = 14;
        state.blizzardTimer = 68;
        spawnFloatingText(state, state.player.x, state.player.y - 68, '❄️ 寒波到来！シマの中は暖かい！', '#bae6fd', 1.15);
      }
    }
  } else {
    state.blizzardActiveTimer = 0;
  }

  const windBoost = state.blizzardActiveTimer > 0 ? 3.2 : 1;
  for (const s of state.snowflakes) {
    s.y += s.speedY * windBoost * dt;
    s.x += (s.driftX * windBoost + Math.sin(state.time * 1.4 + s.phase) * 18) * dt;
    if (s.y > WORLD_HEIGHT) {
      s.y = -10;
      s.x = Math.random() * WORLD_WIDTH;
    }
    if (s.x < 0) s.x += WORLD_WIDTH;
    if (s.x > WORLD_WIDTH) s.x -= WORLD_WIDTH;
  }

  // Periodic Golden Bonus Crate in the snow outskirts
  state.goldenCrateTimer -= dt;
  if (state.goldenCrateTimer <= 0) {
    state.goldenCrateTimer = 38;
    const hasGolden = state.nodes.some((n) => n.kind === 'golden' && n.respawnTimer <= 0);
    if (!hasGolden) {
      const ang = Math.random() * Math.PI * 2;
      const rad = Math.min(620, getWarmRadius(state) + 90);
      const gx = clamp(HQ_X + Math.cos(ang) * rad, 240, WORLD_WIDTH - 240);
      const gy = clamp(HQ_Y + Math.sin(ang) * rad, 240, WORLD_HEIGHT - 240);
      state.nodes.push({
        id: `golden_${state.nextEntityId++}`,
        x: gx,
        y: gy,
        kind: 'golden',
        hp: 4,
        maxHp: 4,
        respawnTimer: 0,
        maxRespawn: 9999,
        hitShake: 0,
        woodYield: 5,
        cashYield: 26 + state.hqLevel * 12,
        zone: 1,
      });
      spawnFloatingText(state, gx, gy - 45, '✨ 黄金の宝箱が出現！', '#fde047', 1.15);
      spawnCelebrationConfetti(state, gx, gy, 12);
    }
  }
}

function updatePlayer(
  state: GameState,
  input: InputState,
  dt: number,
  onVictory?: () => void
): void {
  const p = state.player;
  let mx = 0;
  let my = 0;

  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) my -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) my += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) mx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) mx += 1;

  if (input.joyActive && (Math.abs(input.joyVecX) > 0.04 || Math.abs(input.joyVecY) > 0.04)) {
    mx = input.joyVecX;
    my = input.joyVecY;
  } else {
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
  }

  // Check cold outside warm radius
  const distFromHq = Math.hypot(p.x - HQ_X, p.y - HQ_Y);
  const warmRadius = getWarmRadius(state);
  const inSnow = distFromHq > warmRadius;
  const targetCold = inSnow ? (state.blizzardActiveTimer > 0 ? 1 : 0.35) : 0;
  p.coldFactor += (targetCold - p.coldFactor) * Math.min(1, dt * 3);

  const coldSlowdown = 1 - p.coldFactor * 0.22;
  const maxSpeed = getPlayerSpeed(state) * coldSlowdown;

  p.vx = mx * maxSpeed;
  p.vy = my * maxSpeed;
  p.x = clamp(p.x + p.vx * dt, 130, WORLD_WIDTH - 130);
  p.y = clamp(p.y + p.vy * dt, 130, WORLD_HEIGHT - 130);

  // Push out of HQ central collider slightly so character doesn't stand inside bonfire
  const dxHq = p.x - HQ_X;
  const dyHq = p.y - HQ_Y;
  const dHq = Math.hypot(dxHq, dyHq);
  const hqSolidR = 46;
  if (dHq < hqSolidR && dHq > 0.01) {
    p.x = HQ_X + (dxHq / dHq) * hqSolidR;
    p.y = HQ_Y + (dyHq / dHq) * hqSolidR;
  }

  const speedMag = Math.hypot(p.vx, p.vy);
  if (speedMag > 10) {
    p.walkPhase += dt * (9 + speedMag * 0.025);
    if (Math.abs(p.vx) > 6) p.facing = p.vx > 0 ? 1 : -1;
  } else {
    p.walkPhase *= 0.85;
  }

  // Spring sway for back stack
  p.stackSwayX += (-p.vx * 0.032 - p.stackSwayX) * Math.min(1, dt * 10);
  p.stackSwayY += (-p.vy * 0.02 - p.stackSwayY) * Math.min(1, dt * 10);

  if (p.swingAnim > 0) p.swingAnim = Math.max(0, p.swingAnim - dt * 5.2);
  if (p.harvestCooldown > 0) p.harvestCooldown -= dt;
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.payCooldown > 0) p.payCooldown -= dt;

  // Decay visual cash stack slowly on back for stylish display
  const targetCashVis = Math.min(12, Math.floor(state.cash / 15));
  p.visualCashStack += (targetCashVis - p.visualCashStack) * Math.min(1, dt * 5);

  // Auto-stash wood into HQ stockpile when passing right next to HQ (frees back capacity!)
  if (p.carriedWood > 0 && dHq < 105 && p.payCooldown <= 0) {
    // Only stash if not standing on HQ upgrade pad
    const distHqPad = Math.hypot(p.x - HQ_PAD_X, p.y - HQ_PAD_Y);
    if (distHqPad > 58 && p.carriedWood >= getPlayerMaxCarry(state) - 2) {
      const moved = p.carriedWood;
      state.stashWood += moved;
      p.carriedWood = 0;
      syncWoodTotal(state);
      spawnFlyingItem(state, 'wood', p.x, p.y - 25, HQ_X, HQ_Y - 12, 0.3);
      spawnFloatingText(state, HQ_X, HQ_Y - 56, `🪵 ${moved} アジトに保管！`, '#fde68a', 0.95);
    }
  }

  // 1. Auto-attack nearby Rival Raiders with foam bat!
  if (p.attackCooldown <= 0 && state.raiders.length > 0) {
    let closestRaider: Raider | null = null;
    let bestD = 76;
    for (const r of state.raiders) {
      const d = Math.hypot(r.x - p.x, r.y - p.y);
      if (d < bestD) {
        bestD = d;
        closestRaider = r;
      }
    }
    if (closestRaider) {
      p.attackCooldown = Math.max(0.24, 0.44 - state.upgrades.power * 0.03);
      p.swingAnim = 1;
      p.facing = closestRaider.x >= p.x ? 1 : -1;
      const dmg = Math.round(14 + state.upgrades.power * 7);
      damageRaider(state, closestRaider, dmg, p.x, p.y);
      sound.playBonk();
      state.screenShake = Math.max(state.screenShake, 3.5);
    }
  }

  // 2. Auto-harvest nearby Wood/Timber/Golden Crates
  const maxCarry = getPlayerMaxCarry(state);
  if (p.harvestCooldown <= 0) {
    let nearest: ResourceNode | null = null;
    let bestD = 72;
    for (const n of state.nodes) {
      if (n.respawnTimer > 0) continue;
      const d = Math.hypot(n.x - p.x, n.y - p.y);
      if (d < bestD) {
        bestD = d;
        nearest = n;
      }
    }
    if (nearest && (p.carriedWood < maxCarry || nearest.kind === 'golden')) {
      p.harvestCooldown = Math.max(0.22, 0.42 - state.upgrades.power * 0.032);
      p.swingAnim = 1;
      p.facing = nearest.x >= p.x ? 1 : -1;
      hitResourceNode(state, nearest, getHarvestPower(state), true);
    }
  }

  // 3. Auto-collect pending cash & pending wood from built facilities
  for (const def of FACILITIES) {
    const fs = state.facilities[def.id];
    if (!fs.built) continue;
    const distPile = Math.hypot(p.x - fs.cashPileX, p.y - fs.cashPileY);
    if (distPile < 64) {
      if (fs.pendingCash >= 1) {
        const amt = Math.floor(fs.pendingCash);
        fs.pendingCash -= amt;
        state.cash += amt;
        state.totalCashEarned += amt;
        sound.playCash();
        const flies = Math.min(5, Math.max(1, Math.ceil(amt / 8)));
        for (let i = 0; i < flies; i++) {
          spawnFlyingItem(
            state,
            'cash',
            fs.cashPileX + (Math.random() - 0.5) * 20,
            fs.cashPileY + (Math.random() - 0.5) * 14,
            p.x,
            p.y - 28,
            0.24 + i * 0.04
          );
        }
        spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `+💵${amt}`, '#4ade80', 1.1);
      }
      if (fs.pendingWood >= 1 && p.carriedWood < maxCarry) {
        const take = Math.min(Math.floor(fs.pendingWood), maxCarry - p.carriedWood);
        if (take > 0) {
          fs.pendingWood -= take;
          p.carriedWood += take;
          syncWoodTotal(state);
          sound.playChop();
          spawnFlyingItem(state, 'wood', fs.cashPileX, fs.cashPileY, p.x, p.y - 26, 0.25);
          spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `+🪵${take}`, '#fde68a', 1);
        }
      }
    }
  }

  // 4. Auto-pay Facility Construction Pads
  if (p.payCooldown <= 0) {
    for (const def of FACILITIES) {
      const fs = state.facilities[def.id];
      if (fs.built || def.unlockHqLevel > state.hqLevel) continue;
      const dist = Math.hypot(p.x - def.padX, p.y - def.padY);
      if (dist < 56) {
        const remW = def.costWood - fs.paidWood;
        const remC = def.costCash - fs.paidCash;
        let paidAny = false;

        if (remW > 0 && state.wood > 0) {
          const batch = Math.min(remW, state.wood, def.costWood > 20 ? 2 : 1);
          for (let i = 0; i < batch; i++) {
            if (consumeOneWood(state)) {
              fs.paidWood += 1;
              paidAny = true;
            }
          }
          spawnFlyingItem(state, 'wood', p.x, p.y - 28, def.padX, def.padY - 8, 0.22);
        } else if (remC > 0 && state.cash > 0) {
          const step = Math.max(1, Math.ceil(def.costCash / 18));
          const pay = Math.min(remC, state.cash, step);
          state.cash -= pay;
          fs.paidCash += pay;
          paidAny = true;
          spawnFlyingItem(state, 'cash', p.x, p.y - 26, def.padX, def.padY - 8, 0.22);
        }

        if (paidAny) {
          p.payCooldown = 0.075;
          sound.playPayStep(state.payComboPitch);
          state.payComboPitch = Math.min(9, state.payComboPitch + 1);
          state.payComboDecay = 0.6;

          if (fs.paidWood >= def.costWood && fs.paidCash >= def.costCash) {
            fs.built = true;
            fs.buildPopAnim = 1;
            sound.playBuildComplete();
            state.screenShake = Math.max(state.screenShake, 6);
            spawnCelebrationConfetti(state, def.x, def.y, 26);
            spawnFloatingText(state, def.x, def.y - 54, `🎉 ${def.shortName} 完成！`, '#fef08a', 1.25);
            if (def.kind === 'henchman' || def.kind === 'bodyguard') {
              spawnHenchmanForFacility(state, def.id);
            }
            saveGame(state);
          }
        }
        break;
      }
    }
  }

  // 5. Auto-pay HQ Upgrade Pad
  if (p.payCooldown <= 0 && isHqUpgradeReadyToShow(state)) {
    const distHqPad = Math.hypot(p.x - HQ_PAD_X, p.y - HQ_PAD_Y);
    if (distHqPad < 58) {
      const hqDef = getHqDef(state.hqLevel);
      const remW = hqDef.upgradeWood - state.hqPaidWood;
      const remC = hqDef.upgradeCash - state.hqPaidCash;
      let paidAny = false;

      if (remW > 0 && state.wood > 0) {
        const batch = Math.min(remW, state.wood, hqDef.upgradeWood > 25 ? 2 : 1);
        for (let i = 0; i < batch; i++) {
          if (consumeOneWood(state)) {
            state.hqPaidWood += 1;
            paidAny = true;
          }
        }
        spawnFlyingItem(state, 'wood', p.x, p.y - 28, HQ_PAD_X, HQ_PAD_Y - 10, 0.22);
      } else if (remC > 0 && state.cash > 0) {
        const step = Math.max(2, Math.ceil(hqDef.upgradeCash / 20));
        const pay = Math.min(remC, state.cash, step);
        state.cash -= pay;
        state.hqPaidCash += pay;
        paidAny = true;
        spawnFlyingItem(state, 'cash', p.x, p.y - 26, HQ_PAD_X, HQ_PAD_Y - 10, 0.22);
      }

      if (paidAny) {
        p.payCooldown = 0.07;
        sound.playPayStep(state.payComboPitch);
        state.payComboPitch = Math.min(9, state.payComboPitch + 1);
        state.payComboDecay = 0.6;

        if (state.hqPaidWood >= hqDef.upgradeWood && state.hqPaidCash >= hqDef.upgradeCash) {
          state.hqLevel += 1;
          state.hqPaidWood = 0;
          state.hqPaidCash = 0;
          state.hqPopAnim = 1;
          const newDef = getHqDef(state.hqLevel);
          sound.playRankUp();
          state.screenShake = Math.max(state.screenShake, 10);
          spawnCelebrationConfetti(state, HQ_X, HQ_Y - 20, 48);
          spawnFloatingText(
            state,
            HQ_X,
            HQ_Y - 82,
            `👑 RANK UP! ${newDef.bossRankName}！`,
            '#fde047',
            1.45
          );
          saveGame(state);

          if (state.hqLevel >= HQ_LEVELS.length && !state.victoryShown) {
            state.victoryShown = true;
            saveGame(state);
            if (onVictory) onVictory();
          }
        }
      }
    }
  }
}

function hitResourceNode(
  state: GameState,
  node: ResourceNode,
  damage: number,
  byPlayer: boolean
): number {
  node.hp -= damage;
  node.hitShake = 1;
  if (byPlayer) {
    sound.playChop();
  }

  const chipColor = node.kind === 'golden' ? '#fbbf24' : '#d97706';
  spawnParticles(state, node.x, node.y, chipColor, 6, 'rect', 120);

  let gainedWood = 0;
  if (node.hp <= 0) {
    gainedWood = node.woodYield;
    if (byPlayer) {
      const maxCarry = getPlayerMaxCarry(state);
      const room = Math.max(0, maxCarry - state.player.carriedWood);
      const toBack = Math.min(gainedWood, room);
      const overflow = gainedWood - toBack;
      state.player.carriedWood += toBack;
      state.stashWood += overflow;
      syncWoodTotal(state);

      for (let i = 0; i < Math.min(4, gainedWood); i++) {
        spawnFlyingItem(
          state,
          'wood',
          node.x + (Math.random() - 0.5) * 18,
          node.y,
          state.player.x,
          state.player.y - 28,
          0.26 + i * 0.04
        );
      }
      spawnFloatingText(state, node.x, node.y - 26, `+🪵${gainedWood}`, '#fde68a', 1.08);

      if (node.cashYield > 0) {
        state.cash += node.cashYield;
        state.totalCashEarned += node.cashYield;
        sound.playCash();
        spawnCelebrationConfetti(state, node.x, node.y, 20);
        spawnFloatingText(state, node.x, node.y - 50, `✨ +💵${node.cashYield}！`, '#4ade80', 1.3);
      }
    }

    if (node.kind === 'golden') {
      // Remove one-time golden crate
      const idx = state.nodes.indexOf(node);
      if (idx >= 0) state.nodes.splice(idx, 1);
    } else {
      node.respawnTimer = node.maxRespawn;
      node.hp = node.maxHp;
    }
  } else if (byPlayer) {
    // Give 1 wood per hit if not broken yet for instant gratification!
    const maxCarry = getPlayerMaxCarry(state);
    if (state.player.carriedWood < maxCarry && node.woodYield > 1) {
      node.woodYield -= 1;
      state.player.carriedWood += 1;
      syncWoodTotal(state);
      spawnFlyingItem(state, 'wood', node.x, node.y, state.player.x, state.player.y - 28, 0.24);
      spawnFloatingText(state, node.x, node.y - 22, '+🪵1', '#fde68a', 0.92);
    }
  }
  return gainedWood;
}

function updateResourceNodes(state: GameState, dt: number): void {
  for (const n of state.nodes) {
    if (n.hitShake > 0) n.hitShake = Math.max(0, n.hitShake - dt * 6);
    if (n.respawnTimer > 0) {
      n.respawnTimer -= dt;
      if (n.respawnTimer <= 0) {
        n.respawnTimer = 0;
        n.hp = n.maxHp;
        n.woodYield = n.kind === 'timber' ? 5 : 3;
        n.hitShake = 0.6;
        spawnParticles(state, n.x, n.y, '#fef3c7', 5, 'circle', 60);
      }
    }
  }
}

function updateFacilities(state: GameState, dt: number): void {
  const incomeMult = getIncomeMultiplier(state);

  for (const def of FACILITIES) {
    const fs = state.facilities[def.id];
    if (!fs.built) continue;

    if (fs.buildPopAnim > 0) fs.buildPopAnim = Math.max(0, fs.buildPopAnim - dt * 2.5);
    if (fs.flashTimer > 0) fs.flashTimer = Math.max(0, fs.flashTimer - dt * 3);

    // Shops spawn customers and earn cash
    if (def.kind === 'shop' || def.kind === 'vault') {
      fs.cycleTimer += dt;
      const cycle = def.cycleTime ?? 3;
      if (fs.cycleTimer >= cycle) {
        fs.cycleTimer -= cycle;
        if (def.kind === 'vault') {
          const earned = Math.round((def.cashPerCycle ?? 35) * incomeMult);
          fs.pendingCash = Math.min(800, fs.pendingCash + earned);
          fs.flashTimer = 0.6;
          spawnParticles(state, fs.cashPileX, fs.cashPileY, '#fde047', 4, 'star', 55);
        } else {
          // Spawn a cute customer kid if under cap
          const activeForShop = state.customers.filter((c) => c.targetFacilityId === def.id).length;
          if (activeForShop < 2 && state.customers.length < 14) {
            spawnCustomerForShop(state, def.id, def.padX, def.padY);
          } else {
            // Still produce cash steadily even if crowded
            const earned = Math.round((def.cashPerCycle ?? 5) * incomeMult);
            fs.pendingCash = Math.min(500, fs.pendingCash + earned);
          }
        }
      }
    }

    // Wood generator
    if (def.kind === 'generator') {
      fs.cycleTimer += dt;
      const cycle = def.cycleTime ?? 4.5;
      if (fs.cycleTimer >= cycle) {
        fs.cycleTimer -= cycle;
        if (fs.pendingWood < 16) {
          fs.pendingWood += def.woodPerCycle ?? 2;
          fs.flashTimer = 0.5;
          spawnParticles(state, fs.cashPileX, fs.cashPileY, '#d97706', 3, 'rect', 45);
        }
      }
    }

    // Defense Turrets
    if (def.kind === 'turret') {
      if (fs.turretCooldown > 0) fs.turretCooldown -= dt;
      if (state.raiders.length > 0) {
        const range = def.range ?? 340;
        let target: Raider | null = null;
        let bestD = range;
        for (const r of state.raiders) {
          const d = Math.hypot(r.x - def.x, r.y - def.y);
          if (d < bestD) {
            bestD = d;
            target = r;
          }
        }
        if (target) {
          fs.turretAngle = Math.atan2(target.y - def.y, target.x - def.x);
          if (fs.turretCooldown <= 0) {
            fs.turretCooldown = def.cycleTime ?? 0.7;
            const speed = 520;
            state.projectiles.push({
              id: state.nextEntityId++,
              x: def.x + Math.cos(fs.turretAngle) * 24,
              y: def.y - 18 + Math.sin(fs.turretAngle) * 24,
              vx: Math.cos(fs.turretAngle) * speed,
              vy: Math.sin(fs.turretAngle) * speed,
              targetId: target.id,
              damage: def.damage ?? 16,
              color: def.id === 'turret_west' ? '#38bdf8' : '#f97316',
              radius: def.id === 'turret_west' ? 7 : 9,
              life: 1.4,
            });
            sound.playShoot();
            fs.flashTimer = 0.4;
          }
        }
      }
    }
  }
}

function spawnCustomerForShop(
  state: GameState,
  facilityId: string,
  padX: number,
  padY: number
): void {
  const ang = Math.random() * Math.PI * 2;
  const dist = 260 + Math.random() * 110;
  const startX = clamp(padX + Math.cos(ang) * dist, 150, WORLD_WIDTH - 150);
  const startY = clamp(padY + Math.sin(ang) * dist, 150, WORLD_HEIGHT - 150);
  const shirts = ['#ec4899', '#3b82f6', '#10b981', '#f97316', '#8b5cf6', '#eab308'];
  const hairs = ['#1f2937', '#78350f', '#92400e', '#451a03'];
  state.customers.push({
    id: state.nextEntityId++,
    x: startX,
    y: startY,
    targetFacilityId: facilityId,
    state: 'walking_in',
    timer: 0,
    shirtColor: shirts[Math.floor(Math.random() * shirts.length)],
    hairColor: hairs[Math.floor(Math.random() * hairs.length)],
    facing: 1,
    walkPhase: Math.random() * 6,
    exitX: startX,
    exitY: startY,
  });
}

function updateCustomers(state: GameState, dt: number): void {
  const incomeMult = getIncomeMultiplier(state);
  for (let i = state.customers.length - 1; i >= 0; i--) {
    const c = state.customers[i];
    const def = getFacilityDef(c.targetFacilityId);
    const fs = state.facilities[c.targetFacilityId];
    if (!def || !fs) {
      state.customers.splice(i, 1);
      continue;
    }

    if (c.state === 'walking_in') {
      const tx = def.padX + ((c.id % 3) - 1) * 16;
      const ty = def.padY + 6;
      const dx = tx - c.x;
      const dy = ty - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        c.state = 'buying';
        c.timer = 0.7;
      } else {
        const spd = 95;
        c.x += (dx / dist) * spd * dt;
        c.y += (dy / dist) * spd * dt;
        c.facing = dx >= 0 ? 1 : -1;
        c.walkPhase += dt * 9;
      }
    } else if (c.state === 'buying') {
      c.timer -= dt;
      if (c.timer <= 0) {
        const earned = Math.round((def.cashPerCycle ?? 5) * incomeMult);
        fs.pendingCash = Math.min(600, fs.pendingCash + earned);
        fs.flashTimer = 0.5;
        spawnFlyingItem(state, 'cash', c.x, c.y - 18, fs.cashPileX, fs.cashPileY, 0.25);
        spawnParticles(state, c.x, c.y - 24, '#fef08a', 4, 'star', 55);
        c.state = 'walking_out';
      }
    } else {
      const dx = c.exitX - c.x;
      const dy = c.exitY - c.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 18) {
        state.customers.splice(i, 1);
      } else {
        const spd = 105;
        c.x += (dx / dist) * spd * dt;
        c.y += (dy / dist) * spd * dt;
        c.facing = dx >= 0 ? 1 : -1;
        c.walkPhase += dt * 9;
      }
    }
  }
}

function updateHenchmen(state: GameState, dt: number): void {
  const baseSpeed = 155 + state.upgrades.speed * 15;

  for (const h of state.henchmen) {
    if (h.swingAnim > 0) h.swingAnim = Math.max(0, h.swingAnim - dt * 5);
    if (h.actionCooldown > 0) h.actionCooldown -= dt;

    let tx = h.homeX;
    let ty = h.homeY;

    if (h.role === 'bodyguard') {
      // Hunt closest raider!
      if (state.raiders.length > 0) {
        let best = state.raiders[0];
        let bestD = Infinity;
        for (const r of state.raiders) {
          const d = Math.hypot(r.x - h.x, r.y - h.y);
          if (d < bestD) {
            bestD = d;
            best = r;
          }
        }
        tx = best.x;
        ty = best.y;
        h.state = 'chase_raider';
        if (bestD < 46 && h.actionCooldown <= 0) {
          h.actionCooldown = 0.52;
          h.swingAnim = 1;
          damageRaider(state, best, 24 + state.upgrades.power * 5, h.x, h.y);
          sound.playBonk();
        }
      } else {
        // Patrol nicely around central turf
        const patrolAngle = state.time * 0.65;
        tx = HQ_X + Math.cos(patrolAngle) * 210;
        ty = HQ_Y + Math.sin(patrolAngle) * 165;
        h.state = 'idle';
      }
    } else {
      // Hauler Henchman AI:
      // 1) If carrying enough wood, deposit to HQ!
      if (h.carriedWood >= h.maxCarry) {
        h.state = 'return_wood';
        tx = HQ_X;
        ty = HQ_Y + 46;
        if (Math.hypot(tx - h.x, ty - h.y) < 42) {
          state.stashWood += h.carriedWood;
          syncWoodTotal(state);
          spawnFlyingItem(state, 'wood', h.x, h.y - 20, HQ_X, HQ_Y - 12, 0.28);
          spawnFloatingText(state, HQ_X, HQ_Y - 48, `${h.name} +🪵${h.carriedWood}`, '#fde68a', 0.85);
          h.carriedWood = 0;
          h.state = 'idle';
        }
      } else {
        // 2) Check if any built shop has pending cash >= 15
        let bestCashFac: string | null = null;
        let maxPending = 14;
        for (const def of FACILITIES) {
          const fs = state.facilities[def.id];
          if (fs.built && fs.pendingCash > maxPending) {
            maxPending = fs.pendingCash;
            bestCashFac = def.id;
          }
        }

        if (bestCashFac) {
          const fs = state.facilities[bestCashFac];
          h.state = 'collect_cash';
          tx = fs.cashPileX;
          ty = fs.cashPileY;
          if (Math.hypot(tx - h.x, ty - h.y) < 36) {
            const amt = Math.floor(fs.pendingCash);
            if (amt > 0) {
              fs.pendingCash -= amt;
              state.cash += amt;
              state.totalCashEarned += amt;
              spawnFlyingItem(state, 'cash', fs.cashPileX, fs.cashPileY, HQ_X, HQ_Y - 15, 0.35);
              spawnFloatingText(state, fs.cashPileX, fs.cashPileY - 22, `${h.name} +💵${amt}`, '#4ade80', 0.85);
            }
          }
        } else {
          // 3) Chop nearest wood node
          let bestNode: ResourceNode | null = null;
          let bestD = Infinity;
          for (const n of state.nodes) {
            if (n.respawnTimer > 0 || n.kind === 'golden') continue;
            const d = Math.hypot(n.x - h.x, n.y - h.y);
            if (d < bestD) {
              bestD = d;
              bestNode = n;
            }
          }
          if (bestNode) {
            h.state = 'harvest';
            tx = bestNode.x;
            ty = bestNode.y;
            if (bestD < 52 && h.actionCooldown <= 0) {
              h.actionCooldown = 0.62;
              h.swingAnim = 1;
              const got = hitResourceNode(state, bestNode, 1.35, false);
              if (got > 0) {
                h.carriedWood += got;
              }
            }
          }
        }
      }
    }

    const dx = tx - h.x;
    const dy = ty - h.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 14) {
      const spd = h.role === 'bodyguard' ? baseSpeed * 1.15 : baseSpeed;
      h.vx = (dx / dist) * spd;
      h.vy = (dy / dist) * spd;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.facing = h.vx >= 0 ? 1 : -1;
      h.walkPhase += dt * 10;
    } else {
      h.vx = 0;
      h.vy = 0;
    }
  }
}

function updateRaids(state: GameState, dt: number): void {
  // Raids begin once HQ reaches Level 2 (just like Whiteout Survival ads once camp grows!)
  if (state.hqLevel >= 2 && state.raiders.length === 0) {
    state.raidTimer -= dt;
    if (state.raidTimer <= 0) {
      state.raidWave += 1;
      state.raidTimer = Math.max(40, 62 - state.hqLevel * 4);
      state.raidBannerTimer = 4.5;
      sound.playRaidAlert();

      const count = Math.min(6, 2 + Math.floor(state.raidWave * 0.7) + (state.hqLevel >= 4 ? 1 : 0));
      const baseAngle = Math.random() * Math.PI * 2;
      const spawnDist = Math.min(820, getWarmRadius(state) + 210);
      const hats = ['#7c3aed', '#059669', '#be123c'];

      for (let i = 0; i < count; i++) {
        const ang = baseAngle + (i - count / 2) * 0.24;
        const rx = clamp(HQ_X + Math.cos(ang) * spawnDist, 140, WORLD_WIDTH - 140);
        const ry = clamp(HQ_Y + Math.sin(ang) * spawnDist, 140, WORLD_HEIGHT - 140);
        const isBoss = i === 0 && state.raidWave >= 2;
        const maxHp = (isBoss ? 68 : 34) + state.raidWave * 8;
        state.raiders.push({
          id: state.nextEntityId++,
          x: rx,
          y: ry,
          vx: 0,
          vy: 0,
          hp: maxHp,
          maxHp,
          speed: isBoss ? 86 : 102 + Math.random() * 14,
          facing: rx < HQ_X ? 1 : -1,
          walkPhase: Math.random() * 6,
          hitFlash: 0,
          knockbackX: 0,
          knockbackY: 0,
          attackCooldown: 0,
          stolenCash: 0,
          targetFacilityId: null,
          fleeing: false,
          hatColor: hats[i % hats.length],
          isBoss,
        });
      }
    }
  }

  for (let i = state.raiders.length - 1; i >= 0; i--) {
    const r = state.raiders[i];
    if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt * 5);
    if (r.attackCooldown > 0) r.attackCooldown -= dt;

    // Apply knockback decay
    r.x = clamp(r.x + r.knockbackX * dt, 100, WORLD_WIDTH - 100);
    r.y = clamp(r.y + r.knockbackY * dt, 100, WORLD_HEIGHT - 100);
    r.knockbackX *= Math.pow(0.05, dt);
    r.knockbackY *= Math.pow(0.05, dt);

    // Move toward central HQ or nearest built shop
    let tx = HQ_X;
    let ty = HQ_Y;
    let bestD = Math.hypot(HQ_X - r.x, HQ_Y - r.y);
    for (const def of FACILITIES) {
      const fs = state.facilities[def.id];
      if (fs.built && fs.pendingCash > 5) {
        const d = Math.hypot(fs.cashPileX - r.x, fs.cashPileY - r.y);
        if (d < bestD) {
          bestD = d;
          tx = fs.cashPileX;
          ty = fs.cashPileY;
          r.targetFacilityId = def.id;
        }
      }
    }

    const dx = tx - r.x;
    const dy = ty - r.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 28) {
      r.vx = (dx / dist) * r.speed;
      r.vy = (dy / dist) * r.speed;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.facing = r.vx >= 0 ? 1 : -1;
      r.walkPhase += dt * 10;
    } else if (r.attackCooldown <= 0) {
      // Mischievously shake the stand (doesn't destroy buildings, just pilfers tiny cash to keep it fun & fair)
      r.attackCooldown = 1.6;
      if (r.targetFacilityId) {
        const fs = state.facilities[r.targetFacilityId];
        if (fs && fs.pendingCash >= 3) {
          const steal = Math.min(5, Math.floor(fs.pendingCash));
          fs.pendingCash -= steal;
          r.stolenCash += steal;
          spawnFloatingText(state, r.x, r.y - 30, '😈 ニヤリ！', '#f87171', 0.85);
        }
      }
    }
  }
}

function damageRaider(
  state: GameState,
  raider: Raider,
  damage: number,
  fromX: number,
  fromY: number
): void {
  raider.hp -= damage;
  raider.hitFlash = 1;
  const dx = raider.x - fromX;
  const dy = raider.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  raider.knockbackX = (dx / d) * 260;
  raider.knockbackY = (dy / d) * 260;

  spawnParticles(state, raider.x, raider.y - 16, '#fef08a', 6, 'star', 130);
  spawnFloatingText(state, raider.x, raider.y - 34, `POW! -${damage}`, '#fbbf24', 0.95);

  if (raider.hp <= 0) {
    const idx = state.raiders.indexOf(raider);
    if (idx >= 0) state.raiders.splice(idx, 1);

    const bounty = (raider.isBoss ? 28 : 12) + raider.stolenCash + state.hqLevel * 3;
    state.pickups.push({
      id: state.nextEntityId++,
      type: 'cash',
      x: raider.x,
      y: raider.y,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      amount: bounty,
      life: 35,
    });
    spawnCelebrationConfetti(state, raider.x, raider.y - 14, raider.isBoss ? 18 : 10);
    spawnFloatingText(
      state,
      raider.x,
      raider.y - 48,
      raider.isBoss ? `💥 リーダー撃退！+💵${bounty}` : `💫 撃退！+💵${bounty}`,
      '#4ade80',
      1.15
    );
  }
}

function updateProjectiles(state: GameState, dt: number): void {
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const pr = state.projectiles[i];
    pr.life -= dt;
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    if (pr.life <= 0) {
      state.projectiles.splice(i, 1);
      continue;
    }

    let hit = false;
    for (const r of state.raiders) {
      if (Math.hypot(r.x - pr.x, r.y - pr.y) < 26) {
        damageRaider(state, r, pr.damage, pr.x - pr.vx * 0.05, pr.y - pr.vy * 0.05);
        spawnParticles(state, pr.x, pr.y, pr.color, 6, 'circle', 90);
        hit = true;
        break;
      }
    }
    if (hit) {
      state.projectiles.splice(i, 1);
    }
  }
}

function updatePickups(state: GameState, dt: number): void {
  const p = state.player;
  for (let i = state.pickups.length - 1; i >= 0; i--) {
    const pk = state.pickups[i];
    pk.life -= dt;
    pk.x += pk.vx * dt;
    pk.y += pk.vy * dt;
    pk.vx *= Math.pow(0.08, dt);
    pk.vy *= Math.pow(0.08, dt);

    const dist = Math.hypot(p.x - pk.x, p.y - pk.y);
    if (dist < 130) {
      const pull = 360 * dt;
      pk.x += ((p.x - pk.x) / (dist || 1)) * pull;
      pk.y += ((p.y - pk.y) / (dist || 1)) * pull;
    }
    if (dist < 28) {
      if (pk.type === 'cash') {
        state.cash += pk.amount;
        state.totalCashEarned += pk.amount;
        sound.playCash();
        spawnFloatingText(state, p.x, p.y - 42, `+💵${pk.amount}`, '#4ade80', 1.05);
      } else {
        state.player.carriedWood += pk.amount;
        syncWoodTotal(state);
        sound.playChop();
      }
      state.pickups.splice(i, 1);
      continue;
    }

    if (pk.life <= 0) {
      state.pickups.splice(i, 1);
    }
  }
}

function updateFlyingItems(state: GameState, dt: number): void {
  for (let i = state.flyingItems.length - 1; i >= 0; i--) {
    const f = state.flyingItems[i];
    f.t += dt / f.duration;
    if (f.t >= 1) {
      state.flyingItems.splice(i, 1);
    }
  }
}

function updateParticlesAndTexts(state: GameState, dt: number): void {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      state.particles.splice(i, 1);
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vz -= pt.gravity * dt;
    pt.z = Math.max(0, pt.z + pt.vz * dt);
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life += dt;
    ft.y -= 32 * dt;
    if (ft.life >= ft.maxLife) {
      state.floatingTexts.splice(i, 1);
    }
  }
}
