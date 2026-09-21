'use client';

import { useCallback, useEffect, useState } from 'react';
import { callFn } from '@/lib/fn';
import { rationOn, readStatus } from '@/lib/status';
import { SpinnerIcon } from './icons';

/** مفتاحُ «الفرديّ والزوجيّ» — قرارُ المحافظة، يُشغَّل ويُطفأ من هنا.
 *
 *  ── ولماذا صار مفتاحاً ──────────────────────────────────────────────────
 *
 *  كان رايةً في `lib/ration.ts` تُقلب بإيداعٍ في الشِّفرة. وهذا يصلح لقرارٍ
 *  يُتّخذ مرّةً؛ والقرارُ هذا يُعمل به ويُلغى ثمّ يعود، بين ليلةٍ وضحاها. فصار
 *  في يد صاحب المنصّة: يوم تُعلنه المحافظةُ يقلبه، ولا ينتظر أحداً.
 *
 *  ── وليس فوريّاً، ويُقال ذلك ────────────────────────────────────────────
 *
 *  القيمةُ حقلٌ في `public/status.json`، وقلبُه إيداعٌ يُطلق النشر — دقيقتان
 *  إلى أربع، كوضع الصيانة سواءً بسواء. وهذا مقبولٌ هنا: قرارُ محافظةٍ يُعلن
 *  قبل يومه، لا يُقلب في ثانيته.
 *
 *  ── وما يظهر وما يختفي ──────────────────────────────────────────────────
 *
 *  التشغيلُ يُظهر: سطرَ «دوري» في الرئيسة، وشارةَ الدور فوق الجدول لمن كتب
 *  لوحته، ومدخلَ القائمة الجانبيّة، ورابطَ صفحة العبوات، وبطاقةَ `/dori`
 *  كاملةً. والإطفاءُ يُخفيها كلَّها — و`/dori` تبقى تُفتح وتقول «انتهى العمل»
 *  لأنّ رابطَها انتشر في الرسائل ولا يُسحب. */
export function RationSwitch() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const check = useCallback(async () => setOn(rationOn(await readStatus())), []);
  useEffect(() => {
    void check();
  }, [check]);

  async function flip(next: boolean) {
    if (
      !confirm(
        next
          ? 'تشغيل الفرديّ والزوجيّ؟\n\nيظهر للناس بعد اكتمال النشر — دقيقتان إلى أربع.'
          : 'إيقاف الفرديّ والزوجيّ؟\n\nيختفي من التطبيق والموقع بعد اكتمال النشر.'
      )
    )
      return;
    setBusy(true);
    setNote(null);
    const r = await callFn<{ ration?: boolean }>('rebuild', { ration: next });
    setBusy(false);
    if (!r.ok) {
      setNote(r.error ?? 'تعذّر التبديل.');
      return;
    }
    setNote(
      next
        ? 'أُودع التغيير. يظهر بعد اكتمال النشر — دقيقتان إلى أربع.'
        : 'أُودع التغيير. يختفي بعد اكتمال النشر — دقيقتان إلى أربع.'
    );
    // والملفُّ لا يتبدّل قبل النشر، فلا تُسأل حالتُه الآن.
    setTimeout(() => void check(), 150_000);
  }

  return (
    <section className="card mt-4 p-4">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-extrabold">الفرديّ والزوجيّ</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
            on === null
              ? 'bg-slate-100 text-slate-500'
              : on
                ? 'bg-brand-50 text-brand-700'
                : 'bg-slate-100 text-slate-600'
          }`}
        >
          {on === null ? '…' : on ? 'معمولٌ به' : 'موقوف'}
        </span>
      </div>

      <p className="mt-2 text-[11.5px] leading-relaxed text-slate-500">
        قرارُ توزيع البنزين بحسب آخر رقمٍ في لوحة السيّارة. حين يكون موقوفاً لا
        يظهر في التطبيق ولا الموقع: لا سطرَ «دوري» في الرئيسة، ولا شارةَ دورٍ
        فوق الجدول، ولا مدخلَ في القائمة الجانبيّة.
      </p>

      <button
        type="button"
        disabled={busy || on === null}
        onClick={() => void flip(!on)}
        className={`mt-3 w-full ${on ? 'btn-ghost' : 'btn-primary'} disabled:opacity-50`}
      >
        {busy ? (
          <SpinnerIcon className="h-4 w-4" />
        ) : on ? (
          'أوقف العمل به'
        ) : (
          'شغّله من جديد'
        )}
      </button>

      {note && <p className="mt-2 text-[11px] font-semibold text-slate-600">{note}</p>}

      <p className="mt-3 text-[10.5px] leading-relaxed text-slate-400">
        التبديلُ إيداعٌ يُطلق النشر — دقيقتان إلى أربع قبل أن يراه الناس. وإن
        تعطّل هذا الزرّ فحرِّر <b>public/status.json</b> من github.com واجعل{' '}
        <code dir="ltr">ration</code> تساوي <code dir="ltr">true</code> أو{' '}
        <code dir="ltr">false</code>.
      </p>
    </section>
  );
}
