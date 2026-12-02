import { sound } from '../core/audio';
import { DOCTRINE_LIST, type DoctrinePerkTier, type EmpirePath } from '../data/doctrines';
import { getItemDef, type ItemId } from '../data/items';
import { TECH_TREE } from '../data/techTree';
import { UPGRADES } from '../data/upgrades';
import { spawnCelebrationConfetti, spawnFloatingText } from '../sim/effects';
import { chooseDoctrinePerk, computeDoctrineModifiers, getEmpireDisplayTitle } from '../sim/empire';
import { getTotalItemCount } from '../sim/stack';
import { checkBossUpgradeEligibility, purchaseBossUpgrade } from '../sim/state';
import { canUnlockTech, getEffectiveTechCost, purchaseTech } from '../sim/tech';
import type { GameState } from '../sim/types';

export interface ModalCallbacks {
  getState: () => GameState;
  onSave: () => void;
  onSyncHud: () => void;
  onResetRun: () => void;
}

export class ModalController {
  private readonly cb: ModalCallbacks;
  private activeTab: 'upgrades' | 'tech' = 'upgrades';

  private readonly elUpgradeModal = document.getElementById('upgrade-modal')!;
  private readonly elUpgradeList = document.getElementById('upgrade-list')!;
  private readonly elTechList = document.getElementById('tech-list')!;
  private readonly btnTabUpgrades = document.getElementById('tab-upgrades') as HTMLButtonElement;
  private readonly btnTabTech = document.getElementById('tab-tech') as HTMLButtonElement;

  private readonly elDoctrineModal = document.getElementById('doctrine-modal')!;
  private readonly elDoctrineSubtitle = document.getElementById('doctrine-subtitle')!;
  private readonly elDoctrineGrid = document.getElementById('doctrine-grid')!;

  private readonly elVictoryModal = document.getElementById('victory-modal')!;
  private readonly elVictoryStats = document.getElementById('victory-stats')!;
  private readonly elResetModal = document.getElementById('reset-modal')!;
  private readonly elHelpModal = document.getElementById('help-modal')!;

  public constructor(cb: ModalCallbacks) {
    this.cb = cb;
    this.bindEvents();
  }

  public isAnyModalOpen(): boolean {
    return (
      !this.elUpgradeModal.classList.contains('hidden') ||
      !this.elDoctrineModal.classList.contains('hidden') ||
      !this.elVictoryModal.classList.contains('hidden') ||
      !this.elResetModal.classList.contains('hidden') ||
      !this.elHelpModal.classList.contains('hidden')
    );
  }

  public openUpgradeModal(tab: 'upgrades' | 'tech' = 'upgrades'): void {
    sound.unlock();
    this.activeTab = tab;
    this.refreshUpgradeModal();
    this.elUpgradeModal.classList.remove('hidden');
  }

  public refreshIfVisible(): void {
    if (!this.elUpgradeModal.classList.contains('hidden')) {
      this.refreshUpgradeModal();
    }
  }

  public openDoctrineModal(tier: DoctrinePerkTier): void {
    const state = this.cb.getState();
    const eraLabel = tier === 1 ? 'Era 2 到達' : tier === 2 ? 'Era 4 現代化' : 'Era 6 近未来帝国完成';
    this.elDoctrineSubtitle.textContent = `${eraLabel} — 5系統の「帝国のかたち」から発展方針を選べ！街並み・夜間ライト・固有ボーナスが変化します。`;
    this.elDoctrineGrid.innerHTML = '';

    for (const docDef of DOCTRINE_LIST) {
      const perk = docDef.perks[tier - 1];
      const score = Math.round(state.empire.scores[docDef.id]);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'doctrine-card';
      card.style.setProperty('--doc-color', docDef.themeColor);
      card.innerHTML = `
        <div class="doctrine-head">
          <span class="doctrine-icon">${docDef.icon}</span>
          <div>
            <div class="doctrine-name">${docDef.name}</div>
            <div class="doctrine-score">現在適性 pt: ${score}</div>
          </div>
        </div>
        <div class="doctrine-perk-title">★ ${perk.name}</div>
        <div class="doctrine-perk-desc">${perk.description}</div>
        <div class="doctrine-decor">街の変化: ${docDef.decorSummary}</div>
      `;
      card.addEventListener('click', () => {
        this.selectDoctrine(tier, docDef.id);
      });
      this.elDoctrineGrid.appendChild(card);
    }

    this.elDoctrineModal.classList.remove('hidden');
  }

