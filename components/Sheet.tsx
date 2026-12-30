'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { haptic } from '@/lib/haptics';
import { runSpring } from '@/lib/motion';
import { useBackToClose } from '@/lib/overlay';

const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** لمسةٌ هنا ليست سحباً للورقة: خريطةٌ أو منزلقٌ أو حقل. */
const NOT_A_DRAG = '.leaflet-container, input, textarea, select, [data-no-drag]';

/** ورقةٌ تنزلق من أسفل الشاشة — نقطةُ الإغلاق الواحدة لكلّ ما ينبثق.
 *
 *  · تُسحب إلى أسفل فتتبع الإصبعَ وتُكمل بسرعتها، ويُغلقها الضغطُ على الخلفية
 *    وزرُّ الرجوع وEscape. والحركةُ تُقاطَع: لمسةٌ ثانيةٌ تستلم من حيث وصلت.
 *  · وتمريرُ الصفحة تحتها يُمنع، وإلّا تحرّك ما خلف الورقة تحت الإبهام.
 *  · وترتفع فوق لوحة المفاتيح، وآخرُ ما فيها فوق خطّ الهاتف السفليّ.
 *
 *  و`onClose` قد يرفض (حفظٌ جارٍ) فتعود الورقةُ إلى مكانها.
 *  و`children` دالّةٌ حين يحتاج زرٌّ داخلها إلى إغلاقها بحركتها: `(close) => …`. */
