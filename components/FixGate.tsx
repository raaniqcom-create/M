'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { loadConfig, OFF, type FixConfig } from '@/lib/fix';
import { AdminOnly } from './AdminOnly';
import { SpinnerIcon } from './icons';

/** بوّابةُ «الصيانة التقنية».
 *
 *  ── والعلمُ في القاعدة لا في الشيفرة ───────────────────────────────────
 *
 *  «غسيل» تُفتح بثابتٍ في `lib/wash.ts` — ففتحُها يحتاج بناءً ونشراً، وقد
 *  بقيت مغلقةً تسعةَ عشرَ يوماً بعد أن صار فيها ما يُعرض. وهنا العلمُ صفٌّ
 *  في `app_config`: الإدارةُ تفتح القسمَ من لوحتها، وتُطفئه إن اختلّ شيء،
 *  بلا نشرٍ ولا انتظارِ متجرٍ للتطبيقات.
 *
 *  ── وبابانِ يُفتحان قبل القسم ──────────────────────────────────────────
 *
 *  `open="join"` — تسجيلُ المزوّد. لا يُفتح القسمُ للناس قبل أن يكون فيه
 *  مزوّدون، ولا يُجمع المزوّدون إن كان بابُ تسجيلهم خلف البوّابة. فيُفتح
 *  أوّلاً، ويبقى الدليلُ والطلبُ مغلقين.
 *
 *  `open="provider"` — لوحةُ المزوّد. من يسجّل يُساق إليها فورَ نجاحه،
 *  فلو بقيت مغلقةً لَقرأ «غيرُ متاحة» بعد أن أعطى بياناته كلَّها. وتُفتح
 *  لمن له مزوّدٌ وحدَه.
 */

/** الإعداداتُ تُقرأ مرّةً عند البوّابة وتُمرَّر لما تحتها — لا نداءَ لكلّ شاشة. */
const Ctx = createContext<FixConfig>(OFF);
export const useFixConfig = (): FixConfig => useContext(Ctx);

export function FixGate({
  children,
  open,
}: {
  children: React.ReactNode;
  open?: 'join' | 'provider';
}) {
  const [cfg, setCfg] = useState<FixConfig | null>(null);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [hasProvider, setHasProvider] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [config, { data: sess }] = await Promise.all([loadConfig(), supabase.auth.getSession()]);
      if (!alive) return;
      setCfg(config);

      const user = sess.session?.user;
      if (!user) {
        setAdmin(false);
        setHasProvider(false);
        return;
      }
      // معاً لا تباعاً: جولتان متتاليتان على بيانات الهاتف العراقيّة تُطيلان
      // شاشةَ الانتظار بلا داعٍ — وهي الدرسُ المكتوبُ في `lib/useSession.ts`.
      const [{ data: profile }, { data: mine }] = await Promise.all([
        supabase.from('profiles').select('role').eq('id', user.id).maybeSingle(),
        supabase.rpc('my_fix_provider'),
      ]);
      if (!alive) return;
      setAdmin(profile?.role === 'admin');
      setHasProvider(!!mine);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // ولا يُعرض شيءٌ قبل أن يُعرف الجواب: وميضُ صفحةٍ ثمّ اختفاؤها أسوأ من
  // انتظارٍ صريح.
  if (!cfg || admin === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }

  const body = <Ctx.Provider value={cfg}>{children}</Ctx.Provider>;

  if (cfg.flags.fix_enabled || admin) return body;
  if (open === 'join') return body;
  if (open === 'provider' && hasProvider) return body;
  return <AdminOnly>{body}</AdminOnly>;
}

/** شريطٌ يذكّر الإدارةَ أنّ ما تراه ليس ما يراه الناس.
 *
 *  القسمُ مفتوحٌ للإدارة قبل الناس، فمن يتصفّحه يظنُّه حيّاً وينسى أنّه
 *  لم يُعلن — وتلك غلطةٌ وقعت في «غسيل» وكلّفت تسعةَ عشرَ يوماً. */
export function FixAdminBar() {
  const cfg = useFixConfig();
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      const user = sess.session?.user;
      if (!user) return;
      const { data } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle();
      if (alive) setAdmin(data?.role === 'admin');
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!admin) return null;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-[11.5px] text-amber-900">
      <span className="font-bold">
        {cfg.flags.fix_enabled ? 'القسم مفتوح للناس' : 'القسم مخفيّ — تشوفه أنت وحدك'}
      </span>
      <span className="text-amber-700">
        {cfg.cities.length ? `المدن المفتوحة: ${cfg.cities.join('، ')}` : 'ماكو مدينة مفتوحة بعد'}
      </span>
      <a href="/fix/ops/" className="mr-auto font-bold underline">
        غرفة العمليات
      </a>
    </div>
  );
}
