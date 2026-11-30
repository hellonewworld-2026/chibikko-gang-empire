import type { DayNightState, DayPhase } from './types';

export const DAY_CYCLE_DURATION = 150;

export interface DayNightVisual {
  readonly phase: DayPhase;
  readonly label: string;
  readonly icon: string;
  readonly ambientColor: string;
  readonly ambientAlpha: number;
  readonly nightIntensity: number;
  readonly coldMult: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

export function computeDayNightFromTime(timeSec: number): DayNightState {
  const safeTime = Number.isFinite(timeSec) ? ((timeSec % DAY_CYCLE_DURATION) + DAY_CYCLE_DURATION) % DAY_CYCLE_DURATION : 0;
  const n = safeTime / DAY_CYCLE_DURATION;

  let phase: DayPhase;
  let nightIntensity: number;
  let coldMult: number;

  if (n < 0.14) {
    // Dawn: fading out from night -> day
    const t = n / 0.14;
    phase = 'dawn';
    nightIntensity = lerp(0.58, 0.0, t);
    coldMult = lerp(1.5, 1.0, t);
  } else if (n < 0.56) {
    // Bright crisp winter day
    phase = 'day';
    nightIntensity = 0;
    coldMult = 1.0;
  } else if (n < 0.72) {
    // Golden sunset dusk -> deepening cold
    const t = (n - 0.56) / 0.16;
    phase = 'dusk';
    nightIntensity = lerp(0.0, 0.55, t);
    coldMult = lerp(1.0, 1.45, t);
  } else {
    // Deep winter night (coldest!)
    const t = (n - 0.72) / 0.28;
    phase = 'night';
    const midnightWave = Math.sin(t * Math.PI);
    nightIntensity = 0.55 + midnightWave * 0.12;
    coldMult = 1.55 + midnightWave * 0.25;
  }

  return {
    timeSec: safeTime,
    normalized: n,
    phase,
    nightIntensity,
    coldMult,
  };
}

export function createInitialDayNightState(initialTimeSec = 25): DayNightState {
  // Start in bright morning/day so first impression is clear and inviting
  return computeDayNightFromTime(initialTimeSec);
}

export function updateDayNight(state: DayNightState, dt: number): DayNightState {
  return computeDayNightFromTime(state.timeSec + Math.max(0, dt));
}

export function getDayNightVisual(dn: Readonly<DayNightState>): DayNightVisual {
  switch (dn.phase) {
    case 'dawn':
      return {
        phase: 'dawn',
        label: '明け方',
        icon: '🌅',
        ambientColor: 'rgba(55, 48, 107, 1)',
        ambientAlpha: dn.nightIntensity * 0.78,
        nightIntensity: dn.nightIntensity,
        coldMult: dn.coldMult,
      };
    case 'day':
      return {
        phase: 'day',
        label: '昼',
        icon: '☀️',
        ambientColor: 'rgba(15, 23, 42, 1)',
        ambientAlpha: 0,
        nightIntensity: 0,
        coldMult: 1.0,
      };
    case 'dusk':
      return {
        phase: 'dusk',
        label: '夕暮れ',
        icon: '🌇',
        ambientColor: 'rgba(124, 45, 18, 1)',
        ambientAlpha: dn.nightIntensity * 0.72,
        nightIntensity: dn.nightIntensity,
        coldMult: dn.coldMult,
      };
    case 'night':
      return {
        phase: 'night',
        label: '夜（極寒）',
        icon: '🌙',
        ambientColor: 'rgba(10, 18, 46, 1)',
        ambientAlpha: Math.min(0.64, dn.nightIntensity * 0.92),
        nightIntensity: dn.nightIntensity,
        coldMult: dn.coldMult,
      };
  }
}
