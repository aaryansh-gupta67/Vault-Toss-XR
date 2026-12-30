import type {HudState, UpgradeId} from '../types';
import {formatMoney} from '../game/rules';
import {PLATFORM_GUIDES, getPlatformGuide} from '../platform/platforms';
import type {PwaState} from '../platform/pwaManager';

export interface HudCallbacks {
  onStart: () => void;
  onTogglePause: () => void;
  onReturnToTitle: () => void;
  onToggleMute: () => void;
  onToggleVr: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onOpenLeaderboard: () => void;
  onCloseLeaderboard: () => void;
  onInstallApp: () => void;
  onUpgrade: (id: UpgradeId) => void;
  onResetBank: () => void;
}

const ICON_SOUND_ON = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M11 5 6 9H2v6h4l5 4V5Z"/>
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
  </svg>`;

const ICON_SOUND_OFF = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M11 5 6 9H2v6h4l5 4V5Z"/>
    <line x1="22" y1="9" x2="16" y2="15"/>
    <line x1="16" y1="9" x2="22" y2="15"/>
  </svg>`;

const ICON_PAUSE = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4" width="4" height="16" rx="1"/>
    <rect x="14" y="4" width="4" height="16" rx="1"/>
  </svg>`;

const ICON_RESTART = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8"/>
    <path d="M3 3v5h5"/>
  </svg>`;

const ICON_TROPHY = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
    <path d="M4 22h16"/>
    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>
  </svg>`;

const ICON_VR = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="2" y="7" width="20" height="10" rx="3"/>
    <circle cx="8" cy="12" r="2"/>
    <circle cx="16" cy="12" r="2"/>
    <path d="M10 14c.6-.8 1.3-1.2 2-1.2s1.4.4 2 1.2"/>
  </svg>`;

const ICON_DOWNLOAD = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3v12"/>
    <path d="m7 10 5 5 5-5"/>
    <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>
  </svg>`;

const ICON_DEVICES = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="2" y="4" width="14" height="10" rx="2"/>
    <path d="M6 18h6"/>
    <path d="M9 14v4"/>
    <rect x="17" y="9" width="5" height="9" rx="1"/>
  </svg>`;

const TITLE_EMBLEM_SVG = `
  <svg class="vt-title-emblem" viewBox="0 0 560 156" role="img" aria-label="Vault Toss">
    <defs>
      <linearGradient id="vtBrass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff0b6"/>
        <stop offset="46%" stop-color="#e5b549"/>
        <stop offset="100%" stop-color="#9e6d17"/>
      </linearGradient>
    </defs>
    <!-- Crown Vault Crest -->
    <g transform="translate(280 28)">
      <path d="M-36 16 L-44 -4 L-20 6 L0 -18 L20 6 L44 -4 L36 16 Z" fill="url(#vtBrass)" stroke="#3d2706" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="0" cy="-18" r="4.5" fill="#46e0a0" stroke="#3d2706" stroke-width="1.5"/>
      <circle cx="-44" cy="-4" r="3.5" fill="#fff0b6" stroke="#3d2706" stroke-width="1.5"/>
      <circle cx="44" cy="-4" r="3.5" fill="#fff0b6" stroke="#3d2706" stroke-width="1.5"/>
      <line x1="-150" y1="12" x2="-58" y2="12" stroke="url(#vtBrass)" stroke-width="2" opacity="0.72"/>
      <line x1="58" y1="12" x2="150" y2="12" stroke="url(#vtBrass)" stroke-width="2" opacity="0.72"/>
    </g>
    <!-- Main Wordmark -->
    <text x="280" y="106" text-anchor="middle" font-family="'Cinzel', Georgia, serif" font-weight="800" font-size="68" letter-spacing="8" fill="#0b1016" stroke="#0b1016" stroke-width="10" stroke-linejoin="round">VAULT TOSS</text>
    <text x="280" y="106" text-anchor="middle" font-family="'Cinzel', Georgia, serif" font-weight="800" font-size="68" letter-spacing="8" fill="url(#vtBrass)">VAULT TOSS</text>
    <text x="280" y="140" text-anchor="middle" font-family="'Plus Jakarta Sans', system-ui, sans-serif" font-weight="700" font-size="14" letter-spacing="5.5" fill="#f7fbf8" stroke="#0c1218" stroke-width="5" stroke-linejoin="round" style="paint-order: stroke fill">3D HAND-TRACKING PHYSICS ARCADE</text>
  </svg>`;

