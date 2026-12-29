import { returnStyles } from './return-styles';
import { stationStyles } from './station-styles';
import { allocationStyles } from './allocation-styles';
import { readingStyles } from './reading-styles';
import { boundaryStyles } from './boundary-styles';
import { pauseStyles } from './pause-styles';
import { departureStyles } from './departure-styles';
import { findStyles } from './gear-find';
import { gearControlStyles } from './gear-controls';
import { gearGradeStyles } from './gear-grade';
import { outfitStyles } from './outfit-styles';
import { pressStyles } from './press-styles';
import { havenStyles } from './haven-styles';
import { journalStyles } from './journal-styles';
import { packStyles } from './pack-styles';
import { fieldStyles } from './field-styles';
/** Shared UI primitives for fixed 960×640 device readouts.
 * Panels and HUDs mount under #dom-ui-root. Fonts, spacing and selection states
 * are defined here so individual surfaces can concentrate on information order.
 */

const STYLE_ID = 'game-panel-styles';

let injected = false;

/** Inject panel styles into the document head (idempotent). */
export function injectPanelStyles(): void {
  if (injected) return;
  if (document.getElementById(STYLE_ID)) {
    injected = true;
    return;
  }

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent =
    pressStyles +
    readingStyles +
    fieldStyles +
    havenStyles +
    journalStyles +
    packStyles + gearControlStyles + findStyles +
    departureStyles +
    outfitStyles +
    pauseStyles +
    boundaryStyles +
    allocationStyles +
    stationStyles +
    returnStyles +
    gearGradeStyles;
  document.head.appendChild(style);
  injected = true;
}

/** Each sheet owns its layout and its controls inside the logical game frame. */
export function createGamePanel(id: string): HTMLDivElement {
  injectPanelStyles();
  const el = document.createElement('div');
  el.id = id;
  el.className = 'game-panel';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  return el;
}

