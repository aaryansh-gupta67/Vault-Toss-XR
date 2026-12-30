import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PLATFORM_GUIDES,
  detectPlatform,
  getPlatformGuide,
  isStandaloneDisplay,
} from './platforms.ts';

test('detectPlatform identifies VR headsets, Android, Windows, Linux, macOS, and iOS', () => {
  assert.equal(
    detectPlatform('Mozilla/5.0 (X11; Linux x86_64; Quest 3) OculusBrowser/34.0'),
    'vr',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36'),
    'android',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'),
    'windows',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (X11; Ubuntu; Linux x86_64) AppleWebKit/537.36'),
    'linux',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15', 0),
    'macos',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)'),
    'ios',
  );
  assert.equal(
    detectPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15', 5),
    'ios',
  );
});

test('isStandaloneDisplay recognizes browser standalone and iOS navigator.standalone', () => {
  assert.equal(isStandaloneDisplay(true, false), true);
  assert.equal(isStandaloneDisplay(false, true), true);
  assert.equal(isStandaloneDisplay(false, false), false);
});

test('PLATFORM_GUIDES covers all requested device targets', () => {
  const ids = PLATFORM_GUIDES.map((g) => g.id);
  for (const required of ['vr', 'android', 'windows', 'linux', 'macos', 'ios'] as const) {
    assert.ok(ids.includes(required), `missing guide for ${required}`);
    const entry = getPlatformGuide(required);
    assert.ok(entry.installSteps.length > 10);
  }
});
