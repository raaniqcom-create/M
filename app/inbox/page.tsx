'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  byDay,
  hrefOf,
  lastSeen,
  markSeen,
  readInbox,
  timeLabel,
  type InboxItem,
} from '@/lib/inbox';
import { BellIcon, ChevronLeftIcon, SpinnerIcon } from '@/components/icons';

/** صندوقُ الإشعارات — ما أُرسل، بالتتابع، للأيّام الماضية.
 *
 *  ── العقدُ مع الناس ──────────────────────────────────────────────────────
 *
 *  «كي لا نكون مصدرَ إزعاج»: يقلّ الطَّرقُ على الباب، ولا يضيع شيء. وهذه
 *  الشاشةُ هي النصفُ الثاني من العقد — وبدونها يكون كفُّ الإزعاج كتماناً.
 *
 *  ── ولماذا لا تُخفى القديمةُ ─────────────────────────────────────────────
 *
 *  `inbox_for` تقرأ ما انقضت صلاحيّتُه أيضاً. والشريطُ الحيُّ في الرئيسة لا
 *  يعرضه عمداً (خبرُ وقودٍ انقضى يوماً يضلّل)، لكنّ الصندوقَ غرضُه ما **فات**
 *  لا ما هو قائم. فالتاريخُ والساعةُ فوق كلّ خبرٍ يقولان للقارئ متى قيل. */
export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  // يُقرأ مرّةً عند الفتح قبل أن يُختم — وإلّا لم يكن «جديدٌ» شيءٌ أبداً.
  const [seen] = useState<string | null>(() => (typeof window === 'undefined' ? null : lastSeen()));

  useEffect(() => {
    let alive = true;
    void (async () => {
      const rows = await readInbox();
      if (!alive) return;
      if (rows === null) return setFailed(true);
      setItems(rows);
      // الختمُ بعد وصول الصفوف لا قبله: من فتح الشاشةَ وسقطت الشبكةُ لا
      // يخسر علامةَ «جديد» على ما لم يره.
      markSeen();
    })();
    return () => {
      alive = false;
    };
  }, []);

  const fresh = (at: string) => !seen || at > seen;
  const groups = items ? byDay(items) : [];

  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-6">
      <Link href="/" className="mb-4 flex items-center gap-1 text-sm font-semibold text-slate-500">
        <ChevronLeftIcon className="h-4 w-4 rotate-180" />
        الرئيسية
      </Link>

      <div className="flex items-center justify-center gap-2">
        <BellIcon className="h-6 w-6 text-brand" />
        <h1 className="text-xl font-extrabold">الإشعارات</h1>
      </div>
      <p className="mt-1 text-center text-sm leading-relaxed text-slate-500">
        كلُّ ما نُشر، بالتتابع — حتى ما لم يصلك منه إشعار.
      </p>

      {failed && (
        <div className="card mt-8 p-6 text-center">
          <p className="text-sm text-slate-600">تعذّر تحميل الإشعارات.</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="btn-ghost mt-4 px-6"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {!failed && items === null && (
        <div className="mt-10 flex justify-center">
          <SpinnerIcon className="h-6 w-6 animate-spin text-brand" />
        </div>
      )}

      {!failed && items !== null && items.length === 0 && (
        <div className="card mt-8 p-6 text-center">
          <p className="text-sm text-slate-600">لا شيء بعد.</p>
          <p className="mt-1 text-xs text-slate-400">
            ما يُنشر عن مدنك سيظهر هنا، سواء وصلك إشعارٌ أم لا.
          </p>
        </div>
      )}

      {groups.map((g) => (
        <section key={g.day} className="mt-6">
          <h2 className="mb-2 text-xs font-bold text-slate-400">{g.day}</h2>
          <ul className="space-y-2">
            {g.items.map((it) => (
              <li key={it.id}>
                <Link
                  href={hrefOf(it)}
                  className="card flex gap-3 p-3.5 active:bg-slate-50"
                >
                  <span
                    aria-hidden
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      fresh(it.sent_at) ? 'bg-brand' : 'bg-transparent'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold leading-snug text-slate-800">{it.title}</h3>
                      <span className="shrink-0 pt-0.5 text-[11px] font-semibold text-slate-400">
                        {timeLabel(it.sent_at)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-slate-600">
                      {it.body}
                    </p>
                    {it.urgency === 'urgent' && (
                      <span className="mt-2 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                        ضروري
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {!failed && items !== null && items.length > 0 && (
        <Link href="/alerts" className="btn-ghost mt-8 w-full">
          إعدادات التنبيهات
        </Link>
      )}
    </main>
  );
}