const COIN_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="#e5b549" stroke="#533709" stroke-width="2"/>
    <circle cx="12" cy="12" r="6.5" fill="#f7d67b" stroke="#8a5c11" stroke-width="1.2"/>
    <path d="M12 7.5l1.4 3.1 3.1 1.4-3.1 1.4L12 16.5l-1.4-3.1L7.5 12l3.1-1.4Z" fill="#7c520d"/>
  </svg>`;

const MAGNET_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M6 4v7a6 6 0 0 0 12 0V4h-3.5v7a2.5 2.5 0 0 1-5 0V4Z" fill="#4ea8de" stroke="#0e2230" stroke-width="1.8" stroke-linejoin="round"/>
    <rect x="6" y="4" width="3.5" height="3.2" fill="#e9f2f7"/>
    <rect x="14.5" y="4" width="3.5" height="3.2" fill="#e9f2f7"/>
  </svg>`;

const RUSH_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path d="M13 2 4.5 13H11l-1 9 9.5-12H13Z" fill="#ffd25a" stroke="#543608" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;

export class VaultHud {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private titleOverlay!: HTMLElement;
  private hudOverlay!: HTMLElement;
  private pauseModal!: HTMLElement;
  private gameOverModal!: HTMLElement;
  private leaderboardModal!: HTMLElement;

  // Live readout elements
  private bankValueEl!: HTMLElement;
  private runSubEl!: HTMLElement;
  private streakValueEl!: HTMLElement;
  private comboBadgeEl!: HTMLElement;
  private grabbedValueEl!: HTMLElement;
  private timerValueEl!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private vrBtn!: HTMLButtonElement;
  private rewardToastEl!: HTMLElement;
  private rewardTimer: number | null = null;
  private lastRewardSeq = 0;

  // Account & leaderboard elements
  private titleAuthBtn!: HTMLButtonElement;
  private hudAccountNameEl!: HTMLElement;
  private hudAuthBtn!: HTMLButtonElement;
  private authErrorEl!: HTMLElement;
  private lbListEl!: HTMLElement;
  private lbStatusEl!: HTMLElement;
  private lbAuthHintEl!: HTMLElement;

  private feverBannerEl!: HTMLElement;
  private handHintEl!: HTMLElement;

  // Upgrade buttons
  private tierBtn!: HTMLButtonElement;
  private tierMetaEl!: HTMLElement;
  private magnetBtn!: HTMLButtonElement;
  private magnetMetaEl!: HTMLElement;
  private feverBtn!: HTMLButtonElement;
  private feverMetaEl!: HTMLElement;

  // Game Over fields
  private goTitleEl!: HTMLElement;
  private goEarnedEl!: HTMLElement;
  private goBankEl!: HTMLElement;
  private goBestEl!: HTMLElement;
  private goAccuracyEl!: HTMLElement;
  private goStreakEl!: HTMLElement;
  private goBadgeEl!: HTMLElement;

  // Cross-platform app & offline UI
  private platformsModal!: HTMLElement;
  private platformGridEl!: HTMLElement;
  private platformSubEl!: HTMLElement;
  private platformInstallBtn!: HTMLButtonElement;
  private titleInstallBtn!: HTMLButtonElement;
  private offlineBannerEl!: HTMLElement;
  private currentPwaState: PwaState | null = null;

  constructor(container: HTMLElement, callbacks: HudCallbacks) {
    this.root = container;
    this.callbacks = callbacks;
    this.mount();
  }

