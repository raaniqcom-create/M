// بناءُ بطاقة Apple Wallet وتوقيعُها — داخل Deno، بلا openssl.
//
// ── ما تفرضه أبل، وكلُّ واحدٍ منها يُسقط البطاقةَ صامتاً ────────────────
//
//   ١ · `manifest.json` — بصمةُ SHA-1 لكلّ ملفٍّ في البطاقة. وغيابُه يُسقطها،
//       ولا رسالةَ خطأ: تنزل الصفحةُ بيضاءَ أو يقول سفاري «تعذّر التنزيل».
//   ٢ · التوقيعُ **على الجرد** لا على البطاقة، PKCS#7 منفصلٌ بصيغة DER.
//   ٣ · **سماتٌ موقَّعة** فيه. وُقّعت أوّلَ مرّةٍ بـ`-noattr` فخرجت بلا سمات،
//       فرفضها سفاري — والتوقيعُ صحيحٌ رياضيّاً. كلَّفنا ثلاث جولات.
//   ٤ · شهادتان في التوقيع: شهادةُ المنصّة **ووسيطُ أبل**. وبلا الوسيط لا
//       يستطيع الجهازُ ربطَها بأبل فيرفضها.
//
// ── ولماذا pkijs لا openssl ─────────────────────────────────────────────
//
// لا openssl في Deno. وجُرّب البديلُ محلّيّاً قبل أن يُبنى عليه: وُقّع جردٌ
// حقيقيٌّ بهذا المسار، وتحقّق منه openssl، وطابقت بنيتُه توقيعَه (سماتٌ
// موقَّعة، شهادتان).
import * as pkijs from 'npm:pkijs@3.0.15';
import * as asn1js from 'npm:asn1js@3.0.5';

// ═══ ضغطُ ZIP: مخزَّنٌ بلا ضغط ══════════════════════════════════════════
//
// البطاقةُ أرشيفٌ، وأبل تقبل المخزَّن (STORE) كما تقبل المضغوط. والكتابةُ
// بلا حزمةٍ خارجيّة: حزمةُ ضغطٍ ثالثةٌ في مسارٍ يمسّ أجهزةَ الناس ثمنُها أكبرُ
// من عشرين كيلوبايت. والصورُ PNG مضغوطةٌ أصلاً فلا يُكسب منها شيء.

/** CRC-32 — يطلبه ترويسةُ ZIP لكلّ ملفّ. */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

/** أرشيفٌ مسطَّحٌ بلا مجلّدات ولا ZIP64 — وهو ما يقرؤه Wallet. */
export function zip(entries: ZipEntry[]): Uint8Array {
  const enc = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const name = enc.encode(e.name);
    const crc = crc32(e.data);
    const local = new Uint8Array(30 + name.length + e.data.length);
    const dv = new DataView(local.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);        // version needed
    dv.setUint16(6, 0, true);         // flags — لا وصفَ بيانات، فالأحجامُ في الترويسة
    dv.setUint16(8, 0, true);         // method 0 = مخزَّن
    dv.setUint32(14, crc, true);
    dv.setUint32(18, e.data.length, true);
    dv.setUint32(22, e.data.length, true);
    dv.setUint16(26, name.length, true);
    local.set(name, 30);
    local.set(e.data, 30 + name.length);
    locals.push(local);

    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, e.data.length, true);
    cv.setUint32(24, e.data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);

    offset += local.length;
  }

  const centralSize = centrals.reduce((n, c) => n + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = offset + centralSize + 22;
  const out = new Uint8Array(total);
  let p = 0;
  for (const b of [...locals, ...centrals, end]) { out.set(b, p); p += b.length; }
  return out;
}

// ═══ التوقيع ═══════════════════════════════════════════════════════════

const hex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/\s/g, '')), (c) => c.charCodeAt(0));

