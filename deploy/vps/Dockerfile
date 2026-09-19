# ═══ المحطةُ على الخادم الخاصّ — نسخةٌ احتياطيّةٌ لا بديل ══════════════════
#
# «ارفع المحطة على VPS للاحتياط دون نقلها بالكامل» — صاحبُ المنصّة، ٢٠ أيلول.
#
# الموقعُ تصديرٌ ساكن (`output: 'export'`) والقاعدةُ في Supabase — فالنسخةُ
# الاحتياطيّةُ ملفّاتٌ تُقدَّم من nginx تقرأ القاعدةَ نفسَها. لا خادمَ Node
# يعمل، ولا مفتاحَ خدمةٍ على هذا الجهاز.
#
# ── والمفاتيحُ عامّةٌ بطبيعتها ────────────────────────────────────────────
#
# الثلاثةُ التي يحتاجها البناء (`NEXT_PUBLIC_*`) تُشحن في حزمة الموقع إلى كلّ
# جهاز — ليست سرّاً. وتُمرَّر وقتَ البناء لأنّ التصديرَ الساكن يخبزها في
# JavaScript؛ لا يقرؤها nginx وقتَ التشغيل.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_VAPID_PUBLIC_KEY
ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_VAPID_PUBLIC_KEY=$NEXT_PUBLIC_VAPID_PUBLIC_KEY
RUN npm run build

FROM nginx:1.27-alpine
COPY deploy/vps/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html
EXPOSE 80
