import { gearOf, validGear, garmentSpec, weaponSpec } from './arsenal/catalog';
import { pileGear } from './arsenal/loot';
import { APPAREL_DATA } from '@/generated/outfit-data';
import { createApparelInstance } from './equipment-lifecycle';
import { searchApparel, matchesKillDrop } from './outfit-loot';
import { validateCatalogContaminant, projectItemForPlayer } from '@/systems/contaminant-catalog';
import type { ContaminantDropPlan } from '@/systems/contaminant-drop-plan';
import { sourceHint, type SourceRegionAssignment } from '@/generation/contaminant-source-regions';
import { createWeaponInstance, rollWeaponDrop } from '@/systems/weapon-loot';
import { WEAPON_DATA } from '@/generated/weapon-data';
/**
 * Loot-search channel: hold E for SEARCH_CHANNEL_MS, then settle.
 * Production default for rift pickups (iteration 10 / DEC-109).
 */

import Phaser from 'phaser';
import { GAME_CONSTANTS } from '@/config/constants';
import { eventBus } from '@/core/event-bus';
import { rollContaminantDrop, rollContaminantNodeDrop, getContaminantQualityName, isContaminantQuality, supportsContaminantQuality } from '@/systems/contaminant-quality';
import { CONTAMINANT_DATA } from '@/generated/contaminant-data';
import { copyRuntimeVector, runtimeInteger, runtimeNumber, runtimeRecord, runtimeVector } from '@/systems/ai/runtime-validation';
import { audioManager } from '@/managers/audio-manager';
import { contaminantSystem } from '@/systems/contaminant-system';
import { inventoryStore } from '@/systems/inventory-store';
import { notifyFieldAcquisition } from '@/systems/field-loot-inventory';
import { calculateKindlingYield } from '@/systems/kindling-yield';
import {
  createSearchObjectVisual,
  ensureLootSearchTextures,
  type SearchObjectVisual,
} from '@/systems/loot-search-presentation';
import { GameEvent } from '@/types/events';
import type { ContaminantRarity, ContaminantType, Vector2 } from '@/types/game-types';
import type { NewInventoryItem } from '@/types/inventory-types';
import type { ContaminantNodeDef, KindlingNodeDef, KindlingTier } from '@/types/map-types';
import { LootSearchHud, type LootSearchPromptKind } from '@/ui/dom/loot-search-hud';

const LOOP_INSTANCE = 'loot-search-loop';

export interface LootSearchInput {
  readonly playerPos: Readonly<Vector2>;
  readonly searchHeld: boolean;
  readonly moving: boolean;
  readonly attacking: boolean;
  readonly toolPressed: boolean;
  readonly hitThisFrame: boolean;
  readonly paused: boolean;
  readonly runEnded?: boolean;
  /** Bag or scene lock; nearby revealed items participate in the shared prompt. */
  readonly interactionBlocked?: boolean;
  /** Distance to the nearest visible, legal revealed item; absent means none. */
  readonly nearbyItemDistance?: number;
  /** Supplied only for the same item that won the visibility / distance test. */
  readonly pickup?: { name: string; icon: string; qualityRank?: number; announced?: boolean; weight: number; space: number };
}

export interface LootSearchCreateConfig {
  arsenal?: import('./arsenal/field').FieldArsenal;
  readonly overlayRoot: HTMLElement;
  readonly getVisibilityAt: (point: Readonly<Vector2>) => number;
  readonly fragmentTypeId: string;
  /** A registered world's native visuals; supplying it bypasses legacy fragment textures. */
  readonly createVisual?: (scene: Phaser.Scene, position: Readonly<Vector2>, seed: number,
    getPlayerPos: () => Readonly<Vector2>) => SearchObjectVisual;
  readonly extraction?: { readonly position: Readonly<Vector2>; readonly radius: number };
  readonly onNoise?: (
    pos: Readonly<Vector2>,
    radius: number,
    level: 'suspicious',
  ) => void;
  /** Gym preview: no inventory write, no production events. */
  readonly preview?: boolean;
  /** Opt-in only after scene begin/settle/recovery ownership is connected. */
  readonly inventoryEnabled?: boolean;
  readonly apparelEnabled?: boolean;
  readonly runSeed?: number;
  readonly dropPlan?: ContaminantDropPlan;
  readonly sourceRegions?: ReadonlyMap<string, SourceRegionAssignment>;
  readonly kindlingValueModifier?: number;
  /** Permanent per-pile base gain, before the storage multiplier. */
  readonly kindlingAffinity?: number;
  readonly showKindling?: boolean;
  readonly onMessage?: (message: string) => void;
  /** Counts whole nodes once, regardless of item rolls, bag capacity or rush. */
  readonly onCollected?: (count: number) => void;
}

