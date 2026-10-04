import { Suspense } from 'react';
import type { Metadata } from 'next';
import { createClient } from '@supabase/supabase-js';
import { WashGate } from '@/components/WashGate';
import { WashDetail } from '@/components/WashDetail';

/** صفحةُ المغسلة بعنوانها: ‎/wash/<id>/
 *
 *  ── ولماذا عنوانٌ بدل `?id=` ───────────────────────────────────────────
 *
 *  «و صفحة خاصة بكل محطة … تعرض العنوان و البنار و الشعار» — صاحبُ المنصّة.
 *  وصفحةٌ خاصّةٌ تُشارَك، والمشاركةُ معاينةٌ: اسمُ المغسلة وبنارُها في واتساب.
 *  ومَعلَمٌ في سلسلة الاستعلام لا يصل إلى وسوم الصفحة أبداً — فالتصديرُ ساكن،
 *  والوسومُ تُخبز وقتَ البناء، والسلسلةُ تُقرأ في المتصفّح بعدها.
 *
 *  ── والنمطُ مكتوبٌ في المستودع ──────────────────────────────────────────
 *
 *  `app/station/[id]/page.tsx` حرفاً: عميلٌ بمفتاحٍ عامٍّ وقتَ البناء،
 *  و`generateStaticParams` على المنظور العامّ، و`dynamicParams = false`.
 *  والخادمُ يخبز الوسومَ وحدَها؛ وكلُّ ما يتبدّل بالساعة (المواعيدُ والحالةُ
 *  والتقييماتُ) يبقى في `WashDetail` العميلة — وهو الفصلُ نفسُه الذي بين
 *  صفحة المحطة و`StationLive`.
 *
 *  ── وثمنُه يُقال ───────────────────────────────────────────────────────
 *
 *  مغسلةٌ تُعتمد بعد البناء لا صفحةَ لها حتى البناء التالي. وهو ما تعيش به
 *  صفحاتُ المحطات منذ آب، والاعتمادُ قرارُ إدارةٍ يتبعه رفعٌ على كلّ حال.
 *  و`/wash/detail/?id=` يبقى بابَ الطوارئ: يعمل للجميع بلا بناء. */
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export const dynamicParams = false;

export async function generateStaticParams() {
  // المنظورُ يشمل المعتمَدةَ كلَّها — المنتهيةَ والخارجةَ من الدليل معها:
  // صفحتُها تبقى وإن لم تُعرض، وذاك قرارٌ صريحٌ لا سهو.
  const { data } = await db.from('washes_public').select('id');
  const params = (data ?? []).map(({ id }) => ({ id: id as string }));
  // والتصديرُ الساكن يلزمه مسارٌ واحدٌ على الأقلّ.
  return params.length ? params : [{ id: 'none' }];
}

async function getWash(id: string) {
  const { data } = await db
    .from('washes_public')
    .select('id, name, city, address, area, banner_url, image_url, logo_url')
    .eq('id', id)
    .maybeSingle();
  return data as
    | {
        id: string;
        name: string;
        city: string;
        address: string;
        area: string | null;
        banner_url: string | null;
        image_url: string | null;
        logo_url: string | null;
      }
    | null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const wash = await getWash(id);
  if (!wash) return { title: 'المغسلة غير موجودة | المحطة التقنية' };

  // ولا سعرٌ ولا موعدٌ في الوصف: الصفحةُ ملفٌّ ثابتٌ يُخبز مرّةً ويبقى أيّاماً،
  // و«أقربُ موعدٍ ١١:٣٠» في معاينةِ مشاركةٍ قد تكون كذباً عمرُه ثلاثة أيّام.
  // وهو الدرسُ المكتوبُ في app/station/[id] عن الازدحام.
  const where = wash.area ? `${wash.city} – ${wash.area}` : `${wash.city} – ${wash.address}`;
  const description = `مغسلة سيارات في ${where} — احجز خدمتك من المحطة التقنية.`;
  const image = wash.banner_url ?? wash.image_url ?? undefined;

  return {
    title: wash.name,
    description,
    openGraph: {
      title: wash.name,
      description,
      type: 'website',
      locale: 'ar_IQ',
      ...(image ? { images: [image] } : {}),
    },
  };
}

export default async function WashPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <WashGate>
      <Suspense fallback={<main className="mx-auto max-w-md px-4 py-10" />}>
        <WashDetail id={id} />
      </Suspense>
    </WashGate>
  );
}