export function Sheet({
  open,
  onClose,
  title,
  hint,
  header,
  z = 60,
  className = '',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hint?: string;
  /** يحلّ محلّ العنوان المرسوم؛ و`title` يبقى اسمَها لقارئ الشاشة. */
  header?: ReactNode | ((close: () => void) => ReactNode);
  z?: number;
  className?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
}) {
  const panel = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  /** المسافةُ تحت موضعها، وسرعتُها. `null` قبل أوّل قياس. */
  const y = useRef<number | null>(null);
  const v = useRef(0);
  const stop = useRef<() => void>(() => {});
  const props = useRef({ open, onClose });
  props.current = { open, onClose };

  const paint = useCallback((ny: number, nv: number) => {
    const p = panel.current;
    if (!p || !scrim.current) return;
    y.current = ny;
    v.current = nv;
    const h = p.offsetHeight || 1;
    p.style.transform = `translate3d(0, ${ny}px, 0)`;
    p.style.visibility = scrim.current.style.visibility = ny >= h ? 'hidden' : 'visible';
    scrim.current.style.opacity = String(Math.max(0, 1 - ny / h));
  }, []);

  const go = useCallback(
    (to: 'open' | 'closed', done?: () => void) => {
      const p = panel.current;
      if (!p) return;
      stop.current();
      const h = p.offsetHeight;
      // المغلقةُ لا تُحرَّك: إطارٌ مؤجَّلٌ يرسمها بارتفاعٍ قديمٍ بعد أن كبر ما فيها
      // (وصلت المدنُ) فتظهر عالقةً في نصف الشاشة، و`inert` فلا تُغلق.
      if (to === 'closed' && (y.current ?? h) >= h) {
        paint(h, 0);
        done?.();
        return;
      }
      stop.current = runSpring({
        from: y.current ?? h,
        to: to === 'open' ? 0 : h,
        velocity: v.current,
        onFrame: paint,
        onDone: () => {
          // وقد يكبر ما فيها وهي تنزلق: يُقاس من جديدٍ عند النهاية.
          if (to === 'closed') paint(p.offsetHeight, 0);
          done?.();
        },
      });
    },
    [paint]
  );

  /** تنزلق ثمّ تُبلّغ — فمن يُزيلها من الشجرة عند الإغلاق لا يقطع حركتَها. */
  const close = useCallback(() => {
    if (!props.current.open) return;
    go('closed', () => {
      props.current.onClose();
      setTimeout(() => {
        if (panel.current && props.current.open) go('open');
      }, 50);
    });
  }, [go]);

  useBackToClose(open, close);

  useIsoLayout(() => {
    // المخفيّةُ تبدأ من أسفل تماماً ولو تغيّر ما فيها وهي مغلقة.
    const p = panel.current;
    if (p && p.style.visibility === 'hidden') paint(p.offsetHeight, 0);
    go(open ? 'open' : 'closed');
  }, [open, go, paint]);
  useEffect(() => () => stop.current(), []);

  // التمريرُ خلفها، والتركيزُ إليها ثمّ إلى حيث كان، ولوحةُ المفاتيح.
  useEffect(() => {
    const p = panel.current;
    if (!open || !p) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const from = document.activeElement as HTMLElement | null;
    if (!p.contains(from)) p.focus({ preventScroll: true });

    const vv = window.visualViewport;
    const fit = () => {
      const kb = vv ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0;
      // أقلُّ من مئة ليس لوحةَ مفاتيح بل شريطُ متصفّحٍ يطوى.
      const up = kb > 100 && vv!.scale <= 1.01;
      p.style.bottom = up ? `${kb}px` : '';
      p.style.maxHeight = up ? `${Math.round(vv!.height - 12)}px` : '';
      if (up && p.contains(document.activeElement)) {
        document.activeElement?.scrollIntoView({ block: 'nearest' });
      }
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    return () => {
      document.body.style.overflow = prev;
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      p.style.bottom = p.style.maxHeight = '';
      if (from?.isConnected && p.contains(document.activeElement)) from.focus({ preventScroll: true });
    };
  }, [open]);

  // السحب. مستمعاتٌ أصليّةٌ لأنّ React يُسجّل touchmove سلبيّاً فلا يمنع التمرير.
  useEffect(() => {
    const p = panel.current;
    if (!p) return;
    let x0 = 0;
    let y0 = 0;
    let base = 0;
    let state: 'idle' | 'maybe' | 'drag' = 'idle';
    let seen: { t: number; y: number }[] = [];

    /** محتوًى مُرِّر داخلها يعود إلى أعلاه أوّلاً. */
    const scrolled = (t: Element) => {
      for (let el: Element | null = t; el; el = el === p ? null : el.parentElement) {
        if (el.scrollTop > 0) return true;
      }
      return false;
    };
    const down = (t: EventTarget | null, x: number, cy: number) => {
      state = 'idle';
      if (!props.current.open || !(t instanceof Element)) return;
      if (t.closest(NOT_A_DRAG) || scrolled(t)) return;
      state = 'maybe';
      x0 = x;
      y0 = cy;
    };
    /** `true` = الحركةُ لنا. */
    const move = (x: number, cy: number, now: number) => {
      if (state === 'maybe') {
        const dx = Math.abs(x - x0);
        const dy = cy - y0;
        if (Math.abs(dy) < 6 && dx < 6) return false;
        if (dy <= 0 || dx > dy) {
          state = 'idle';
          return false;
        }
        state = 'drag';
        stop.current();
        base = y.current ?? 0;
        y0 = cy;
        seen = [];
      }
      if (state !== 'drag') return false;
      const ny = Math.max(0, base + cy - y0);
      seen = [...seen.filter((s) => now - s.t < 90), { t: now, y: ny }];
      paint(ny, 0);
      return true;
    };
    const up = () => {
      const was = state;
      state = 'idle';
      if (was !== 'drag') return;
      const a = seen[0];
      const b = seen[seen.length - 1];
      v.current = b && a && b.t > a.t ? ((b.y - a.y) / (b.t - a.t)) * 1000 : 0;
      haptic('light');
      const ny = y.current ?? 0;
      if (v.current > 500 || (ny > p.offsetHeight * 0.35 && v.current > -200)) close();
      else go('open');
    };

    const ts = (e: TouchEvent) => {
      if (e.touches.length === 1) down(e.target, e.touches[0].clientX, e.touches[0].clientY);
    };
    const tm = (e: TouchEvent) => {
      if (move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) && e.cancelable) {
        e.preventDefault();
      }
    };
    // الفأرةُ من المقبض وحدَه: ما دونه نصٌّ يُحدَّد.
    const mm = (e: MouseEvent) => move(e.clientX, e.clientY, e.timeStamp);
    const mu = () => {
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
      up();
    };
    const md = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('[data-grip]')) return;
      down(e.target, e.clientX, e.clientY);
      window.addEventListener('mousemove', mm);
      window.addEventListener('mouseup', mu);
    };
    p.addEventListener('touchstart', ts, { passive: true });
    p.addEventListener('touchmove', tm, { passive: false });
    p.addEventListener('touchend', up);
    p.addEventListener('touchcancel', up);
    p.addEventListener('mousedown', md);
    return () => {
      p.removeEventListener('touchstart', ts);
      p.removeEventListener('touchmove', tm);
      p.removeEventListener('touchend', up);
      p.removeEventListener('touchcancel', up);
      p.removeEventListener('mousedown', md);
      window.removeEventListener('mousemove', mm);
      window.removeEventListener('mouseup', mu);
    };
  }, [close, go, paint]);

  return (
    <>
      <div
        ref={scrim}
        onClick={close}
        aria-hidden="true"
        style={{ zIndex: z, visibility: 'hidden' }}
        className={`fixed inset-0 bg-slate-900/50 ${open ? '' : 'pointer-events-none'}`}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        inert={!open}
        tabIndex={-1}
        style={{
          zIndex: z + 1,
          visibility: 'hidden',
          paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))',
        }}
        className={`fixed bottom-0 start-0 end-0 mx-auto max-h-[82%] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-white px-4 text-slate-900 outline-none ${className}`}
      >
        <div data-grip className="-mx-4 cursor-grab px-4 pb-3 pt-4">
          <div className="mx-auto h-1 w-9 rounded-full bg-slate-200" />
        </div>
        {header ? (
          typeof header === 'function' ? header(close) : header
        ) : (
          <>
            <h3 className="text-sm font-extrabold text-slate-800">{title}</h3>
            {hint && <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{hint}</p>}
          </>
        )}
        <div className="mt-3">{typeof children === 'function' ? children(close) : children}</div>
      </div>
    </>
  );
}
