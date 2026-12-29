/** A single action under the reticle. Search timing belongs to LootSearchSystem. */
import type { ContaminantRarity } from '@/types/game-types';
import { t } from '@/i18n';
import { getRarityName } from '@/ui/contaminant-names';
import { injectPanelStyles, showToastInline } from './panel-styles';
import { gearSeal } from './gear-grade';

export type LootSearchPromptKind = 'search' | 'extract' | 'pickup' | null;
export interface LootSearchHudOptions {
  readonly showKindling?: boolean;
}

export class LootSearchHud {
  private root: HTMLElement | null = null;
  private prompt: HTMLDivElement | null = null;
  private action: HTMLElement | null = null;
  private hint: HTMLElement | null = null;
  private icon: HTMLImageElement | null = null;
  private channel: HTMLDivElement | null = null;
  private arc: SVGCircleElement | null = null;
  private kindling: HTMLDivElement | null = null;
  private kind: LootSearchPromptKind = null;
  private source = '';
  private rank?: number;
  private progress: number | null = null;

  create(overlayRoot: HTMLElement, options?: LootSearchHudOptions): void {
    this.destroy();
    injectPanelStyles();
    this.root = overlayRoot;
    if (options?.showKindling) {
      this.kindling = document.createElement('div');
      this.kindling.id = 'loot-search-kindling';
      this.setKindling(0);
      overlayRoot.append(this.kindling);
    }
    const prompt = (this.prompt = document.createElement('div'));
    prompt.id = 'loot-search-prompt';
    prompt.hidden = true;
    prompt.innerHTML =
      '<strong class="press-command"><kbd class="prompt-key">E</kbd><span class="prompt-action"></span></strong><div class="prompt-source"></div>';
    this.action = prompt.querySelector('.prompt-action');
    this.hint = prompt.querySelector('.prompt-source');
    const icon = (this.icon = document.createElement('img'));
    icon.alt = '';
    icon.hidden = true;
    prompt.firstElementChild!.prepend(icon);
    const channel = (this.channel = document.createElement('div'));
    channel.id = 'loot-search-channel';
    channel.hidden = true;
    channel.setAttribute('role', 'progressbar');
    channel.setAttribute('aria-label', '翻找进度');
    channel.innerHTML = `<svg viewBox="-47 -47 94 94" fill="none" aria-hidden="true">
      <circle r="36" stroke="#101b1f" stroke-width="8"/>
      <circle r="36" stroke="#85928d" stroke-width="2"/>
      <circle class="channel-fill" r="36" stroke="#d0d6cd" stroke-width="5" pathLength="100" transform="rotate(-90)"/>
    </svg>`;
    this.arc = channel.querySelector('.channel-fill');
    overlayRoot.append(prompt, channel);
  }

  setPrompt(kind: LootSearchPromptKind, sourceHint = '', image = '', rank?: number, announced = false): void {
    this.prompt?.toggleAttribute('data-announced', announced);
    if (this.kind === kind && this.source === sourceHint && this.rank === rank && (this.icon?.getAttribute('src') ?? '') === image) return;
    this.kind = kind;
    this.source = sourceHint;
    this.rank = rank;
    if (!this.prompt || !this.action || !this.hint) return;
    this.prompt.hidden = !kind;
    if (kind !== 'search') this.setChannel(null);
    this.action.textContent =
      kind === 'pickup'
        ? t('hud.prompt.pickup')
        : kind === 'extract'
          ? t('hud.prompt.extract')
          : this.progress === null
            ? '长按翻找'
            : '正在翻找';
    this.hint.textContent = kind === 'search' || kind === 'pickup' ? sourceHint : '';
    if (kind === 'pickup' && rank) this.hint.prepend(gearSeal(rank), '　');
    if (this.icon) {
      this.icon.hidden = !image;
      if (image) this.icon.setAttribute('src', image);
      else this.icon.removeAttribute('src');
    }
  }

  setChannel(progress01: number | null): void {
    if (this.progress === progress01 || !this.channel || !this.arc) return;
    this.progress = progress01;
    this.channel.hidden = progress01 === null;
    if (this.kind === 'search' && this.action) {
      const label = progress01 === null ? '长按翻找' : '正在翻找';
      if (this.action.textContent !== label) this.action.textContent = label;
    }
    if (progress01 === null) return;
    const pct = Math.min(1, Math.max(0, progress01)) * 100;
    this.arc.style.strokeDasharray = `${pct} 100`;
    this.channel.setAttribute('aria-valuenow', String(Math.round(pct)));
  }

  setKindling(total: number): void {
    if (this.kindling) this.kindling.textContent = `${t('hud.kindling.label')}　${total}`;
  }

  flashKindling(amount: number): void {
    if (this.root)
      showToastInline(`薪柴　+${amount}`, { channel: 'pickup', color: '#d2d8d4', durationMs: 850 });
  }

  flashResidue(rarity: ContaminantRarity, qualityLabel?: string): void {
    if (this.root)
      showToastInline(`${t('hud.residue.label')}　${qualityLabel ?? getRarityName(rarity)}`, {
        channel: 'pickup',
        color: rarity === 'common' ? '#c2ccc8' : '#a4c6bf',
        durationMs: 1200,
      });
  }

  destroy(): void {
    this.prompt?.remove();
    this.channel?.remove();
    this.kindling?.remove();
    this.root = this.prompt = this.channel = this.kindling = null;
    this.action = this.hint = this.arc = this.icon = null;
    this.kind = this.progress = null;
    this.source = '';
    this.rank = undefined;
  }
}