  private mount() {
    this.root.innerHTML = `
      <!-- TITLE SCREEN -->
      <section class="vt-title-screen" data-ui="true" aria-label="Vault Toss Title Screen">
        <div class="vt-title-top-bar">
          <button type="button" class="vt-install-btn" id="vt-title-install-btn">${ICON_DOWNLOAD}<span>Install App</span></button>
          <button type="button" class="vt-icon-btn" id="vt-title-platforms-btn" aria-label="Apps &amp; VR Devices" title="VR, Android, Windows, Linux &amp; macOS">${ICON_DEVICES}</button>
          <button type="button" class="vt-auth-btn" id="vt-title-auth-btn">Sign in</button>
          <button type="button" class="vt-icon-btn" id="vt-title-lb-btn" aria-label="Leaderboard" title="Leaderboard">${ICON_TROPHY}</button>
        </div>
        <div class="vt-title-lockup">
          ${TITLE_EMBLEM_SVG}
          <div class="vt-title-actions">
            <button type="button" class="vt-play-btn" data-start="true" id="vt-play-btn">
              PLAY
            </button>
          </div>
        </div>
        <div class="vt-title-hint">
          Grab Floating Coins · Aim &amp; Toss · Space Launch · Pinch in VR/XR · 1–3 Upgrades
        </div>
      </section>

      <!-- ACTIVE PLAYING HUD -->
      <div class="vt-hud" aria-live="polite">
        <div class="vt-hud-top-left" data-ui="true">
          <div class="vt-metric-block">
            <span class="vt-kicker">BANKROLL</span>
            <span class="vt-hero-num" id="vt-bank-value">$0</span>
            <span class="vt-sub-num" id="vt-run-sub">Round $0 · Best $0</span>
          </div>
          <div class="vt-streak-row">
            <span class="vt-kicker">STREAK</span>
            <span class="vt-streak-num" id="vt-streak-value">0</span>
            <span class="vt-combo-tag" id="vt-combo-badge">×1</span>
            <span class="vt-divider">·</span>
            <span class="vt-kicker">GRABBED</span>
            <span class="vt-streak-num" id="vt-grabbed-value">0</span>
          </div>
          <div class="vt-account-chip">
            <span class="vt-account-name" id="vt-hud-account-name">Local Guest</span>
            <button type="button" class="vt-auth-inline-btn" id="vt-hud-auth-btn">Sign in</button>
          </div>
          <div class="vt-auth-error" id="vt-auth-error" role="status"></div>
        </div>

        <div class="vt-hud-top-right" data-ui="true">
          <div class="vt-timer-block">
            <span class="vt-kicker">TIME</span>
            <span class="vt-hero-num vt-timer-num" id="vt-timer-value">60s</span>
          </div>
          <div class="vt-icon-row">
            <button type="button" class="vt-icon-btn" id="vt-platforms-btn" tabindex="-1" aria-label="Apps &amp; VR Devices" title="VR, Android, Windows, Linux &amp; macOS">${ICON_DEVICES}</button>
            <button type="button" class="vt-icon-btn vt-vr-btn" id="vt-vr-btn" tabindex="-1" aria-label="Toggle VR Sanctuary" title="Toggle VR Sanctuary">${ICON_VR}</button>
            <button type="button" class="vt-icon-btn" id="vt-lb-btn" tabindex="-1" aria-label="Open Leaderboard" title="Leaderboard">${ICON_TROPHY}</button>
            <button type="button" class="vt-icon-btn" id="vt-mute-btn" tabindex="-1" aria-label="Toggle Sound" title="Mute [M]">${ICON_SOUND_ON}</button>
            <button type="button" class="vt-icon-btn" id="vt-pause-btn" tabindex="-1" aria-label="Pause Game" title="Pause [P]">${ICON_PAUSE}</button>
            <button type="button" class="vt-icon-btn" id="vt-restart-btn" tabindex="-1" aria-label="Restart Round" title="Restart [R]">${ICON_RESTART}</button>
          </div>
        </div>

        <div class="vt-fever-banner" id="vt-fever-banner">2× GOLDEN RUSH</div>
        <div class="vt-reward-toast" id="vt-reward-toast"></div>
        <div class="vt-hand-tag" id="vt-hand-tag">XR Hands Active</div>

        <!-- Compact bottom-center upgrade strip -->
        <nav class="vt-upgrade-dock" data-ui="true" aria-label="In-game upgrades">
          <button type="button" class="vt-upg-btn" id="vt-upg-tier" aria-label="Upgrade Treasure Value">
            <span class="vt-upg-key">1</span>
            ${COIN_ICON_SVG}
            <span class="vt-upg-copy">
              <span class="vt-upg-name">Treasure</span>
              <span class="vt-upg-meta" id="vt-tier-meta">Coin → $120</span>
            </span>
          </button>

          <button type="button" class="vt-upg-btn" id="vt-upg-magnet" aria-label="Upgrade Vault Magnet">
            <span class="vt-upg-key">2</span>
            ${MAGNET_ICON_SVG}
            <span class="vt-upg-copy">
              <span class="vt-upg-name">Magnet</span>
              <span class="vt-upg-meta" id="vt-magnet-meta">Lv.0 → $80</span>
            </span>
          </button>

          <button type="button" class="vt-upg-btn" id="vt-upg-fever" aria-label="Activate Golden Rush 2x">
            <span class="vt-upg-key">3</span>
            ${RUSH_ICON_SVG}
            <span class="vt-upg-copy">
              <span class="vt-upg-name">2× Rush</span>
              <span class="vt-upg-meta" id="vt-fever-meta">$150</span>
            </span>
          </button>
        </nav>
      </div>

      <!-- PAUSE MODAL -->
      <div class="vt-modal-backdrop" id="vt-pause-modal" data-ui="true" role="dialog" aria-modal="true" aria-labelledby="vt-pause-title">
        <div class="vt-modal-card">
          <h2 id="vt-pause-title" class="vt-modal-title">PAUSED</h2>
          <p class="vt-modal-sub">Take a breath — your round timer and coins are held right where you left them.</p>
          <div class="vt-modal-actions">
            <button type="button" class="vt-play-btn" id="vt-resume-btn">RESUME</button>
            <button type="button" class="vt-secondary-btn" id="vt-pause-restart-btn">Restart Round</button>
            <button type="button" class="vt-ghost-btn" id="vt-pause-title-btn">Back to Title</button>
          </div>
        </div>
      </div>

      <!-- ROUND COMPLETE MODAL -->
      <div class="vt-modal-backdrop" id="vt-gameover-modal" data-ui="true" role="dialog" aria-modal="true" aria-labelledby="vt-go-title">
        <div class="vt-modal-card">
          <div class="vt-go-badge" id="vt-go-badge">NEW BEST RUN</div>
          <h2 id="vt-go-title" class="vt-modal-title">ROUND COMPLETE</h2>
          <div class="vt-stat-grid">
            <div class="vt-stat-tile">
              <span class="vt-kicker">EARNED</span>
              <span class="vt-stat-val" id="vt-go-earned">$0</span>
            </div>
            <div class="vt-stat-tile">
              <span class="vt-kicker">BANKROLL</span>
              <span class="vt-stat-val" id="vt-go-bank">$0</span>
            </div>
            <div class="vt-stat-tile">
              <span class="vt-kicker">BEST RUN</span>
              <span class="vt-stat-val" id="vt-go-best">$0</span>
            </div>
            <div class="vt-stat-tile">
              <span class="vt-kicker">MAX STREAK</span>
              <span class="vt-stat-val" id="vt-go-streak">0</span>
            </div>
          </div>
          <p class="vt-modal-sub" id="vt-go-accuracy">Virtual in-game arcade rewards only.</p>
          <div class="vt-modal-actions">
            <button type="button" class="vt-play-btn" data-start="true" id="vt-play-again-btn">PLAY AGAIN</button>
            <button type="button" class="vt-ghost-btn" id="vt-reset-bank-btn">Reset Bank &amp; Upgrades</button>
          </div>
        </div>
      </div>

      <!-- LEADERBOARD MODAL -->
      <div class="vt-modal-backdrop" id="vt-leaderboard-modal" data-ui="true" role="dialog" aria-modal="true" aria-labelledby="vt-lb-title">
        <div class="vt-modal-card vt-lb-card">
          <h2 id="vt-lb-title" class="vt-modal-title">TOP COLLECTORS</h2>
          <p class="vt-modal-sub" id="vt-lb-auth-hint">Sign in with Google to save your virtual bankroll and appear on the board.</p>
          <div class="vt-lb-status" id="vt-lb-status"></div>
          <div class="vt-lb-list" id="vt-lb-list" role="list"></div>
          <div class="vt-modal-actions">
            <button type="button" class="vt-secondary-btn" id="vt-lb-close-btn">Close</button>
          </div>
        </div>
      </div>

      <!-- PLATFORMS & INSTALL MODAL -->
      <div class="vt-modal-backdrop" id="vt-platforms-modal" data-ui="true" role="dialog" aria-modal="true" aria-labelledby="vt-platforms-title">
        <div class="vt-modal-card vt-platforms-card">
          <h2 id="vt-platforms-title" class="vt-modal-title">PLAY ON EVERY DEVICE</h2>
          <p class="vt-modal-sub" id="vt-platforms-sub">Install Vault Toss as a standalone app on Android, Windows, Linux, macOS, or launch directly inside VR headsets.</p>
          <div class="vt-platform-grid" id="vt-platform-grid" role="list"></div>
          <div class="vt-modal-actions">
            <button type="button" class="vt-play-btn" id="vt-platform-install-btn">INSTALL APP</button>
            <button type="button" class="vt-secondary-btn" id="vt-platforms-close-btn">Close</button>
          </div>
        </div>
      </div>

      <!-- OFFLINE STATUS BANNER -->
      <div class="vt-offline-banner" id="vt-offline-banner" role="status" aria-live="polite">
        Offline Mode — Cached game active; scores save locally until reconnected.
      </div>
    `;

    this.titleOverlay = this.root.querySelector('.vt-title-screen')!;
    this.hudOverlay = this.root.querySelector('.vt-hud')!;
    this.pauseModal = this.root.querySelector('#vt-pause-modal')!;
    this.gameOverModal = this.root.querySelector('#vt-gameover-modal')!;
    this.leaderboardModal = this.root.querySelector('#vt-leaderboard-modal')!;

    this.bankValueEl = this.root.querySelector('#vt-bank-value')!;
    this.runSubEl = this.root.querySelector('#vt-run-sub')!;
    this.streakValueEl = this.root.querySelector('#vt-streak-value')!;
    this.comboBadgeEl = this.root.querySelector('#vt-combo-badge')!;
    this.grabbedValueEl = this.root.querySelector('#vt-grabbed-value')!;
    this.timerValueEl = this.root.querySelector('#vt-timer-value')!;
    this.muteBtn = this.root.querySelector('#vt-mute-btn')!;
    this.vrBtn = this.root.querySelector('#vt-vr-btn')!;
    this.rewardToastEl = this.root.querySelector('#vt-reward-toast')!;
    this.feverBannerEl = this.root.querySelector('#vt-fever-banner')!;
    this.handHintEl = this.root.querySelector('#vt-hand-tag')!;

    this.titleAuthBtn = this.root.querySelector('#vt-title-auth-btn')!;
    this.hudAccountNameEl = this.root.querySelector('#vt-hud-account-name')!;
    this.hudAuthBtn = this.root.querySelector('#vt-hud-auth-btn')!;
    this.authErrorEl = this.root.querySelector('#vt-auth-error')!;
    this.lbListEl = this.root.querySelector('#vt-lb-list')!;
    this.lbStatusEl = this.root.querySelector('#vt-lb-status')!;
    this.lbAuthHintEl = this.root.querySelector('#vt-lb-auth-hint')!;

    this.tierBtn = this.root.querySelector('#vt-upg-tier')!;
    this.tierMetaEl = this.root.querySelector('#vt-tier-meta')!;
    this.magnetBtn = this.root.querySelector('#vt-upg-magnet')!;
    this.magnetMetaEl = this.root.querySelector('#vt-magnet-meta')!;
    this.feverBtn = this.root.querySelector('#vt-upg-fever')!;
    this.feverMetaEl = this.root.querySelector('#vt-fever-meta')!;

    this.goTitleEl = this.root.querySelector('#vt-go-title')!;
    this.goEarnedEl = this.root.querySelector('#vt-go-earned')!;
    this.goBankEl = this.root.querySelector('#vt-go-bank')!;
    this.goBestEl = this.root.querySelector('#vt-go-best')!;
    this.goStreakEl = this.root.querySelector('#vt-go-streak')!;
    this.goAccuracyEl = this.root.querySelector('#vt-go-accuracy')!;
    this.goBadgeEl = this.root.querySelector('#vt-go-badge')!;

    this.platformsModal = this.root.querySelector('#vt-platforms-modal')!;
    this.platformGridEl = this.root.querySelector('#vt-platform-grid')!;
    this.platformSubEl = this.root.querySelector('#vt-platforms-sub')!;
    this.platformInstallBtn = this.root.querySelector('#vt-platform-install-btn')!;
    this.titleInstallBtn = this.root.querySelector('#vt-title-install-btn')!;
    this.offlineBannerEl = this.root.querySelector('#vt-offline-banner')!;
    this.renderPlatformGrid(null);

    // Wire actions cleanly (blur after click so Space stays bound to toss!)
    const wire = (selector: string, handler: () => void) => {
      const btn = this.root.querySelector(selector) as HTMLButtonElement | null;
      if (!btn) return;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLButtonElement).blur();
        handler();
      });
    };

    wire('#vt-play-btn', () => this.callbacks.onStart());
    wire('#vt-play-again-btn', () => this.callbacks.onStart());
    wire('#vt-mute-btn', () => this.callbacks.onToggleMute());
    wire('#vt-vr-btn', () => this.callbacks.onToggleVr());
    wire('#vt-lb-btn', () => this.callbacks.onOpenLeaderboard());
    wire('#vt-title-lb-btn', () => this.callbacks.onOpenLeaderboard());
    wire('#vt-lb-close-btn', () => this.callbacks.onCloseLeaderboard());
    wire('#vt-title-platforms-btn', () => this.openPlatformsModal());
    wire('#vt-platforms-btn', () => this.openPlatformsModal());
    wire('#vt-platforms-close-btn', () => this.closePlatformsModal());
    wire('#vt-title-install-btn', () => this.callbacks.onInstallApp());
    wire('#vt-platform-install-btn', () => this.callbacks.onInstallApp());
    wire('#vt-pause-btn', () => this.callbacks.onTogglePause());
    wire('#vt-restart-btn', () => this.callbacks.onStart());
    wire('#vt-resume-btn', () => this.callbacks.onTogglePause());
    wire('#vt-pause-restart-btn', () => {
      this.callbacks.onTogglePause();
      this.callbacks.onStart();
    });
    wire('#vt-pause-title-btn', () => this.callbacks.onReturnToTitle());
    wire('#vt-upg-tier', () => this.callbacks.onUpgrade('tier'));
    wire('#vt-upg-magnet', () => this.callbacks.onUpgrade('magnet'));
    wire('#vt-upg-fever', () => this.callbacks.onUpgrade('fever'));
    wire('#vt-reset-bank-btn', () => this.callbacks.onResetBank());

    const authAction = () => {
      if (this.hudAuthBtn.dataset.signedIn === 'true') this.callbacks.onSignOut();
      else this.callbacks.onSignIn();
    };
    wire('#vt-title-auth-btn', authAction);
    wire('#vt-hud-auth-btn', authAction);
  }

  update(state: HudState) {
    this.titleOverlay.classList.toggle('is-visible', state.phase === 'title');
    this.hudOverlay.classList.toggle(
      'is-visible',
      state.phase === 'playing' || state.phase === 'paused',
    );
    this.pauseModal.classList.toggle('is-visible', state.phase === 'paused');
    this.gameOverModal.classList.toggle('is-visible', state.phase === 'gameover');
    this.leaderboardModal.classList.toggle('is-visible', state.leaderboardOpen);

    this.bankValueEl.textContent = formatMoney(state.totalBank);
    this.runSubEl.textContent = `Round ${formatMoney(state.runEarned)} · Best ${formatMoney(state.bestRun)}`;
    this.streakValueEl.textContent = String(state.streak);
    this.grabbedValueEl.textContent = String(state.coinsGrabbed);
    const comboStr =
      state.comboMultiplier % 1 === 0
        ? `×${state.comboMultiplier.toFixed(0)}`
        : `×${state.comboMultiplier.toFixed(2)}`;
    this.comboBadgeEl.textContent = comboStr;

    this.timerValueEl.textContent = `${state.timeRemaining}s`;
    this.timerValueEl.classList.toggle('is-low', state.timeRemaining <= 10 && state.phase === 'playing');

    this.muteBtn.innerHTML = state.muted ? ICON_SOUND_OFF : ICON_SOUND_ON;
    this.muteBtn.setAttribute('aria-pressed', String(state.muted));
    this.vrBtn.classList.toggle('is-active', state.vrMode);
    this.vrBtn.setAttribute('aria-pressed', String(state.vrMode));

    // Account chip & sign-in controls
    const signedIn = state.isSignedIn;
    this.hudAuthBtn.dataset.signedIn = String(signedIn);
    this.hudAccountNameEl.textContent = signedIn ? (state.playerName ?? 'Player') : 'Local Guest';
    const authLabel = state.authBusy ? '...' : signedIn ? 'Sign out' : 'Sign in';
    this.hudAuthBtn.textContent = authLabel;
    this.hudAuthBtn.disabled = state.authBusy;
    this.titleAuthBtn.textContent = signedIn ? (state.playerName ?? 'Player') : state.authBusy ? 'Signing in...' : 'Sign in';
    this.titleAuthBtn.disabled = state.authBusy;
    this.authErrorEl.textContent = state.authError;
    this.authErrorEl.classList.toggle('is-visible', Boolean(state.authError));

    // Leaderboard modal contents (safe textContent rendering only)
    if (state.leaderboardOpen) {
      this.lbAuthHintEl.classList.toggle('is-hidden', signedIn);
      this.renderLeaderboard(state);
    }

    // Golden Rush banner
    const feverOn = state.feverRemaining > 0 && state.phase === 'playing';
    this.feverBannerEl.classList.toggle('is-visible', feverOn);
    if (feverOn) {
      this.feverBannerEl.textContent = `2× GOLDEN RUSH · ${state.feverRemaining.toFixed(1)}s`;
    }

    this.handHintEl.classList.toggle(
      'is-visible',
      state.handTrackingActive && state.phase === 'playing',
    );

    // Reward toast popup
    if (state.lastRewardSeq > this.lastRewardSeq && state.lastRewardText) {
      this.lastRewardSeq = state.lastRewardSeq;
      this.rewardToastEl.textContent = state.lastRewardText;
      this.rewardToastEl.classList.remove('is-visible');
      void this.rewardToastEl.offsetWidth;
      this.rewardToastEl.classList.add('is-visible');
      if (this.rewardTimer !== null) window.clearTimeout(this.rewardTimer);
      this.rewardTimer = window.setTimeout(() => {
        this.rewardToastEl.classList.remove('is-visible');
      }, 1150);
    }

    // Upgrade buttons
    const tierNames = ['Coin', 'Ingot', 'Gem'];
    const tierLabel = tierNames[Math.min(state.tierLevel, tierNames.length - 1)];
    if (state.nextTierCost === null) {
      this.tierMetaEl.textContent = `${tierLabel} · MAX`;
      this.tierBtn.disabled = true;
      this.tierBtn.classList.remove('can-buy');
    } else {
      const nextName = tierNames[state.tierLevel + 1] ?? 'Max';
      this.tierMetaEl.textContent = `${nextName} · ${formatMoney(state.nextTierCost)}`;
      const affordable = state.totalBank >= state.nextTierCost;
      this.tierBtn.disabled = !affordable;
      this.tierBtn.classList.toggle('can-buy', affordable);
    }

    if (state.nextMagnetCost === null) {
      this.magnetMetaEl.textContent = `Lv.${state.magnetLevel} · MAX`;
      this.magnetBtn.disabled = true;
      this.magnetBtn.classList.remove('can-buy');
    } else {
      this.magnetMetaEl.textContent = `Lv.${state.magnetLevel} · ${formatMoney(state.nextMagnetCost)}`;
      const affordable = state.totalBank >= state.nextMagnetCost;
      this.magnetBtn.disabled = !affordable;
      this.magnetBtn.classList.toggle('can-buy', affordable);
    }

    if (state.feverRemaining > 0.5) {
      this.feverMetaEl.textContent = `ACTIVE ${state.feverRemaining.toFixed(0)}s`;
      this.feverBtn.disabled = true;
      this.feverBtn.classList.remove('can-buy');
      this.feverBtn.classList.add('is-active');
    } else {
      const affordable = state.totalBank >= state.feverCost;
      this.feverMetaEl.textContent = formatMoney(state.feverCost);
      this.feverBtn.disabled = !affordable;
      this.feverBtn.classList.toggle('can-buy', affordable);
      this.feverBtn.classList.remove('is-active');
    }

    // Round Complete snapshot
    if (state.runSnapshot) {
      const s = state.runSnapshot;
      this.goTitleEl.textContent = 'ROUND COMPLETE';
      this.goBadgeEl.classList.toggle('is-visible', s.isNewBest);
      this.goEarnedEl.textContent = formatMoney(s.earned);
      this.goBankEl.textContent = formatMoney(s.totalBank);
      this.goBestEl.textContent = formatMoney(s.bestRun);
      this.goStreakEl.textContent = String(s.maxStreak);
      this.goAccuracyEl.textContent = `${s.hits}/${s.throws} hits · ${s.coinsGrabbedInRun} grabbed · ${s.jackpots} jackpots. Virtual arcade rewards only.`;
    }
  }

  private renderLeaderboard(state: HudState) {
    this.lbListEl.replaceChildren();
    if (state.leaderboardLoading) {
      this.lbStatusEl.textContent = 'Loading top collectors...';
      return;
    }
    if (!state.leaderboard.length) {
      this.lbStatusEl.textContent = 'No scores posted yet. Sign in and grab some coins to claim #1!';
      return;
    }
    this.lbStatusEl.textContent = '';

    const header = document.createElement('div');
    header.className = 'vt-lb-row vt-lb-header';
    for (const label of ['#', 'Player', 'Grabbed', 'Best', 'Bankroll']) {
      const span = document.createElement('span');
      span.textContent = label;
      header.appendChild(span);
    }
    this.lbListEl.appendChild(header);

    state.leaderboard.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = idx === 0 ? 'vt-lb-row is-leader' : 'vt-lb-row';
      row.setAttribute('role', 'listitem');

      const rank = document.createElement('span');
      rank.textContent = String(idx + 1);
      const name = document.createElement('span');
      name.className = 'vt-lb-name';
      name.textContent = entry.displayName;
      const grabbed = document.createElement('span');
      grabbed.textContent = String(entry.coinsGrabbed);
      const best = document.createElement('span');
      best.textContent = formatMoney(entry.bestRun);
      const bank = document.createElement('span');
      bank.className = 'vt-lb-bank';
      bank.textContent = formatMoney(entry.totalBank);

      row.append(rank, name, grabbed, best, bank);
      this.lbListEl.appendChild(row);
    });
  }

  openPlatformsModal() {
    if (this.currentPwaState) {
      this.renderPlatformGrid(this.currentPwaState);
    }
    this.platformsModal.classList.add('is-visible');
  }

  closePlatformsModal() {
    this.platformsModal.classList.remove('is-visible');
  }

  updatePwa(pwa: PwaState) {
    this.currentPwaState = pwa;
    this.offlineBannerEl.classList.toggle('is-visible', !pwa.isOnline);
    this.titleInstallBtn.classList.toggle('is-hidden', pwa.isInstalled);

    const guide = getPlatformGuide(pwa.platform);
    if (pwa.isInstalled) {
      this.platformInstallBtn.textContent = 'INSTALLED';
      this.platformInstallBtn.disabled = true;
      this.platformSubEl.textContent = `Running as an installed app on ${guide.name}. Switch to VR mode anytime inside a compatible headset.`;
    } else if (pwa.isInstallable) {
      this.platformInstallBtn.textContent = `INSTALL FOR ${guide.name.toUpperCase()}`;
      this.platformInstallBtn.disabled = false;
      this.platformSubEl.textContent = `One-click app install is ready for ${guide.name}. Works offline with cached 3D assets and gamepad/touch/VR controls.`;
    } else {
      this.platformInstallBtn.textContent = `HOW TO INSTALL (${guide.name.toUpperCase()})`;
      this.platformInstallBtn.disabled = false;
      this.platformSubEl.textContent = `${guide.installSteps}${pwa.xrSupported ? ' WebXR headset support detected.' : ''}`;
    }

    this.renderPlatformGrid(pwa);
  }

  private renderPlatformGrid(pwa: PwaState | null) {
    this.platformGridEl.replaceChildren();
    for (const entry of PLATFORM_GUIDES) {
      const tile = document.createElement('div');
      const isCurrent = pwa?.platform === entry.id;
      tile.className = isCurrent ? 'vt-platform-tile is-current' : 'vt-platform-tile';
      tile.setAttribute('role', 'listitem');

      const top = document.createElement('div');
      top.className = 'vt-platform-head';
      const title = document.createElement('span');
      title.className = 'vt-platform-name';
      title.textContent = entry.name;
      const badge = document.createElement('span');
      badge.className = isCurrent ? 'vt-platform-badge is-current' : 'vt-platform-badge';
      badge.textContent = isCurrent ? 'This Device' : entry.badge;
      top.append(title, badge);

      const input = document.createElement('div');
      input.className = 'vt-platform-input';
      input.textContent = entry.inputHint;

      const steps = document.createElement('div');
      steps.className = 'vt-platform-steps';
      steps.textContent = entry.installSteps;

      tile.append(top, input, steps);
      this.platformGridEl.appendChild(tile);
    }
  }

  dispose() {
    if (this.rewardTimer !== null) window.clearTimeout(this.rewardTimer);
    this.root.innerHTML = '';
  }
}