/** Reveal keyboard navigation only; pointer selection preserves the viewport. */
export function scrollFocusedIntoView(panel: HTMLElement): void {
  const area = panel.querySelector('.scroll-area');
  if (!area) return;
  area
    .querySelector('.slot-selected, .tile-selected, .card-selected')
    ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

// ---------------------------------------------------------------------------
// DOM ↔ Phaser scale alignment (ui-art-overhaul.md A1 "对齐规则", strict rule)
//
// Every DOM overlay (panels, HUD-adjacent DOM pieces, the minimap canvas) mounts
// under this single root instead of document.body directly. The root is sized to
// the game's logical 960x640 canvas and gets one CSS transform that tracks the
// canvas's actual on-screen box (position + scale), so 1 declared CSS px here
// always equals 1 Phaser logical canvas px, at any window size Scale.FIT produces.
// Without this, DOM panels drift out of alignment with the canvas whenever the
// window isn't exactly 960x640 (the reported "DOM 与 Phaser 视觉字号永远对不齐" root
// cause).
//
// pointer-events:none on the root (children opt back in with pointer-events:auto)
// is required — the root's box always spans the full canvas area, so if it kept
// the default `auto` it would silently swallow every click/hover meant for the
// game canvas underneath whenever no panel is open.
// ---------------------------------------------------------------------------

const DOM_UI_ROOT_ID = 'dom-ui-root';
const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 640;

let domUiRoot: HTMLDivElement | null = null;

/** Get (creating if needed) the shared DOM UI root. All overlay mount points use this
 *  instead of `document.body` directly. */
export function getDomUiRoot(): HTMLDivElement {
  if (domUiRoot && domUiRoot.isConnected) return domUiRoot;

  let root = document.getElementById(DOM_UI_ROOT_ID) as HTMLDivElement | null;
  if (!root) {
    root = document.createElement('div');
    root.id = DOM_UI_ROOT_ID;
    root.style.cssText = [
      'position:fixed',
      'top:0',
      'left:0',
      `width:${LOGICAL_WIDTH}px`,
      `height:${LOGICAL_HEIGHT}px`,
      'transform-origin:0 0',
      'pointer-events:none',
    ].join(';');
    document.body.appendChild(root);
  }
  domUiRoot = root;
  return root;
}

/**
 * Minimal shape of what's needed from the Phaser.Game instance — kept structural
 * (not `import type Phaser from 'phaser'`) so this style-layer module has no
 * runtime or type dependency on the game bootstrap.
 */
interface ScalableGame {
  canvas: HTMLCanvasElement;
  scale: { on(event: string, fn: () => void): unknown };
  events: { once(event: string, fn: () => void): unknown };
}

/** The same two layers carry the player across either scene boundary.
 * Scenes own their clocks and dispose these nodes if a handoff is interrupted. */
export function mountCrossing(direction: 'enter' | 'return', caption?: string): HTMLDivElement {
  injectPanelStyles();
  const cover = document.createElement('div');
  cover.id = caption ? 'scene-transition-overlay' : 'scene-transition-glow';
  cover.dataset.direction = direction;
  if (caption) cover.textContent = caption;
  getDomUiRoot().append(cover);
  return cover;
}

export interface ToastInlineOptions {
  channel?: string;
  color?: string;
  durationMs?: number;
  mark?: SVGSVGElement;
  detail?: string;
}
interface ShortNotice extends ToastInlineOptions {
  text: string;
}
const pending: ShortNotice[] = [];
const visible = new Map<HTMLElement, { channel?: string; timer: ReturnType<typeof setTimeout> }>();

/** An opened backpack cancels its own pickup feedback, never a save warning. */
export function clearToastInline(channel: string): void {
  for (let i = pending.length - 1; i >= 0; i--) if (pending[i]!.channel === channel) pending.splice(i, 1);
  for (const [el, item] of visible) {
    if (item.channel !== channel) continue;
    clearTimeout(item.timer);
    el.remove();
    visible.delete(el);
  }
  flushNotes();
}

function flushNotes() {
  if (!pending.length) return;
  const root = getDomUiRoot();
  let queue = root.querySelector<HTMLDivElement>('#toast-inline-queue');
  if (!queue) {
    queue = document.createElement('div');
    queue.id = 'toast-inline-queue';
    queue.setAttribute('role', 'status');
    queue.setAttribute('aria-live', 'polite');
    root.append(queue);
  }
  while (visible.size < 2 && pending.length) {
    const { text, channel, color, mark, detail, durationMs = 2000 } = pending.shift()!;
    const el = document.createElement('div');
    el.className = 'toast-inline';
    el.textContent = text;
    if (mark) el.prepend(mark);
    if (detail) {
      const line = document.createElement('small');
      line.textContent = detail;
      el.append(line);
    }
    if (channel) el.dataset.channel = channel;
    if (color) el.style.color = color;
    el.style.setProperty('--note-duration', durationMs + 'ms');
    queue.append(el);
    const timer = setTimeout(() => {
      visible.delete(el);
      el.remove();
      flushNotes();
    }, durationMs);
    visible.set(el, { channel, timer });
  }
}

export function showToastInline(text: string, opts: ToastInlineOptions = {}): void {
  injectPanelStyles();
  pending.push({ text, ...opts });
  flushNotes();
}

/** A single milestone can be acknowledged without activating the underlying controls. */
export function showToastStamp(text: string, opts: { durationMs?: number } = {}): void {
  injectPanelStyles();
  const durationMs = opts.durationMs ?? 1500;

  const overlay = document.createElement('div');
  overlay.className = 'toast-stamp';
  overlay.setAttribute('role', 'status');
  overlay.textContent = text;
  getDomUiRoot().appendChild(overlay);

  const dismiss = (): void => {
    overlay.removeEventListener('click', dismiss);
    document.removeEventListener('keydown', keyDismiss, true);
    clearTimeout(tmr);
    overlay.remove();
  };
  const keyDismiss = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) dismiss();
  };
  overlay.addEventListener('click', dismiss);
  document.addEventListener('keydown', keyDismiss, true);
  const tmr = setTimeout(dismiss, durationMs);
}

/**
 * Bind the DOM UI root's transform to the game canvas's actual on-screen box.
 * Call once, right after the Phaser.Game instance is created (see main.ts).
 */
export function bindDomUiRootToGame(game: ScalableGame): void {
  const root = getDomUiRoot();

  const sync = (): void => {
    const canvasEl = game.canvas;
    if (!canvasEl) return;
    const rect = canvasEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const scale = rect.width / LOGICAL_WIDTH;
    root.style.transform = `translate(${rect.left}px, ${rect.top}px) scale(${scale})`;
  };

  sync();
  game.events.once('ready', sync);
  game.scale.on('resize', sync);
  window.addEventListener('resize', sync);
}
