'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/lib/useSession';
import { WASH } from '@/lib/wash';
import { WrenchIcon } from './FixIcon';
import { WashIcon } from './icons';

/** أقسامُ المنصّة الأخرى — أيقونتان في الشاشة الرئيسيّة.
 *
 *  ── ولماذا أيقونتان لا بطاقتان ─────────────────────────────────────────
 *
 *  الصفحةُ الرئيسيّةُ للوقود، وفيها أربعٌ وأربعون بطاقةَ محطّة. وبطاقةٌ
 *  عريضةٌ لقسمٍ آخرَ في وسطها تُزاحم ما جاء القارئُ من أجله — وقد وقع هذا
 *  قبلاً مع «الفرديّ والزوجيّ»: «وجودُه في وسط الصفحة شكّك الجميعَ بعدم
 *  وجود وقود». فسطرٌ من أيقونتين يُعرَف بلمحةٍ ولا يَعِد بشيء.
 *
 *  ── وكلُّ أيقونةٍ ترى بابَها ───────────────────────────────────────────
 *
 *  «المغسلة التقنية» مفتوحةٌ للناس (`WASH.active`).
 *
 *  «الصيانة التقنية» مرفوعةٌ **لحساب الإدارة وحدَه** الآن: علمُها
 *  `fix_enabled` مطفأٌ في القاعدة، فلا يراها أحدٌ سواها. ويومَ ترفعه
 *  الإدارةُ من `/fix/ops/` تظهر للجميع بلا نشرٍ ولا إصدارِ تطبيق.
 *
 *  ولا يُعرض شيءٌ قبل أن يصل الجواب: أيقونةٌ تظهر ثمّ تختفي أسوأُ من
 *  أيقونةٍ تأخّرت نصفَ ثانية.
 */
export function SectionIcons() {
  const { role, ready } = useSession();
  const [fixOpen, setFixOpen] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void supabase.rpc('fix_flag', { p_name: 'fix_enabled' }).then(({ data }) => {
      if (alive) setFixOpen(data === true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const admin = ready && role === 'admin';
  const showWash = WASH.active || admin;
  const showFix = fixOpen === true || admin;
  if (!showWash && !showFix) return null;

  return (
    // `flex` لا `grid-cols-2`: الأيقونتان تقتسمان السطر، والواحدةُ وحدَها
    // تملؤه. والشبكةُ ذاتُ العمودين كانت تترك نصفَ سطرٍ فارغاً حين يُخفى
    // أحدُ القسمين — وهو حالُ غير الإدارة اليوم.
    <nav aria-label="أقسام أخرى" className="mb-3 flex gap-2">
      {showWash && (
        <Tile
          href="/wash/"
          icon={<WashIcon className="h-6 w-6" />}
          title="المغسلة التقنية"
          note="المغاسل وحجز موعد"
        />
      )}
      {showFix && (
        <Tile
          href="/fix/"
          icon={<WrenchIcon className="h-6 w-6" />}
          title="الصيانة التقنية"
          note={fixOpen ? 'سطحة وبنچر وبطارية' : 'مخفيّة — تشوفها أنت وحدك'}
          quiet={!fixOpen}
        />
      )}
    </nav>
  );
}

function Tile({
  href,
  icon,
  title,
  note,
  quiet,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  note: string;
  quiet?: boolean;
}) {
  return (
    <a
      href={href}
      className={`flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-2xl border p-2.5 ${
        quiet ? 'border-amber-200 bg-amber-50' : 'border-brand-100 bg-white shadow-soft'
      }`}
    >
      <span
        className={`shrink-0 rounded-xl p-2 ${
          quiet ? 'bg-amber-100 text-amber-800' : 'bg-brand-50 text-brand'
        }`}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span
          className={`block truncate text-[12.5px] font-extrabold ${
            quiet ? 'text-amber-900' : 'text-slate-800'
          }`}
        >
          {title}
        </span>
        <span
          className={`block truncate text-[10.5px] leading-tight ${
            quiet ? 'text-amber-700' : 'text-slate-500'
          }`}
        >
          {note}
        </span>
      </span>
    </a>
  );
}
