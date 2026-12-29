/** الشاشةُ تسبق الخادم — وآخرُ ضغطةٍ هي التي تبقى.
 *
 *  المنادي يرسم ما يريده فوراً ثمّ ينادي `settle`، ويرسم `value` حين يعود.
 *  ضغطتان متلاحقتان على الشيء نفسِه (`key`) لا تتسابقان على الشبكة: كتابةٌ
 *  واحدةٌ في الطريق، وبعدها ما استقرّت عليه الإصبع. وما فشل يعود إلى آخر ما
 *  كُتب فعلاً (`ok: false`).
 *
 *  **ليس لحجزٍ ولا دفعٍ ولا حذفٍ ولا إرسال**: تلك تنتظر جوابَ الخادم. */
type Settled<T> = { ok: boolean; value: T };
type Lane = { want: unknown; run: Promise<Settled<unknown>> };

const lanes = new Map<string, Lane>();

export function settle<T>(
  key: string,
  want: T,
  /** ما في القاعدة الآن، قبل الضغطة. */
  saved: T,
  write: (value: T) => Promise<boolean>
): Promise<Settled<T>> {
  const busy = lanes.get(key);
  if (busy) {
    busy.want = want;
    return busy.run as Promise<Settled<T>>;
  }
  const lane = { want } as Lane;
  lanes.set(key, lane);
  lane.run = (async () => {
    let value = saved;
    let ok = true;
    while (lane.want !== value) {
      const next = lane.want as T;
      if (await write(next).catch(() => false)) value = next;
      else if (lane.want === next) {
        ok = false;
        break;
      }
    }
    lanes.delete(key);
    return { ok, value };
  })();
  return lane.run as Promise<Settled<T>>;
}