interface SearchNode {
  readonly id: string;
  readonly kind: 'kindling' | 'contaminant';
  readonly position: Vector2;
  readonly value: number;
  collected: boolean;
  visual: SearchObjectVisual;
  /** Generated once, retained even when durable inventory publication fails. */
  revealedItem?: NewInventoryItem;
  gearDefinitionId?: string | null;
  tier?: KindlingTier;
  lootPoolId?: string;
  allowWeapon?: boolean;
}

interface ChannelState {
  node: SearchNode;
  elapsedMs: number;
}

type SearchWeaponRoll = { readonly state: 'unrolled' } | { readonly state: 'none' }
  | { readonly state: 'weapon' | 'apparel'; readonly definitionId: string };
export interface LootSearchRuntimeState {
  readonly version: 1;
  readonly runSeed: number;
  readonly fragmentTypeId: string;
  readonly kindlingValueModifier: number;
  /** Old checkpoints omitted affinity and therefore use zero. */
  readonly kindlingAffinity?: number;
  readonly carried: number;
  readonly requiresRelease: boolean;
  readonly channel: { readonly nodeId: string; readonly elapsedMs: number; readonly durationMs?: number } | null;
  readonly nodes: readonly {
    readonly id: string; readonly kind: 'kindling' | 'contaminant'; readonly position: Readonly<Vector2>;
    readonly value: number; readonly tier: KindlingTier | null; readonly lootPoolId: string | null;
    readonly allowWeapon: boolean | null; readonly collected: boolean;
    readonly weaponRoll: SearchWeaponRoll; readonly revealedItem: NewInventoryItem | null;
  }[];
}

/** Cached rolls are factory results, before offering/use. Validation never creates an ID. */
function validRevealedItem(value: unknown): value is NewInventoryItem {
  if (!runtimeRecord(value) || typeof value.id !== 'string' || !value.id || !runtimeRecord(value.source)
    || typeof value.source.fragmentId !== 'string' || value.source.nodeId !== undefined || value.source.runId !== undefined) return false;
  const body = value.kind === 'apparel' ? value.apparel : value.kind === 'weapon' ? value.weapon : value.kind === 'contaminant' ? value.contaminant : null;
  if (!runtimeRecord(body) || body.id !== value.id || body.stage !== 'defense' || body.impactCharges !== 0 || body.usesRemaining !== 0) return false;
  if ((value.kind === 'apparel' || value.kind === 'weapon') && body.roll !== undefined)
    return validGear(body as unknown as import('@/types/inventory-types').GearInstance, value.kind);
  if (value.kind === 'apparel') return typeof body.definitionId === 'string' && !!APPAREL_DATA[body.definitionId]?.slot;
  if (value.kind === 'weapon') return typeof body.definitionId === 'string' && Object.prototype.hasOwnProperty.call(WEAPON_DATA, body.definitionId);
  if (body.type === 'catalog') return validateCatalogContaminant(body as unknown as import('@/types/game-types').Contaminant);
  return typeof body.type === 'string' && Object.prototype.hasOwnProperty.call(CONTAMINANT_DATA, body.type)
    && (body.rarity === 'common' || body.rarity === 'fine' || body.rarity === 'rare')
    && (body.quality === undefined || (isContaminantQuality(body.quality) && supportsContaminantQuality(body.type as ContaminantType)));
}

export function validateLootSearchRuntimeState(value: unknown): value is LootSearchRuntimeState {
  if (!runtimeRecord(value) || value.version !== 1 || !runtimeInteger(value.runSeed, 0, 0xffffffff)
    || typeof value.fragmentTypeId !== 'string' || !value.fragmentTypeId || !runtimeNumber(value.kindlingValueModifier, 0)
    || (value.kindlingAffinity !== undefined && !runtimeNumber(value.kindlingAffinity, 0))
    || !runtimeNumber(value.carried, 0) || typeof value.requiresRelease !== 'boolean'
    || !Array.isArray(value.nodes) || value.nodes.length > 4096) return false;
  const ids = new Set<string>(), items = new Set<string>();
  for (const node of value.nodes) {
    if (!runtimeRecord(node) || typeof node.id !== 'string' || !node.id || ids.has(node.id)
      || (node.kind !== 'kindling' && node.kind !== 'contaminant') || !runtimeVector(node.position)
      || !runtimeNumber(node.value, 0) || !(node.tier === null || node.tier === 'safe' || node.tier === 'contested' || node.tier === 'deep')
      || !(node.lootPoolId === null || typeof node.lootPoolId === 'string')
      || !(node.allowWeapon === null || typeof node.allowWeapon === 'boolean') || typeof node.collected !== 'boolean'
      || !runtimeRecord(node.weaponRoll) || !['unrolled', 'none', 'weapon', 'apparel'].includes(node.weaponRoll.state as string)
      || !(node.revealedItem === null || validRevealedItem(node.revealedItem))) return false;
    ids.add(node.id);
    const item = node.revealedItem;
    if (item) {
      if (items.has(item.id) || item.source?.fragmentId !== value.fragmentTypeId) return false;
      items.add(item.id);
    }
    if (node.kind === 'contaminant') {
      if (node.weaponRoll.state !== 'unrolled' || (item && item.kind !== 'contaminant') || (node.collected && !item)) return false;
    } else if (node.weaponRoll.state === 'apparel') {
      if (item?.kind !== 'apparel' || node.weaponRoll.definitionId !== item.apparel.definitionId ||
          !item.apparel.roll && node.weaponRoll.definitionId !== searchApparel(value.runSeed, node.id, node.tier ?? 'safe')) return false;
    } else if (node.weaponRoll.state === 'weapon') {
      if (node.allowWeapon === false || item?.kind !== 'weapon' || node.weaponRoll.definitionId !== item.weapon.definitionId) return false;
    } else if (item || (node.collected && node.weaponRoll.state === 'unrolled')) return false;
  }
  if (value.channel === null) return true;
  return runtimeRecord(value.channel) && typeof value.channel.nodeId === 'string' && ids.has(value.channel.nodeId)
    && value.nodes.some(node => node.id === (value.channel as Record<string, unknown>).nodeId && !node.collected)
    && (value.channel.durationMs===undefined||runtimeNumber(value.channel.durationMs,600,4000))
    && runtimeNumber(value.channel.elapsedMs, 0, value.channel.durationMs??GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS)
    && value.channel.elapsedMs < (value.channel.durationMs??GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS) && !value.requiresRelease;
}

