'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { BellIcon, SpinnerIcon } from '@/components/icons';

/** لوحةُ «كفّ الإزعاج» — ما سيراه الناس، وما سيصلهم، والمفتاحُ الذي يقلبه.
 *
 *  ── الرقمُ الذي بُني عليه هذا كلُّه ───────────────────────────────────────
 *
 *  ٣٬٣٨٨ مستعملَ أندرويد — ٢٣٪ منهم — عندهم التطبيقُ ولا تصلهم رسالة: أطفؤوا
 *  الإشعارات من إعدادات الهاتف. ومن أطفأها لا يعود. مقابل ٤٪ فقط في آيفون،
 *  لأنّ أندرويد الحديث يسأل مرّةً واحدةً ولا يسأل بعدها.
 *
 *  فالإرسالُ الكثيرُ لا يُزعج فحسب — يُغلق البابَ إلى الأبد. وهذا المفتاحُ
 *  يُقلّله قبل أن يُغلقه الباقون.
 *
 *  ── والمفتاحُ واحدٌ ورجوعُه لحظيّ ─────────────────────────────────────────
 *
 *  لا تُبدَّل تسعةَ عشرَ ألفَ صفّ: قيمةٌ واحدةٌ في `app_config`. فالقلبُ
 *  لحظيٌّ والرجوعُ لحظيّ، ولا يُفقد اختيارُ من اختار. */
export function QuietModeAdmin() {
  const [mode, setMode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_push_mode');
    if (error) return setErr(error.message);
    setMode(String(data));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function flip(next: string) {
    setBusy(true);
    setErr(null);
    const { data, error } = await supabase.rpc('admin_push_mode', { p_mode: next });
    setBusy(false);
    if (error) return setErr(error.message);
    setMode(String(data));
  }

  const quiet = mode === 'urgent_only';

  return (
    <section className="card p-4">
      <div className="flex items-center gap-2">
        <BellIcon className="h-5 w-5 text-brand" />
        <h2 className="text-sm font-extrabold text-slate-800">نمطُ الإرسال — كفُّ الإزعاج</h2>
      </div>

      <p className="mt-2 text-xs leading-relaxed text-slate-600">
        يُنشر كلُّ شيءٍ داخل التطبيق كما هو — الجدولُ والمحطاتُ والتفاصيل. والذي
        يتغيّر هو <b>الطَّرقُ على الباب</b> وحدَه.
      </p>

      <div className="mt-3 rounded-xl bg-slate-50 p-3">
        <p className="text-[11px] font-bold text-slate-400">الوضعُ الآن</p>
        {mode === null ? (
          <SpinnerIcon className="mt-1 h-4 w-4 animate-spin text-brand" />
        ) : (
          <p className="mt-0.5 text-sm font-extrabold text-slate-800">
            {quiet ? 'الضروريُّ فقط' : 'كلُّ شيءٍ يُرسَل (كما كان)'}
          </p>
        )}
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          {quiet
            ? 'لا يُرسَل إلّا ما وُسم «ضروري». والباقي يُنشر في التطبيق وصندوق الإشعارات.'
            : 'كلُّ خبرٍ يخرج إشعاراً إلى كلّ من يعنيه — وهو ما جعل ٢٣٪ من مستعملي أندرويد يُطفئون الإشعارات.'}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy || mode === null || !quiet}
          onClick={() => flip('all')}
          className="btn-ghost disabled:opacity-40"
        >
          أرسل كلَّ شيء
        </button>
        <button
          type="button"
          disabled={busy || mode === null || quiet}
          onClick={() => flip('urgent_only')}
          className="btn-primary disabled:opacity-40"
        >
          الضروريُّ فقط
        </button>
      </div>

      {err && <p className="mt-2 text-xs font-semibold text-red-600">{err}</p>}

      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
        <p className="font-bold text-slate-700">ما يبقى يخرج مهما قلبتَ المفتاح:</p>
        <ul className="list-inside list-disc space-y-1 text-slate-500">
          <li>كلُّ خبرٍ تُرسله ووسمتَه «ضروري».</li>
          <li>خبرا إطلاق أبو غريب — مستثنيان بنصّ طلبك.</li>
          <li>من اختار بنفسه «كلُّ جديد» في إعدادات التنبيهات.</li>
        </ul>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Link href="/inbox" className="btn-ghost text-center">
          صندوق الإشعارات
        </Link>
        <Link href="/alerts" className="btn-ghost text-center">
          شاشة الاختيار
        </Link>
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        الشاشتان تعملان بحقّهما كاملاً، ولا يرى «كم نطرق بابك» إلّا حسابُ الإدارة.
      </p>
    </section>
  );
}
