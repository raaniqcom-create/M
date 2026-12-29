'use client';

import { useEffect, useState } from 'react';
import { haptic } from '@/lib/haptics';
import { BellIcon, BellRingIcon, CheckIcon } from '@/components/icons';
import { readPrefs, savePrefs, type AlertLevel as Level } from '@/lib/alerts';
import { useSession } from '@/lib/useSession';

/** «كم تريد أن نطرق بابك؟» — اختيارُ الشخص نفسِه.
 *
 *  ── العقدُ الذي تعرضه هذه الشاشة ─────────────────────────────────────────
 *
 *  المقايضةُ يجب أن تكون مكتوبةً لا مضمرة: يقلّ الإرسال، ولا يضيع شيء —
 *  كلُّ ما نُشر يبقى في صندوق الإشعارات. ومن لا يقرأ هذا يظنّ أنّنا كتمنا
 *  عنه خبراً.
 *
 *  ── ولماذا ثلاثةُ خيارات لا اثنان ────────────────────────────────────────
 *
 *  `default` ليس خياراً يُعرض بل الحالةُ التي عليها الجميعُ اليوم: يتبع سياسةَ
 *  المنصّة. فمن لم يلمس هذه الشاشةَ قطّ لا يُحسب أنّه اختار شيئاً، ويومَ
 *  تتبدّل السياسةُ يتبدّل معها. ومن ضغط هنا صار له رأيٌ يُحترم في الحالين.
 *
 *  ── ومحجوبةٌ عن الناس اليوم ──────────────────────────────────────────────
 *
 *  «اعمل هذا لحساب الإدارة فقط، كيف يظهر وكيف سيكون التعامل مع الناس».
 *  فالشاشةُ تعمل بحقّها كاملاً ولا يراها إلّا المدير — فما يُعاين هو الشيءُ
 *  نفسُه لا رسمٌ له. ويومَ يُعتمد يُحذف شرطُ الدور من هنا وحدَه. */
export function AlertLevel() {
  const { role, ready } = useSession();
  const [level, setLevel] = useState<Level>('default');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setLevel(readPrefs().level);
  }, []);

  if (!ready || role !== 'admin') return null;

  async function pick(next: Level) {
    if (busy || next === level) return;
    setBusy(true);
    setFailed(false);
    const before = level;
    setLevel(next);
    haptic('light');
    const ok = await savePrefs({ ...readPrefs(), level: next });
    setBusy(false);
    if (!ok) {
      setLevel(before);
      haptic('error');
      setFailed(true);
    }
  }

  const options: { key: Level; title: string; hint: string; icon: typeof BellIcon }[] = [
    {
      key: 'daily',
      title: 'كلُّ جديد',
      hint: 'يصلك إشعارٌ بكلّ وقودٍ يصل مدينتك، وبالجدول كلَّ صباح.',
      icon: BellRingIcon,
    },
    {
      key: 'urgent',
      title: 'الضروريُّ فقط',
      hint: 'لا نطرق بابك إلّا في أزمةٍ أو خبرٍ لا يحتمل التأجيل.',
      icon: BellIcon,
    },
  ];

  return (
    <section className="card mt-4 p-4">
      <h2 className="text-sm font-extrabold text-slate-800">كم نطرق بابك؟</h2>
      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        مهما اخترت، كلُّ ما يُنشر يبقى محفوظاً لك في «الإشعارات» — لا يضيع شيء.
      </p>

      <div className="mt-3 space-y-2">
        {options.map((o) => {
          const on = level === o.key;
          return (
            <button
              key={o.key}
              type="button"
              disabled={busy}
              onClick={() => pick(o.key)}
              aria-pressed={on}
              className={`flex w-full items-start gap-3 rounded-xl border p-3 text-right transition-colors disabled:opacity-60 ${
                on ? 'border-brand bg-brand-50' : 'border-slate-200 bg-white'
              }`}
            >
              <o.icon className={`mt-0.5 h-5 w-5 shrink-0 ${on ? 'text-brand' : 'text-slate-400'}`} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-slate-800">{o.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{o.hint}</span>
              </span>
              {on && <CheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />}
            </button>
          );
        })}
      </div>

      {level === 'default' && (
        <p className="mt-3 text-xs text-slate-400">
          لم تختر بعد — يصلك ما تصل به سياسةُ المنصّة الحاليّة.
        </p>
      )}
      {failed && <p className="mt-3 text-xs font-semibold text-red-600">تعذّر الحفظ. جرّب مرّة أخرى.</p>}

      <p className="mt-3 rounded-lg bg-amber-50 p-2 text-[11px] font-semibold text-amber-800">
        معاينةُ الإدارة — لا يراها المستخدمون بعد.
      </p>
    </section>
  );
}
