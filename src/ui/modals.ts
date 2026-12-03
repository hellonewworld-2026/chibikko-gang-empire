import { sound } from '../core/audio';
import { bgm } from '../core/bgm';
import { isFullscreenActive } from '../core/fullscreen';
import {
  type GameSettings,
  RESOURCE_SPEED_OPTIONS,
  type ResourceSpeedPreset,
} from '../core/settings';
import { getAllyDisplayTitle } from '../data/characters';
import { DOCTRINE_LIST, type DoctrinePerkTier, type EmpirePath } from '../data/doctrines';
import { getFacilityEvolvedShortName } from '../data/facilityUpgrades';
import { getItemDef, type ItemId } from '../data/items';
import type { EraLevel } from '../data/stages/types';
import { TECH_TREE } from '../data/techTree';
import { ERA_UNLOCKED_ABILITIES, UPGRADES } from '../data/upgrades';
import { spawnCelebrationConfetti, spawnFloatingText } from '../sim/effects';
import { chooseDoctrinePerk, computeDoctrineModifiers, getEmpireDisplayTitle } from '../sim/empire';
import { getTotalItemCount } from '../sim/stack';
import {
  canRecruitCrew,
  checkBossUpgradeEligibility,
  getFacilityOperator,
  getMaxCrewForEra,
  isFacilityUnlockedNow,
  parseCrewAssignment,
  purchaseBossUpgrade,
  recruitCrewMember,
  serializeCrewAssignment,
  setCrewAssignment,
} from '../sim/state';
import { canUnlockTech, getEffectiveTechCost, purchaseTech } from '../sim/tech';
import type { GameState } from '../sim/types';

export interface ModalCallbacks {
  getState: () => GameState;
  getSettings: () => GameSettings;
  isInGame: () => boolean;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onToggleFullscreen: () => void;
  onReturnToTitle: () => void;
  onSave: () => void;
  onSyncHud: () => void;
  onResetRun: () => void;
  onModalOpen?: () => void;
}

export class ModalController {
  private readonly cb: ModalCallbacks;
  private activeTab: 'upgrades' | 'tech' = 'upgrades';

  private readonly elCrewModal = document.getElementById('crew-modal')!;
  private readonly elCrewCapInfo = document.getElementById('crew-cap-info')!;
  private readonly elCrewRecruitDesc = document.getElementById('crew-recruit-desc')!;
  private readonly btnRecruitCrew = document.getElementById('btn-recruit-crew') as HTMLButtonElement;
  private readonly elCrewRoleSummary = document.getElementById('crew-role-summary')!;
  private readonly elCrewList = document.getElementById('crew-list')!;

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
  private readonly elSettingsModal = document.getElementById('settings-modal')!;

  private readonly elSettingsSpeedPills = document.getElementById('settings-speed-pills')!;
  private readonly elSettingsSpeedDesc = document.getElementById('settings-speed-desc')!;
  private readonly elSettingsBgmNow = document.getElementById('settings-bgm-now')!;
  private readonly optBgmEnabled = document.getElementById('opt-bgm-enabled') as HTMLInputElement;
  private readonly optBgmVolume = document.getElementById('opt-bgm-volume') as HTMLInputElement;
  private readonly valBgmVolume = document.getElementById('val-bgm-volume')!;
  private readonly optSfxEnabled = document.getElementById('opt-sfx-enabled') as HTMLInputElement;
  private readonly optSfxVolume = document.getElementById('opt-sfx-volume') as HTMLInputElement;
  private readonly valSfxVolume = document.getElementById('val-sfx-volume')!;
  private readonly optBgmToast = document.getElementById('opt-bgm-toast') as HTMLInputElement;
  private readonly optMissionBanner = document.getElementById('opt-mission-banner') as HTMLInputElement;
  private readonly optControlsHint = document.getElementById('opt-controls-hint') as HTMLInputElement;
  private readonly optFloatingText = document.getElementById('opt-floating-text') as HTMLInputElement;
  private readonly optParticles = document.getElementById('opt-particles') as HTMLInputElement;
  private readonly optScreenShake = document.getElementById('opt-screen-shake') as HTMLInputElement;
  private readonly btnSettingsFullscreen = document.getElementById('btn-settings-fullscreen') as HTMLButtonElement;
  private readonly btnSettingsTitle = document.getElementById('btn-settings-title') as HTMLButtonElement;

