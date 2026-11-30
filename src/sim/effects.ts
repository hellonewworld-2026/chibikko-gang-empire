import type { ItemId } from '../data/items';
import type { GameState } from './types';

export function spawnParticles(
  state: GameState,
  x: number,
  y: number,
  color: string,
  count: number,
  shape: 'circle' | 'rect' | 'star' | 'smoke' = 'circle',
  speed = 110
): void {
  // Cap particle count to keep mobile 60fps smooth
  if (state.particles.length > 260) {
    state.particles.splice(0, Math.min(count, state.particles.length - 220));
  }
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
  if (state.floatingTexts.length > 36) {
    state.floatingTexts.shift();
  }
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

export function spawnFlyingItem(
  state: GameState,
  type: ItemId,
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

export function spawnCelebrationConfetti(
  state: GameState,
  x: number,
  y: number,
  count = 28
): void {
  const palette = ['#f59e0b', '#ef4444', '#22c55e', '#3b82f6', '#fef08a', '#fb923c', '#22d3ee'];
  for (let i = 0; i < count; i++) {
    const col = palette[i % palette.length];
    spawnParticles(state, x, y, col, 1, i % 3 === 0 ? 'star' : 'rect', 185);
  }
}
