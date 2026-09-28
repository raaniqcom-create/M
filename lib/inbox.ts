'use client';

import { supabase } from './supabase';
import { readChoice } from './alerts';

/** صندوقُ الإشعارات — ما أُرسل، لمن وصله ولمن لم يصله.
 *
 *  ── لماذا يوجد ───────────────────────────────────────────────────────────
 *
 *  «من لا يحتاج الإشعارات تكون عنده داخل النظام، والإشعاراتُ الماضيةُ
 *  للاثنين، يُضغط عليها وتظهر بالتتابع للأيّام الماضية».
 *
 *  فالمقايضةُ صريحة: نُقلّل الطَّرقَ على الباب، ونضمن في المقابل ألّا يضيع
 *  شيء. وبلا هذا الصندوق يكون كفُّ الإزعاج كتماناً لا أدباً.
 *
 *  ── و«غيرُ المقروء» يُحسب في الجهاز لا في الخادم ─────────────────────────
 *
 *  ختمُ القراءة في القاعدة يعني صفّاً لكلّ (شخص × خبر): اثنان وعشرون ألفَ
 *  جهازٍ × أخبارِ الشهر. وهو عدٌّ لا يستحقّ قاعدةً — ولا يُقرأ إلّا على
 *  الجهاز نفسِه. فيكفي وقتُ آخر فتحة. */
const SEEN = 'inbox-seen';

export interface InboxItem {
  id: string;
  title: string;
  body: string;
  note: string | null;
  source: string | null;
  cities: string[] | null;
  kind: string | null;
  urgency: string;
  url: string | null;
  station: string | null;
  sent_at: string;
}

export function lastSeen(): string | null {
  try {
    return localStorage.getItem(SEEN);
  } catch {
    return null;
  }
}

export function markSeen(at?: string): void {
  try {
    localStorage.setItem(SEEN, at ?? new Date().toISOString());
  } catch {
    /* تصفّحٌ خاصّ */
  }
}

/** ما مضى، الأحدثُ أوّلاً، مصفّى بمدن صاحب الجهاز.
 *
 *  ومن لم يختر مدينةً يرى كلَّ شيء: شاشةٌ فارغةٌ لمن لم يضبط شيئاً بعدُ
 *  تُقرأ عطلاً لا اختياراً. */
export async function readInbox(limit = 120): Promise<InboxItem[] | null> {
  const cities = readChoice()?.cities ?? null;
  const { data, error } = await supabase.rpc('inbox_for', {
    p_cities: cities && cities.length ? cities : null,
    p_limit: limit,
  });
  if (error) return null;
  return (data ?? []) as InboxItem[];
}

const BAGHDAD = 'Asia/Baghdad';

function dayOf(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: BAGHDAD });
}

/** «اليوم» و«أمس» ثمّ التاريخُ — بتقويم بغداد لا بتقويم الجهاز.
 *
 *  والفرقُ ليس تجميلاً: `toISOString` تقلب اليومَ التاسعةَ مساءً عندنا، فخبرُ
 *  العاشرة مساءً يُقرأ «أمس» وهو خبرُ هذه الساعة. وهي العلّةُ نفسُها التي
 *  أُصلحت في `isExpectedLate` وفي عدّاد فتحات التطبيق. */
export function dayLabel(iso: string, now = Date.now()): string {
  const d = dayOf(iso);
  const today = dayOf(new Date(now).toISOString());
  const yesterday = dayOf(new Date(now - 86_400_000).toISOString());
  if (d === today) return 'اليوم';
  if (d === yesterday) return 'أمس';
  return new Date(iso).toLocaleDateString('ar-IQ', {
    timeZone: BAGHDAD,
    day: 'numeric',
    month: 'long',
  });
}

export function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', {
    timeZone: BAGHDAD,
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** أين تنزل الضغطة — الوجهةُ نفسُها التي يحملها الإشعار. */
export function hrefOf(item: InboxItem): string {
  if (item.url && item.url.startsWith('/')) return item.url;
  if (item.station) return `/station/${item.station}`;
  return '/';
}

/** يُجمَع بالأيّام، مرتّباً كما جاء (الأحدثُ أوّلاً). */
export function byDay(items: InboxItem[], now = Date.now()): { day: string; items: InboxItem[] }[] {
  const out: { day: string; items: InboxItem[] }[] = [];
  for (const it of items) {
    const label = dayLabel(it.sent_at, now);
    const last = out[out.length - 1];
    if (last && last.day === label) last.items.push(it);
    else out.push({ day: label, items: [it] });
  }
  return out;
}