  public constructor(cb: ModalCallbacks) {
    this.cb = cb;
    this.bindEvents();
    this.syncSettingsControls();
  }

  public isAnyModalOpen(): boolean {
    return (
      !this.elCrewModal.classList.contains('hidden') ||
      !this.elUpgradeModal.classList.contains('hidden') ||
      !this.elDoctrineModal.classList.contains('hidden') ||
      !this.elVictoryModal.classList.contains('hidden') ||
      !this.elResetModal.classList.contains('hidden') ||
      !this.elHelpModal.classList.contains('hidden') ||
      !this.elSettingsModal.classList.contains('hidden')
    );
  }

  public isVictoryModalOpen(): boolean {
    return !this.elVictoryModal.classList.contains('hidden');
  }

  public openCrewModal(): void {
    sound.unlock();
    this.cb.onModalOpen?.();
    this.renderCrewModal();
    this.elCrewModal.classList.remove('hidden');
  }

  public openUpgradeModal(tab: 'upgrades' | 'tech' = 'upgrades'): void {
    sound.unlock();
    this.cb.onModalOpen?.();
    this.activeTab = tab;
    this.refreshUpgradeModal();
    this.elUpgradeModal.classList.remove('hidden');
  }

  public openSettingsModal(): void {
    sound.unlock();
    this.cb.onModalOpen?.();
    this.syncSettingsControls();
    this.elSettingsModal.classList.remove('hidden');
  }

  public openHelpModal(): void {
    sound.unlock();
    this.cb.onModalOpen?.();
    this.elHelpModal.classList.remove('hidden');
  }

  public openResetModal(): void {
    this.cb.onModalOpen?.();
    this.elResetModal.classList.remove('hidden');
  }

