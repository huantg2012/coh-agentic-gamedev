/**
 * Boot Scene - handles asset preloading.
 * First scene to run. Shows loading progress, then transitions to MainMenu.
 */

import Phaser from 'phaser';
import { prepareKeeper } from '@/systems/haven/keeper-model';
import { installPreparationNarration } from '@/narrative/preparation-narration-adapter';
import { AUDIO_ASSETS, audioUrlsFor } from '@/managers/audio-catalog';
import { audioManager } from '@/managers/audio-manager';
import {
  CORE_SPRITE_VARIANTS,
  PURIFIER_FRAME_H,
  PURIFIER_FRAME_W,
  PURIFIER_SHEET_KEY,
  STORAGE_FRAME_H,
  STORAGE_FRAME_W,
  STORAGE_SHEET_KEY,
  coreSpriteKey,
  coreSpriteUrl,
} from '@/entities/purification-module';
import { enqueueEntranceSheets } from '@/scenes/rift-entrance-visual';
import { enqueueOfferingSheet } from '@/scenes/offering-stand-visual';
import { enqueueGrowthSheet } from '@/scenes/growth-console-visual';
import { generatePlaceholderTextures } from '@/scenes/placeholder-textures';
import { harbourMark } from '@/art/harbour-mark';
import { getDomUiRoot, injectPanelStyles } from '@/ui/dom/panel-styles';

export class BootScene extends Phaser.Scene {
  private keeperReady!: Promise<void>;

  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    this.keeperReady = prepareKeeper();
    installPreparationNarration();
    injectPanelStyles();
    this.load.image('keeper-at-dusk', 'assets/art/keeper-at-dusk.webp');
    const loading = document.createElement('div');
    loading.className = 'field-loading';
    loading.setAttribute('role','status');
    loading.innerHTML = `<h1 aria-label="Last Lamplighter">${harbourMark()}</h1>
      <progress max="1" value="0" aria-label="载入进度"></progress><span>正在载入</span>`;
    getDomUiRoot().appendChild(loading);
    const meter = loading.querySelector('progress')!;
    const phase = loading.querySelector('span')!;
    let modelReady = false;
    void this.keeperReady.then(() => { modelReady = true; });
    this.load.on('progress', (value: number) => {
      meter.value = value;
      if (value === 1) phase.textContent = modelReady ? '正在展开画面' : '正在准备守灯人';
    });
    const clear = () => loading.remove();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, clear);

    for (const asset of AUDIO_ASSETS) {
      this.load.audio(asset.key, audioUrlsFor(asset));
    }

    // 核心模块抽卡贴图 v6（a=敬畏 b=仪式 c=封印）
    // 来源 docs/art/review-2026-08-28/cards/，用 URL ?core=a|b|c 切换实测
    for (const v of CORE_SPRITE_VARIANTS) {
      this.load.image(coreSpriteKey(v), coreSpriteUrl(v));
    }

    // 净化器模块抽卡（B1 横卧过滤罐）——8 帧序列，过滤器必须有动效
    this.load.spritesheet(
      PURIFIER_SHEET_KEY,
      'assets/sprites/modules/purifier-b1-sheet.png',
      { frameWidth: PURIFIER_FRAME_W, frameHeight: PURIFIER_FRAME_H },
    );

    // 储藏模块（C1 顶压观察井，DEC-112）
    this.load.spritesheet(
      STORAGE_SHEET_KEY,
      'assets/sprites/modules/storage-c1-sheet.png',
      { frameWidth: STORAGE_FRAME_W, frameHeight: STORAGE_FRAME_H },
    );

    // 裂隙入口抽卡 spike：三张都预载。缺文件不得打断启动，场景回落圆点。
    enqueueEntranceSheets(this.load);

    // 供奉台（DEC-115）：卡 I 环。缺文件不得打断启动，场景回落圆点。
    enqueueOfferingSheet(this.load);

    // 培养藏（DEC-116）：卡 A 立缸。缺文件不得打断启动，场景回落圆点。
    enqueueGrowthSheet(this.load);
  }

  create(): void {
    audioManager.bind(this.game);
    audioManager.unlock();

    generatePlaceholderTextures(this);

    // Join the parallel character load before the first playable frame.
    void this.keeperReady.then(() => {
      if (this.sys.isActive()) this.startFirstScene();
    });
  }

  private startFirstScene(): void {

    // Dev deep link: `#rift` or `#purif` boots straight into the target scene.
    if (import.meta.env.DEV) {
      const hash = window.location.hash;
      if (hash === '#rift' || hash.startsWith('#rift=')) {
        this.scene.start('RiftScene');
        return;
      }
      if (hash === '#purif') {
        this.scene.start('PurificationScene');
        return;
      }
    }
    this.scene.start('MainMenuScene');
  }
}
