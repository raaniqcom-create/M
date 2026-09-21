'use client';

import { useEffect, useState } from 'react';
import { STATUS_RECHECK, rationOn, readStatus } from './status';

/** هل يُعرض الفرديُّ والزوجيّ؟ — `null` تعني «لم يُعرف بعد».
 *
 *  ── ولماذا نداءٌ واحدٌ مشترك ─────────────────────────────────────────────
 *
 *  ثلاثةُ مواضعَ تسأل في الصفحة الواحدة: الشريطُ في الرئيسة، والشارةُ فوق
 *  الجدول، وقائمةُ الجانب. فالوعدُ يُحفظ في الوحدة ويُعاد على الجميع — نداءٌ
 *  واحدٌ لا ثلاثة. و`readStatus` بـ`no-store`، فالمشاركةُ هنا هي ما يمنع
 *  ثلاثَ رحلاتٍ شبكيّةٍ في كلّ فتحة.
 *
 *  ── و«لم يُعرف بعد» ليست «مطفأ» ─────────────────────────────────────────
 *
 *  تُردّ `null` صراحةً بدل `false` كي تُخفي الواجهةُ ولا تومض: لو رُدّت
 *  `false` ثمّ `true` لظهرت البطاقةُ قفزاً بعد رسمِ الصفحة. والمناداةُ عليها
 *  في كلّ موضعٍ `=== true`، فالإخفاءُ هو حالُ الجهل وحالُ الإطفاء معاً.
 *
 *  ── وتُنسى عند إعادة الفحص ──────────────────────────────────────────────
 *
 *  `STATUS_RECHECK` يُطلق حين يسقط جلبٌ أو تُستأنف الصفحة، فتُرمى اللقطةُ
 *  المحفوظة ويُسأل من جديد. ولولا ذلك لبقي تبويبٌ مفتوحٌ منذ الصباح يعرض
 *  قراراً أُلغي ظهراً. */
let pending: Promise<boolean> | null = null;

function fetchOnce(): Promise<boolean> {
  pending ??= readStatus().then(rationOn);
  return pending;
}

export function useRation(): boolean | null {
  const [on, setOn] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    const ask = () => {
      void fetchOnce().then((v) => alive && setOn(v));
    };
    ask();
    const again = () => {
      pending = null;
      ask();
    };
    window.addEventListener(STATUS_RECHECK, again);
    return () => {
      alive = false;
      window.removeEventListener(STATUS_RECHECK, again);
    };
  }, []);

  return on;
}
