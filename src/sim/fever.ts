import type { FeverState } from './types';

export const FEVER_COMBO_WINDOW = 3.5;
export const FEVER_DURATION = 12;
export const FEVER_DECAY_PER_SEC = 4.5;

export interface FeverMultipliers {
  readonly active: boolean;
  readonly speedMult: number;
  readonly harvestMult: number;
  readonly combatMult: number;
  readonly incomeMult: number;
  readonly immuneToCold: boolean;
}

export function createInitialFeverState(initialGauge = 0): FeverState {
  return {
    comboCount: 0,
    comboTimer: 0,
    gauge: Math.max(0, Math.min(100, initialGauge)),
    activeTimer: 0,
    maxDuration: FEVER_DURATION,
  };
}

/**
 * Registers a combo action (harvest, dig, pay, cash collect, enemy defeat).
 * Returns true if this action triggered Boss Time!
 */
export function registerFeverAction(
  fever: FeverState,
  basePoints: number,
  feverGainMult = 1
): boolean {
  fever.comboCount += 1;
  fever.comboTimer = FEVER_COMBO_WINDOW;

  if (fever.activeTimer > 0) {
    // Extend slightly up to maxDuration on sustained combos
    fever.activeTimer = Math.min(fever.maxDuration, fever.activeTimer + 0.18);
    return false;
  }

  const comboMult = 1 + Math.min(1.0, fever.comboCount * 0.05);
  fever.gauge = Math.min(100, fever.gauge + basePoints * comboMult * Math.max(0.5, feverGainMult));

  if (fever.gauge >= 100) {
    fever.gauge = 100;
    fever.activeTimer = fever.maxDuration;
    return true;
  }
  return false;
}

export function updateFever(fever: FeverState, dt: number): void {
  if (fever.activeTimer > 0) {
    fever.activeTimer = Math.max(0, fever.activeTimer - dt);
    fever.gauge = (fever.activeTimer / fever.maxDuration) * 100;
    if (fever.activeTimer <= 0) {
      fever.gauge = 0;
      fever.comboCount = 0;
      fever.comboTimer = 0;
    }
    return;
  }

  if (fever.comboTimer > 0) {
    fever.comboTimer = Math.max(0, fever.comboTimer - dt);
    if (fever.comboTimer <= 0) {
      fever.comboCount = 0;
    }
  } else if (fever.gauge > 0) {
    fever.gauge = Math.max(0, fever.gauge - FEVER_DECAY_PER_SEC * dt);
  }
}

export function getFeverMultipliers(
  fever: Readonly<FeverState>,
  doctrineBossTimeIncomeMult = 1
): FeverMultipliers {
  if (fever.activeTimer <= 0) {
    return {
      active: false,
      speedMult: 1,
      harvestMult: 1,
      combatMult: 1,
      incomeMult: 1,
      immuneToCold: false,
    };
  }
  return {
    active: true,
    speedMult: 1.35,
    harvestMult: 2.0,
    combatMult: 1.65,
    incomeMult: 1.5 * Math.max(1, doctrineBossTimeIncomeMult),
    immuneToCold: true,
  };
}
