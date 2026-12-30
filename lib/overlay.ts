'use client';

import { useEffect, useRef } from 'react';

type Watcher = { onclose: (() => void) | null; destroy: () => void };
type Win = Window & { CloseWatcher?: new () => Watcher; __muhtaBack?: () => boolean };

/** المفتوحُ فوق الصفحة، الأعلى أخيراً — فالرجوعُ يُغلق الأعلى وحدَه. */
const stack: { back: () => void }[] = [];

/** زرُّ الرجوع في أندرويد وEscape يُغلقان ما فوق الصفحة قبل أن يغادراها.
 *
 *  - في التطبيق: `MainActivity` ينادي `__muhtaBack()`؛ `true` = أُغلق شيء.
 *  - في كروم: `CloseWatcher` يلتقط إيماءةَ الرجوع وEscape معاً.
 *  - وما لا يملكها: Escape وحدَه.
 *
 *  ولا يُحشى التاريخُ بمدخلٍ وهميّ: `history.back()` عند الإغلاق يسابق
 *  `router.push` في رابطٍ داخل الورقة فيُلغيه. */
export function useBackToClose(open: boolean, onBack: () => void) {
  const ref = useRef(onBack);
  ref.current = onBack;

  useEffect(() => {
    if (!open) return;
    const w = window as Win;
    const me = { back: () => ref.current() };
    stack.push(me);
    w.__muhtaBack = () => {
      const top = stack[stack.length - 1];
      top?.back();
      return !!top;
    };

    let watcher: Watcher | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === me) me.back();
    };
    // يُعاد تسليحُه بعد كلّ إغلاق: من منع الإغلاقَ (حفظٌ جارٍ) يبقى مفتوحاً.
    const arm = () => {
      watcher = new w.CloseWatcher!();
      watcher.onclose = () => {
        arm();
        me.back();
      };
    };
    if (w.CloseWatcher) arm();
    else window.addEventListener('keydown', onKey);

    return () => {
      stack.splice(stack.indexOf(me), 1);
      watcher?.destroy();
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
}

/** يُنادي `run` حين لا يبقى شيءٌ مفتوحٌ فوق الصفحة — لما يظهر من تلقائه
 *  فلا يقطع ورقةً فتحها المستخدمُ قبله. ويردّ دالّةَ إلغاء. */
export function whenClear(run: () => void): () => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  const look = () => {
    if (stack.length) t = setTimeout(look, 300);
    else run();
  };
  look();
  return () => clearTimeout(t);
}
