'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { WASH } from '@/lib/wash';
import { AdminOnly } from './AdminOnly';
import { SpinnerIcon } from './icons';
import { WashAdminBar } from './WashAdminBar';

/** بوّابةُ «غسيل»: مفتوحٌ للجميع حين `WASH.active`، وقبله للإدارة وحدَها —
 *  كما بدأ «مساعد الطريق». وشريطُ الإدارة فوق كلّ صفحةٍ للمشرف كي يتنقّل بين الأدوار.
 *
 *  ── وبابانِ يُفتحان قبل القسم ────────────────────────────────────────────
 *
 *  `open="all"` — صفحةُ التسجيل. «فقط صفحة التسجيل للمغسلة اجعلها عامة»:
 *  الإعلانُ صار عامّاً، فبابُه يجب أن يُفتح. والدليلُ والحجزُ يبقيان مغلقين
 *  حتى تُجمع المغاسل — لا معنى لدليلٍ فارغ.
 *
 *  `open="owner"` — لوحةُ صاحب المغسلة واشتراكُه. **وليست توسيعاً للطلب بل
 *  إتماماً له:** من يسجّل يُساق فورَ نجاحه إلى `/wash/owner`، فلو بقيت
 *  مغلقةً لَقرأ «هذه الصفحة ليست متاحة بعد» بعد أن أعطى بياناته كلَّها —
 *  وهو البابُ المسدودُ الذي وقع فيه صاحبُ المنصّة نفسُه أمس. وتُفتح لمن له
 *  مغسلةٌ وحدَه (`my_wash`)، فلا يُكشف القسمُ لغيره.
 */
export function WashGate({
  children,
  open,
}: {
  children: React.ReactNode;
  open?: 'all' | 'owner';
}) {
  const inner = (
    <>
      <WashAdminBar />
      {children}
    </>
  );
  if (WASH.active || open === 'all') return inner;
  if (open === 'owner') return <OwnerOrAdmin>{inner}</OwnerOrAdmin>;
  return <AdminOnly>{inner}</AdminOnly>;
}

/** صاحبُ مغسلةٍ يمرّ إلى لوحته؛ وغيرُه يقع على حارس الإدارة كما كان.
 *
 *  و`my_wash` تردّ صفّاً لأيّ حالة — `pending` أيضاً — عمداً: من سجّل ينتظر
 *  الاعتماد، ولوحتُه هي المكانُ الذي يقرأ فيه أنّه ينتظر، ويرفع صورَه،
 *  ويضيف خدماتِه. وحجبُها عنه حتى يُعتمد يجعل التسجيلَ بلا أثرٍ يراه. */
function OwnerOrAdmin({ children }: { children: React.ReactNode }) {
  const [mine, setMine] = useState<'checking' | 'yes' | 'no'>('checking');

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data: sess } = await supabase.auth.getSession();
      if (!alive) return;
      if (!sess.session) return setMine('no');
      const { data } = await supabase.rpc('my_wash').maybeSingle();
      if (alive) setMine(data ? 'yes' : 'no');
    })();
    return () => {
      alive = false;
    };
  }, []);

  // ولا يُعرض شيءٌ قبل أن يُعرف: وميضُ لوحةٍ ثمّ حارسٌ أسوأُ من انتظارٍ صريح.
  if (mine === 'checking') {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }
  return mine === 'yes' ? <>{children}</> : <AdminOnly>{children}</AdminOnly>;
}
