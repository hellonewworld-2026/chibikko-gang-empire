import {
  describeFacilityTierPerformance,
  getFacilityEvolvedName,
  getFacilityTierStats,
} from '../data/facilityUpgrades';
import { getItemDef, type ItemId } from '../data/items';
import { getStage1FacilityDef } from '../data/stages/stage1_snowlot';
import type { FacilityDef, FacilityId } from '../data/stages/types';
import { getFacilityWorldPos } from '../sim/facilityPos';
import { getTotalItemCount } from '../sim/stack';
import {
  canUpgradeFacilityEra,
  getFacilityOperator,
  setCrewAssignment,
  upgradeFacilityEra,
} from '../sim/state';
import type { GameState, Henchman, SimCallbacks } from '../sim/types';

export interface FacilityInspectCardOptions {
  readonly getState: () => GameState;
  readonly simCallbacks: SimCallbacks;
  readonly onSave: () => void;
  readonly onSyncHud: () => void;
  readonly onPlayTap?: () => void;
}

const FACILITY_TAP_RADIUS_PX = 62;

/**
 * Pure world-space hit test against built facilities (resolving dynamic placements).
 */
export function pickBuiltFacilityAtWorld(
  state: Readonly<Pick<GameState, 'stage' | 'facilities' | 'grid'>>,
  wx: number,
  wy: number
): FacilityId | null {
  let bestId: FacilityId | null = null;
  let bestDist = FACILITY_TAP_RADIUS_PX;

  for (const def of state.stage.facilities) {
    const fs = state.facilities[def.id];
    if (!fs?.built) continue;
    const pos = getFacilityWorldPos(state, def);
    const d = Math.hypot(wx - pos.x, wy - (pos.y - 8));
    if (d <= bestDist) {
      bestDist = d;
      bestId = def.id;
    }
  }
  return bestId;
}

function getOperatorBonusLabel(def: Readonly<FacilityDef>): string {
  if (def.kind === 'shop' || def.kind === 'vault' || def.kind === 'generator') {
    return '生産＆収益 +45%・自動回収';
  }
  if (def.kind === 'turret') {
    return '火力 +35%・連射 +35%';
  }
  return '施設効果 +35%';
}

function pickDefaultOperatorCandidate(
  state: Readonly<GameState>
): Henchman | undefined {
  return (
    state.henchmen.find((h) => h.assignment.kind === 'gather') ??
    state.henchmen.find((h) => h.assignment.kind !== 'operate') ??
    state.henchmen[0]
  );
}

export class FacilityInspectCard {
  private readonly opts: FacilityInspectCardOptions;
  private selectedFacilityId: FacilityId | null = null;
  private lastCostSig = '';
  private lastStaffSig = '';

  private readonly elCard = document.getElementById('facility-inspect-card')!;
  private readonly elTierBadge = document.getElementById('inspect-tier-badge')!;
  private readonly elTitle = document.getElementById('inspect-title')!;
  private readonly btnClose = document.getElementById('btn-close-inspect') as HTMLButtonElement;
  private readonly elPerf = document.getElementById('inspect-perf')!;
  private readonly elNextLine = document.getElementById('inspect-next-line')!;
  private readonly elCostRow = document.getElementById('inspect-cost-row')!;
  private readonly btnUpgrade = document.getElementById('btn-inspect-upgrade') as HTMLButtonElement;
  private readonly elStaffInfo = document.getElementById('inspect-staff-info')!;
  private readonly elStaffActions = document.getElementById('inspect-staff-actions')!;

