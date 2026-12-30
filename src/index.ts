import RAPIER from '@dimforge/rapier3d-simd-compat';
import * as xb from 'xrblocks';
import {VaultGame} from './game/VaultGame';
import {PwaManager} from './platform/pwaManager';
import {VaultHud} from './ui/hud';

document.addEventListener('DOMContentLoaded', async () => {
  const root = document.getElementById('root') ?? document.body;
  const hudContainer = document.createElement('div');
  hudContainer.id = 'vault-ui-layer';
  root.appendChild(hudContainer);

  const pwa = new PwaManager();
  let game!: VaultGame;
  let hud!: VaultHud;

  hud = new VaultHud(hudContainer, {
    onStart: () => game.startGame(),
    onTogglePause: () => game.togglePause(),
    onReturnToTitle: () => game.returnToTitle(),
    onToggleMute: () => game.toggleMute(),
    onToggleVr: () => game.toggleVrMode(),
    onSignIn: () => {
      void game.signIn();
    },
    onSignOut: () => {
      void game.signOut();
    },
    onOpenLeaderboard: () => {
      void game.openLeaderboard();
    },
    onCloseLeaderboard: () => game.closeLeaderboard(),
    onInstallApp: () => {
      void pwa.promptInstall().then((outcome) => {
        if (outcome === 'manual') hud.openPlatformsModal();
      });
    },
    onUpgrade: (id) => {
      game.purchaseUpgrade(id);
    },
    onResetBank: () => game.resetBankroll(),
  });

  pwa.subscribe((state) => hud.updatePwa(state));
  game = new VaultGame((state) => hud.update(state));

  const options = new xb.Options();
  options.enableHands();
  options.enableHandRays();
  options.enableReticles();
  options.enableControllers();
  options.enableLayers();
  options.hands.enabled = true;
  options.hands.visualization = true;
  options.hands.visualizeJoints = true;
  options.hands.visualizeMeshes = true;
  options.enableVR();
  options.enableXRTransitions();
  options.physics.RAPIER = RAPIER;
  options.physics.fps = 60;
  options.physics.gravity = {x: 0, y: -9.81, z: 0};

  xb.add(game);
  await xb.init(options);

  // Respect ?autostart=1 for instant jump into gameplay
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    game.startGame();
  }
});