function tierValue(tier: KindlingTier): number {
  const loot = GAME_CONSTANTS.LOOT;
  switch (tier) {
    case 'safe': return loot.VALUE_SAFE;
    case 'contested': return loot.VALUE_CONTESTED;
    case 'deep': return loot.VALUE_DEEP;
  }
}

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class LootSearchSystem {
  private arsenal?: LootSearchCreateConfig['arsenal'];
  private get duration() {
    return this.arsenal?.state.search?.duration ?? GAME_CONSTANTS.LOOT.SEARCH_CHANNEL_MS;
  }
  private nodes: SearchNode[] = [];
  private getVisibilityAt!: (point: Readonly<Vector2>) => number;
  private extraction: LootSearchCreateConfig['extraction'];
  private onNoise: LootSearchCreateConfig['onNoise'];
  private preview = false;
  private inventoryEnabled = false;
  private apparelEnabled = false;
  private runSeed = 0;
  private dropPlan: ContaminantDropPlan | undefined;
  private sourceRegions: ReadonlyMap<string, SourceRegionAssignment> | undefined;
  private fragmentTypeId = '';
  private kindlingValueModifier = 1;
  private kindlingAffinity = 0;
  private channel: ChannelState | null = null;
  private carried = 0;
  private readonly hud = new LootSearchHud();
  private readonly playerPos: Vector2 = { x: 0, y: 0 };
  private nearest: SearchNode | null = null;
  private nearestDist = 0;
  private readonly presentationTarget: { targetId: string | null; channelId: string | null } = { targetId: null, channelId: null };
  private readonly presentationNodes: { id: string; x: number; y: number; collected: boolean }[] = [];
  private prompt: LootSearchPromptKind = null;
  private loopPlaying = false;
  private restoredLoopPending = false;
  private requiresRelease = false;
  private onMessage: LootSearchCreateConfig['onMessage'];
  private onCollected: LootSearchCreateConfig['onCollected'];

  exportRuntimeState(): LootSearchRuntimeState {
    const value: LootSearchRuntimeState = {
      version: 1, runSeed: this.runSeed, fragmentTypeId: this.fragmentTypeId, kindlingValueModifier: this.kindlingValueModifier,
      kindlingAffinity: this.kindlingAffinity,
      carried: this.carried, requiresRelease: this.requiresRelease,
      channel: this.channel ? { nodeId: this.channel.node.id, elapsedMs: this.channel.elapsedMs, ...(this.arsenal&&{durationMs:this.duration}) } : null,
      nodes: this.nodes.map(node => ({
        id: node.id, kind: node.kind, position: copyRuntimeVector(node.position), value: node.value, tier: node.tier ?? null,
        lootPoolId: node.lootPoolId ?? null, allowWeapon: node.allowWeapon ?? null, collected: node.collected,
        weaponRoll: node.gearDefinitionId === undefined ? { state: 'unrolled' }
          : node.gearDefinitionId === null ? { state: 'none' } : { state: node.revealedItem?.kind==='apparel' ? 'apparel' : 'weapon', definitionId: node.gearDefinitionId },
        revealedItem: node.revealedItem ? structuredClone(node.revealedItem) : null,
      })),
    };
    if (!this.validateRuntimeState(value)) throw new Error('Search state is not a recoverable inventory-backed run');
    return value;
  }

  validateRuntimeState(value: unknown): value is LootSearchRuntimeState {
    if (this.preview || !this.inventoryEnabled || !validateLootSearchRuntimeState(value) || value.runSeed !== this.runSeed
      || value.fragmentTypeId !== this.fragmentTypeId || value.kindlingValueModifier !== this.kindlingValueModifier
      || (value.kindlingAffinity ?? 0) !== this.kindlingAffinity
      || value.nodes.length !== this.nodes.length) return false;
    const run = inventoryStore.getRun();
    if (!run || run.status !== 'active' || Object.entries(run.revealedNodes).some(([id, ids]) =>
      !value.nodes.some(node => node.id === id) && (ids.length !== 1 || !matchesKillDrop(run, id, inventoryStore.getItem(ids[0]!))))) return false;
    for (let i = 0; i < value.nodes.length; i++) {
      const saved = value.nodes[i]!, node = this.nodes[i]!;
      if (saved.id !== node.id || saved.kind !== node.kind || saved.position.x !== node.position.x || saved.position.y !== node.position.y
        || saved.value !== node.value || saved.tier !== (node.tier ?? null) || saved.lootPoolId !== (node.lootPoolId ?? null)
        || saved.allowWeapon !== (node.allowWeapon ?? null)) return false;
      const revealed = run.revealedNodes[saved.id], cached = saved.revealedItem;
      const planned = this.dropPlan?.entries.find(entry => entry.nodeId === saved.id)?.contaminant;
      if (run.arsenalVersion === 8 && cached && cached.kind !== 'contaminant') {
        const expected = pileGear(
          run,
          saved.id,
          saved.tier ?? 'safe',
          this.runSeed,
          saved.allowWeapon !== false,
          this.apparelEnabled,
        );
        if (expected?.id !== cached.id || JSON.stringify(gearOf(expected)) !== JSON.stringify(gearOf(cached)))
          return false;
      }
      if (cached?.kind === 'contaminant' && (planned
        ? JSON.stringify(cached.contaminant) !== JSON.stringify(planned)
        : cached.contaminant.type === 'catalog')) return false;
      if (saved.collected && cached) {
        if (!revealed || revealed.length !== 1 || revealed[0] !== cached.id) return false;
        const actual = inventoryStore.getItem(cached.id);
        if (!actual) { if (!run.destroyedIds.includes(cached.id)) return false; }
        else if (actual.kind !== cached.kind || (actual.kind!=='contaminant'&&JSON.stringify(gearOf(actual))!==JSON.stringify(gearOf(cached))) || actual.source?.nodeId !== saved.id || actual.source.runId !== run.id
          || (actual.kind === 'apparel' && cached.kind === 'apparel' && actual.apparel.definitionId !== cached.apparel.definitionId)
          || (actual.kind === 'weapon' && cached.kind === 'weapon' && actual.weapon.definitionId !== cached.weapon.definitionId)
          || (actual.kind === 'contaminant' && cached.kind === 'contaminant'
            && (actual.contaminant.type !== cached.contaminant.type || actual.contaminant.quality !== cached.contaminant.quality
              || actual.contaminant.rarity !== cached.contaminant.rarity
              || (cached.contaminant.type === 'catalog' && (!actual.contaminant.catalog || !cached.contaminant.catalog
                || actual.contaminant.catalog.definitionId !== cached.contaminant.catalog.definitionId
                || actual.contaminant.catalog.appearanceId !== cached.contaminant.catalog.appearanceId
                || actual.contaminant.catalog.offeringProfileId !== cached.contaminant.catalog.offeringProfileId))))) return false;
      } else if (revealed || (cached && inventoryStore.getItem(cached.id))) return false;
    }
    return true;
  }

  restoreRuntimeState(value: unknown): void {
    if (!this.validateRuntimeState(value)) throw new Error('Invalid or incompatible search runtime state');
    this.stopLoop();
    this.carried = value.carried; this.requiresRelease = value.requiresRelease;
    for (let i = 0; i < value.nodes.length; i++) {
      const saved = value.nodes[i]!, node = this.nodes[i]!;
      node.collected = saved.collected;
      node.revealedItem = saved.revealedItem ? structuredClone(saved.revealedItem) : undefined;
      node.gearDefinitionId = saved.weaponRoll.state === 'unrolled' ? undefined
        : saved.weaponRoll.state === 'none' ? null : saved.weaponRoll.definitionId;
      node.visual.setRummaging(false);
      node.visual.setVisibility(0);
    }
    this.channel = value.channel ? { node: this.nodes.find(node => node.id === value.channel!.nodeId)!, elapsedMs: value.channel.elapsedMs } : null;
    this.restoredLoopPending = this.channel !== null;
    this.nearest = null; this.nearestDist = Infinity; this.prompt = null;
    this.hud.setPrompt(null); this.hud.setKindling(this.carried);
    this.hud.setChannel(this.channel ? this.channel.elapsedMs / this.duration : null);
  }

  create(
    scene: Phaser.Scene,
    kindling: readonly KindlingNodeDef[],
    contaminants: readonly ContaminantNodeDef[],
    config: LootSearchCreateConfig,
  ): void {
    this.destroy();
    this.getVisibilityAt = config.getVisibilityAt;
    this.extraction = config.extraction;
    this.arsenal = config.arsenal;
    this.onNoise = config.onNoise;
    this.preview = config.preview === true;
    this.inventoryEnabled = config.inventoryEnabled === true;
    this.apparelEnabled = config.apparelEnabled === true;
    this.runSeed = config.runSeed ?? 0;
    this.dropPlan = config.dropPlan;
    this.sourceRegions = config.sourceRegions;
    if (this.dropPlan && (!this.inventoryEnabled || this.preview || this.dropPlan.runId !== inventoryStore.getRun()?.id)) throw Error('Catalog drops require the matching durable run');
    if (this.dropPlan && (this.dropPlan.runSeed !== this.runSeed || this.dropPlan.entries.length !== contaminants.length
      || contaminants.some(node => !this.dropPlan!.entries.some(entry => entry.nodeId === node.id && entry.tier === (node.tier ?? 'safe'))))) throw Error('Drop plan does not match map nodes');
    this.fragmentTypeId = config.fragmentTypeId;
    this.onMessage = config.onMessage;
    this.onCollected = config.onCollected;
    this.requiresRelease = false;
    this.kindlingValueModifier = config.kindlingValueModifier ?? 1;
    this.kindlingAffinity = config.kindlingAffinity ?? 0;
    if (!Number.isFinite(this.kindlingAffinity) || this.kindlingAffinity < 0) throw new Error('Invalid kindling affinity');
    this.carried = 0;
    this.channel = null;

    const slots = config.createVisual ? null : ensureLootSearchTextures(scene, config.fragmentTypeId);
    this.hud.create(config.overlayRoot, { showKindling: config.showKindling === true });
    if (config.showKindling) this.hud.setKindling(0);

    const readPlayer = (): Readonly<Vector2> => this.playerPos;
    const frag = config.fragmentTypeId;
    const createVisual = (def: KindlingNodeDef | ContaminantNodeDef): SearchObjectVisual => config.createVisual
      ? config.createVisual(scene, def.position, hashId(def.id), readPlayer)
      : createSearchObjectVisual(scene, def.position.x, def.position.y, hashId(def.id), frag, slots!, readPlayer);

    for (const def of kindling) {
      const value = def.value ?? tierValue(def.tier);
      this.nodes.push({
        id: def.id,
        kind: 'kindling',
        tier: def.tier,
        allowWeapon: def.allowWeapon,
        position: def.position,
        value,
        collected: false,
        visual: createVisual(def),
      });
    }
    for (const def of contaminants) {
      this.nodes.push({
        id: def.id,
        kind: 'contaminant',
        tier: def.tier ?? 'safe',
        lootPoolId: def.lootPoolId,
        position: def.position,
        value: 0,
        collected: false,
        visual: createVisual(def),
      });
    }
  }

  getCarriedKindling(): number {
    return this.carried;
  }

  addBonusKindling(n: number): void {
    this.carried += Math.max(0, n);
    this.hud.setKindling(this.carried);
  }

  getRemainingCount(): number {
    let n = 0;
    for (const node of this.nodes) if (!node.collected) n++;
    return n;
  }

  getChannelProgress01(): number | null {
    if (!this.channel) return null;
    return this.channel.elapsedMs / this.duration;
  }

  getPrompt(): LootSearchPromptKind {
    return this.prompt;
  }

  /** Read-only interaction identity. Never reveals the concealed contents of a pile. */
  getPresentationTarget(): Readonly<{ targetId: string | null; channelId: string | null }> {
    this.presentationTarget.targetId = this.prompt === 'search' ? this.nearest?.id ?? null : null;
    this.presentationTarget.channelId = this.channel?.node.id ?? null;
    return this.presentationTarget;
  }

  /** Borrowed scalar views for continuous rendering; no contents or Phaser objects. */
  getPresentationNodes(): readonly Readonly<{ id: string; x: number; y: number; collected: boolean }>[] {
    for(let i=0;i<this.nodes.length;i++){
      const node=this.nodes[i]!;
      let view=this.presentationNodes[i];
      if(!view){view={id:'',x:0,y:0,collected:false};this.presentationNodes.push(view);}
      view.id=node.id;view.x=node.position.x;view.y=node.position.y;view.collected=node.collected;
    }
    this.presentationNodes.length=this.nodes.length;return this.presentationNodes;
  }

  getCollectedContaminantPositions(): readonly Vector2[] {
    const out: Vector2[] = [];
    for (const node of this.nodes) {
      if (node.kind === 'contaminant' && node.collected) out.push(node.position);
    }
    return out;
  }

  /** Revisitable fuel piles only; collected contaminant piles cannot yield bonus fuel. */
  getCollectedKindlingPositions(): readonly Vector2[] {
    const out: Vector2[] = [];
    for (const node of this.nodes) {
      if (node.kind === 'kindling' && node.collected) out.push(node.position);
    }
    return out;
  }

  getRemainingContaminantPositions(): readonly Vector2[] {
    const out: Vector2[] = [];
    for (const node of this.nodes) {
      if (node.kind === 'contaminant' && !node.collected) out.push(node.position);
    }
    return out;
  }

  getUncollectedSearchPositions(): readonly Vector2[] {
    const out: Vector2[] = [];
    for (const node of this.nodes) {
      if (!node.collected) out.push(node.position);
    }
    return out;
  }

  getNodesProbe(): ReadonlyArray<{
    id: string;
    kind: 'kindling' | 'contaminant';
    x: number;
    y: number;
    collected: boolean;
  }> {
    return this.nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      x: n.position.x,
      y: n.position.y,
      collected: n.collected,
    }));
  }

  update(deltaMs: number, input: LootSearchInput): void {
    this.playerPos.x = input.playerPos.x;
    this.playerPos.y = input.playerPos.y;

    this.refreshNearest(input.playerPos);
    this.refreshPrompt(input.playerPos, input.runEnded === true, input.nearbyItemDistance, input.pickup);
    if (!input.searchHeld) this.requiresRelease = false;

    if (this.channel) {
      if (input.paused) {
        this.paintChannel();
        this.tickVisuals(deltaMs);
        return;
      }
      if (
        input.runEnded
        || input.interactionBlocked
        || !input.searchHeld
        || input.moving
        || input.attacking
        || input.toolPressed
        || input.hitThisFrame
      ) {
        this.interrupt();
      } else {
        if (this.restoredLoopPending) {
          // A real continued input resumes the loop; restore itself makes no sound/noise event.
          audioManager.playSFX('sfx-shared-player-search-loop', { loop: true, instanceId: LOOP_INSTANCE });
          this.loopPlaying = true; this.restoredLoopPending = false;
        }
        this.channel.elapsedMs += deltaMs;
        if (this.channel.elapsedMs >= this.duration) {
          const node = this.channel.node;
          this.complete(input.playerPos);
          this.arsenal?.completeSearch(node.collected);
        } else {
          this.paintChannel();
        }
      }
    } else if (
      !input.runEnded
      && !input.paused
      && !input.interactionBlocked
      && !this.requiresRelease
      && input.searchHeld
      && !input.moving
      && !input.attacking
      && !input.toolPressed
      && this.prompt === 'search'
      && this.nearest
      && !this.nearest.collected
    ) {
      const vis = this.getVisibilityAt(this.nearest.position);
      if (vis > 0) this.startChannel(this.nearest);
    }

    this.tickVisuals(deltaMs);
  }

  destroy(): void {
    this.stopLoop();
    this.channel = null;
    this.hud.destroy();
    for (const node of this.nodes) node.visual.destroy();
    this.nodes = [];
    this.nearest = null;
    this.carried = 0;
    this.prompt = null;
  }

  private tickVisuals(deltaMs: number): void {
    for (const node of this.nodes) {
      if (node.collected) continue;
      const vis = this.getVisibilityAt(node.position);
      node.visual.setVisibility(vis);
      node.visual.setRummaging(this.channel?.node === node);
      node.visual.update(deltaMs);
    }
  }

  private refreshNearest(player: Readonly<Vector2>): void {
    const radius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
    const r2 = radius * radius;
    let best: SearchNode | null = null;
    let bestD = r2;
    for (const node of this.nodes) {
      if (node.collected) continue;
      const dx = node.position.x - player.x;
      const dy = node.position.y - player.y;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD) {
        best = node;
        bestD = d2;
      }
    }
    this.nearest = best;
    this.nearestDist = best ? Math.sqrt(bestD) : Infinity;
  }

  private refreshPrompt(
    player: Readonly<Vector2>, runEnded: boolean, nearbyItemDistance = Infinity, pickup?: LootSearchInput['pickup']
  ): void {
    if (runEnded) {
      this.prompt = null;
      this.hud.setPrompt(null);
      return;
    }
    const searchRadius = GAME_CONSTANTS.LOOT.SEARCH_RADIUS;
    let extractDist = Infinity;
    const ext = this.extraction;
    if (ext) {
      const dx = ext.position.x - player.x;
      const dy = ext.position.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d <= ext.radius) extractDist = d;
    }

    const searchOk =
      this.nearest !== null
      && this.nearestDist <= searchRadius
      && this.getVisibilityAt(this.nearest.position) > 0;

    let kind: LootSearchPromptKind = null;
    if (extractDist !== Infinity && searchOk) {
      kind = extractDist <= this.nearestDist ? 'extract' : 'search';
    } else if (extractDist !== Infinity) {
      kind = 'extract';
    } else if (searchOk) {
      kind = 'search';
    }
    // A single current-frame winner owns both the hint and E. A farther item
    // must not steal a hidden pile's hold interaction (or its channel).
    const selectedDistance = kind === 'extract' ? extractDist : kind === 'search' ? this.nearestDist : Infinity;
    if (Number.isFinite(nearbyItemDistance) && nearbyItemDistance >= 0
      && nearbyItemDistance <= searchRadius && nearbyItemDistance < selectedDistance) kind = 'pickup';
    this.prompt = kind;
    if (kind === 'pickup' && pickup) {
      const excess = pickup.weight - pickup.space;
      const hint =
        pickup.name +
        '　重量 ' +
        (pickup.weight / 10).toFixed(1) +
        (excess > 0 ? '　还需腾出 ' + (excess / 10).toFixed(1) + ' 负重' : '');
      this.hud.setPrompt(kind, hint, pickup.icon, pickup.qualityRank, pickup.announced);
    } else {
      const region = kind === 'search' && this.nearest ? this.sourceRegions?.get(this.nearest.id) : undefined;
      this.hud.setPrompt(kind, region && sourceHint(region.sourceTag));
    }
  }

  rushTarget(player: Readonly<Vector2>): string | undefined {
    if (this.channel) return;
    this.refreshNearest(player);
    const node = this.nearest;
    if (
      node &&
      !node.collected &&
      this.nearestDist <= GAME_CONSTANTS.LOOT.SEARCH_RADIUS &&
      this.getVisibilityAt(node.position) > 0
    )
      return node.id;
    return;
  }
  rush(id: string, player: Readonly<Vector2>): boolean {
    if (id !== this.rushTarget(player) || !this.nearest) return false;
    const node = this.nearest;
    this.channel = { node, elapsedMs: 0 };
    this.complete(player);
    return node.collected;
  }
  private startChannel(node: SearchNode): void {
    this.channel = { node, elapsedMs: 0 };
    if(this.arsenal)this.arsenal.normalSearch(node.id);
    else this.onNoise?.(
      node.position,
      GAME_CONSTANTS.LOOT.SEARCH_NOISE_RADIUS,
      GAME_CONSTANTS.LOOT.SEARCH_NOISE_LEVEL,
    );
    audioManager.playSFX('sfx-shared-player-search-loop', {
      loop: true,
      instanceId: LOOP_INSTANCE,
    });
    this.loopPlaying = true;
    this.paintChannel();
  }

  private paintChannel(): void {
    if (!this.channel) return;
    const t = this.channel.elapsedMs / this.duration;
    this.hud.setChannel(t);
  }

  private interrupt(): void {
    if (!this.channel) return;
    this.arsenal?.completeSearch(false);
    this.channel.node.visual.setRummaging(false);
    this.channel = null;
    this.hud.setChannel(null);
    this.stopLoop();
    audioManager.playSFX('sfx-shared-player-search-interrupt');
  }

  private complete(player: Readonly<Vector2>): void {
    const ch = this.channel;
    if (!ch) return;
    const node = ch.node;
    this.channel = null;
    this.hud.setChannel(null);
    this.stopLoop();
    node.visual.setRummaging(false);
    this.requiresRelease = this.inventoryEnabled;

    if (node.kind === 'kindling') {
      if (this.inventoryEnabled && !this.preview) {
        const run = inventoryStore.getRun();
        if (node.gearDefinitionId === undefined && run?.arsenalVersion === 8) {
          const draw = pileGear(
            run,
            node.id,
            node.tier ?? 'safe',
            this.runSeed,
            node.allowWeapon !== false,
            this.apparelEnabled,
          );
          node.gearDefinitionId = draw ? gearOf(draw)!.definitionId : null;
          if (draw) node.revealedItem = { ...draw, source: { fragmentId: this.fragmentTypeId } };
        }
        if (node.gearDefinitionId === undefined) node.gearDefinitionId = rollWeaponDrop({
          runSeed: this.runSeed, nodeId: node.id, tier: node.tier ?? 'safe',
          firstWeaponDiscovered: inventoryStore.getState().firstWeaponDiscovered,
          allowWeapon: node.allowWeapon,
        }) ?? (this.apparelEnabled ? searchApparel(this.runSeed, node.id, node.tier ?? 'safe') : null);
        if (node.gearDefinitionId) {
          if (!node.revealedItem) {
            const source = { fragmentId: this.fragmentTypeId };
            const id = `${APPAREL_DATA[node.gearDefinitionId] ? 'GAR' : 'WPN'}_${crypto.randomUUID()}`;
            node.revealedItem = APPAREL_DATA[node.gearDefinitionId]
              ? { id, kind: 'apparel', apparel: createApparelInstance(node.gearDefinitionId, id), source }
              : { id, kind: 'weapon', weapon: createWeaponInstance(node.gearDefinitionId, false, id), source };
          }
          const result = inventoryStore.revealBatch(node.id, [node.revealedItem], node.position);
          if (!result.ok) { this.onMessage?.('未能保存。物品还在原处，请重新翻找。'); return; }
          if (result.value.taken) notifyFieldAcquisition(result.value.ids);
          // The live arsenal displays the committed outcome together with the
          // mark. Keep the earlier feedback for legacy runs without that HUD.
          if (run?.arsenalVersion !== 8) {
            const definition = node.revealedItem.kind === 'apparel'
              ? garmentSpec(node.revealedItem.apparel)
              : node.revealedItem.kind === 'weapon' ? weaponSpec(node.revealedItem.weapon) : undefined;
            const missing = inventoryStore.getCarryWeight() + (definition?.weight ?? 30) - inventoryStore.getCapacity();
            this.onMessage?.(result.value.taken
              ? `${definition?.name ?? '装备'} 已收好 · 负重 ${inventoryStore.getCarryWeight() / 10} / ${inventoryStore.getCapacity() / 10}`
              : `${definition?.name ?? '装备'} 留在脚边。松开 E，按 Tab 腾出 ${(missing / 10).toFixed(1)} 负重。`);
          }
        }
      }
      node.collected = true;
      const value = calculateKindlingYield(node.value, this.kindlingAffinity, this.kindlingValueModifier);
      this.carried += value;
      this.hud.setKindling(this.carried);
      node.visual.playReveal({ kind: 'kindling', playerPos: player });
      audioManager.playSFX('sfx-shared-player-search-reveal-kindling');
      if (this.preview) this.hud.flashKindling(value);
      else {
        eventBus.emit(GameEvent.KINDLING_COLLECTED, { amount: value, total: this.carried });
      }
    } else {
      let rarity: ContaminantRarity;
      let qualityLabel: string | undefined;
      if (this.preview) {
        const drop = rollContaminantDrop();
        rarity = drop.rarity;
        if (supportsContaminantQuality(drop.type)) qualityLabel = getContaminantQualityName(drop);
      } else {
        if (!node.revealedItem) {
          const planned = this.dropPlan?.entries.find(entry => entry.nodeId === node.id);
          if (this.dropPlan && !planned) throw Error('Missing fixed catalog drop');
          const contaminant = planned ? structuredClone(planned.contaminant) : (() => {
            const drop = rollContaminantNodeDrop(this.runSeed, node.id, node.tier ?? 'safe', node.lootPoolId);
            return contaminantSystem.createUnowned(drop.type, drop.rarity, drop.quality);
          })();
          node.revealedItem = { id: contaminant.id, kind: 'contaminant', contaminant, source: { fragmentId: this.fragmentTypeId } };
        }
        const item = node.revealedItem;
        if (item.kind !== 'contaminant') return;
        rarity = item.contaminant.rarity;
        if (supportsContaminantQuality(item.contaminant.type)) qualityLabel = item.contaminant.type === 'catalog' ? `${projectItemForPlayer(item.contaminant).name} · ${getContaminantQualityName(item.contaminant)} · 未鉴定` : getContaminantQualityName(item.contaminant);
        if (!this.inventoryEnabled) {
          // The pre-W4 route still acquires directly, without a run/ground ledger.
          // Persist before consuming the pile, and retain this exact roll on failure.
          const added = inventoryStore.addContaminant(item.contaminant);
          if (!added.ok) {
            this.requiresRelease = true;
            this.onMessage?.('未能保存。物品还在原处，请重新翻找。');
            return;
          }
          node.collected = true;
          const owned = inventoryStore.getItem(added.value);
          if (owned?.kind === 'contaminant') {
            eventBus.emit(GameEvent.CONTAMINANT_ACQUIRED, { contaminant: owned.contaminant });
          }
        } else {
          const result = inventoryStore.revealBatch(node.id, [item], node.position);
          if (!result.ok) {
            this.onMessage?.('未能保存。物品还在原处，请重新翻找。');
            return;
          }
          if (result.value.taken) notifyFieldAcquisition(result.value.ids);
          else this.onMessage?.('背包放不下，物品留在脚边。按 Tab 整理背包。');
        }
      }
      node.collected = true;
      node.visual.playReveal({ kind: 'contaminant', rarity: qualityLabel ? 'common' : rarity, playerPos: player });
      audioManager.playSFX('sfx-shared-player-search-reveal-residue');
      this.hud.flashResidue(rarity, qualityLabel);
    }
    this.onCollected?.(this.nodes.length - this.getRemainingCount());
  }

  private stopLoop(): void {
    this.restoredLoopPending = false;
    if (!this.loopPlaying) return;
    audioManager.stopLoop(LOOP_INSTANCE, 0.08);
    this.loopPlaying = false;
  }
}
