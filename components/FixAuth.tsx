'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { displayPhone, isValidIraqiMobile, phoneToEmail } from '@/lib/phone';
import { SpinnerIcon } from './icons';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** حسابٌ بالهاتف — دخولاً أو تسجيلاً، في لوحةٍ واحدة.
 *
 *  ── ولماذا حسابٌ أصلاً ─────────────────────────────────────────────────
 *
 *  تصفّحُ الخدمات والأسعار والتغطية مفتوحٌ بلا حساب (بند ٤ — دورُ الزائر).
 *  والحسابُ يُطلب عند **طلبٍ حقيقيّ** وحدَه: المزوّدُ سيقود إلى موقعٍ ما،
 *  فلا بدّ من رقمٍ مُتحقَّقٍ منه يُتّصل به — ومن سجلٍّ يرجع إليه الطرفان.
 *
 *  ── والرقمُ يُتحقَّق مرّةً واحدة ────────────────────────────────────────
 *
 *  الحساباتُ هنا مفتاحُها الهاتف (`lib/phone.ts` يحوّله إلى بريدٍ صناعيّ).
 *  فمن سجّل مرّةً صار رقمُه مُثبتاً، ولا يُسأل عنه في كلّ طلب — الطلبُ
 *  يقرؤه من الحساب (`fix_my_phone` في القاعدة).
 *
 *  ── ودالّةُ `otp` هي التي تُفرّق بين الحالتين ──────────────────────────
 *
 *  لا نسأل «عندك حساب؟» — السؤالُ يُحمّل المستخدمَ قراراً لا يعرف جوابَه.
 *  نرسل الرمزَ، فإن ردّت الدالّةُ 409 «مسجّل مسبقاً» صارت الشاشةُ شاشةَ
 *  دخول. وهو ما يفعله تسجيلُ المغاسل بعينه.
 */
export function FixAuth({ onDone, note }: { onDone: () => void; note?: string }) {
  const [phase, setPhase] = useState<'phone' | 'code' | 'password' | 'login'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function otp(body: Record<string, unknown>) {
    const res = await fetch(`${URL_}/functions/v1/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANON}` },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw Object.assign(new Error(data.error ?? 'تعذّر إتمام الطلب'), { status: res.status });
    }
    return data;
  }

  async function sendCode() {
    if (!isValidIraqiMobile(phone)) return setError('رقم عراقي يبدأ بـ07 وطوله 11 رقم');
    setBusy(true);
    setError(null);
    try {
      await otp({ action: 'send', phone, purpose: 'register' });
      setPhase('code');
    } catch (e) {
      // 409 = الرقمُ له حسابٌ سلفاً، فالبابُ بابُ دخولٍ لا تسجيل.
      if ((e as { status?: number }).status === 409) {
        setPhase('login');
        setError(null);
      } else {
        setError(e instanceof Error ? e.message : 'تعذّر إرسال الرمز');
      }
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      await otp({ action: 'verify', phone, code });
      setPhase('password');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'الرمز غير صحيح');
    } finally {
      setBusy(false);
    }
  }

  async function finish(mode: 'signup' | 'login') {
    if (password.length < 6) return setError('كلمة المرور 6 أحرف على الأقل');
    setBusy(true);
    setError(null);
    const email = phoneToEmail(phone);
    try {
      if (mode === 'signup') {
        const { error: e } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { phone: displayPhone(phone) } },
        });
        if (e) throw e;
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email, password });
        if (e) throw new Error('كلمة المرور غير صحيحة');
      }
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذّر إتمام العملية');
      setBusy(false);
    }
  }

  return (
    <div className="card p-4">
      <h2 className="text-sm font-extrabold text-slate-800">
        {phase === 'login' ? 'دخول بحسابك' : 'رقمك حتى نوصل إلك'}
      </h2>
      <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
        {note ?? 'نحتاج رقمك حتى يتصل بيك الفني. ما ينعرض لأحد غير المزوّد اللي يقبل طلبك.'}
      </p>

      {phase === 'phone' || phase === 'login' ? (
        <>
          <label className="label mt-3" htmlFor="fix-phone">
            رقم الهاتف
          </label>
          <input
            id="fix-phone"
            className="field"
            type="tel"
            inputMode="numeric"
            dir="ltr"
            placeholder="07XXXXXXXXX"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            disabled={phase === 'login'}
          />
        </>
      ) : null}

      {phase === 'code' ? (
        <>
          <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-[11.5px] text-brand-800">
            دزّينا رمز على {displayPhone(phone)}
          </p>
          <label className="label mt-3" htmlFor="fix-code">
            رمز التحقق
          </label>
          <input
            id="fix-code"
            className="field text-center tracking-[0.4em]"
            inputMode="numeric"
            dir="ltr"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
        </>
      ) : null}

      {phase === 'password' || phase === 'login' ? (
        <>
          <label className="label mt-3" htmlFor="fix-pw">
            {phase === 'login' ? 'كلمة المرور' : 'اختار كلمة مرور'}
          </label>
          <input
            id="fix-pw"
            className="field"
            type="password"
            autoComplete={phase === 'login' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {phase === 'login' ? (
            <a href="/reset/" className="mt-1.5 block text-[11px] font-semibold text-brand-700">
              نسيت كلمة المرور؟
            </a>
          ) : null}
        </>
      ) : null}

      {error ? (
        <p className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-[11.5px] text-rose-800">{error}</p>
      ) : null}

      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (phase === 'phone') return void sendCode();
          if (phase === 'code') return void verify();
          if (phase === 'password') return void finish('signup');
          return void finish('login');
        }}
        className="btn-primary mt-4 w-full"
      >
        {busy ? <SpinnerIcon className="h-5 w-5" /> : null}
        {phase === 'phone' ? 'أرسل الرمز' : null}
        {phase === 'code' ? 'تحقّق' : null}
        {phase === 'password' ? 'أنشئ الحساب' : null}
        {phase === 'login' ? 'دخول' : null}
      </button>

      {phase === 'login' ? (
        <button
          type="button"
          onClick={() => {
            setPhase('phone');
            setPassword('');
            setError(null);
          }}
          className="mt-2 min-h-[44px] w-full text-xs font-semibold text-slate-500"
        >
          رقم ثاني
        </button>
      ) : null}
    </div>
  );
}
