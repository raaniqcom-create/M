'use client';

import { useCallback, useEffect, useState } from 'react';
import { confirmDanger, haptic } from '@/lib/haptics';
import { settle } from '@/lib/optimistic';
import { SkelPanel } from '@/components/Skeleton';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { metresToKnownFuel, normalizeName, SUSPICIOUS_M } from '@/lib/nearbyFuel';
import {
  BellRingIcon,
  CalendarIcon,
  CarIcon,
  ChartIcon,
  CheckIcon,
  EyeIcon,
  ImageIcon,
  InfoIcon,
  ListIcon,
  LogOutIcon,
  MapPinIcon,
  MegaphoneIcon,
  MessageIcon,
  PhoneIcon,
  PlusIcon,
  SlidersIcon,
  StarIcon,
  StoreIcon,
  UserIcon,
  WhatsappIcon,
  XIcon,
} from '@/components/icons';
import { IconGrid } from '@/components/IconGrid';
import { BiometricLockToggle } from '@/components/BiometricLockToggle';
import { biometricLockEnabled, verifyOwner } from '@/lib/biometric';
import { BiometricLockScreen } from '@/components/BiometricLockScreen';
import {
  whatsappFollowInstead,
  whatsappLink,
  whatsappRequestDetails,
  whatsappVerifyLocation,
  whatsappVerifyRole,
} from '@/lib/phone';
import { ScheduleAdmin } from '@/components/ScheduleAdmin';
import { ScheduleNoticeAdmin } from '@/components/ScheduleNoticeAdmin';
import { AdminStationForm } from '@/components/AdminStationForm';
import { BroadcastPanel } from '@/components/BroadcastPanel';
import { AdminThreads } from '@/components/AdminThreads';
import { DeletedStations } from '@/components/DeletedStations';
import { FailedRegistrations } from '@/components/FailedRegistrations';
import { ReviewsPanel } from '@/components/ReviewsPanel';
import { AvailabilityBoard } from '@/components/AvailabilityBoard';
import { AdminStats } from '@/components/AdminStats';
import { readFailure } from '@/lib/fn';
import { AdminHealth } from '@/components/AdminHealth';
import { MaintenanceSwitch } from '@/components/MaintenanceSwitch';
import { WalletPassCard } from '@/components/WalletPassCard';
import { RationSwitch } from '@/components/RationSwitch';
import { QuietModeAdmin } from '@/components/QuietModeAdmin';
import { StationAnnouncePanel } from '@/components/StationAnnouncePanel';
import { UnregisteredAdmin } from '@/components/UnregisteredAdmin';
import { PlatformNotice } from '@/components/PlatformNotice';
import { PendingAnnouncements } from '@/components/PendingAnnouncements';
import { SubscribersPanel } from '@/components/SubscribersPanel';
import { StoriesAdmin } from '@/components/StoriesAdmin';
import { WashAdmin } from '@/components/WashAdmin';
import { OwnerOutreach } from '@/components/OwnerOutreach';
import { DockTab } from '@/components/BottomDock';
import { findSimilar } from '@/lib/similar';
import { announceStation, rebuildSite } from '@/lib/rebuild';
import { KIND_LABELS, KIND_STYLES } from '@/lib/stationMeta';
import type { Station, StationKind } from '@/types/database';

interface Ad {
  id: string;
  image_url: string;
  link_url: string;
  start_date: string;
  end_date: string;
  active: boolean;
}

