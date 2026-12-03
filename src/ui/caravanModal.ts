import { getCaravanOptionsForEra, type CaravanChoiceId } from '../data/events';
import type { GameState, SimCallbacks } from '../sim/types';
import { applyCaravanChoice } from '../sim/worldEvents';

export interface CaravanModalOptions {
  readonly getState: () => GameState;
  readonly simCallbacks: SimCallbacks;
  readonly onSave: () => void;
  readonly onSyncHud: () => void;
  readonly onModalOpen?: () => void;
}

export class CaravanModal {
  private readonly opts: CaravanModalOptions;
  private dismissCooldownUntil = 0;

  private readonly elModal = document.getElementById('caravan-modal')!;
  private readonly elSub = document.getElementById('caravan-sub')!;
  private readonly elList = document.getElementById('caravan-choice-list')!;
  private readonly btnClose = document.getElementById('btn-close-caravan') as HTMLButtonElement;

  public constructor(opts: CaravanModalOptions) {
    this.opts = opts;

    this.btnClose.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close(true);
    });

    this.elModal.addEventListener('click', (e) => {
      if (e.target === this.elModal) {
        this.close(true);
      }
    });
  }

  public isOpen(): boolean {
    return !this.elModal.classList.contains('hidden');
  }

  public open(force = false): void {
    const state = this.opts.getState();
    if (state.worldEvent.activeId !== 'caravan' || state.worldEvent.caravanClaimed) return;
    if (!force && performance.now() < this.dismissCooldownUntil) return;
    if (this.isOpen()) return;

    this.opts.onModalOpen?.();
    this.render();
    this.elModal.classList.remove('hidden');
  }

  public close(withDismissCooldown = false): void {
    if (withDismissCooldown) {
      this.dismissCooldownUntil = performance.now() + 5000;
    }
    this.elModal.classList.add('hidden');
  }

  private render(): void {
    const state = this.opts.getState();
    const remainSec = Math.max(1, Math.ceil(state.worldEvent.timer));
    this.elSub.textContent = `旅商人からの特別な3択ボーナス（残り ${remainSec}秒）`;
    const options = getCaravanOptionsForEra(state.hqLevel);
    this.elList.innerHTML = '';

    for (const opt of options) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'caravan-choice-card';

      const top = document.createElement('div');
      top.className = 'caravan-choice-top';
      top.innerHTML = `<span class="caravan-choice-icon">${opt.icon}</span><strong>${opt.titleJa}</strong>`;

      const desc = document.createElement('div');
      desc.className = 'caravan-choice-desc';
      desc.textContent = opt.descJa;

      card.append(top, desc);
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        this.pickChoice(opt.id);
      });
      this.elList.appendChild(card);
    }
  }

  private pickChoice(choiceId: CaravanChoiceId): void {
    const state = this.opts.getState();
    if (applyCaravanChoice(state, choiceId, this.opts.simCallbacks)) {
      this.close(false);
      this.opts.onSave();
      this.opts.onSyncHud();
    }
  }
}
