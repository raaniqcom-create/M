'use client';

import { useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface PlatformStats {
  stations: number;
  subscribers: number;
  cities: number;
  washes: number;
  /** أجهزةٌ فتحت التطبيقَ اليوم — واحدةٌ لكلّ جهاز، بتوقيت بغداد. */
  appsToday: number;
}

/** أرقامُ المنصّة الحقيقيّة — من القاعدة، لا مكتوبةً في مكوّن.
 *
 *  عددٌ ثابتٌ في الشِّفرة يشيخ في أسبوعٍ ويصير كذبةً لا يعلم بها أحد. وهذه
 *  الصفحةُ تُقنع صاحبَ محطةٍ أو معلِناً، ورقمٌ كاذبٌ فيها أسوأُ من لا رقم.
 *
 *  ويُحفظ في الوحدة كـ`loadWashConfig`: الصفحةُ تُفتح كثيراً، والأرقامُ
 *  تتبدّل في اليوم مرّةً أو مرّتين. */
let cached: PlatformStats | null = null;
let inflight: Promise<PlatformStats | null> | null = null;

function load(): Promise<PlatformStats | null> {
  if (cached) return Promise.resolve(cached);
  inflight ??= Promise.resolve(supabase.rpc('platform_stats'))
    .then(({ data, error }) => {
      if (error || !data) return null;
      cached = data as PlatformStats;
      return cached;
    })
    .catch(() => null);
  return inflight;
}

export function usePlatformStats(): PlatformStats | null {
  const [stats, setStats] = useState<PlatformStats | null>(cached);
  useEffect(() => {
    let alive = true;
    void load().then((s) => alive && s && setStats(s));
    return () => {
      alive = false;
    };
  }, []);
  return stats;
}
