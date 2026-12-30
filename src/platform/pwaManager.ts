import {registerSW} from 'virtual:pwa-register';
import {detectPlatform, isStandaloneDisplay, type PlatformId} from './platforms';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'; platform: string}>;
}

export interface PwaState {
  platform: PlatformId;
  isInstallable: boolean;
  isInstalled: boolean;
  isOnline: boolean;
  xrSupported: boolean;
}

export class PwaManager {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private state: PwaState;
  private readonly listeners = new Set<(state: PwaState) => void>();

  private readonly onBeforeInstall = (e: Event) => {
    e.preventDefault();
    this.deferredPrompt = e as BeforeInstallPromptEvent;
    this.state = {...this.state, isInstallable: true};
    this.emit();
  };

  private readonly onAppInstalled = () => {
    this.deferredPrompt = null;
    this.state = {...this.state, isInstallable: false, isInstalled: true};
    this.emit();
  };

  private readonly onOnline = () => {
    this.state = {...this.state, isOnline: true};
    this.emit();
  };

  private readonly onOffline = () => {
    this.state = {...this.state, isOnline: false};
    this.emit();
  };

  constructor() {
    const standalone =
      typeof window !== 'undefined'
        ? isStandaloneDisplay(
            window.matchMedia('(display-mode: standalone)').matches ||
              window.matchMedia('(display-mode: fullscreen)').matches,
            (window.navigator as unknown as {standalone?: boolean}).standalone,
          )
        : false;
    this.state = {
      platform:
        typeof navigator !== 'undefined'
          ? detectPlatform(navigator.userAgent, navigator.maxTouchPoints ?? 0)
          : 'windows',
      isInstallable: false,
      isInstalled: standalone,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      xrSupported: false,
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeinstallprompt', this.onBeforeInstall);
      window.addEventListener('appinstalled', this.onAppInstalled);
      window.addEventListener('online', this.onOnline);
      window.addEventListener('offline', this.onOffline);
      this.registerServiceWorker();
      void this.probeXrSupport();
    }
  }

  private registerServiceWorker() {
    try {
      registerSW({immediate: true});
    } catch {
      // Service worker registration optional on restricted origins
    }
  }

  private async probeXrSupport() {
    const xr = (navigator as unknown as {xr?: XRSystem}).xr;
    if (!xr || typeof xr.isSessionSupported !== 'function') return;
    try {
      const [vrOk, arOk] = await Promise.all([
        xr.isSessionSupported('immersive-vr').catch(() => false),
        xr.isSessionSupported('immersive-ar').catch(() => false),
      ]);
      this.state = {...this.state, xrSupported: vrOk || arOk};
      this.emit();
    } catch {
      // Ignore unsupported WebXR probe
    }
  }

  getState(): PwaState {
    return this.state;
  }

  subscribe(listener: (state: PwaState) => void): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  async promptInstall(): Promise<'accepted' | 'dismissed' | 'manual'> {
    if (!this.deferredPrompt) return 'manual';
    await this.deferredPrompt.prompt();
    const {outcome} = await this.deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      this.deferredPrompt = null;
      this.state = {...this.state, isInstallable: false, isInstalled: true};
      this.emit();
    }
    return outcome;
  }

  dispose() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('beforeinstallprompt', this.onBeforeInstall);
    window.removeEventListener('appinstalled', this.onAppInstalled);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    this.listeners.clear();
  }
}
