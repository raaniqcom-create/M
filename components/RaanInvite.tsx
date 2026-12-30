'use client';

import { useEffect, useState } from 'react';
import { useBackToClose } from '@/lib/overlay';
import { detectPlatform } from '@/lib/stores';
import { raanInviteOpen, RAAN_LINKS } from '@/lib/raanInvite';
import { firstRunDone } from './FirstRun';
import { XIcon } from './icons';

const SEEN = 'raan-invite-seen';

const OFFER = ['ران الآن في الفترة التجريبية', 'أول 5 رحلات يرجع مبلغها 100% رصيداً بمحفظتك بعد إكمال الخامسة'];
const CLIPS = [
  ['taxi', ...OFFER],
  ['captain', 'كابتن؟ انتهى عصر العمولات', 'استلم طلباتك بلا عمولة، والاشتراك مجاناً بالفترة التجريبية'],
  ['women', ...OFFER],
];

/** «سجّل في ران» — فيديو قصيرٌ يراه كلُّ داخلٍ مرّةً واحدة، ويُغلق من أوّل لحظة.
 *
 *  ولا يجتمع مع `FirstRun`: من يراها الآن (يختار مدينتَه وإشعاراتِه) يرى الدعوةَ في فتحته التالية.
 *  الفيديوهاتُ تتعاقب: ران، ثمّ الكابتن، ثمّ النسائيّ. و`?raan=1` للمعاينة. */
export function RaanInvite({ signedIn }: { signedIn: boolean }) {
  const [show, setShow] = useState(false);
  const [at, setAt] = useState(0);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('raan') === '1') {
      setShow(true);
      return;
    }
    try {
      if (!raanInviteOpen() || localStorage.getItem(SEEN) === '1') return;
      if (!signedIn && !firstRunDone()) return;
      // تُحسب بالظهور لا بالإغلاق: من ضغط «سجّل» أو أغلق التطبيقَ لا يراها ثانيةً
      localStorage.setItem(SEEN, '1');
    } catch {
      return; // تصفّحٌ خاصّ: لا يُتذكّر، فلا يُعرض في كلّ فتحة
    }
    setShow(true);
    // عند الدخول وحدَه: لا تقفز في وجه من سجّل دخولَه أو أنهى البداية الآن
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => setShow(false);
  useBackToClose(show, close);

  if (!show) return null;

  const { rider, captain } = RAAN_LINKS[detectPlatform()];
  const [clip, title, text] = CLIPS[at];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="سجّل الآن في تطبيق ران"
      className="fixed inset-0 z-[59] flex flex-col bg-[#07402F] pt-[env(safe-area-inset-top)] text-white"
    >
      <video
        src={`/promo/raan-${clip}.mp4`}
        poster={`/promo/raan-${clip}.webp`}
        autoPlay={!still}
        muted
        onEnded={() => setAt((at + 1) % CLIPS.length)}
        playsInline
        aria-hidden="true"
        className="mx-auto min-h-0 w-full max-w-md flex-1 object-contain"
      />
      <button
        type="button"
        onClick={close}
        aria-label="إغلاق"
        className="absolute left-3 top-[calc(env(safe-area-inset-top)+0.75rem)] flex h-11 w-11 items-center justify-center rounded-full bg-black/45"
      >
        <XIcon className="h-5 w-5" />
      </button>
      <div className="mx-auto w-full max-w-md px-5 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-3 text-center">
        <p className="text-[15px] font-extrabold">{title}</p>
        <p className="mt-1 text-balance text-[12.5px] font-bold text-white/85">{text}</p>
        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[14px] font-extrabold">
          <a href={rider} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-full bg-white px-3 text-[#07402F]">
            سجّل راكب
          </a>
          <a href={captain} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-full bg-[#24C08D] px-3 text-[#04261C]">
            سجّل كابتن أو كابتنة
          </a>
        </div>
      </div>
    </div>
  );
}