export default function AdminPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [adminId, setAdminId] = useState<string | null>(null);
  const [netErr, setNetErr] = useState<string | null>(null);
  // Stations first. The list used to be buried inside the "add a station"
  // tab, so the one thing an admin opens this page to look at was two taps
  // and a scroll past a registration form.
  const [tab, setTab] = useState<
    | 'stations'
    | 'requests'
    | 'messages'
    | 'add'
    | 'announce'
    | 'system'
    | 'stats'
    | 'outreach'
    | 'ads'
    | 'offers'
    | 'reviews'
    | 'schedule'
    | 'subscribers'
    | 'stories'
    | 'wash'
  >('stations');
  const [q, setQ] = useState('');
  /** تصفيةُ المحطات بمدينةٍ واحدة — فارغةٌ = الكلّ. */
  const [city, setCity] = useState('');
  /** الجلسةُ موجودةٌ والوجهُ أو البصمةُ لم تُقبل بعد — في التطبيق وحده. */
  const [locked, setLocked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Station[]>([]);
  const [live, setLive] = useState<Station[]>([]);
  const [ads, setAds] = useState<Ad[]>([]);
  /** ما ردّ به أصحابُ المحطات ولم تقرأه الإدارة — من منظور station_unread */
  const [unread, setUnread] = useState<Map<string, number>>(new Map());
  const totalUnread = [...unread.values()].reduce((a, b) => a + b, 0);
  /** ردودُ المشتركين (تيليجرام) التي لم تُقرأ — شارةُ «المشتركون+». */
  const [subUnread, setSubUnread] = useState(0);
  /** تبديلُ التبويب من الشريط السفليّ — ويصعد إلى الأعلى كـ«‹ الرئيسية». */
  const go = (t: typeof tab) => {
    setTab(t);
    window.scrollTo(0, 0);
  };

  const load = useCallback(async () => {
    const [{ data: st }, { data: ap }, { data: ad }, { data: un }] = await Promise.all([
      supabase.from('stations').select('*').eq('status', 'pending').order('created_at'),
      // من الأحدث إلى الأقدم — طلبُ صاحب المنصّة؛ والمدينةُ مرشّحٌ لا ترتيب.
      supabase
        .from('stations')
        .select('*')
        .in('status', ['approved', 'suspended'])
        .order('created_at', { ascending: false }),
      supabase.from('ads').select('*').order('created_at', { ascending: false }),
      // **بلا هذا لا تعرف الإدارةُ أن أحداً ردّ** إلا إن صادف أن وصل إشعار.
      // والقائمةُ بشاراتها هي صندوقُ البريد عند ثمانٍ وعشرين محطة — فصفحةٌ
      // منفصلة تُبنى حين تكفّ القائمةُ عن الاتّساع في شاشة.
      supabase.from('station_unread').select('station_id, unread'),
    ]);
    supabase
      .from('subscriber_messages')
      .select('id', { count: 'exact', head: true })
      .eq('sender', 'user')
      .is('read_at', null)
      .then(({ count }) => setSubUnread(count ?? 0));
    setPending(st ?? []);
    setLive(ap ?? []);
    setAds(ad ?? []);
    setUnread(new Map((un ?? []).map((r) => [r.station_id as string, r.unread as number])));
  }, []);

  useEffect(() => {
    (async () => {
      // getSession reads the stored session and refreshes it when needed;
      // getUser is a round trip to the auth server, and when that request was
      // dropped this guard read it as "not signed in" and threw the admin back
      // to the login form they had just completed.
      const { data: sess } = await supabase.auth.getSession();
      const user = sess.session?.user;
      if (!user) {
        router.replace('/login');
        return;
      }
      // القفلُ بالبصمة أو الوجه — كما في لوحة المالك، وفي التطبيق وحده.
      if (await biometricLockEnabled()) {
        if (!(await verifyOwner())) {
          setLocked(true);
          return;
        }
      }
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      // **الفشلُ ليس رفضاً.** طلبٌ ساقطٌ كان يُقرأ `profile = null` فيُطبع
      // «هذه الصفحة للإدارة فقط» — أي تُتَّهم الجلسةُ بذنب الشبكة، وهو بعينه
      // ما كُتبت lib/fn.ts لإزالته.
      if (error) {
        setNetErr(readFailure(error));
        return;
      }

      if (profile?.role !== 'admin') {
        setAllowed(false);
        return;
      }
      setAllowed(true);
      // Tie this phone to the admin feed so complaints and new registrations
      // reach it. The token is written by NativePush, which runs before login
      // and therefore cannot know who is holding the device.
      const deviceToken = localStorage.getItem('device-token');
      if (deviceToken) {
        await supabase
          .from('device_tokens')
          .update({ is_admin: true })
          .eq('token', deviceToken);
      }
      setAdminId(user.id);
      load();
    })().catch((e) => {
      // وبلا هذا يبقى `allowed === null` أبداً، فمغزلٌ يدور بلا نصٍّ ولا زرّ.
      setNetErr(readFailure(e));
    });
  }, [router, load]);

  async function decide(id: string, status: 'approved' | 'rejected') {
    setPending((prev) => prev.filter((s) => s.id !== id));
    // الخطأُ كان يُبتلع: تُزال المحطةُ من القائمة ثمّ تعود بعد الجلب — «لم تتمّ
    // الموافقة!» بلا سبب. فيُقال السببُ، وتبقى في القائمة.
    // دالّةٌ للإدارة لا تحديثٌ مباشر: التحديثُ كان يخضع لسياساتٍ في القاعدة لا
    // يراها المستودع فيعود صفرَ صفوفٍ بصمت. والدالّةُ تُخطئ بصوت.
    const { error } = await supabase.rpc('admin_set_station_status', { p_id: id, p_status: status });
    if (error) {
      setNotice(`تعذّر ${status === 'approved' ? 'الاعتماد' : 'الرفض'}: ${error.message}`);
      load();
      return;
    }
    if (status === 'approved') {
      // Rebuild first and only announce if it was accepted. Announcing a
      // station whose page was never generated sends every subscriber to a 404.
      // الإبلاغ لا ينتظر البناء.
      //
      // كان مشروطاً بنجاحه خشيةَ أن يُرسَل الناس إلى صفحة محطة لم تُبنَ بعد.
      // لكن إشعار الاعتماد لا يذهب إلى الناس أصلاً: notify مع newStation يقصر
      // المستقبِلين على أجهزة المحطة نفسها، ووجهته /owner — وهي جزء من هيكل
      // التطبيق، موجودة دائماً مبنيةً كانت الصفحة أو لا.
      //
      // فربطُهما جعل مفتاح GitHub المعطّل يحجب اثنتي عشرة محطة عن معرفة أنها
      // اعتُمدت. البناء يفشل فيُقال لك، والمالك يُخبَر على أي حال.
      const [why, failed] = await Promise.all([rebuildSite(), announceStation(id)]);
      const parts = [
        why ? `تحديث الموقع فشل: ${why}` : null,
        failed ? String(failed) : null,
      ].filter(Boolean);
      if (parts.length) {
        setNotice(
          `المحطة اعتُمدت وصاحبها ${failed ? 'لم يُخبَر' : 'أُخبِر'}. ${parts.join(' · ')}`
        );
      }
    }
    load();
  }

  // A demo station is whatever is flagged is_demo — the same column the public
  // list, the station pages and the build all filter on. The old seed rows
  // predate that column and are still recognised by their fixed UUID prefix,
  // so cleanup covers both and can never catch a real owner's station.
  const DEMO_PREFIX = 'b0000000-0000-0000-0000-';
  const demoStations = live.filter((s) => s.is_demo || s.id.startsWith(DEMO_PREFIX));

  /** «معتمدة» تعني approved وحدها — في هذه اللوحة وفي الموقع سواء.
   *
   *  كان المتغيّر يُسمّى approved ويحمل approved + suspended، فورث كل عنوانٍ
   *  يقرأه الكذبة: صندوقان في هذه الصفحة نفسها مكتوبٌ عليهما «محطة معتمدة»،
   *  أحدهما يقول 19 والآخر 18 — لأن الثاني يقرأ من دالّة health التي تعدّ
   *  approved وحدها. والموقع يعرض 18، فبدا للمالك أن أرقام منصّته تتناقض.
   *
   *  والقائمة تبقى على الاثنتين — الموقوفة تُدار من هنا ولا تُدار من غيره —
   *  لكنها لا تُسمّى «المعتمدة». والعدد يحمل نطاقه في عنوانه. */
  const approvedOnly = live.filter((s) => s.status === 'approved');
  const suspended = live.filter((s) => s.status === 'suspended');

  async function removeStation(id: string, name: string) {
    // النصُّ كان يقول «لا يمكن التراجع» وكان صادقاً — فضاعت ثلاثُ محطات.
    // وصار يُنسَخ الصفُّ قبل محوه، فيُقال ما يقع: ما يعود وما لا يعود.
    if (
      !confirm(
        `حذف «${name}»؟

تُنسخ بياناتها ويمكن استرجاعها من «محطات محذوفة».
` +
          `لكن متابعيها والأجهزة المربوطة بها لا تعود.`
      )
    )
      return;
    setLive((prev) => prev.filter((s) => s.id !== id));
    setPending((prev) => prev.filter((s) => s.id !== id));
    await supabase.from('stations').delete().eq('id', id);
    load();
  }

  async function removeDemoStations() {
    if (!confirmDanger(`حذف ${demoStations.length} محطة تجريبية نهائياً؟`)) return;
    const ids = demoStations.map((s) => s.id);
    setLive((prev) => prev.filter((s) => !ids.includes(s.id)));
    await supabase.from('stations').delete().in('id', ids);
    load();
  }

  /** The applicant is the real owner of a station we already hold. Move that
   *  station onto their number and drop the duplicate request — the record,
   *  its products and its published link all survive. */
  async function takeover(existingId: string, request: Station) {
    if (!confirm(`نقل «${request.name}» القائمة إلى الرقم ${request.phone}؟`)) return;
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/station-phone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sess.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ stationId: existingId, phone: request.phone }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(out.error ?? 'تعذّر النقل');
      return;
    }
    await supabase.from('stations').delete().eq('id', request.id);
    alert(out.password ? `تم. كلمة المرور: ${out.password}` : 'تم النقل.');
    await load();
  }

  async function setKind(id: string, kind: StationKind) {
    setLive((prev) => prev.map((s) => (s.id === id ? { ...s, kind } : s)));
    await supabase.from('stations').update({ kind }).eq('id', id);
  }

  async function addAd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const { error } = await supabase.from('ads').insert({
      image_url: String(fd.get('image_url')),
      link_url: String(fd.get('link_url')),
      start_date: String(fd.get('start_date')),
      end_date: String(fd.get('end_date')),
    });
    if (!error) {
      form.reset();
      load();
    }
  }

  async function toggleAd(ad: Ad) {
    const show = (active: boolean) =>
      setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, active } : a)));
    show(!ad.active);
    haptic('light');
    const { ok, value } = await settle(`ad:${ad.id}`, !ad.active, ad.active, async (active) => {
      const { error } = await supabase.from('ads').update({ active }).eq('id', ad.id);
      return !error;
    });
    show(value);
    if (!ok) {
      haptic('error');
      alert('تعذّر الحفظ. تحقّق من الاتصال وأعد المحاولة.');
    }
  }

  if (netErr) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <h1 className="text-base font-bold">تعذّر فتح اللوحة</h1>
        <p className="mt-2 text-sm text-slate-500">{netErr}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="btn-ghost mt-5 px-6"
        >
          إعادة المحاولة
        </button>
      </main>
    );
  }

  if (locked) {
    // إعادةُ التحميل تُعيد الحارسَ من أوّله: البصمةُ (أو إطفاؤها) ثمّ الدورُ ثمّ الجلب.
    return <BiometricLockScreen title="لوحة الإدارة مقفلة" onUnlocked={() => window.location.reload()} />;
  }

  if (allowed === null) {
    return (
      <SkelPanel />
    );
  }

  if (!allowed) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
        <h1 className="text-base font-bold">هذه الصفحة للإدارة فقط</h1>
        <p className="mt-2 text-sm text-slate-500">لا تملك صلاحية الوصول لهذه اللوحة.</p>
        <a href="/" className="btn-ghost mt-5 px-6">
          العودة للرئيسية
        </a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pt-6" style={{ paddingBottom: 'calc(5rem + env(safe-area-inset-bottom))' }}>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-extrabold text-brand">لوحة الإدارة</h1>
          {/* «شاهد كمواطن» و«لوحة الفرع» صارا أيقونتين في الشبكة تحت. */}
          {tab !== 'stations' && (
            <button
              type="button"
              onClick={() => { setTab('stations'); window.scrollTo(0, 0); }}
              className="mt-0.5 text-[11px] font-bold text-brand-700"
            >
              ‹ الرئيسية
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={async () => {
            await supabase.auth.signOut();
            router.replace('/login');
          }}
          aria-label="تسجيل الخروج"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 text-slate-500"
        >
          <LogOutIcon />
        </button>
      </header>

      {/* Approval half-succeeding is the one failure the admin must not miss:
          the station is live in the database but has no page on the site. */}
      {notice && (
        <div className="mt-4 rounded-xl border border-traffic-red bg-red-50 p-3">
          <p className="text-xs leading-relaxed text-traffic-red">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="mt-2 text-[11px] font-bold text-traffic-red underline"
          >
            إخفاء
          </button>
        </div>
      )}

      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          { label: 'محطة معتمدة', value: approvedOnly.length },
          { label: 'طلب معلّق', value: pending.length, warn: pending.length > 0 },
          {
            label: suspended.length ? 'موقوفة' : 'مدينة فيها محطة',
            value: suspended.length || new Set(approvedOnly.map((s) => s.city)).size,
            warn: suspended.length > 0,
          },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl bg-brand-50 py-2.5 text-center">
            <p className={`text-lg font-extrabold leading-none ${stat.warn ? 'text-traffic-red' : 'text-brand-700'}`}>
              {stat.value}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* ── الأقسامُ أيقوناتٍ كشاشة الهاتف — على الرئيسية وحدَها ──────────
        *
        *  كانت أحدَ عشرَ تبويباً نصّيّاً في أربعة صفوفٍ ضيّقة. والشبكةُ نفسُها
        *  التي في لوحة المالك (`IconGrid`)، بطلب صاحب المنصّة. والرئيسيةُ هي
        *  قائمةُ المحطات؛ وما سواها يُفتح بأيقونته ويعود بـ«‹ الرئيسية». */}
      {tab === 'stations' && (
        <div className="mt-3">
          <IconGrid
            label="أقسام الإدارة"
            items={[
              { key: 'requests', label: 'الطلبات', icon: ListIcon, badge: pending.length, tone: pending.length ? 'red' : undefined, onClick: () => setTab('requests') },
              { key: 'messages', label: 'الرسائل', icon: MessageIcon, badge: totalUnread, onClick: () => setTab('messages') },
              { key: 'subscribers', label: 'المشتركون+', icon: UserIcon, badge: subUnread, tone: subUnread ? 'red' : undefined, onClick: () => setTab('subscribers') },
              { key: 'stories', label: 'الحالات', icon: InfoIcon, onClick: () => setTab('stories') },
              { key: 'wash', label: 'المغاسل', icon: CarIcon, onClick: () => setTab('wash') },
              { key: 'outreach', label: 'متابعة المحطات', icon: PhoneIcon, onClick: () => setTab('outreach') },
              { key: 'add', label: 'إضافة محطة', icon: PlusIcon, onClick: () => setTab('add') },
              { key: 'announce', label: 'الإشعارات', icon: BellRingIcon, onClick: () => setTab('announce') },
              { key: 'schedule', label: 'جدول الوقود', icon: CalendarIcon, onClick: () => setTab('schedule') },
              { key: 'stats', label: 'الإحصائيات', icon: ChartIcon, onClick: () => setTab('stats') },
              { key: 'ads', label: 'الإعلانات', icon: ImageIcon, onClick: () => setTab('ads') },
              { key: 'offers', label: 'العروض', icon: MegaphoneIcon, onClick: () => setTab('offers') },
              { key: 'reviews', label: 'التقييمات', icon: StarIcon, onClick: () => setTab('reviews') },
              { key: 'system', label: 'النظام', icon: SlidersIcon, onClick: () => setTab('system') },
              { key: 'branch', label: 'لوحة الفرع', icon: MapPinIcon, href: '/branch' },
              { key: 'citizen', label: 'شاهد كمواطن', icon: EyeIcon, href: '/?view=user' },
            ]}
          />
        </div>
      )}

      {tab === 'schedule' && (
        <div className="mt-4 space-y-4">
          {/* الاعتذارُ فوق التحكّم: من فتح هذا التبويبَ وقد تأخّر الجدولُ يريد
              أن يقول للناس شيئاً قبل أن يصحّح صفوفاً لم تصل بعد. */}
          <ScheduleNoticeAdmin />
          <ScheduleAdmin />
        </div>
      )}

      {tab === 'add' && adminId && (
        <div className="mt-4">
          <AdminStationForm adminId={adminId} onDone={load} />
        </div>
      )}

      {tab === 'announce' && (
        <div className="space-y-4">
          {/* تنبيهُ المنصّة أوّلاً: هو الذي يُطلب في لحظةٍ ضيّقة — دقائقُ قبل
              قطع الإنترنت — بينما خبرُ المحطة يحتمل التمهّل. */}
          <PlatformNotice />
          <StationAnnouncePanel />
          {/* بين الإنشاء والإدارة: ما جُدول ولم يخرج بعد — وهو النافذة الوحيدة
              التي يمكن فيها التراجع. */}
          <PendingAnnouncements />
          {/* الإدارة تحت الإنشاء: من أرسل خبراً هو من يتلقّى مكالمة المحطة
              بشأنه، فالشاشتان واحدة. */}
          <UnregisteredAdmin />
        </div>
      )}

      {tab === 'system' && <div className="mt-4"><BiometricLockToggle /></div>}
      {tab === 'system' && (
        <div className="mt-4">
          <AdminHealth />
          <MaintenanceSwitch />
          {/* بطاقةُ Wallet: تُفتح من الرابط لا من ملفٍّ مُرسَل — النوعُ يأتي
              من الخادم، وبدونه لا يعرفها الآيفون. */}
          <WalletPassCard />
          {/* قرارُ المحافظة تحت مفاتيح المنصّة: كلاهما رايةٌ تُقلب فتتبدّل
              الواجهةُ للناس كلِّهم، وكلاهما يمرّ بنشرٍ لا بلمسة. */}
          <RationSwitch />
          {/* ونمطُ الإرسال معها: رايةٌ ثالثةٌ تُقلب فيتبدّل ما يصل الناسَ —
              وموضعُها «النظام» لا «الإعلانات»، لأنّها سياسةٌ لا رسالة. */}
          <div className="mt-4">
            <QuietModeAdmin />
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="mt-4 space-y-4">
          {/* الجدول أولاً: هو ما يُفتح ليُنشر، والإحصائيات تُقرأ ولا تُصوَّر. */}
          <AvailabilityBoard />
          <AdminStats />
        </div>
      )}

      {tab === 'stations' && (
        <div className="mt-4 space-y-4">
          <div className="flex gap-2">
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث باسم المحطة"
              className="h-11 min-w-0 flex-1 rounded-xl border border-slate-200 px-3"
            />
            {/* المدنُ من القائمة نفسِها لا من قائمةٍ ثابتة: مدينةٌ بلا محطةٍ
                خيارٌ فارغ. */}
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              aria-label="المدينة"
              className="h-11 w-[9.5rem] shrink-0 rounded-xl border border-slate-200 bg-white px-2"
            >
              <option value="">كلّ المدن</option>
              {[...new Set(live.map((s) => s.city))].sort((a, b) => a.localeCompare(b, 'ar')).map((c) => (
                <option key={c} value={c}>
                  {c} ({live.filter((s) => s.city === c).length})
                </option>
              ))}
            </select>
          </div>
          <section className="card p-5">
            {/* «المحطات» لا «المعتمدة»: القائمة تحمل الموقوفة أيضاً لتُدار
                من هنا، وعنوانٌ يقول «المعتمدة» فوق عددٍ يشملها هو التناقض
                نفسه الذي أُصلح أعلاه. */}
            <h2 className="text-sm font-bold">المحطات ({live.length})</h2>
            <p className="mt-1 text-xs text-slate-400">
              {suspended.length
                ? `${approvedOnly.length} معتمدة تظهر للناس · ${suspended.length} موقوفة لا تظهر`
                : 'الأحدثُ أوّلاً · اضغط النوعَ لتبديله · الاسمُ يفتح صفحةَ المحطة'}
            </p>

            {demoStations.length > 0 && (
              <button
                type="button"
                onClick={removeDemoStations}
                className="btn mt-3 w-full border border-traffic-red bg-white text-traffic-red"
              >
                <XIcon className="h-4 w-4" />
                حذف المحطات التجريبية ({demoStations.length})
              </button>
            )}
            <ul className="mt-2">
              {live
                .filter((s) => !city || s.city === city)
                .filter(
                  (s) =>
                    !q.trim() ||
                    s.name.includes(q.trim()) ||
                    s.city.includes(q.trim()) ||
                    s.address.includes(q.trim())
                )
                .map((s) => (
                <li key={s.id} className="border-b border-slate-100 py-2.5 last:border-0">
                  {/* ── سطرٌ للاسم وسطرٌ للأفعال ───────────────────────────
                    *
                    *  «سهّل طريقة العرض» ثمّ «ضع حذف، مراسلة، زر اتصال، تعديل
                    *  بيانات، أرسل واتساب» — صاحبُ المنصّة. فالاسمُ والمدينةُ
                    *  والتاريخُ والنوعُ في سطر، والأفعالُ الخمسة أيقوناتٍ تحته
                    *  بحجمٍ يُضغط بالإبهام. */}
                  <div className="flex items-center gap-2">
                    <a href={`/admin/station/?id=${s.id}`} className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[13px] font-bold text-brand-700">
                        {s.name}
                        {!!unread.get(s.id) && (
                          <span className="shrink-0 rounded-full bg-traffic-red px-1.5 py-px text-[10px] font-extrabold text-white">
                            {unread.get(s.id)}
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {s.city} · سُجّلت{' '}
                        {new Intl.DateTimeFormat('ar-IQ', { timeZone: 'Asia/Baghdad', day: 'numeric', month: 'numeric' }).format(new Date(s.created_at))}
                        {s.status === 'suspended' && (
                          <span className="mr-1.5 font-bold text-traffic-red">⛔ موقوفة</span>
                        )}
                      </p>
                    </a>
                    <button
                      type="button"
                      onClick={() => setKind(s.id, s.kind === 'government' ? 'private' : 'government')}
                      title="اضغط لتبديل النوع"
                      className={`min-h-[32px] shrink-0 rounded-lg px-2.5 text-[11px] font-semibold ${KIND_STYLES[s.kind]}`}
                    >
                      {KIND_LABELS[s.kind]}
                    </button>
                  </div>
                  <div className="mt-1.5 grid grid-cols-5 gap-1">
                    {([
                      { key: 'call', label: 'اتصال', icon: PhoneIcon, href: `tel:${s.phone}` },
                      { key: 'chat', label: 'مراسلة', icon: MessageIcon, href: `/admin/station/?id=${s.id}#chat` },
                      { key: 'edit', label: 'تعديل', icon: SlidersIcon, href: `/admin/station/?id=${s.id}#edit` },
                      { key: 'wa', label: 'واتساب', icon: WhatsappIcon, href: whatsappLink(s.phone, s.contact_name ?? s.name), external: true },
                    ] as const).map((a) => (
                      <a
                        key={a.key}
                        href={a.href}
                        {...('external' in a && a.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                        className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg bg-brand-50 text-[10px] font-bold text-brand-800"
                      >
                        <a.icon className="h-4 w-4" />
                        {a.label}
                      </a>
                    ))}
                    <button
                      type="button"
                      onClick={() => removeStation(s.id, s.name)}
                      className="flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg bg-red-50 text-[10px] font-bold text-traffic-red"
                    >
                      <XIcon className="h-4 w-4" />
                      حذف
                    </button>
                  </div>
                </li>
                ))}
              {live.length === 0 && (
                <li className="text-sm text-slate-400">لا توجد محطات معتمدة بعد</li>
              )}
            </ul>
          </section>
        </div>
      )}

      {tab === 'requests' && (
        <div className="mt-4 space-y-3">
          {pending.length === 0 && (
            <p className="card p-6 text-center text-sm text-slate-400">لا توجد طلبات معلّقة</p>
          )}
          {pending.map((s) => (
            <article key={s.id} className="card p-4">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold">{s.name}</h2>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_STYLES[s.kind]}`}>
                  {KIND_LABELS[s.kind]}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-slate-500">
                {s.city} — {s.address}
              </p>
              {/* التاريخُ، والطلباتُ الأخرى بالاسم نفسه («الرحاب» ×5) — يُقرأ قبل أيّ زرّ. */}
              <p className="mt-0.5 text-[11px] text-slate-400">
                {new Date(s.created_at).toLocaleString('ar-IQ')}
                {(() => {
                  const dupes = pending.filter((o) => o.id !== s.id && normalizeName(o.name) === normalizeName(s.name)).length;
                  return dupes > 0 ? <b className="text-amber-800"> · ⚠ {dupes} طلبات أخرى بالاسم نفسه</b> : null;
                })()}
              </p>
              {findSimilar(s, live).map((m) => (
                <div key={m.id} className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <p className="text-xs font-extrabold text-amber-900">
                    {normalizeName(m.name) === normalizeName(s.name)
                      ? `⚠ الاسم يطابق محطةً معتمدة: ${m.name}`
                      : `يشبه محطة قائمة: ${m.name}`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-800">
                    {m.city} — {m.address} · <span dir="ltr">{m.phone}</span>
                  </p>
                  {/* رابطٌ لا زرّ: واتساب يُفتح من إيماءة المستخدم نفسِها، والرفضُ يمضي معه. */}
                  <a
                    href={whatsappFollowInstead(s.phone, s.contact_name, m.name, `https://muhta.online/station/${m.id}`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => decide(s.id, 'rejected')}
                    className="mt-2 flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-traffic-red bg-white px-3 text-xs font-extrabold text-traffic-red"
                  >
                    <WhatsappIcon className="h-4 w-4" />
                    رفض + واتساب: هذه المحطة موجودة، تابعها من هنا
                  </a>
                  <p className="mt-1 text-[10.5px] text-amber-700">يُرفض الطلب فوراً وتُفتح المحادثة والنصُّ جاهز.</p>
                  <button
                    type="button"
                    onClick={() => takeover(m.id, s)}
                    className="btn-ghost mt-2 w-full text-xs"
                  >
                    نقل «{m.name}» إلى هذا الشخص وحذف الطلب
                  </button>
                  <p className="mt-1 text-[11px] leading-relaxed text-amber-700">
                    تبقى المحطة ومنتجاتها ورابطها المنشور كما هي، ويتغيّر مالكها ورقمها فقط.
                  </p>
                </div>
              ))}
              <a
                href={whatsappLink(s.phone, s.contact_name)}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-semibold text-brand"
              >
                <WhatsappIcon className="h-4 w-4" />
                {s.contact_name || 'راسل المسؤول'}
                <span className="font-normal text-slate-400" dir="ltr">
                  {s.phone}
                </span>
              </a>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-brand"
              >
                <MapPinIcon className="h-4 w-4" />
                عرض الموقع على الخريطة
              </a>
              {/* **رسالتان جاهزتان قبل القرار.**
                  الاعتمادُ ليس زرَّين فقط — بينهما سؤال. وأكثرُ ما يُوقف
                  الطلبَ سببان: مقدِّمُه ليس من إدارة المحطة بل يريد إشعاراً،
                  أو دبّوسُه على غير محطته. فتُكتب الرسالتان مرّةً هنا بدل أن
                  تُعاد كتابتُهما مع كل طلب — وضغطةٌ واحدة تفتح المحادثة
                  والنصُّ فيها. */}
              {s.phone && (
                <div className="mt-2 grid gap-2">
                  {/* **وطلبٌ صُنع من حسابٍ يتيمٍ يُسأل قبل أن يُسأل عن صفته.**
                      تفاصيلُه لم تصل أصلاً — الاسمُ والعنوانُ والمسؤول — فسؤالُه
                      «هل أنت من إدارة المحطة؟» عن محطةٍ بلا اسمٍ لا معنى له.
                      والزرُّ يظهر لهذه وحدَها: طلبٌ عاديٌّ جاء كاملاً. */}
                  {/* و«يحوي» لا «يبدأ بـ»: `stations_guard` يُقحم «محطة » في صدر
                      كلّ اسمٍ لا يحويها، فصار الاسمُ «محطة ⚠️ تسجيل لم يكتمل».
                      قِيس على الصفوف الثمانية القائمة. */}
                  {s.name.includes('⚠️') && (
                    <a
                      href={whatsappRequestDetails(s.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400 bg-amber-50 px-3 text-xs font-extrabold text-amber-900"
                    >
                      <WhatsappIcon className="h-4 w-4" />
                      استلمنا طلبكم — اطلب التفاصيل
                    </a>
                  )}
                  <a
                    href={whatsappVerifyRole(s.phone, s.contact_name, s.name, s.city)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-brand bg-white px-3 text-xs font-extrabold text-brand-700"
                  >
                    <WhatsappIcon className="h-4 w-4" />
                    اسأله: هل أنت من إدارة المحطة؟
                  </a>
                  {metresToKnownFuel(s.lat, s.lng) > SUSPICIOUS_M && (
                    <a
                      href={whatsappVerifyLocation(s.phone, s.contact_name, s.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border-2 border-amber-400 bg-white px-3 text-xs font-extrabold text-amber-800"
                    >
                      <WhatsappIcon className="h-4 w-4" />
                      اسأله: هل الموقع على المحطة؟
                    </a>
                  )}
                </div>
              )}

              {/* **إشارةُ الموضع — إرشاديّةٌ كسابقتها.**
                  المشكلة المقيسة: أصحابُ محطاتٍ يسجّلون موضعهم هم. والمراجعُ
                  لا يكشفها من عنوانٍ نصّيٍّ معقول ودبّوسٍ لا يعرف حيَّه.
                  فيُقاس بُعدُ الدبّوس عن أقرب محطةِ وقودٍ تعرفها الخرائط
                  المفتوحة: وسيطُ المعتمدات 76 متراً، وعشرون من أربعٍ وعشرين
                  ضمن كيلومتر. فما جاوزه يُعرض للمراجع — ولا يُرفض تلقائياً:
                  أربعٌ صحيحةٌ جاوزته، ومنها محطتا القائم. */}
              {(() => {
                const d = metresToKnownFuel(s.lat, s.lng);
                if (d <= SUSPICIOUS_M) {
                  return (
                    <p className="mt-2 text-[11px] font-bold text-brand">
                      ✓ الموقع على بُعد {Math.round(d)} م من محطةِ وقودٍ معروفة في الخرائط.
                    </p>
                  );
                }
                return (
                  <div className="mt-2 rounded-xl border border-amber-400 bg-amber-50 p-3">
                    <p className="text-xs font-bold text-amber-900">
                      ⚠ لا محطةَ وقودٍ معروفة قرب هذا الموقع
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-amber-800">
                      أقربُ محطةٍ تعرفها الخرائط المفتوحة تبعد{' '}
                      <b>{d > 950 ? `${(d / 1000).toFixed(1)} كم` : `${Math.round(d)} م`}</b>.
                      قد يكون سجّل موقعه هو لا موقع محطته — تحقّق قبل الاعتماد.
                    </p>
                  </div>
                );
              })()}

              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => decide(s.id, 'approved')}
                  className="btn bg-brand text-white"
                >
                  <CheckIcon className="h-4 w-4" />
                  اعتماد كمحطة جديدة
                </button>
                <button
                  type="button"
                  onClick={() => decide(s.id, 'rejected')}
                  className="btn border border-traffic-red bg-white text-traffic-red"
                >
                  <XIcon className="h-4 w-4" />
                  رفض
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'offers' && <BroadcastPanel />}
      {tab === 'subscribers' && (
        <div className="mt-4">
          <SubscribersPanel onRead={load} />
        </div>
      )}
      {tab === 'outreach' && (
        <div className="mt-4">
          <OwnerOutreach />
        </div>
      )}
      {tab === 'stories' && (
        <div className="mt-4">
          <StoriesAdmin />
        </div>
      )}
      {tab === 'wash' && (
        <div className="mt-4">
          <WashAdmin />
        </div>
      )}
      {/* من بدأ التسجيل ولم يُكمله — فوق المحذوفات: كلاهما «ما ضاع ويُستعاد»،
          وهذا أعجلُ لأنّ صاحبَه ينتظر. */}
      {tab === 'stations' && <FailedRegistrations />}
      {tab === 'stations' && <DeletedStations />}

      {tab === 'messages' && <AdminThreads />}

      {tab === 'reviews' && <ReviewsPanel />}

      {tab === 'ads' && (
        <div className="mt-4 space-y-4">
          <form onSubmit={addAd} className="card space-y-3 p-5">
            <h2 className="text-sm font-bold">إضافة إعلان</h2>
            <div>
              <label htmlFor="image_url" className="label">
                رابط صورة الإعلان
              </label>
              <input
                id="image_url"
                name="image_url"
                type="url"
                required
                className="field"
                dir="ltr"
                placeholder="https://..."
              />
            </div>
            <div>
              <label htmlFor="link_url" className="label">
                رابط الوجهة
              </label>
              <input
                id="link_url"
                name="link_url"
                type="url"
                required
                className="field"
                dir="ltr"
                placeholder="https://..."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="start_date" className="label">
                  من تاريخ
                </label>
                <input id="start_date" name="start_date" type="date" required className="field" />
              </div>
              <div>
                <label htmlFor="end_date" className="label">
                  إلى تاريخ
                </label>
                <input id="end_date" name="end_date" type="date" required className="field" />
              </div>
            </div>
            <button type="submit" className="btn-primary w-full">
              إضافة
            </button>
          </form>

          <div className="space-y-3">
            {ads.map((ad) => (
              <article key={ad.id} className="card overflow-hidden">
                {/* admin-supplied URL, no optimization pipeline — plain img is right here */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={ad.image_url} alt="" className="h-24 w-full object-cover" />
                <div className="flex items-center justify-between p-3">
                  <span className="text-xs text-slate-500" dir="ltr">
                    {ad.start_date} → {ad.end_date}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleAd(ad)}
                    aria-pressed={ad.active}
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-semibold ${
                      ad.active ? 'bg-brand-100 text-brand' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ad.active ? 'مفعّل' : 'موقوف'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* أزرارٌ ثابتةٌ سفلية — «الطلبات | جدول الوقود | لوحة الفرع | الإشعارات |
          شاهد كمواطن» بترتيب صاحب المنصّة؛ شكلُ شريط الرئيسية نفسُه. */}
      <nav
        aria-label="أقسام سريعة"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white shadow-[0_-4px_20px_rgba(0,0,0,.07)]"
      >
        <div className="mx-auto grid max-w-md grid-cols-5">
          <DockTab label="الطلبات" active={tab === 'requests'} badge={pending.length} onClick={() => go('requests')}>
            <ListIcon className="h-5 w-5" />
          </DockTab>
          <DockTab label="جدول الوقود" active={tab === 'schedule'} onClick={() => go('schedule')}>
            <CalendarIcon className="h-5 w-5" />
          </DockTab>
          <DockTab label="لوحة الفرع" href="/branch" hero>
            <MapPinIcon className="h-6 w-6" />
          </DockTab>
          <DockTab label="الإشعارات" active={tab === 'announce'} onClick={() => go('announce')}>
            <BellRingIcon className="h-5 w-5" />
          </DockTab>
          <DockTab label="شاهد كمواطن" href="/?view=user">
            <EyeIcon className="h-5 w-5" />
          </DockTab>
        </div>
        <div style={{ height: 'env(safe-area-inset-bottom)' }} />
      </nav>
    </main>
  );
}
