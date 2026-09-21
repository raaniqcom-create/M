'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { PRODUCT_LABELS, PRODUCT_ORDER } from '@/lib/products';
import { StationLinkCard } from '@/components/StationLinkCard';
import { StationPoster } from '@/components/StationPoster';
import { AvailabilityPoster } from '@/components/AvailabilityPoster';
import { SpinnerIcon } from '@/components/icons';
import { OwnerMessagePreview } from '@/components/OwnerMessagePreview';
import { AdminStationManagers } from '@/components/AdminStationManagers';
import { StationChat } from '@/components/StationChat';
import { LocationField } from '@/components/LocationField';
import { WorkingHours } from '@/components/WorkingHours';
import { PLATFORM_CITIES } from '@/lib/cities';
import { KIND_LABELS, KINDS } from '@/lib/stationMeta';
import { announceStation, rebuildSite } from '@/lib/rebuild';
import { callFn } from '@/lib/fn';
import { normalizePhone } from '@/lib/phone';
import type { FuelProduct, Station, StationProduct, StationStatus } from '@/types/database';

type Complaint = {
  id: string;
  reason: string;
  note: string | null;
  created_at: string;
  resolved_at: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  pending: '⏳ بانتظار الموافقة',
  approved: '✅ معتمدة وظاهرة',
  rejected: '❌ مرفوضة',
  suspended: '⛔ موقوفة',
};

