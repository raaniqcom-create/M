/** اهتزازٌ خفيفٌ حيث له معنى — لا على كلّ لمسة ولا عند التمرير.
 *
 *  ── أين يعمل ───────────────────────────────────────────────────────────────
 *
 *  - داخل التطبيقين: بإضافة `Haptics` الأصليّة **إن كانت في البناء المثبَّت**.
 *    الموقعُ يُنشر في دقائق والبناءُ يتأخّر أيّاماً، فالسؤالُ عنها شرطٌ لا ترف:
 *    نداءُ إضافةٍ غائبةٍ يرمي (وقع هذا مرّةً فأخرج أصحابَ المحطات من حساباتهم).
 *  - متصفّحُ أندرويد: `navigator.vibrate`.
 *  - متصفّحُ آيفون: **لا يعمل**، ولا حيلةَ تُصطنع له. */
export type Haptic = 'light' | 'success' | 'warning' | 'error';

type Cap = {
  isNativePlatform?: () => boolean;
  PluginHeaders?: { name: string }[];
  nativePromise?: (plugin: string, method: string, options: object) => Promise<unknown>;
};

const KEY = 'haptics-off';
const PATTERN: Record<Haptic, number | number[]> = {
  light: 10,
  success: [12, 60, 18],
  warning: [18, 80, 18],
  error: [22, 50, 22, 50, 22],
};

const cap = () => (globalThis as { Capacitor?: Cap }).Capacitor;

/** يهتزّ هذا الجهازُ أصلاً؟ — المفتاحُ في القائمة لا يُعرض لمن لا يهتزّ جهازُه. */
export function hapticsSupported(): boolean {
  const c = cap();
  if (c?.isNativePlatform?.()) return !!c.PluginHeaders?.some((p) => p.name === 'Haptics');
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.vibrate === 'function' &&
    matchMedia('(pointer: coarse)').matches
  );
}

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(KEY) !== '1';
  } catch {
    return true;
  }
}

export function setHaptics(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, '1');
  } catch {
    /* تصفّحٌ خاصّ */
  }
}

export function haptic(kind: Haptic) {
  try {
    if (!hapticsOn() || !hapticsSupported()) return;
    const c = cap();
    if (c?.isNativePlatform?.()) {
      void (
        kind === 'light'
          ? c.nativePromise?.('Haptics', 'impact', { style: 'LIGHT' })
          : c.nativePromise?.('Haptics', 'notification', { type: kind.toUpperCase() })
      )?.catch(() => {});
      return;
    }
    navigator.vibrate(PATTERN[kind]);
  } catch {
    /* الاهتزازُ ترفٌ: لا يُسقط فعلاً */
  }
}

/** سؤالُ النظام قبل فعلٍ يهدم — ومعه اهتزازُ التحذير في اللحظة نفسِها. */
export function confirmDanger(text: string): boolean {
  haptic('warning');
  return window.confirm(text);
}