  public showVictoryModal(): void {
    const state = this.cb.getState();
    const builtCount = state.stage.facilities.filter((f) => state.facilities[f.id].built).length;
    const clearedObs = state.obstacles.filter((o) => o.cleared).length;
    this.elVictoryStats.innerHTML = `
      <div class="stat-box">
        <div class="stat-val">💵 ${state.totalCashEarned}</div>
        <div class="stat-lbl">総獲得キャッシュ</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">${builtCount} / ${state.stage.facilities.length}</div>
        <div class="stat-lbl">建設した施設</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">🔬 ${state.unlockedTechIds.length} / ${TECH_TREE.length}</div>
        <div class="stat-lbl">研究した文明技術</div>
      </div>
      <div class="stat-box">
        <div class="stat-val">⛏️ ${clearedObs} / ${state.obstacles.length}</div>
        <div class="stat-lbl">開拓した障害物</div>
      </div>
      <div class="stat-box stat-wide">
        <div class="stat-val">${getEmpireDisplayTitle(state.empire)}</div>
        <div class="stat-lbl">到達した帝国のかたち</div>
      </div>
    `;
    this.elVictoryModal.classList.remove('hidden');
  }

  public closeAll(): void {
    this.elUpgradeModal.classList.add('hidden');
    this.elDoctrineModal.classList.add('hidden');
    this.elVictoryModal.classList.add('hidden');
    this.elResetModal.classList.add('hidden');
    this.elHelpModal.classList.add('hidden');
  }

  private selectDoctrine(tier: DoctrinePerkTier, path: EmpirePath): void {
    const state = this.cb.getState();
    if (!chooseDoctrinePerk(state.empire, tier, path)) return;
    state.groundCacheDirty = true;
    sound.unlock();
    sound.playDoctrineSelect();
    spawnCelebrationConfetti(state, state.stage.hqX, state.stage.hqY - 24, 42);
    spawnFloatingText(
      state,
      state.player.x,
      state.player.y - 68,
      `🏛️ 帝国方針決定: ${getEmpireDisplayTitle(state.empire)}！`,
      '#fde047',
      1.3
    );
    this.elDoctrineModal.classList.add('hidden');
    this.cb.onSave();
    this.cb.onSyncHud();
  }

  private refreshUpgradeModal(): void {
    const isUpgrades = this.activeTab === 'upgrades';
    this.btnTabUpgrades.classList.toggle('tab-active', isUpgrades);
    this.btnTabTech.classList.toggle('tab-active', !isUpgrades);
    this.elUpgradeList.classList.toggle('hidden', !isUpgrades);
    this.elTechList.classList.toggle('hidden', isUpgrades);

    if (isUpgrades) {
      this.renderUpgradeList();
    } else {
      this.renderTechList();
    }
  }