  public syncSettingsControls(): void {
    const s = this.cb.getSettings();
    const speedButtons = this.elSettingsSpeedPills.querySelectorAll<HTMLButtonElement>('[data-speed]');
    for (const btn of speedButtons) {
      const active = btn.dataset.speed === s.resourceSpeed;
      btn.classList.toggle('speed-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    const speedOpt = RESOURCE_SPEED_OPTIONS.find((o) => o.id === s.resourceSpeed) ?? RESOURCE_SPEED_OPTIONS[1];
    this.elSettingsSpeedDesc.textContent = `${speedOpt.desc} — 木材・石材・施設生産・野生動物の発生速度に即時反映されます`;

    this.optBgmEnabled.checked = s.bgmEnabled;
    const bgmPct = Math.round(s.bgmVolume * 100);
    this.optBgmVolume.value = String(bgmPct);
    this.valBgmVolume.textContent = `${bgmPct}%`;

    this.optSfxEnabled.checked = s.sfxEnabled;
    const sfxPct = Math.round(s.sfxVolume * 100);
    this.optSfxVolume.value = String(sfxPct);
    this.valSfxVolume.textContent = `${sfxPct}%`;

    this.optBgmToast.checked = s.showBgmToast;
    this.optMissionBanner.checked = s.showMissionBanner;
    this.optControlsHint.checked = s.showControlsHint;
    this.optFloatingText.checked = s.showFloatingText;
    this.optParticles.checked = s.showParticles;
    this.optScreenShake.checked = s.screenShake;

    const mutedOrOff = sound.isMuted() || !s.bgmEnabled;
    this.elSettingsBgmNow.textContent = mutedOrOff
      ? `🔇 オフ（${bgm.getTrackTitle()}）`
      : `♪ ${bgm.getTrackTitle()}`;

    this.btnSettingsFullscreen.textContent = isFullscreenActive()
      ? '🗗 全画面表示を解除'
      : '⛶ 全画面表示にする';
    this.btnSettingsTitle.classList.toggle('hidden', !this.cb.isInGame());
  }

  public refreshIfVisible(): void {
    if (
      !this.elCrewModal.classList.contains('hidden') &&
      document.activeElement?.tagName !== 'SELECT'
    ) {
      this.renderCrewModal();
    }
    if (!this.elUpgradeModal.classList.contains('hidden')) {
      this.refreshUpgradeModal();
    }
    if (!this.elSettingsModal.classList.contains('hidden')) {
      const s = this.cb.getSettings();
      const mutedOrOff = sound.isMuted() || !s.bgmEnabled;
      this.elSettingsBgmNow.textContent = mutedOrOff
        ? `🔇 オフ（${bgm.getTrackTitle()}）`
        : `♪ ${bgm.getTrackTitle()}`;
    }
  }

  public openDoctrineModal(tier: DoctrinePerkTier): void {
    const state = this.cb.getState();
    const eraLabel =
      tier === 1
        ? 'Era 2 古代時代 到達'
        : tier === 2
        ? 'Era 4 近代時代 突入'
        : 'Era 6 近未来時代 突入';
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
    this.elCrewModal.classList.add('hidden');
    this.elUpgradeModal.classList.add('hidden');
    this.elDoctrineModal.classList.add('hidden');
    this.elVictoryModal.classList.add('hidden');
    this.elResetModal.classList.add('hidden');
    this.elHelpModal.classList.add('hidden');
    this.elSettingsModal.classList.add('hidden');
  }

  private renderCrewModal(): void {
    const state = this.cb.getState();
    const cap = getMaxCrewForEra(state.hqLevel);
    this.elCrewCapInfo.textContent = `現在 Era ${state.hqLevel}：部下 ${state.henchmen.length} / ${cap}人（各時代4人まで増加）`;

    const currencyIcon = state.hqLevel <= 3 ? '🪙' : '💵';
    const rec = canRecruitCrew(state);
    const costHtml = Object.entries(rec.cost)
      .filter(([, req]) => typeof req === 'number' && req > 0)
      .map(([k, req]) => {
        const itemId = k as ItemId;
        const have = getTotalItemCount(state.inventory, state.player.carriedStack, itemId);
        const ok = have >= (req as number);
        const icon = itemId === 'cash' ? currencyIcon : getItemDef(itemId).icon;
        return `<span style="color:${ok ? '#bbf7d0' : '#fecaca'}">${icon}${Math.min(have, req as number)}/${req}</span>`;
      })
      .join(' ');

    if (state.hqLevel === 1) {
      this.elCrewRecruitDesc.textContent =
        rec.reason ?? 'Era 1（原始）の仲間は雪原の氷から最大4人まで救出できます。Era 2で追加雇用が解禁！';
      this.btnRecruitCrew.disabled = true;
      this.btnRecruitCrew.textContent = '🔒 Era 2解禁';
    } else if (rec.current >= rec.cap) {
      this.elCrewRecruitDesc.textContent =
        rec.reason ?? `Era ${state.hqLevel} の部下上限（${cap}人）に到達！次の時代で+4人解放されます。`;
      this.btnRecruitCrew.disabled = true;
      this.btnRecruitCrew.textContent = '上限到達';
    } else {
      this.elCrewRecruitDesc.textContent = `Era ${state.hqLevel} の枠で新しい部下を雇えます（残り ${cap - rec.current} 人枠）`;
      this.btnRecruitCrew.disabled = !rec.ok;
      this.btnRecruitCrew.innerHTML = `＋ 雇う ${costHtml}`;
    }

    // Strategic role summary chips
    let gatherCnt = 0;
    let defendCnt = 0;
    let operateCnt = 0;
    let buildCnt = 0;
    for (const h of state.henchmen) {
      if (h.assignment.kind === 'defend') defendCnt += 1;
      else if (h.assignment.kind === 'operate') operateCnt += 1;
      else if (h.assignment.kind === 'build_facility' || h.assignment.kind === 'develop_hq') buildCnt += 1;
      else gatherCnt += 1;
    }
    this.elCrewRoleSummary.innerHTML = `
      <div class="crew-summary-chip chip-gather">
        <span class="chip-top">⛏️ 資源回収 <strong>×${gatherCnt}</strong></span>
        <span class="chip-sub">採集速度+35% / 獲得+25%</span>
      </div>
      <div class="crew-summary-chip chip-defend">
        <span class="chip-top">⚔️ 戦闘防衛 <strong>×${defendCnt}</strong></span>
        <span class="chip-sub">攻撃+45% / 防衛HP+35%</span>
      </div>
      <div class="crew-summary-chip chip-operate">
        <span class="chip-top">🏪 施設運営 <strong>×${operateCnt}</strong></span>
        <span class="chip-sub">施設+45%自動 / 塔+35%</span>
      </div>
      <div class="crew-summary-chip chip-build">
        <span class="chip-top">🔨 建設・開発 <strong>×${buildCnt}</strong></span>
        <span class="chip-sub">指定建築・HQ進行</span>
      </div>
    `;

    const builtFacilities = state.stage.facilities.filter((f) => state.facilities[f.id].built);
    const buildableFacilities = state.stage.facilities.filter(
      (f) => !state.facilities[f.id].built && isFacilityUnlockedNow(state, f)
    );

    this.elCrewList.innerHTML = '';
    if (state.henchmen.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'upgrade-row';
      empty.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-icon">🧊</div>
          <div>
            <div class="upgrade-name">まだ部下がいません</div>
            <div class="upgrade-desc">雪原で凍えている仲間を救出するか、Era 2以降にここで部下を雇おう！</div>
          </div>
        </div>
      `;
      this.elCrewList.appendChild(empty);
      return;
    }

    const stateLabelMap: Record<string, string> = {
      idle: '待機中',
      harvest: '⛏️ 資源採取中',
      return_wood: '🪵 資源運搬中',
      collect_hut: '📦 施設から回収中',
      collect_cash: '🪙 収益回収中',
      operate_facility: '🏪 施設を専任運営中',
      chase_raider: '⚔️ 敵・野生動物を迎撃中',
      stoke_fire: '🔥 本部・焚き火開発中',
      build_assist: '🔨 指定施設を建設中',
    };

    for (const h of state.henchmen) {
      const roleTitle = getAllyDisplayTitle(h.allyId, state.hqLevel);
      const activity = stateLabelMap[h.state] ?? '活動中';
      const currentValue = serializeCrewAssignment(h.assignment);

      const options: Array<{ value: string; label: string }> = [
        { value: 'gather', label: '⛏️ 資源回収（速度+35%・獲得+25%）' },
        { value: 'defend', label: '⚔️ 戦闘・砦防衛（攻撃+45%・防衛強化）' },
        { value: 'develop_hq', label: '🏗️ 本部・時代開発担当' },
      ];

      for (const f of builtFacilities) {
        const fs = state.facilities[f.id];
        const shortName = getFacilityEvolvedShortName(f, fs.eraTier);
        const curOp = getFacilityOperator(state, f.id);
        const opSuffix = curOp && curOp.id !== h.id ? ` (担当:${curOp.name})` : '';
        options.push({
          value: `operate:${f.id}`,
          label: `🏪 施設運営：${shortName}${opSuffix}`,
        });
      }

      for (const f of buildableFacilities) {
        options.push({
          value: `build:${f.id}`,
          label: `🔨 建設担当：${f.shortName}`,
        });
      }

      if (
        h.assignment.kind === 'build_facility' &&
        !options.some((o) => o.value === currentValue)
      ) {
        const assignedFacilityId = h.assignment.facilityId;
        const assignedDef = state.stage.facilities.find((f) => f.id === assignedFacilityId);
        if (assignedDef) {
          options.push({
            value: currentValue,
            label: `🔨 建設担当：${assignedDef.shortName}`,
          });
        }
      }

      const row = document.createElement('div');
      row.className = 'upgrade-row crew-member-row';
      const badgeIcon =
        h.assignment.kind === 'operate'
          ? '🏪'
          : h.assignment.kind === 'defend'
          ? '⚔️'
          : h.assignment.kind === 'build_facility'
          ? '🔨'
          : h.assignment.kind === 'develop_hq'
          ? '🏗️'
          : '⛏️';
      row.innerHTML = `
        <div class="upgrade-info">
          <div class="upgrade-icon" style="border-color:${h.capColor}">${badgeIcon}</div>
          <div>
            <div class="upgrade-name">${h.name}<span class="upgrade-lvl">${roleTitle}</span></div>
            <div class="upgrade-desc">${activity}</div>
          </div>
        </div>
      `;

      const select = document.createElement('select');
      select.className = 'crew-role-select';
      select.setAttribute('aria-label', `${h.name}の役割`);
      for (const opt of options) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        if (opt.value === currentValue) o.selected = true;
        select.appendChild(o);
      }

      select.addEventListener('change', () => {
        sound.unlock();
        const nextAssignment = parseCrewAssignment(select.value);
        if (setCrewAssignment(state, h.id, nextAssignment)) {
          sound.playUpgrade();
          this.cb.onSave();
          this.renderCrewModal();
          this.cb.onSyncHud();
        }
      });

      row.appendChild(select);
      this.elCrewList.appendChild(row);
    }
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

    // Era-Progressive Unlocked Capabilities Strip (only reveals Eras reached so far!)
    const abilityBox = document.createElement('div');
    abilityBox.className = 'era-abilities-box';
    const reachedEras = ([1, 2, 3, 4, 5, 6] as EraLevel[]).filter((era) => era <= state.hqLevel);
    const eraRows = reachedEras
      .map((era) => {
        const ab = ERA_UNLOCKED_ABILITIES[era];
        return `
          <div class="era-ability-chip era-ability-unlocked">
            <span class="era-ab-badge">✅ Era ${era}</span>
            <span class="era-ab-title">${ab.icon} ${ab.title}</span>
            <span class="era-ab-desc">${ab.summary}</span>
          </div>
        `;
      })
      .join('');
    abilityBox.innerHTML = `
      <div class="era-abilities-head">🌟 解放済みの時代能力（現在 Era ${state.hqLevel}）</div>
      <div class="era-abilities-grid">${eraRows}</div>
    `;
    this.elUpgradeList.appendChild(abilityBox);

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

    // Progressive Era visibility: hide technologies from future unreached eras!
    const visibleTechs = TECH_TREE.filter(
      (tech) => tech.requiredEra <= state.hqLevel || state.unlockedTechIds.includes(tech.id)
    );

    for (const tech of visibleTechs) {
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

    if (state.hqLevel < 6) {
      const nextNote = document.createElement('div');
      nextNote.className = 'upgrade-desc';
      nextNote.style.textAlign = 'center';
      nextNote.style.padding = '8px 4px 2px';
      nextNote.textContent = `🔒 次の時代（Era ${state.hqLevel + 1}）へ進むと、新たな研究が表示されます。`;
      this.elTechList.appendChild(nextNote);
    }
  }

  private bindEvents(): void {
    document.getElementById('btn-crew')!.addEventListener('click', () => {
      this.openCrewModal();
    });
    document.getElementById('btn-close-crew')!.addEventListener('click', () => {
      this.elCrewModal.classList.add('hidden');
    });
    this.elCrewModal.addEventListener('click', (e) => {
      if (e.target === this.elCrewModal) this.elCrewModal.classList.add('hidden');
    });
    this.btnRecruitCrew.addEventListener('click', () => {
      const state = this.cb.getState();
      const spawned = recruitCrewMember(state);
      if (!spawned) return;
      sound.unlock();
      sound.playBuildComplete();
      spawnCelebrationConfetti(state, spawned.x, spawned.y - 20, 24);
      spawnFloatingText(
        state,
        spawned.x,
        spawned.y - 46,
        `👥 新しい部下「${spawned.name}」が加入！（${state.henchmen.length}/${getMaxCrewForEra(state.hqLevel)}）`,
        '#67e8f9',
        1.2
      );
      this.cb.onSave();
      this.renderCrewModal();
      this.cb.onSyncHud();
    });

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

    for (const btn of this.elSettingsSpeedPills.querySelectorAll<HTMLButtonElement>('[data-speed]')) {
      btn.addEventListener('click', () => {
        sound.unlock();
        const speed = btn.dataset.speed as ResourceSpeedPreset | undefined;
        if (speed) {
          this.cb.onUpdateSettings({ resourceSpeed: speed });
          sound.playCash();
        }
      });
    }

    document.getElementById('btn-settings')!.addEventListener('click', () => {
      this.openSettingsModal();
    });
    document.getElementById('btn-close-settings')!.addEventListener('click', () => {
      this.elSettingsModal.classList.add('hidden');
    });
    document.getElementById('btn-close-settings-bottom')!.addEventListener('click', () => {
      this.elSettingsModal.classList.add('hidden');
    });
    this.elSettingsModal.addEventListener('click', (e) => {
      if (e.target === this.elSettingsModal) this.elSettingsModal.classList.add('hidden');
    });

    this.optBgmEnabled.addEventListener('change', () => {
      sound.unlock();
      this.cb.onUpdateSettings({ bgmEnabled: this.optBgmEnabled.checked });
      if (this.optBgmEnabled.checked) bgm.ensureRunning();
    });
    this.optBgmVolume.addEventListener('input', () => {
      const vol = Number(this.optBgmVolume.value) / 100;
      this.valBgmVolume.textContent = `${Math.round(vol * 100)}%`;
      this.cb.onUpdateSettings({ bgmVolume: vol });
    });
    this.optSfxEnabled.addEventListener('change', () => {
      sound.unlock();
      this.cb.onUpdateSettings({ sfxEnabled: this.optSfxEnabled.checked });
      if (this.optSfxEnabled.checked) sound.playCash();
    });
    this.optSfxVolume.addEventListener('input', () => {
      const vol = Number(this.optSfxVolume.value) / 100;
      this.valSfxVolume.textContent = `${Math.round(vol * 100)}%`;
      this.cb.onUpdateSettings({ sfxVolume: vol });
    });
    this.optBgmToast.addEventListener('change', () => {
      this.cb.onUpdateSettings({ showBgmToast: this.optBgmToast.checked });
    });
    this.optMissionBanner.addEventListener('change', () => {
      this.cb.onUpdateSettings({ showMissionBanner: this.optMissionBanner.checked });
    });
    this.optControlsHint.addEventListener('change', () => {
      this.cb.onUpdateSettings({ showControlsHint: this.optControlsHint.checked });
    });
    this.optFloatingText.addEventListener('change', () => {
      this.cb.onUpdateSettings({ showFloatingText: this.optFloatingText.checked });
    });
    this.optParticles.addEventListener('change', () => {
      this.cb.onUpdateSettings({ showParticles: this.optParticles.checked });
    });
    this.optScreenShake.addEventListener('change', () => {
      this.cb.onUpdateSettings({ screenShake: this.optScreenShake.checked });
    });

    this.btnSettingsFullscreen.addEventListener('click', () => {
      this.cb.onToggleFullscreen();
    });
    this.btnSettingsTitle.addEventListener('click', () => {
      this.cb.onReturnToTitle();
    });

    document.getElementById('btn-help')!.addEventListener('click', () => {
      this.openHelpModal();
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
      this.elSettingsModal.classList.add('hidden');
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