// A single static route reading ?id=, not /admin/station/[id]. The site is a
// static export, so a dynamic segment would need every station prerendered —
// and a station registered after the last build would 404 for the admin.
export default function AdminStationPage() {
  return (
    <Suspense fallback={<Center><SpinnerIcon className="h-6 w-6 text-brand" /></Center>}>
      <Panel />
    </Suspense>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-dvh items-center justify-center">{children}</main>;
}

function Panel() {
  const id = useSearchParams().get('id');
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [station, setStation] = useState<Station | null>(null);
  const [edit, setEdit] = useState({
    address: '',
    city: '',
    // اسمُ صاحب المحطة: يُعرض في المراسلة ويُنادى به، وكان يُكتب مرّةً عند
    // التسجيل ولا يُصحَّح أبداً — فيبقى اسمُ من سجّلها بعد أن تنتقل لغيره.
    contactName: '',
    kind: 'private' as Station['kind'],
    lat: null as number | null,
    lng: null as number | null,
  });
  const [editNote, setEditNote] = useState<string | null>(null);

  // Filled from the row, not kept in sync with it: an admin who half-edits a
  // field and then a realtime refresh lands should not lose what they typed.
  useEffect(() => {
    if (!station) return;
    setEdit({
      address: station.address ?? '',
      city: station.city ?? '',
      contactName: station.contact_name ?? '',
      kind: station.kind,
      lat: station.lat ?? null,
      lng: station.lng ?? null,
    });
  }, [station?.id]);
  const [products, setProducts] = useState<StationProduct[]>([]);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [newPhone, setNewPhone] = useState('');
  const [phoneNote, setPhoneNote] = useState<string | null>(null);
  const [sentAt, setSentAt] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    const [s, p, c] = await Promise.all([
      supabase.from('stations').select('*').eq('id', id).maybeSingle(),
      supabase.from('station_products').select('*').eq('station_id', id),
      supabase
        .from('complaints')
        .select('id, reason, note, created_at, resolved_at')
        .eq('station_id', id)
        .order('created_at', { ascending: false }),
    ]);
    const st = (s.data as Station) ?? null;
    setStation(st);
    // the edit box opens holding the current name, not an empty field
    if (st) setNameDraft(st.name);
    setProducts((p.data as StationProduct[]) ?? []);
    setComplaints((c.data as Complaint[]) ?? []);
  }, [id]);

  useEffect(() => {
    (async () => {
      // stored session, not a round trip — a dropped request must not read as
      // "not signed in"
      const { data: sess } = await supabase.auth.getSession();
      const user = sess.session?.user;
      if (!user) return setAllowed(false);
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();
      if (profile?.role !== 'admin') return setAllowed(false);
      setAllowed(true);
      await load();
    })();
  }, [load]);

  async function setAvailable(product: FuelProduct, next: boolean) {
    if (!station) return;
    setBusy(product);
    setProducts((prev) =>
      prev.map((p) => (p.product === product ? { ...p, is_available: next } : p))
    );
    // ── والإشعالُ يُصفّر موعدَ النفاد ──────────────────────────────────────
    //
    // كان هذا المسلكُ يكتب `is_available` و`updated_at` وحدَهما، وهو أحدُ
    // الخمسة التي يقول 20260903_runs_out_at.sql:21-28 إنّها **يجب** أن
    // تُصفّره. فصفٌّ يحمل موعدَ نفادٍ مضى يُشعَل من هنا، ثمّ يطفئه
    // `expire_run_outs` بعد خمس دقائق — «حاولت فتح حالة الوقود لم تتم».
    //
    // ومعه حارسٌ في القاعدة (20260929_runs_out_guard.sql) يمنعها في المسالك
    // كلِّها. وهذا يبقى: الشاشةُ لا تنتظر مُشغّلاً لتقول الصدق.
    const now = new Date().toISOString();
    const was = products.find((p) => p.product === product)?.is_available === true;
    const { error } = await supabase
      .from('station_products')
      .update({
        is_available: next,
        updated_at: now,
        // والانتقالُ من التوفّر نفادٌ — كما في لوحة المالك.
        ...(next ? { runs_out_at: null } : was ? { runs_out_at: now } : {}),
      })
      .eq('station_id', station.id)
      .eq('product', product);

    if (error) {
      // never let the switch claim something the database refused
      setProducts((prev) =>
        prev.map((p) => (p.product === product ? { ...p, is_available: !next } : p))
      );
      setBusy(null);
      return;
    }

    setBusy(null);
  }

  /** The alert is a separate, deliberate act. Flipping five switches is one
   *  delivery, not five events — and a driver who gets five buzzes in ten
   *  seconds deletes the app, which costs us every alert after this one. */
  async function announce() {
    if (!station) return;
    const available = products.filter((p) => p.is_available).map((p) => p.product);
    if (!available.length) return;
    setBusy('announce');
    const { data: sess } = await supabase.auth.getSession();
    await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/notify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${sess.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ stationId: station.id, products: available }),
    })
      // الحالة تُفحص قبل أن يُختم «أُرسل».
      //
      // كان .catch وحده، وfetch لا ترمي على 401 ولا 409 ولا 502 — فاللوحة
      // كانت تختم الإرسال على كل رفضٍ من الخادم، بما فيه الـ502 التي أُضيفت
      // خصّيصاً لتقول «لم يصل أحد». أي أن اللوحة كانت عمياء عن العطل نفسه
      // الذي استغرق البحث عنه تسعاً وثلاثين ساعة.
      .then(async (r) => {
        if (r.ok) {
          setSentAt(new Date().toISOString());
          return;
        }
        const said = (await r.json().catch(() => null)) as { error?: string } | null;
        setPhoneNote(said?.error ?? `تعذّر إرسال الإشعار (${r.status}). لم يصل المشتركين.`);
      })
      .catch(() => setPhoneNote('انقطع الاتصال — لم نتأكّد من وصول الإشعار.'));
    setBusy(null);
  }

  /** Corrects a name typed wrong at registration.
   *
   *  Only the name. The slug stays as generated, so the link the owner may
   *  already have printed on a sign or sent to their followers keeps working —
   *  stations_guard() only builds a slug when there is none, never on rename.
   *
   *  The site is a static export, so the rebuild is part of the edit rather
   *  than an afterthought: without it the station's own page keeps showing the
   *  wrong name until something else triggers a build. */
  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (!station) return;
    const next = nameDraft.trim();
    if (!next) return setPhoneNote('اكتب اسم المحطة.');
    if (next === station.name) return setEditingName(false);

    setBusy('name');
    const { error } = await supabase.from('stations').update({ name: next }).eq('id', station.id);
    if (error) {
      setBusy(null);
      setPhoneNote(`تعذّر الحفظ: ${error.message}`);
      return;
    }
    setStation({ ...station, name: next });
    setEditingName(false);

    const why = await rebuildSite();
    setBusy(null);
    setPhoneNote(
      why
        ? `حُفظ الاسم، لكن تحديث الموقع فشل: ${why} — صفحة المحطة ستحمل الاسم القديم حتى البناء التالي.`
        : 'حُفظ الاسم، ويُحدَّث على الموقع خلال دقيقتين.'
    );
  }

  async function setStatus(status: StationStatus) {
    if (!station) return;
    setBusy('status');
    // الدالّةُ نفسُها التي تعتمد من قائمة الطلبات — انظر admin_set_station_status.
    const { error } = await supabase.rpc('admin_set_station_status', { p_id: station.id, p_status: status });
    if (error) {
      setPhoneNote(`تعذّر تغيير الحالة: ${error.message}`);
      setBusy(null);
      return;
    }
    // A newly approved station has no page until the site is rebuilt, so the
    // announcement waits for the rebuild rather than racing it to a 404.
    if (status === 'approved') {
      // الإبلاغ لا ينتظر البناء.
      //
      // كان مشروطاً بنجاحه خشيةَ أن يُرسَل الناس إلى صفحة محطة لم تُبنَ بعد.
      // لكن إشعار الاعتماد لا يذهب إلى الناس أصلاً: notify مع newStation يقصر
      // المستقبِلين على أجهزة المحطة نفسها، ووجهته /owner — وهي جزء من هيكل
      // التطبيق، موجودة دائماً مبنيةً كانت الصفحة أو لا.
      //
      // فربطُهما جعل مفتاح GitHub المعطّل يحجب اثنتي عشرة محطة عن معرفة أنها
      // اعتُمدت. البناء يفشل فيُقال لك، والمالك يُخبَر على أي حال.
      const [why, failed] = await Promise.all([rebuildSite(), announceStation(station.id)]);
      const parts = [
        why ? `تحديث الموقع فشل: ${why}` : null,
        failed ? String(failed) : null,
      ].filter(Boolean);
      if (parts.length) {
        setPhoneNote(
          `المحطة اعتُمدت وصاحبها ${failed ? 'لم يُخبَر' : 'أُخبِر'}. ${parts.join(' · ')}`
        );
      }
    }
    setStation({ ...station, status });
    setBusy(null);
  }

  /** Hands the station to its real owner's number. Approval happens after you
   *  have spoken to them, so this is deliberately a separate, explicit act. */
  async function saveEdit() {
    if (!station) return;
    // A station without a pin is a station nobody can drive to, and the type
    // says so. Refuse rather than write a half-station.
    if (edit.lat == null || edit.lng == null) {
      return setEditNote('حدّد موقع المحطة على الخريطة قبل الحفظ.');
    }
    if (!edit.address.trim()) {
      return setEditNote('العنوان مطلوب.');
    }
    setBusy('edit');
    setEditNote(null);
    const patch = {
      address: edit.address.trim(),
      city: edit.city,
      contact_name: edit.contactName.trim(),
      kind: edit.kind,
      lat: edit.lat,
      lng: edit.lng,
    };
    const { error } = await supabase.from('stations').update(patch).eq('id', station.id);
    setBusy(null);
    if (error) return setEditNote('تعذّر الحفظ: ' + error.message);
    setStation({ ...station, ...patch });
    // The station's page is a prerendered file carrying its address and pin;
    // without this the correction is only visible to whoever made it.
    const why = await rebuildSite();
    setEditNote(
      why
        ? 'حُفظت البيانات، لكن إعادة بناء الموقع تعذّرت: ' + why
        : 'حُفظت. تظهر على الموقع خلال نحو دقيقتين.'
    );
  }

  /** كلمةُ سرٍّ جديدة لصاحب المحطة — تُعرض مرّةً واحدة ولا تُحفظ. */
  const [issued, setIssued] = useState<{ phone: string; password: string } | null>(null);
  const [pwNote, setPwNote] = useState<string | null>(null);

  async function resetOwnerPassword() {
    if (!station) return;
    if (
      !confirm(
        `كلمة سرّ جديدة لصاحب «${station.name}» (${station.phone})؟\n\nتُبطل كلمته الحالية فوراً. لا تفعلها إلا بطلبه هو.`
      )
    )
      return;
    setBusy('pw');
    setPwNote(null);
    const r = await callFn<{ phone: string; password: string }>('station-phone', {
      action: 'password',
      stationId: station.id,
    });
    setBusy(null);
    if (!r.ok || !r.data) return setPwNote(r.error ?? 'تعذّر إصدار كلمة السرّ');
    setIssued(r.data);
  }

  async function movePhone() {
    if (!station) return;
    setBusy('phone');
    setPhoneNote(null);
    const { data: sess } = await supabase.auth.getSession();
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/station-phone`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sess.session?.access_token ?? ''}`,
      },
      body: JSON.stringify({ stationId: station.id, phone: newPhone }),
    });
    const out = await res.json().catch(() => ({}));
    setBusy(null);
    if (!res.ok) return setPhoneNote(out.error ?? 'تعذّر التغيير');
    // ولا منعَ بعد اليوم، فيُقال ما وقع: النقلُ لا يُردّ لأنّ الرقمَ عليه
    // محطةٌ أخرى — لكنّ لوحةَ ذلك الحساب تعرض واحدةً (الأقدم)، فالثانيةُ
    // تبقى على الموقع ولا يديرها صاحبُها. وهذا يُقرأ الآن لا يُكتشف بعد شهر.
    const also = out.alsoOwns
      ? `\n⚠️ وهذا الرقم عليه «${out.alsoOwns}» أيضاً — لوحتُه تعرض محطةً واحدة، فالأخرى لا يديرها.`
      : '';
    setPhoneNote(
      out.noop
        ? `المحطة على هذا الرقم وحسابه أصلاً — لم يتغيّر شيء.`
        : (out.password
            ? `تم. الدخول: ${out.phone} · كلمة المرور: ${out.password}`
            : `تم. الرقم ${out.phone} له حساب سابق، يدخل بكلمة مروره المعروفة.`) + also
    );
    setNewPhone('');
    await load();
  }

  async function resolve(cid: string) {
    await supabase
      .from('complaints')
      .update({ resolved_at: new Date().toISOString() })
      .eq('id', cid);
    await load();
  }

  if (allowed === null) return <Center><SpinnerIcon className="h-6 w-6 text-brand" /></Center>;
  if (!allowed)
    return (
      <Center>
        <div className="px-6 text-center">
          <p className="text-sm font-medium text-slate-600">هذه الصفحة للإدارة فقط.</p>
          <a href="/login" className="btn-primary mt-4 px-6">تسجيل الدخول</a>
        </div>
      </Center>
    );
  if (!station)
    return (
      <Center>
        <div className="px-6 text-center">
          <p className="text-sm font-medium text-slate-600">المحطة غير موجودة.</p>
          <a href="/admin" className="btn-ghost mt-4 px-6">رجوع للوحة</a>
        </div>
      </Center>
    );

  const open = complaints.filter((c) => !c.resolved_at);

  return (
    <main className="mx-auto max-w-md space-y-4 px-4 pb-16 pt-6">
      <header>
        <a href="/admin" className="text-xs font-bold text-brand-700">← لوحة الإدارة</a>

        {editingName ? (
          <form
            onSubmit={saveName}
            className="mt-1 rounded-xl border-2 border-brand bg-white p-3"
          >
            <label htmlFor="st-name" className="label">اسم المحطة</label>
            <input
              id="st-name"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              className="field"
              autoFocus
            />
            {/* The slug is generated once, at registration, and never from a
                later rename — so a corrected name keeps the link its owner has
                already published. Saying so here stops the admin hesitating. */}
            <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
              الرابط لا يتغيّر: <span dir="ltr">muhta.online/{station.slug}</span> يبقى كما هو،
              فما شاركه صاحب المحطة يظلّ يعمل.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="submit" disabled={busy === 'name'} className="btn-primary disabled:opacity-60">
                {busy === 'name' ? <SpinnerIcon className="mx-auto h-5 w-5" /> : 'حفظ'}
              </button>
              <button
                type="button"
                onClick={() => { setEditingName(false); setNameDraft(station.name); }}
                className="btn-ghost"
              >
                إلغاء
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-1 flex items-start justify-between gap-2">
            <h1 className="text-lg font-extrabold">{station.name}</h1>
            <button
              type="button"
              onClick={() => setEditingName(true)}
              className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-brand-700"
            >
              تعديل الاسم
            </button>
          </div>
        )}
        <p className="text-sm text-slate-500">{station.city} — {station.address}</p>
        <p className="mt-1 text-xs font-bold text-slate-600">
          {STATUS_LABEL[station.status] ?? station.status} · ☎️ {station.phone}
        </p>
      </header>

      <section className="card p-5">
        <h2 className="text-sm font-bold">حالة المحطة</h2>
        <p className="mt-1 text-xs text-slate-400">
          الإيقاف يخفيها عن المستخدمين فوراً دون حذف بياناتها — للمحطة التي لا تحدّث حالتها.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {station.status !== 'approved' && (
            <button type="button" disabled={busy === 'status'} onClick={() => setStatus('approved')} className="btn-primary">
              تفعيل
            </button>
          )}
          {station.status !== 'suspended' && (
            <button
              type="button"
              disabled={busy === 'status'}
              onClick={() => setStatus('suspended' as StationStatus)}
              className="btn-ghost text-traffic-red"
            >
              إيقاف المحطة
            </button>
          )}
          {/* The slug page is the one drivers actually reach. The /station/<id>
              route is only prerendered for approved, non-demo stations, so
              linking to it blindly hands the admin a 404. */}
          {station.slug && station.status === 'approved' ? (
            <a href={`/${station.slug}`} className="btn-ghost col-span-2">
              معاينة كما يراها المستخدم
            </a>
          ) : (
            <p className="col-span-2 rounded-xl bg-slate-50 px-3 py-2.5 text-center text-xs text-slate-500">
              {station.status !== 'approved'
                ? 'لا معاينة قبل الاعتماد — المحطة غير منشورة بعد.'
                : 'اضبط رابطاً مختصراً في الأسفل لتظهر صفحتها العامة.'}
            </p>
          )}
        </div>
      </section>

      {/* ما نقوله بجوار ما سيقوله النظام: الإدارةُ ترى تذكيراتِ اليوم قبل
          أن تكتب، فلا تُعيد ما قيل ولا تناقضه. */}
      {/* مرساةٌ يقفز إليها زرُّ «مراسلة» في قائمة المحطات. */}
      <div id="chat">
        <StationChat
          stationId={station.id}
          as="admin"
          phone={station.phone}
          name={station.contact_name}
        />
      </div>

      <OwnerMessagePreview stationId={station.id} phone={station.phone} />

      {/* Full station editing, for the admin only.
       *
       *  A station rang to say its pin was in the wrong place and there was
       *  nothing anyone could do about it: the admin could rename a station and
       *  move it to another phone, but not correct its address, its city, its
       *  hours, or the map pin drivers actually navigate by. The owner cannot
       *  either — that is deliberate, since these are the fields people drive
       *  on — so a wrong pin had no route to being fixed at all. */}
      <section id="edit" className="card mt-4 p-5">
        <h2 className="text-sm font-bold">تعديل بيانات المحطة</h2>
        <p className="mt-1 text-xs text-slate-400">
          العنوان والمدينة واسم صاحبها والموقع وأوقات العمل. الموقع هو ما يقود
          الناس إليها، فتغييره يُعيد بناء الموقع تلقائياً.
        </p>

        <label className="mt-4 block">
          <span className="text-xs font-bold text-slate-600">العنوان</span>
          <input
            value={edit.address}
            onChange={(e) => setEdit({ ...edit, address: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base"
          />
        </label>

        <label className="mt-3 block">
          <span className="text-xs font-bold text-slate-600">المدينة</span>
          <select
            value={edit.city}
            onChange={(e) => setEdit({ ...edit, city: e.target.value })}
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base"
          >
            {PLATFORM_CITIES.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="mt-3 block">
          <span className="text-xs font-bold text-slate-600">اسم صاحب المحطة</span>
          <input
            value={edit.contactName}
            onChange={(e) => setEdit({ ...edit, contactName: e.target.value })}
            placeholder="الاسم الذي يُنادى به"
            className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base"
          />
          <span className="mt-1 block text-[11px] text-slate-400">
            يظهر في المراسلة ولا يظهر للمستخدمين. وينتقل مع المحطة إن نُقلت، فيُصحَّح هنا.
          </span>
        </label>

        <p className="mt-3 text-xs font-bold text-slate-600">النوع</p>
        <div className="mt-1 flex gap-2">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setEdit({ ...edit, kind: k })}
              aria-pressed={edit.kind === k}
              className={`min-h-[40px] flex-1 rounded-xl border text-xs font-bold ${
                edit.kind === k
                  ? 'border-brand bg-brand-50 text-brand'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>

        <p className="mt-4 text-xs font-bold text-slate-600">موقع المحطة على الخريطة</p>
        <LocationField
          coords={edit.lat != null && edit.lng != null ? { lat: edit.lat, lng: edit.lng } : null}
          onChange={(c) => setEdit({ ...edit, lat: c?.lat ?? null, lng: c?.lng ?? null })}
          city={edit.city}
        />

        <button
          type="button"
          disabled={busy === 'edit'}
          onClick={saveEdit}
          className="btn-primary mt-4 w-full"
        >
          {busy === 'edit' && <SpinnerIcon className="h-4 w-4" />}
          حفظ التعديلات
        </button>
        {editNote && (
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            {editNote}
          </p>
        )}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-bold text-slate-600">أوقات العمل</p>
          <WorkingHours station={station} onChange={(patch) => setStation({ ...station, ...patch })} />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold">رقم المحطة الأساسي</h2>
        <p className="mt-1 text-xs text-slate-400">
          هذا الرقم يظهر للمستخدمين وهو اسم دخول صاحب المحطة معاً. تغييره ينقل ملكية اللوحة
          إلى الرقم الجديد. وإن كانت المحطة باسمك ورقمُها رقمُ صاحبها، اكتب الرقم نفسه لتعود
          إلى حسابه.
        </p>
        <p className="mt-2 text-xs font-bold text-slate-600" dir="ltr">{station.phone}</p>

        {/* The admin can override either way: an owner who hid the number and
            then asks for it back by phone should not have to find the toggle. */}
        <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3">
          <input
            type="checkbox"
            checked={!!station.phone_hidden}
            onChange={async () => {
              const next = !station.phone_hidden;
              setStation({ ...station, phone_hidden: next });
              await supabase.from('stations').update({ phone_hidden: next }).eq('id', station.id);
              // baked into the prerendered pages; without this it stays readable
              rebuildSite();
            }}
            className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
          />
          <span className="text-xs leading-relaxed text-slate-600">
            <b>مخفي عن الناس</b>
            <span className="mt-1 block text-slate-500">
              يختفي زر الاتصال من التطبيق والبوتات، ويبقى الرقم هنا وفي كل شاشات
              الإدارة. لا يتغيّر اسم دخول المالك.
            </span>
          </span>
        </label>
        <input
          type="tel"
          inputMode="numeric"
          dir="ltr"
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
          placeholder="07XXXXXXXXX"
          className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-base"
        />
        <button
          type="button"
          disabled={busy === 'phone' || newPhone.replace(/\D/g, '').length < 10}
          onClick={movePhone}
          className="btn-ghost mt-2 w-full"
        >
          نقل المحطة إلى هذا الرقم
        </button>
        {phoneNote && (
          <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            {phoneNote}
          </p>
        )}

        {/* «تعديل كلمة السرّ … بسهولة» — بطلب الإدارة وحدَها؛ لا تدويرَ تلقائيّاً. */}
        <div className="mt-5 border-t border-slate-100 pt-4">
          <p className="text-xs font-bold text-slate-600">كلمة سرّ صاحب المحطة</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            لمن نسي كلمته وطلبها. تُصدر كلمةٌ عشوائية تُعرض هنا مرّةً واحدة ولا تُحفظ، وتُبطل
            القديمة فوراً — فلا تُصدرها إلا بطلبه. ويستطيع تغييرها بعد الدخول من «كلمة المرور» في لوحته.
          </p>
          <button
            type="button"
            disabled={busy === 'pw'}
            onClick={resetOwnerPassword}
            className="btn-ghost mt-2 w-full"
          >
            {busy === 'pw' ? <SpinnerIcon className="mx-auto h-5 w-5" /> : 'كلمة سرّ جديدة لصاحب المحطة'}
          </button>
          {pwNote && (
            <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">{pwNote}</p>
          )}
          {issued &&
            (() => {
              const msg =
                `المحطة التقنية — بيانات دخول «${station.name}»\n` +
                `اسم الدخول: ${issued.phone}\n` +
                `كلمة المرور: ${issued.password}\n` +
                `الدخول من: https://muhta.online/login\n` +
                `غيّرها بعد أوّل دخول من «كلمة المرور» في لوحتك.`;
              return (
                <div className="mt-3 rounded-xl border border-brand-100 bg-brand-50 p-4">
                  <p className="text-xs font-bold text-brand-900">كلمة السرّ الجديدة — تُعرض مرّةً واحدة</p>
                  <dl className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[11px] text-slate-500">اسم الدخول</dt>
                      <dd dir="ltr" className="font-mono text-sm font-bold tracking-wide text-slate-800">{issued.phone}</dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-[11px] text-slate-500">كلمة المرور</dt>
                      <dd dir="ltr" className="font-mono text-sm font-bold tracking-wide text-slate-800">{issued.password}</dd>
                    </div>
                  </dl>
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void navigator.clipboard.writeText(msg)}
                      className="btn-ghost px-2 text-xs"
                    >
                      نسخ البيانات
                    </button>
                    <a
                      href={`https://wa.me/964${normalizePhone(issued.phone)}?text=${encodeURIComponent(msg)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-primary px-2 text-xs"
                    >
                      إرسال عبر واتساب
                    </a>
                    <button type="button" onClick={() => setIssued(null)} className="btn-ghost px-2 text-xs">
                      إخفاء
                    </button>
                  </div>
                  <p className="mt-2 text-[10.5px] text-slate-500">لا تُحفظ هنا. إن ضاعت فاطلب واحدة جديدة.</p>
                </div>
              );
            })()}
        </div>
      </section>

      <AdminStationManagers
        stationId={station.id}
        stationName={station.name}
        ownerId={station.owner_id}
        stationPhone={station.phone}
      />

      <section className="card p-5">
        <h2 className="text-sm font-bold">توفر الوقود</h2>
        <p className="mt-1 text-xs text-slate-400">
          فعّل ما هو متوفر، ثم أرسل إشعاراً واحداً بكل المنتجات.
        </p>
        <ul className="mt-2 divide-y divide-slate-100">
          {PRODUCT_ORDER.map((product) => {
            const row = products.find((p) => p.product === product);
            const on = Boolean(row?.is_available);
            return (
              <li key={product} className="flex items-center justify-between py-2.5">
                <span className="text-sm font-semibold text-slate-700">{PRODUCT_LABELS[product]}</span>
                <button
                  type="button"
                  disabled={!row || busy === product}
                  aria-pressed={on}
                  onClick={() => setAvailable(product, !on)}
                  className={`h-7 w-12 rounded-full p-0.5 transition-colors duration-200 ${
                    on ? 'bg-brand' : 'bg-slate-300'
                  } disabled:opacity-40`}
                >
                  <span
                    className={`block h-6 w-6 rounded-full bg-white transition-transform duration-200 ${
                      on ? '-translate-x-5' : ''
                    }`}
                  />
                </button>
              </li>
            );
          })}
        </ul>

        <button
          type="button"
          onClick={announce}
          disabled={busy === 'announce' || !products.some((p) => p.is_available)}
          className="btn-primary mt-4 w-full disabled:opacity-40"
        >
          {busy === 'announce' ? 'جارٍ الإرسال…' : 'إرسال إشعار واحد للمتابعين'}
        </button>
        {sentAt && (
          <p className="mt-2 text-center text-xs font-semibold text-brand">
            تم إرسال الإشعار.
          </p>
        )}
      </section>

      <section className="card p-5">
        <h2 className="text-sm font-bold">الشكاوى {open.length > 0 && `(${open.length})`}</h2>
        {complaints.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">لا توجد شكاوى على هذه المحطة.</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {complaints.map((c) => (
              <li key={c.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className={`text-sm font-semibold ${c.resolved_at ? 'text-slate-400 line-through' : 'text-slate-700'}`}>
                      {c.reason}
                    </p>
                    {c.note && <p className="mt-0.5 text-xs text-slate-500">{c.note}</p>}
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {new Intl.DateTimeFormat('ar-IQ', {
                        timeZone: 'Asia/Baghdad',
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(c.created_at))}
                    </p>
                  </div>
                  {!c.resolved_at && (
                    <button type="button" onClick={() => resolve(c.id)} className="shrink-0 text-xs font-bold text-brand-700">
                      تمّت المعالجة
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <StationLinkCard
        stationId={station.id}
        name={station.name}
        slug={station.slug}
        onSlugChange={(slug) => setStation({ ...station, slug })}
      />

      <StationPoster key={station.slug ?? 'none'} name={station.name} slug={station.slug} />

      <AvailabilityPoster
        name={station.name}
        slug={station.slug}
        products={products.filter((p) => p.is_available).map((p) => p.product)}
      />
    </main>
  );
}
