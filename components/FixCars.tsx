'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { VEHICLE_CLASS, loadVehicles, maskPlate, vehicleLabel, type FixVehicle } from '@/lib/fix';
import { FixAuth } from './FixAuth';
import { Sheet } from './Sheet';
import { PlusIcon, SpinnerIcon, VehicleIcon, XIcon } from './icons';

/** «سياراتي» — تسجيلٌ اختياريٌّ يختصر الطلب.
 *
 *  ── واللوحةُ اختياريّةٌ وتُعرض مقنّعة ──────────────────────────────────
 *
 *  رقمُ اللوحة يعرّف صاحبَه تعريفاً تامّاً في العراق، ولا تحتاجه خدمةُ سطحةٍ
 *  لتصل. فهو اختياريٌّ (بند ٦.٧)، ولا يظهر كاملاً إلّا لصاحبه: البطاقةُ
 *  تعرض آخرَ رقمين، والمزوّدُ لا يراه أصلاً — لقطةُ السيارة في الطلب نصٌّ
 *  يكتبه صاحبُها (`vehicle_text`) لا صفٌّ من هذا الجدول.
 */
const EMPTY = {
  nickname: '', make: '', model: '', year: '', color: '',
  plate_gov: '', plate_no: '', class: 'sedan', notes: '',
};

