import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };

function gitShortSha(): string {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'dev';
  }
}

const LAZY_DYNAMIC_CHUNK_RE =
  /\/src\/(core\/(pveChapter\d+|pveTutorial|ironRoyale|ironRally|royalPinball|ringTilt|skillDemoScripts|balanceSimulator|runBootVerifies|runNodeVerifies|verify[^/]+)|render\/(poloView|bombTagView|pveStageView|royaleLootView|rallyTrackView|pinballTableView|ringTiltView|skillDemoSandbox)|ui\/(royaleDraftHud|lobbyForgeTab|lobbyStableTab|lobbyAstrolabeTab|lobbyKnightsTab|lobbyCampaignTab|lobbyRoadTab|lobbyBountyModal))\.ts$/;

const GAME_META_CHUNK_RE =
  /\/src\/core\/(metaSave|meta\/[^/]+|dailyBounties|onboardingStage|heroTechSlots|techSave|pwaRegister)\.ts$/;

const GAME_MATCH_CHUNK_RE =
  /\/src\/core\/(matchSession|match\/[^/]+|simpleBot|bot\/[^/]+|arenaBrawl|bombTag|combatStats|combatFloat|matchFieldReset|modeModuleRegistry|mountCombat|pvpDifficulty)\.ts$/;

export default defineConfig({
  base: '/idea9_pinball/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __GIT_SHA__: JSON.stringify(gitShortSha()),
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('node_modules/pixi.js') || norm.includes('node_modules/@pixi')) {
            return 'vendor-pixi';
          }
          if (LAZY_DYNAMIC_CHUNK_RE.test(norm)) {
            return undefined;
          }
          if (norm.includes('/src/audio/')) {
            return 'game-audio';
          }
          if (GAME_META_CHUNK_RE.test(norm)) {
            return 'game-meta';
          }
          if (GAME_MATCH_CHUNK_RE.test(norm)) {
            return 'game-match';
          }
          if (
            norm.includes('/src/core/') ||
            norm.includes('/src/heroes/') ||
            norm.endsWith('/src/ui/stageLayout.ts')
          ) {
            return 'game-core';
          }
          if (norm.includes('/src/render/')) {
            return 'game-render';
          }
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
