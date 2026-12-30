export type PlatformId = 'vr' | 'android' | 'windows' | 'linux' | 'macos' | 'ios';

export interface PlatformGuideEntry {
  id: PlatformId;
  name: string;
  badge: string;
  inputHint: string;
  installSteps: string;
}

export const PLATFORM_GUIDES: readonly PlatformGuideEntry[] = [
  {
    id: 'vr',
    name: 'VR & Android XR',
    badge: 'Headsets',
    inputHint: 'Hands · Pinch · VR Controllers',
    installSteps:
      'Open in Galaxy XR, XREAL AURA, Meta Quest, Pico, or SteamVR browser (Enter XR / VR toggle). Includes Meta Quest & Android XR TWA APK/AAB config.',
  },
  {
    id: 'android',
    name: 'Android',
    badge: 'APK · AAB · PWA',
    inputHint: 'Touch · Grab · Gamepad',
    installSteps:
      'Tap Install App or Chrome menu → Install app. Ready to compile signed .apk and Play Store .aab via twa-manifest.json & android-build/build-android.sh.',
  },
  {
    id: 'windows',
    name: 'Windows',
    badge: 'Desktop App',
    inputHint: 'Mouse · WASD · Xbox/PS Pad',
    installSteps:
      'Tap Install App in Chrome or Edge to launch as a standalone window from your Start Menu or Taskbar.',
  },
  {
    id: 'linux',
    name: 'Linux',
    badge: 'Desktop App',
    inputHint: 'Mouse · WASD · Gamepad',
    installSteps:
      'Tap Install App in Chrome, Chromium, or Edge to create a desktop app window and launcher shortcut.',
  },
  {
    id: 'macos',
    name: 'macOS',
    badge: 'Desktop App',
    inputHint: 'Mouse · Trackpad · Gamepad',
    installSteps:
      'In Safari choose File → Add to Dock. In Chrome or Edge tap Install App for a dedicated Dock window.',
  },
  {
    id: 'ios',
    name: 'iPhone & iPad',
    badge: 'Mobile App',
    inputHint: 'Touch · Tap to Toss',
    installSteps:
      'In Safari tap the Share button, scroll down, and tap Add to Home Screen.',
  },
];

export function detectPlatform(userAgent: string, maxTouchPoints = 0): PlatformId {
  const ua = userAgent.toLowerCase();
  if (/oculusbrowser|quest|picobrowser|wolvic|xrbrowser|openxr|htc vive|magic leap/.test(ua)) {
    return 'vr';
  }
  if (/iphone|ipod/.test(ua)) return 'ios';
  if (/ipad/.test(ua) || (/macintosh|mac os x/.test(ua) && maxTouchPoints > 1)) {
    return 'ios';
  }
  if (/android/.test(ua)) return 'android';
  if (/windows|win32|win64/.test(ua)) return 'windows';
  if (/macintosh|mac os x/.test(ua)) return 'macos';
  if (/linux|x11|cros/.test(ua)) return 'linux';
  return 'windows';
}

export function isStandaloneDisplay(
  matchMediaMatches: boolean,
  navigatorStandalone?: boolean,
): boolean {
  return Boolean(matchMediaMatches || navigatorStandalone === true);
}

export function getPlatformGuide(id: PlatformId): PlatformGuideEntry {
  return PLATFORM_GUIDES.find((p) => p.id === id) ?? PLATFORM_GUIDES[0];
}
