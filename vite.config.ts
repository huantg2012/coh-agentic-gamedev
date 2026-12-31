import { weatherPublish } from './tools/map-workshop/weather-publish';
import { workshop } from './tools/showroom/workshop';
import { defineConfig } from 'vite';
import path from 'path';

import { showroomCatalog } from './tools/showroom/catalog';

export default defineConfig({
  plugins: [showroomCatalog(), workshop(), weatherPublish()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    open: '/launcher.html',
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        equipment: path.resolve(__dirname, 'equipment.html'),
        showroom: path.resolve(__dirname, 'model-showroom.html'),
        weaponMotion: path.resolve(__dirname, 'weapon-motion.html'),
        mapWorkshop: path.resolve(__dirname, 'map-workshop.html'),
        gym: path.resolve(__dirname, 'gym.html'),
        inspector: path.resolve(__dirname, 'enemy-inspector.html'),
        combatLab: path.resolve(__dirname, 'combat-lab.html'),
        worldStudy: path.resolve(__dirname, 'rift-worlds.html'),
        worldPlay: path.resolve(__dirname, 'rift-world-play.html'),
        riftGym: path.resolve(__dirname, 'rift-gym.html'),
      },
    },
  },
});