export interface Signer {
  /** شهادةُ Pass Type ID، DER بترميز base64. */
  certDer: string;
  /** وسيطُ أبل WWDR، DER بترميز base64. */
  wwdrDer: string;
  /** المفتاحُ الخاصّ، PKCS#8 بترميز base64. **سرٌّ حقيقيّ.** */
  keyPkcs8: string;
}

let engineReady = false;

async function sign(manifest: Uint8Array, s: Signer): Promise<Uint8Array> {
  if (!engineReady) {
    pkijs.setEngine('deno', new pkijs.CryptoEngine({ name: 'deno', crypto, subtle: crypto.subtle }));
    engineReady = true;
  }

  const cert = pkijs.Certificate.fromBER(b64(s.certDer));
  const wwdr = pkijs.Certificate.fromBER(b64(s.wwdrDer));
  const key = await crypto.subtle.importKey(
    'pkcs8', b64(s.keyPkcs8),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']
  );

  const signed = new pkijs.SignedData({
    version: 1,
    encapContentInfo: new pkijs.EncapsulatedContentInfo({ eContentType: '1.2.840.113549.1.7.1' }),
    signerInfos: [new pkijs.SignerInfo({
      version: 1,
      sid: new pkijs.IssuerAndSerialNumber({ issuer: cert.issuer, serialNumber: cert.serialNumber }),
    })],
    certificates: [cert, wwdr],
  });

  // ــ السماتُ الموقَّعة ــ الثلاثةُ التي تشترطها أبل، ولا رابعَ لها.
  const digest = await crypto.subtle.digest('SHA-256', manifest);
  signed.signerInfos[0].signedAttrs = new pkijs.SignedAndUnsignedAttributes({
    type: 0,
    attributes: [
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.3',
        values: [new asn1js.ObjectIdentifier({ value: '1.2.840.113549.1.7.1' })] }),
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.5',
        values: [new asn1js.UTCTime({ valueDate: new Date() })] }),
      new pkijs.Attribute({ type: '1.2.840.113549.1.9.4',
        values: [new asn1js.OctetString({ valueHex: digest })] }),
    ],
  });

  await signed.sign(key, 0, 'SHA-256', manifest);

  const cms = new pkijs.ContentInfo({
    contentType: '1.2.840.113549.1.7.2',
    content: signed.toSchema(true),
  });
  return new Uint8Array(cms.toSchema().toBER(false));
}

/** يبني البطاقةَ كاملةً: جردٌ، فتوقيعٌ، فأرشيف.
 *
 *  `assets` صورُ البطاقة بأسمائها (`icon.png`, `logo@2x.png`, `strip.png`…)
 *  — ثابتةٌ لكلّ الناس، فتُجلب مرّةً وتُحفظ في ذاكرة الدالّة. و`pass` هو
 *  الوحيدُ الذي يختلف من شخصٍ إلى آخر. */
export async function buildPass(
  pass: unknown,
  assets: Record<string, Uint8Array>,
  signer: Signer
): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const passJson = enc.encode(JSON.stringify(pass, null, 2));

  const files: Record<string, Uint8Array> = { 'pass.json': passJson, ...assets };

  // الجردُ يغطّي كلَّ ملفٍّ إلّا نفسَه والتوقيع. وترتيبُ المفاتيح لا يهمّ
  // الجهازَ، لكنّه يُثبَّت كي يكون البناءُ قابلاً للمقارنة عند العطل.
  const manifest: Record<string, string> = {};
  for (const name of Object.keys(files).sort()) {
    manifest[name] = hex(await crypto.subtle.digest('SHA-1', files[name]));
  }
  const manifestJson = enc.encode(JSON.stringify(manifest, null, 2));

  const signature = await sign(manifestJson, signer);

  return zip([
    { name: 'pass.json', data: passJson },
    { name: 'manifest.json', data: manifestJson },
    { name: 'signature', data: signature },
    ...Object.keys(assets).sort().map((n) => ({ name: n, data: assets[n] })),
  ]);
}
