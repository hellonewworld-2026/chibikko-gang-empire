import {
  getCaravanOptionsForEra,
  WORLD_EVENTS,
  WORLD_EVENT_IDS,
  type CaravanChoiceId,
  type WorldEventId,
} from '../data/events';
import type { CarryItemId } from '../data/items';
import { addEmpireScore } from './empire';
import { spawnCelebrationConfetti, spawnFloatingText, spawnParticles } from './effects';
import type { GameState, SimCallbacks } from './types';

function pickNextEventId(): WorldEventId {
  const idx = Math.floor(Math.random() * WORLD_EVENT_IDS.length);
  return WORLD_EVENT_IDS[idx] ?? 'caravan';
}

function randomCooldown(): number {
  return 90 + Math.random() * 40;
}

export function startWorldEvent(state: GameState, id: WorldEventId, cb?: SimCallbacks): void {
  const def = WORLD_EVENTS[id];
  const caravanX = state.stage.hqX - 96;
  const caravanY = state.stage.hqY + 118;

  state.worldEvent.activeId = id;
  state.worldEvent.timer = def.durationSec;
  state.worldEvent.maxDuration = def.durationSec;
  state.worldEvent.caravanX = caravanX;
  state.worldEvent.caravanY = caravanY;
  state.worldEvent.caravanClaimed = false;

  cb?.onSfx?.('rankUp');
  spawnFloatingText(
    state,
    id === 'caravan' ? caravanX : state.player.x,
    id === 'caravan' ? caravanY - 52 : state.player.y - 68,
    `${def.icon} ${def.nameJa} 発生！`,
    def.accentColor,
    1.25
  );
  if (id === 'caravan') {
    spawnCelebrationConfetti(state, caravanX, caravanY - 12, 18);
  }
}

export function updateWorldEvents(state: GameState, dt: number, cb?: SimCallbacks): void {
  const we = state.worldEvent;

  if (we.prodBoostTimer > 0) {
    we.prodBoostTimer = Math.max(0, we.prodBoostTimer - dt);
    if (we.prodBoostTimer <= 0) {
      we.prodBoostMult = 1;
    }
  }

  if (we.activeId !== null) {
    // Pause or clear caravan prompt cleanly if blizzard or era boss overrides
    if (we.activeId === 'caravan' && !we.caravanClaimed) {
      const dist = Math.hypot(state.player.x - we.caravanX, state.player.y - we.caravanY);
      if (dist <= 64) {
        cb?.onCaravanInteract?.(state);
      }
    }

    we.timer -= dt;
    if (we.timer <= 0) {
      we.activeId = null;
      we.timer = 0;
      we.maxDuration = 0;
      we.cooldown = randomCooldown();
    }
    return;
  }

  // Only start random positive events after tutorial step 7, exclusively from blizzards & active Era Bosses
  if (state.primitive.tutorialStep < 7) return;
  if (state.blizzardActiveTimer > 0) return;
  if (state.eraBoss.phase === 'warning' || state.eraBoss.phase === 'active') return;

  we.cooldown -= dt;
  if (we.cooldown <= 0) {
    startWorldEvent(state, pickNextEventId(), cb);
  }
}

export function applyCaravanChoice(
  state: GameState,
  choiceId: CaravanChoiceId,
  cb?: SimCallbacks
): boolean {
  const we = state.worldEvent;
  if (we.activeId !== 'caravan' || we.caravanClaimed) return false;

  const opts = getCaravanOptionsForEra(state.hqLevel);
  const chosen = opts.find((o) => o.id === choiceId);
  if (!chosen) return false;

  if (chosen.items) {
    for (const [k, amt] of Object.entries(chosen.items)) {
      if (typeof amt === 'number' && amt > 0) {
        state.inventory[k as CarryItemId] += amt;
      }
    }
  }
  if (chosen.cash && chosen.cash > 0) {
    state.inventory.cash += chosen.cash;
    state.totalCashEarned += chosen.cash;
  }
  if (chosen.prodBoostSec && chosen.prodBoostSec > 0) {
    we.prodBoostTimer = chosen.prodBoostSec;
    we.prodBoostMult = 1.8;
  }

  we.caravanClaimed = true;
  we.activeId = null;
  we.timer = 0;
  we.maxDuration = 0;
  we.cooldown = randomCooldown();

  addEmpireScore(state.empire, 'commerce', 12);
  cb?.onSfx?.('buildComplete');
  spawnCelebrationConfetti(state, we.caravanX, we.caravanY - 14, 24);
  spawnParticles(state, we.caravanX, we.caravanY - 10, '#facc15', 10, 'star', 130);
  spawnFloatingText(
    state,
    we.caravanX,
    we.caravanY - 58,
    `🐪 交易完了！${chosen.icon} ${chosen.titleJa}`,
    '#fde047',
    1.22
  );
  cb?.onSave?.(state);
  return true;
}
