import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'حذف الحساب والبيانات',
  description: 'كيف تحذف حسابك ومحطتك وبياناتك من منصة المحطة التقنية.',
};

// Google Play's account-deletion policy wants one page that names the app,
// gives the steps, and says what is deleted, what is kept and for how long.
// The same facts live in /privacy/ — keep the two in step.
export default function DeletePage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-extrabold">حذف الحساب والبيانات</h1>
      <p className="mt-1 text-sm text-slate-500">تطبيق «المحطة التقنية» — muhta.online</p>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">من داخل التطبيق</h2>
        <ol className="list-inside list-decimal space-y-2 text-sm leading-relaxed text-slate-700">
          <li>سجّل الدخول إلى لوحة المحطة.</li>
          <li>
            افتح <b>بيانات الحساب</b>.
          </li>
          <li>
            اضغط <b>حذف حسابي ومحطتي</b> وأكّد.
          </li>
        </ol>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">إن تعذّر الدخول إلى الحساب</h2>
        <p className="text-sm leading-relaxed text-slate-700">
          اطلب الحذف من بوت المنصة على تيليجرام <b>@muhtaonlinebot</b> أو بمراسلتنا على{' '}
          <a className="font-bold text-brand" href="mailto:iq.raan.app@gmail.com">
            iq.raan.app@gmail.com
          </a>{' '}
          مع ذكر رقم الهاتف المسجّل، ويُنفَّذ الطلب خلال 48 ساعة.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">ما يُحذف</h2>
        <p className="text-sm leading-relaxed text-slate-700">
          حساب الدخول، والمحطة وبياناتها (الاسم والعنوان والموقع وأرقام الهاتف واسم
          المسؤول)، ومنتجاتها، وتقييمات الازدحام، والشكاوى، واشتراكات الإشعارات. تختفي
          المحطة من التطبيق فوراً.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">ما يُحتفظ به ومدّته</h2>
        <p className="text-sm leading-relaxed text-slate-700">
          نسخة من بيانات المحطة تُحفظ <b>ثلاثين يوماً</b> لا تظهر لأحد، لاسترجاع محطة
          حُذفت بالخطأ، ثم تُمحى آلياً ولا يبقى منها شيء.
        </p>
      </section>

      <section className="mt-8 space-y-3">
        <h2 className="text-lg font-bold">بيانات أخرى بلا حساب</h2>
        <ul className="list-inside list-disc space-y-2 text-sm leading-relaxed text-slate-700">
          <li>
            <b>رسائل العروض النصية:</b> من صفحة الاشتراك اضغط <b>إيقاف الرسائل</b>، فتتوقف الرسائل عن
            رقمك.
          </li>
          <li>
            <b>معرّف الإشعارات:</b> يُحذف عند إيقاف الإشعارات أو إلغاء تثبيت التطبيق.
          </li>
        </ul>
      </section>

      <p className="mt-8 text-sm text-slate-500">
        التفاصيل كاملة في{' '}
        <a className="font-bold text-brand" href="/privacy/">
          سياسة الخصوصية
        </a>
        .
      </p>
    </main>
  );
}