  private renderUpgradeList(): void {
    const state = this.cb.getState();
    this.elUpgradeList.innerHTML = '';
    for (const def of UPGRADES) {
      const lvl = state.upgrades[def.key];
      const isMax = lvl >= def.maxLevel;
      const check = checkBossUpgradeEligibility(state, def.key);

      const costHtml = isMax
        ? 'MAX'
        : Object.entries(check.cost)
            .filter(([, req]) => typeof req === 'number' && req > 0)
            .map(([k, req]) => {
              const itemId = k as ItemId;
              const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
              const ok = have >= (req as number);
              return `<span style="color:${ok ? '#bbf7d0' : '#fecaca'}">${getItemDef(itemId).icon}${Math.min(have, req as number)}/${req}</span>`;
            })
            .join(' ');

      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-icon">${def.icon}</div>
          <div>
            <div class="upgrade-name">${def.name}<span class="upgrade-lvl">Lv.${lvl}/${def.maxLevel}</span></div>
            <div class="upgrade-desc">${def.desc}</div>
            ${check.lockedByGate && check.reason ? `<div class="upgrade-desc" style="color:#f59e0b;font-weight:700">🔒 ${check.reason}</div>` : ''}
          </div>
        </div>
        <button class="buy-btn" type="button" ${check.ok ? '' : 'disabled'}>
          ${isMax ? 'MAX' : check.lockedByGate ? '🔒 未解放' : costHtml}
        </button>
      `;

      const buyBtn = row.querySelector('.buy-btn') as HTMLButtonElement;
      buyBtn.addEventListener('click', () => {
        if (!purchaseBossUpgrade(state, def.key)) return;
        sound.unlock();
        sound.playUpgrade();
        spawnFloatingText(
          state,
          state.player.x,
          state.player.y - 54,
          `⚡ ${def.name} Lv.${state.upgrades[def.key]}！`,
          '#fde047',
          1.15
        );
        this.cb.onSave();
        this.renderUpgradeList();
        this.cb.onSyncHud();
      });

      this.elUpgradeList.appendChild(row);
    }
  }

  private renderTechList(): void {
    const state = this.cb.getState();
    const doc = computeDoctrineModifiers(state.empire);
    this.elTechList.innerHTML = '';

    for (const tech of TECH_TREE) {
      const unlocked = state.unlockedTechIds.includes(tech.id);
      const check = canUnlockTech(
        tech.id,
        state.hqLevel,
        state.unlockedTechIds,
        state.inventory,
        state.player.carriedStack,
        doc.techCostMult
      );
      const costMap = getEffectiveTechCost(tech.id, doc.techCostMult);
      const costStr = Object.entries(costMap)
        .map(([k, v]) => `${getItemDef(k as ItemId).icon}${v}`)
        .join(' ');

      const row = document.createElement('div');
      row.className = `upgrade-row tech-row ${unlocked ? 'tech-done' : ''}`;
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-icon">${tech.icon}</div>
          <div>
            <div class="upgrade-name">${tech.name}<span class="upgrade-lvl">Era ${tech.requiredEra}</span></div>
            <div class="upgrade-desc">${tech.summary}</div>
            <div class="tech-cost-line">${unlocked ? '✅ 研究完了' : `必要: ${costStr}`}</div>
          </div>
        </div>
        <button class="buy-btn tech-btn" type="button" ${check.ok ? '' : 'disabled'}>
          ${unlocked ? '完了' : check.ok ? '研究' : check.reason ?? '未解放'}
        </button>
      `;

      const btn = row.querySelector('.tech-btn') as HTMLButtonElement;
      btn.addEventListener('click', () => {
        if (!purchaseTech(state, tech.id, doc.techCostMult)) return;
        sound.unlock();
        sound.playTechComplete();
        spawnCelebrationConfetti(state, state.player.x, state.player.y - 20, 20);
        spawnFloatingText(state, state.player.x, state.player.y - 60, `🔬 研究完了: ${tech.name}！`, '#67e8f9', 1.2);
        this.cb.onSave();
        this.renderTechList();
        this.cb.onSyncHud();
      });

      this.elTechList.appendChild(row);
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-upgrades')!.addEventListener('click', () => {
      this.openUpgradeModal('upgrades');
    });
    document.getElementById('btn-tech')!.addEventListener('click', () => {
      this.openUpgradeModal('tech');
    });
    document.getElementById('btn-doctrine')!.addEventListener('click', () => {
      const tier = this.cb.getState().empire.pendingDoctrineTier;
      if (tier) this.openDoctrineModal(tier);
    });
    document.getElementById('btn-close-upgrades')!.addEventListener('click', () => {
      this.elUpgradeModal.classList.add('hidden');
    });
    this.elUpgradeModal.addEventListener('click', (e) => {
      if (e.target === this.elUpgradeModal) this.elUpgradeModal.classList.add('hidden');
    });

    this.btnTabUpgrades.addEventListener('click', () => {
      this.activeTab = 'upgrades';
      this.refreshUpgradeModal();
    });
    this.btnTabTech.addEventListener('click', () => {
      this.activeTab = 'tech';
      this.refreshUpgradeModal();
    });

    document.getElementById('btn-help')!.addEventListener('click', () => {
      sound.unlock();
      this.elHelpModal.classList.remove('hidden');
    });
    document.getElementById('btn-close-help')!.addEventListener('click', () => {
      this.elHelpModal.classList.add('hidden');
    });
    document.getElementById('btn-close-help-bottom')!.addEventListener('click', () => {
      this.elHelpModal.classList.add('hidden');
    });
    this.elHelpModal.addEventListener('click', (e) => {
      if (e.target === this.elHelpModal) this.elHelpModal.classList.add('hidden');
    });

    document.getElementById('btn-reset')!.addEventListener('click', () => {
      this.elResetModal.classList.remove('hidden');
    });
    document.getElementById('btn-confirm-reset')!.addEventListener('click', () => {
      this.cb.onResetRun();
    });
    document.getElementById('btn-cancel-reset')!.addEventListener('click', () => {
      this.elResetModal.classList.add('hidden');
    });
    this.elResetModal.addEventListener('click', (e) => {
      if (e.target === this.elResetModal) this.elResetModal.classList.add('hidden');
    });

    document.getElementById('btn-endless')!.addEventListener('click', () => {
      const state = this.cb.getState();
      state.endlessMode = true;
      this.cb.onSave();
      this.elVictoryModal.classList.add('hidden');
    });
    document.getElementById('btn-replay')!.addEventListener('click', () => {
      this.cb.onResetRun();
    });
  }
}