  public constructor(opts: FacilityInspectCardOptions) {
    this.opts = opts;

    this.btnClose.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });

    this.btnUpgrade.addEventListener('click', (e) => {
      e.stopPropagation();
      const fid = this.selectedFacilityId;
      if (!fid) return;
      const state = this.opts.getState();
      if (upgradeFacilityEra(state, fid, this.opts.simCallbacks)) {
        this.lastCostSig = '';
        this.render();
        this.opts.onSyncHud();
      }
    });
  }

  public isOpen(): boolean {
    return this.selectedFacilityId !== null && !this.elCard.classList.contains('hidden');
  }

  public getSelectedFacilityId(): FacilityId | null {
    return this.isOpen() ? this.selectedFacilityId : null;
  }

  public open(facilityId: FacilityId): void {
    const state = this.opts.getState();
    const fs = state.facilities[facilityId];
    if (!fs?.built) {
      this.close();
      return;
    }
    this.selectedFacilityId = facilityId;
    this.lastCostSig = '';
    this.lastStaffSig = '';
    this.opts.onPlayTap?.();
    this.render();
    this.elCard.classList.remove('hidden');
  }

  public close(): void {
    this.selectedFacilityId = null;
    this.elCard.classList.add('hidden');
  }

  public refresh(): void {
    if (!this.isOpen()) return;
    // Avoid resetting dropdown while the user is choosing a staff member
    if (
      document.activeElement instanceof HTMLElement &&
      this.elCard.contains(document.activeElement) &&
      document.activeElement.tagName === 'SELECT'
    ) {
      return;
    }
    this.render();
  }

  private render(): void {
    const fid = this.selectedFacilityId;
    if (!fid) return;
    const state = this.opts.getState();
    const def = getStage1FacilityDef(fid);
    const fs = state.facilities[fid];
    if (!def || !fs || !fs.built) {
      this.close();
      return;
    }

    const operator = getFacilityOperator(state, fid);
    const hasOperator = Boolean(operator) && !fs.damaged;
    const curStats = getFacilityTierStats(def, fs.eraTier, hasOperator);
    const check = canUpgradeFacilityEra(state, fid);

    this.elTierBadge.textContent = fs.eraTier >= 6 ? '★MAX Era 6' : `Era ${fs.eraTier}`;
    this.elTierBadge.classList.toggle('tier-max', fs.eraTier >= 6);
    this.elTitle.textContent = getFacilityEvolvedName(def, fs.eraTier);

    const perfSummary = describeFacilityTierPerformance(def, curStats);
    const hpNote = fs.damaged
      ? ' 💥 破損中（修復パッドで直そう）'
      : fs.hp < fs.maxHp
      ? ` ・耐久 ${Math.ceil(fs.hp)}/${fs.maxHp}`
      : ` ・耐久 ${fs.maxHp}`;
    this.elPerf.textContent = `${perfSummary}${hpNote}`;

    // Era Upgrade box
    const upgradeSig = `${fid}:${fs.eraTier}:${state.hqLevel}:${fs.damaged ? 1 : 0}:${
      check.ok ? 1 : 0
    }:${Object.entries(check.cost)
      .map(([k, v]) => `${k}=${v}:${getTotalItemCount(state.inventory, state.player.carriedStack, k as ItemId)}`)
      .join(',')}`;

    if (upgradeSig !== this.lastCostSig) {
      this.lastCostSig = upgradeSig;
      if (check.nextTier === null) {
        this.elNextLine.textContent = '🏆 最大時代（Era 6）まで進化済み！';
        this.elCostRow.innerHTML = '';
        this.btnUpgrade.disabled = true;
        this.btnUpgrade.textContent = '★ 最大進化済み';
      } else {
        const nextName = getFacilityEvolvedName(def, check.nextTier);
        const nextStats = getFacilityTierStats(def, check.nextTier, hasOperator);
        const nextPerf = describeFacilityTierPerformance(def, nextStats);
        this.elNextLine.textContent = `次 ★Era ${check.nextTier}: ${nextName}（${nextPerf}）`;

        const currencyIcon = state.hqLevel <= 3 ? '🪙' : '💵';
        this.elCostRow.innerHTML = Object.entries(check.cost)
          .filter(([, req]) => typeof req === 'number' && req > 0)
          .map(([k, req]) => {
            const itemId = k as ItemId;
            const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
            const ok = have >= (req as number);
            const icon = itemId === 'cash' ? currencyIcon : getItemDef(itemId).icon;
            return `<span class="inspect-cost-pill ${ok ? 'cost-ok' : 'cost-short'}">${icon} ${have}/${req}</span>`;
          })
          .join('');

        this.btnUpgrade.disabled = !check.ok;
        this.btnUpgrade.textContent = check.ok
          ? `⬆️ Era ${check.nextTier} へ進化`
          : `🔒 ${check.reason ?? '進化条件未達'}`;
      }
    }

    // Staff operator assignment box
    const bonusLabel = getOperatorBonusLabel(def);
    const staffSig = `${fid}:${operator?.id ?? ''}:${state.henchmen.map((h) => `${h.id}:${h.assignment.kind}`).join(',')}`;
    if (staffSig !== this.lastStaffSig) {
      this.lastStaffSig = staffSig;
      this.elStaffActions.innerHTML = '';

      if (operator) {
        this.elStaffInfo.innerHTML = `🏪 常駐中: <strong>${operator.name}</strong>（${bonusLabel}）`;
        const unassignBtn = document.createElement('button');
        unassignBtn.type = 'button';
        unassignBtn.className = 'secondary-btn inspect-staff-btn';
        unassignBtn.textContent = `↩️ ${operator.name}を解除`;
        unassignBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (setCrewAssignment(state, operator.id, { kind: 'gather' })) {
            this.opts.onPlayTap?.();
            this.opts.onSave();
            this.lastStaffSig = '';
            this.render();
            this.opts.onSyncHud();
          }
        });
        this.elStaffActions.appendChild(unassignBtn);
      } else {
        this.elStaffInfo.textContent = `🏪 専任スタッフ未配属（配属で ${bonusLabel}）`;
        const candidate = pickDefaultOperatorCandidate(state);
        if (!candidate) {
          const noneBtn = document.createElement('button');
          noneBtn.type = 'button';
          noneBtn.className = 'secondary-btn inspect-staff-btn';
          noneBtn.disabled = true;
          noneBtn.textContent = '部下がいません';
          this.elStaffActions.appendChild(noneBtn);
        } else {
          const quickBtn = document.createElement('button');
          quickBtn.type = 'button';
          quickBtn.className = 'buy-btn inspect-staff-btn';
          quickBtn.textContent = `🏪 配属 (${candidate.name})`;
          quickBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (setCrewAssignment(state, candidate.id, { kind: 'operate', facilityId: fid })) {
              this.opts.onPlayTap?.();
              this.opts.onSave();
              this.lastStaffSig = '';
              this.render();
              this.opts.onSyncHud();
            }
          });
          this.elStaffActions.appendChild(quickBtn);

          if (state.henchmen.length > 1) {
            const select = document.createElement('select');
            select.className = 'crew-role-select inspect-staff-select';
            select.setAttribute('aria-label', '常駐スタッフを選択');
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = '別の部下を選ぶ...';
            select.appendChild(placeholder);
            for (const h of state.henchmen) {
              const o = document.createElement('option');
              o.value = h.id;
              const roleShort =
                h.assignment.kind === 'gather'
                  ? '回収'
                  : h.assignment.kind === 'defend'
                  ? '防衛'
                  : h.assignment.kind === 'operate'
                  ? '他施設運営'
                  : '建設/開発';
              o.textContent = `${h.name}（${roleShort}）`;
              select.appendChild(o);
            }
            select.addEventListener('change', () => {
              if (!select.value) return;
              if (setCrewAssignment(state, select.value, { kind: 'operate', facilityId: fid })) {
                this.opts.onPlayTap?.();
                this.opts.onSave();
                this.lastStaffSig = '';
                this.render();
                this.opts.onSyncHud();
              }
            });
            this.elStaffActions.appendChild(select);
          }
        }
      }
    }
  }
}