export function FixCars() {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [cars, setCars] = useState<FixVehicle[] | null>(null);
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = () => loadVehicles().then(setCars);

  useEffect(() => {
    let alive = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      setSignedIn(!!data.session);
      if (data.session) await refresh();
      else setCars([]);
    })();
    return () => { alive = false; };
  }, []);

  async function save() {
    if (!form) return;
    setBusy(true);
    setError(null);
    const { data: sess } = await supabase.auth.getSession();
    const uid = sess.session?.user.id;
    if (!uid) { setBusy(false); return setError('سجّل دخولك أول'); }

    const row = {
      owner_id: uid,
      nickname: form.nickname.trim() || null,
      make: form.make.trim() || null,
      model: form.model.trim() || null,
      year: form.year ? Number(form.year) : null,
      color: form.color.trim() || null,
      plate_gov: form.plate_gov.trim() || null,
      plate_no: form.plate_no.trim() || null,
      class: form.class,
      notes: form.notes.trim() || null,
      // أوّلُ سيّارةٍ هي الافتراضيّة بلا سؤال — سؤالٌ لا جوابَ له إلّا واحد.
      is_default: !editing && !(cars ?? []).length,
    };
    const { error: e } = editing
      ? await supabase.from('fix_vehicles').update(row).eq('id', editing)
      : await supabase.from('fix_vehicles').insert(row);
    setBusy(false);
    if (e) return setError(e.message);
    setForm(null);
    setEditing(null);
    await refresh();
  }

  async function remove(id: string) {
    // والحذفُ لا يُفرغ طلباً قديماً: `fix_requests.vehicle_id` يصير null،
    // و`vehicle_text` لقطةٌ كُتبت وقتَ الطلب فتبقى كما هي.
    await supabase.from('fix_vehicles').delete().eq('id', id);
    await refresh();
  }

  async function makeDefault(id: string) {
    await supabase.from('fix_vehicles').update({ is_default: false }).neq('id', id);
    await supabase.from('fix_vehicles').update({ is_default: true }).eq('id', id);
    await refresh();
  }

  if (signedIn === null || cars === null) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <SpinnerIcon className="h-7 w-7 text-brand" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-md px-4 pb-10 pt-4">
        <Head />
        <FixAuth
          note="سجّل حتى تحفظ سياراتك وتشوف طلباتك."
          onDone={() => { setSignedIn(true); void refresh(); }}
        />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-10 pt-4">
      <Head />

      {cars.length ? (
        <ul className="space-y-2">
          {cars.map((v) => (
            <li key={v.id} className="card flex items-center gap-3 p-3">
              <span className="rounded-xl bg-brand-50 p-2 text-brand">
                <VehicleIcon className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-800">
                  {vehicleLabel(v)}
                  {v.is_default ? (
                    <span className="mr-1.5 rounded-full bg-brand-50 px-1.5 py-px text-[9.5px] font-bold text-brand-700">
                      الافتراضية
                    </span>
                  ) : null}
                </span>
                <span className="block truncate text-[11px] text-slate-500">
                  {VEHICLE_CLASS[v.class]}
                  {v.color ? ` · ${v.color}` : ''}
                  {v.plate_no ? ` · ${maskPlate(v.plate_gov, v.plate_no)}` : ''}
                </span>
              </span>
              <span className="flex shrink-0 gap-1">
                {!v.is_default ? (
                  <button
                    type="button"
                    onClick={() => void makeDefault(v.id)}
                    className="min-h-[36px] rounded-lg px-2 text-[11px] font-semibold text-brand-700"
                  >
                    افتراضية
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setEditing(v.id);
                    setForm({
                      nickname: v.nickname ?? '', make: v.make ?? '', model: v.model ?? '',
                      year: v.year ? String(v.year) : '', color: v.color ?? '',
                      plate_gov: v.plate_gov ?? '', plate_no: v.plate_no ?? '',
                      class: v.class, notes: v.notes ?? '',
                    });
                  }}
                  className="min-h-[36px] rounded-lg px-2 text-[11px] font-semibold text-slate-600"
                >
                  تعديل
                </button>
                <button
                  type="button"
                  onClick={() => void remove(v.id)}
                  aria-label="حذف"
                  className="flex min-h-[36px] w-8 items-center justify-center rounded-lg text-slate-400"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="card p-6 text-center">
          <div className="mx-auto w-fit rounded-2xl bg-slate-100 p-4 text-slate-400">
            <VehicleIcon className="h-8 w-8" />
          </div>
          <p className="mt-3 text-sm font-bold text-slate-700">بعد ما سجّلت سيارة</p>
          <p className="mt-1 text-[11.5px] text-slate-500">
            سجّلها مرة وحدة، وبعدها طلبك يصير أسرع.
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => { setEditing(null); setForm({ ...EMPTY }); }}
        className="btn-primary mt-4 w-full"
      >
        <PlusIcon className="h-4 w-4" />
        أضف سيارة
      </button>

      <Sheet
        open={!!form}
        onClose={() => !busy && setForm(null)}
        title={editing ? 'تعديل السيارة' : 'أضف سيارة'}
      >
        {form ? (
          <div className="space-y-3">
            <Field label="اسم تعرفها بيه" value={form.nickname} onChange={(v) => setForm({ ...form, nickname: v })} placeholder="سيارة الشغل" />
            <div className="grid grid-cols-2 gap-2">
              <Field label="الماركة" value={form.make} onChange={(v) => setForm({ ...form, make: v })} placeholder="كيا" />
              <Field label="الموديل" value={form.model} onChange={(v) => setForm({ ...form, model: v })} placeholder="سيراتو" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="السنة" value={form.year} onChange={(v) => setForm({ ...form, year: v.replace(/\D/g, '').slice(0, 4) })} placeholder="2014" />
              <Field label="اللون" value={form.color} onChange={(v) => setForm({ ...form, color: v })} placeholder="أبيض" />
            </div>

            <div>
              <span className="label">نوع السيارة</span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(VEHICLE_CLASS).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setForm({ ...form, class: k })}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      form.class === k
                        ? 'border-brand bg-brand-50 text-brand-800'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Field label="محافظة اللوحة" value={form.plate_gov} onChange={(v) => setForm({ ...form, plate_gov: v })} placeholder="الأنبار" />
              <Field label="رقم اللوحة" value={form.plate_no} onChange={(v) => setForm({ ...form, plate_no: v.replace(/\D/g, '').slice(0, 7) })} placeholder="اختياري" />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              اللوحة اختيارية. ما تنعرض للمزوّد، وتظهر إلك أنت مخفية جزئياً.
            </p>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p>
            ) : null}

            <button type="button" disabled={busy} onClick={() => void save()} className="btn-primary w-full">
              {busy ? <SpinnerIcon className="h-5 w-5" /> : null}
              {editing ? 'احفظ التعديل' : 'احفظ السيارة'}
            </button>
          </div>
        ) : null}
      </Sheet>
    </main>
  );
}

function Head() {
  return (
    <header className="mb-4 flex items-center gap-2">
      <a href="/fix/" className="btn-ghost h-9 px-3 text-xs">رجوع</a>
      <h1 className="text-lg font-extrabold text-slate-900">سياراتي</h1>
    </header>
  );
}

function Field({
  label, value, onChange, placeholder,
}: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div>
      <span className="label">{label}</span>
      <input className="field" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
