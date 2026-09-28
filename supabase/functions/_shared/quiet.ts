// كفُّ الإزعاج — من يصله الإشعارُ الروتينيُّ الآن، ومن لا يصله.
//
// ── لماذا هنا لا في `alerts_for` ─────────────────────────────────────────
//
// `alerts_for` قلبُ كلّ إشعارٍ في المنصّة. وحذفُها وإنشاؤها بمعاملٍ جديدٍ
// خطرٌ لا يوازيه مكسب: خطأٌ فيها يُسكت الإشعاراتِ كلَّها — وقد وقع ذلك مرّةً
// (٣٩ ساعةَ صمتٍ، مكتوبةٌ في notify/index.ts:122). فالتصفيةُ بعدها، من
// قائمتين صغيرتين.
//
// ── والقائمتان صغيرتان بحكم بنائهما ──────────────────────────────────────
//
// `push_policy()` لا تردّ تسعةَ عشرَ ألفَ عنوان: تردّ **من اختار** — وهم
// قلّةٌ دائماً. الوضعُ `all` ⇒ تُستثنى قائمةُ `muted` وحدَها. والوضعُ
// `urgent_only` ⇒ لا يمرّ إلّا من في `daily`. فالحالتان قائمةٌ صغيرةٌ تُقرأ
// مرّةً في النداء.
//
// ── والخطأُ يُرمى ولا يُبتلع ──────────────────────────────────────────────
//
// سياسةٌ لم تُقرأ تعني أحدَ أمرين: إمّا أن نُرسل إلى من طلب ألّا نُرسل —
// وهو نقضُ الوعد الذي بُني هذا كلُّه لأجله — وإمّا أن نصمت. وكلاهما سيّئ،
// فيُرمى الخطأُ ويُقال، ويُعيد المديرُ المحاولة. صمتٌ يُعلَن أرحم من وعدٍ
// يُنقض بصمت.

export interface PushPolicy {
  mode: 'all' | 'urgent_only';
  muted: Set<string>;
  daily: Set<string>;
}

/** يقرأ السياسةَ من القاعدة. يرمي إن تعذّرت القراءة. */
export async function readPushPolicy(db: {
  rpc: (fn: string) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
}): Promise<PushPolicy> {
  const { data, error } = await db.rpc('push_policy');
  if (error) throw new Error(`push_policy: ${error.message}`);
  const p = (data ?? {}) as { mode?: string; muted?: string[]; daily?: string[] };
  return {
    mode: p.mode === 'urgent_only' ? 'urgent_only' : 'all',
    muted: new Set(p.muted ?? []),
    daily: new Set(p.daily ?? []),
  };
}

/** أيصل هذا العنوانَ إشعارٌ روتينيّ؟ (الضروريُّ لا يمرّ من هنا أصلاً.) */
export function routineReaches(policy: PushPolicy, address: string): boolean {
  return policy.mode === 'urgent_only'
    ? policy.daily.has(address)
    : !policy.muted.has(address);
}
