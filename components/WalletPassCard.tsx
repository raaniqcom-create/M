'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { SpinnerIcon } from './icons';

/** بطاقةُ Apple Wallet — تُبنى الآن من بيانات الحساب الحيّة.
 *
 *  ── ولماذا تُنزَّل بالشيفرة لا برابطٍ مباشر ────────────────────────────
 *
 *  الدالّةُ تحتاج جلسةَ صاحبها لتعرف مدنَه ومحطاته، والجلسةُ تُرسل في ترويسة
 *  `Authorization` — ووسمُ `<a href>` لا يحمل ترويسة. فتُجلب البطاقةُ هنا
 *  ثمّ تُسلَّم إلى المتصفّح.
 *
 *  ── والنوعُ يبقى صحيحاً ─────────────────────────────────────────────────
 *
 *  `Blob` بنوع `application/vnd.apple.pkpass` — وهو الذي يجعل الآيفونَ
 *  يعرضها في Wallet بدل أن يراها أرشيفاً. وهذا ما كان ينقص حين كانت تُرسل
 *  ملفّاً بواتساب. */
export function WalletPassCard() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setNote(null);
    try {
      const { data: s } = await supabase.auth.getSession();
      const token = s.session?.access_token;
      if (!token) throw new Error('سجّل الدخول أوّلاً.');

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/wallet/pass`,
        { headers: { Authorization: `Bearer ${token}`, apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } }
      );
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error ?? `تعذّر بناءُ البطاقة (${res.status})`);
      }

      const blob = new Blob([await res.arrayBuffer()], { type: 'application/vnd.apple.pkpass' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'muhta.pkpass';
      a.click();
      // والرابطُ يُحرَّر بعد لحظة: تحريرُه فوراً يسبق فتحَ المتصفّح له.
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNote('نُزّلت — افتحها من التنزيلات.');
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'حدث خطأ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card mt-4 space-y-3 p-4">
      <header>
        <h2 className="text-sm font-extrabold text-brand-900">
          بطاقة Apple Wallet{' '}
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
            تجريبيّة
          </span>
        </h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          تُبنى الآن من <b>بياناتك الحيّة</b> — مدنُك، والمحطاتُ التي فيها وقودٌ الآن. وهي
          للإدارة وحدَها حتى تُقرّها.
        </p>
      </header>

      <button type="button" onClick={download} disabled={busy} className="btn-primary flex min-h-[44px] w-full items-center justify-center gap-2">
        {busy && <SpinnerIcon className="h-4 w-4" />}
        {busy ? 'تُبنى…' : 'نزّل بطاقتي'}
      </button>

      {note && (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-700">{note}</p>
      )}

      {/* ── والمتصفّحُ الداخليُّ شاشةٌ بيضاء ────────────────────────────────
          واتساب وتيليجرام تفتح الروابطَ في متصفّحٍ داخليٍّ لا يُسلّم البطاقةَ
          إلى Wallet. ولا حيلةَ فيه برمجيّاً — قيدٌ من أبل. */}
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
        <b>افتحها على الآيفون في Safari.</b> ولو فُتحت داخل واتساب أو تيليجرام ظهرت شاشةٌ
        بيضاء — متصفّحُها الداخليُّ لا يُسلّمها إلى Wallet.
      </div>
    </section>
  );
}
