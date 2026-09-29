'use client';

import { useState } from 'react';

/** رابطُ البطاقة من تخزين Supabase.
 *
 *  ── ولماذا رابطٌ لا ملفّ ────────────────────────────────────────────────
 *
 *  **هنا كان العطب.** بطاقةُ Wallet لا تُفتح بامتدادها بل بنوع محتواها:
 *  `application/vnd.apple.pkpass`. وملفٌّ يمرّ بواتساب أو بريدٍ يصل بنوعٍ
 *  عامّ (`application/zip` أو `octet-stream`)، فيراه الآيفونُ أرشيفاً
 *  ويفتحه بمدير الملفّات — أو لا يفعل شيئاً. ولا رسالةَ خطأ، وهو أسوأُ ما
 *  فيه: يبدو أنّ البطاقةَ معطوبةٌ وهي سليمة.
 *
 *  والحاويةُ مقصورةٌ على هذا النوع وحدَه (`allowed_mime_types`)، فلا يُرفع
 *  فيها غيرُه ولو بالسهو. */
const PASS_URL = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/wallet/muhta.pkpass`;

/** بطاقةُ Apple Wallet — تنزيلٌ وفحص.
 *
 *  البطاقةُ اليومَ عيّنةٌ ثابتةٌ موقَّعةٌ بشهادة المنصّة، تُفتح على الآيفون
 *  لتُرى هيئتُها. ويومَ يُبنى خادمُها (`webServiceURL` في البطاقة) تتجدّد
 *  وحدَها في جيب صاحبها. */
export function WalletPassCard() {
  const [copied, setCopied] = useState(false);

  return (
    <section className="card mt-4 space-y-3 p-4">
      <header>
        <h2 className="text-sm font-extrabold text-brand-900">بطاقة Apple Wallet</h2>
        <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
          افتح الرابط <b>في Safari على الآيفون</b> — يعرض «إضافة إلى Apple Wallet» مباشرةً. ولا يعمل على
          أندرويد ولا على الحاسبة.
        </p>
      </header>

      <a
        href={PASS_URL}
        className="btn-primary flex min-h-[44px] w-full items-center justify-center"
      >
        افتح البطاقة على الآيفون
      </a>

      {/* والرابطُ يُنسخ ليُرسل في رسالةٍ إلى الهاتف — أمّا الملفُّ نفسُه فلا
          يُرسل: يصل بنوعٍ خاطئٍ فلا يُفتح. */}
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(PASS_URL);
          setCopied(true);
        }}
        className="min-h-[40px] w-full rounded-xl border border-slate-200 text-[12px] font-bold text-slate-600"
      >
        {copied ? 'نُسخ الرابط ✓' : 'انسخ الرابط لإرساله إلى هاتفك'}
      </button>

      {/* ── والمتصفّحُ الداخليُّ شاشةٌ بيضاء ──────────────────────────────────
          واتساب وتيليجرام وإنستغرام تفتح الروابطَ في متصفّحٍ داخليٍّ **لا
          يستطيع تسليمَ البطاقة إلى Wallet**. فتنزل الصفحةُ بيضاءَ بلا رسالة —
          وهو ما رآه صاحبُ المنصّة. ولا حيلةَ في ذلك برمجيّاً: يُفتح في Safari. */}
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-900">
        <b>شاشةٌ بيضاء؟</b> إذاً فُتح الرابطُ داخل واتساب أو تيليجرام — ومتصفّحُها الداخليُّ
        لا يُسلّم البطاقةَ إلى Wallet.
        <span className="mt-1 block">
          الحلُّ: اضغط <b>⋯</b> في زاوية الشاشة ثمّ <b>«فتح في Safari»</b> — أو انسخ الرابطَ
          والصقه في Safari بنفسك.
        </span>
      </div>
    </section>
  );
}
