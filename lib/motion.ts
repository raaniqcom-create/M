/** إعداداتُ الحركة كلِّها — موضعٌ واحدٌ ليشعر التطبيقُ كأنّه قطعةٌ واحدة.
 *
 *  نابضٌ لا منحنى: الكتلةُ واحد، والصلابةُ سرعة، والتخميدُ يقتل الارتداد.
 *  و`tailwind.config.ts` يقرأ هذا الملفَّ نفسَه فيصنع منه `ease-spring`
 *  و`ease-spring-pop` — فلا رقمَ يُكتب مرّتين.
 *
 *  - `sheet`: ما يتحرّك — ورقةٌ وقائمةٌ وزرٌّ يُضغط. بلا ارتدادٍ يُرى.
 *  - `pop`: النجمةُ وحدَها ترتدّ. مرحٌ في موضعٍ واحدٍ لا في كلّ مكان. */
export type Spring = { stiffness: number; damping: number };

export const SPRINGS = {
  sheet: { stiffness: 420, damping: 40 },
  pop: { stiffness: 520, damping: 17 },
} satisfies Record<string, Spring>;

const STEP = 1 / 240;

function step(x: number, v: number, s: Spring): [number, number] {
  const nv = v + (-s.stiffness * x - s.damping * v) * STEP;
  return [x + nv * STEP, nv];
}

/** النابضُ نفسُه منحنى CSS (`linear()`) ومدّتُه — لما لا يُسحب بالإصبع. */
export function springCss(s: Spring): { easing: string; ms: number } {
  const xs: number[] = [];
  let x = 1;
  let v = 0;
  let rest = 0;
  for (let i = 0; i < 480; i++) {
    xs.push(1 - x);
    if (Math.abs(x) > 0.001 || Math.abs(v) > 0.05) rest = i;
    [x, v] = step(x, v, s);
  }
  const n = 28;
  const pts = Array.from({ length: n + 1 }, (_, i) =>
    i === n ? '1' : String(Number(xs[Math.round((rest * i) / n)].toFixed(3)))
  );
  return { easing: `linear(${pts.join(', ')})`, ms: Math.round(rest * STEP * 1000) };
}

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** يحرّك قيمةً من موضعها **وبسرعتها** إلى الهدف، ويردّ دالّةَ إيقاف.
 *
 *  `velocity` بالبكسل في الثانية: ما أفلتته الإصبعُ يُكمل بسرعتها، ولمسةٌ ثانيةٌ
 *  في منتصف الحركة تستلم من الموضع الراهن لا من البداية. */
export function runSpring(o: {
  from: number;
  to: number;
  velocity?: number;
  spring?: Spring;
  onFrame: (value: number, velocity: number) => void;
  onDone?: () => void;
}): () => void {
  const s = o.spring ?? SPRINGS.sheet;
  if (reducedMotion()) {
    o.onFrame(o.to, 0);
    o.onDone?.();
    return () => {};
  }
  let x = o.from - o.to;
  let v = o.velocity ?? 0;
  let last = performance.now();
  let debt = 0;
  let raf = requestAnimationFrame(function tick(now) {
    // لسانُ الوقت محدود: تبويبٌ نام ثمّ عاد لا يقفز بالورقة.
    debt += Math.min(Math.max((now - last) / 1000, 0), 0.05);
    last = now;
    for (; debt >= STEP; debt -= STEP) [x, v] = step(x, v, s);
    if (Math.abs(x) < 0.5 && Math.abs(v) < 20) {
      o.onFrame(o.to, 0);
      o.onDone?.();
      return;
    }
    o.onFrame(o.to + x, v);
    raf = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(raf);
}
