// بناءٌ قديمٌ بلا إضافة الاهتزاز: لا نداءَ أصلاً (نداءُ إضافةٍ غائبةٍ يرمي).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync(new URL('../lib/haptics.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: 'ESNext', target: 'ES2022' } }).outputText;
const { haptic, hapticsSupported, setHaptics } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
);

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, v),
  removeItem: (k) => store.delete(k),
};
globalThis.matchMedia = () => ({ matches: true });
const buzz = [];
const calls = [];
const nav = (vibrate) => Object.defineProperty(globalThis, 'navigator', { value: { vibrate }, configurable: true });
const app = (names, fail) => ({
  isNativePlatform: () => true,
  PluginHeaders: names.map((name) => ({ name })),
  nativePromise: (...a) => (calls.push(a), fail ? Promise.reject(new Error('x')) : Promise.resolve()),
});

nav((p) => buzz.push(p));
globalThis.Capacitor = app(['Preferences']);
assert.equal(hapticsSupported(), false);
haptic('success');
assert.deepEqual([calls, buzz], [[], []]);

globalThis.Capacitor = app(['Haptics'], true);
haptic('light');
haptic('error');
await new Promise((r) => setTimeout(r, 5)); // رفضٌ غيرُ ملتقَطٍ يُسقط العمليّة
assert.deepEqual(calls, [
  ['Haptics', 'impact', { style: 'LIGHT' }],
  ['Haptics', 'notification', { type: 'ERROR' }],
]);

delete globalThis.Capacitor;
haptic('light');
setHaptics(false);
haptic('light');
assert.deepEqual(buzz, [10]);

nav(undefined); // متصفّحُ آيفون
assert.equal(hapticsSupported(), false);
console.log('✓ haptics');
