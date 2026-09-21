#!/usr/bin/env bash
# نشرُ المحطة على الخادم الخاصّ — نسخةٌ احتياطيّة. يعمل من cron كلَّ دقيقتين:
# إن لم يتغيّر main لا يفعل شيئاً.
#   /opt/muhta/deploy.sh        ← ينشر فقط إن جاءت دفعةٌ جديدة
#   /opt/muhta/deploy.sh force  ← يعيد البناءَ والتشغيل الآن
#
# النمطُ نفسُه المجرَّبُ في /opt/station/deploy.sh — جارُه على الخادم نفسِه.
#
# ── المستودعُ صار خاصّاً (٢٠٢٦-٠٩-٢١) ───────────────────────────────────────
#
# كان `git fetch` يسحب من رابطٍ عامّ بلا هويّة. ولمّا أُغلق المستودعُ — بعد
# تسرّبِ سبعةٍ وثلاثين اسماً وهاتفاً في `docs/anbar-oil/` — صار السحبُ يحتاج
# إذناً، فيقف هذا السطرُ ويقف النشرُ معه صامتاً في cron.
#
# والعلاجُ **مفتاحُ نشرٍ للقراءة فقط**، لا رمزٌ شخصيّ: المفتاحُ يخصّ هذا
# المستودعَ وحدَه، ولو سُرق الخادمُ لم يفتح غيرَه. ويُولَّد على الخادم فلا
# يمرّ سرُّه في محادثةٍ ولا في ملفّ. الخطواتُ ثلاثٌ، تُنفَّذ مرّةً واحدة:
#
#   1) على الخادم:
#        ssh-keygen -t ed25519 -N "" -C muhta-vps -f /opt/muhta/deploy_key
#        cat /opt/muhta/deploy_key.pub          ← العامُّ وحدَه، وليس بسرّ
#   2) يُضاف ذلك العامُّ في GitHub:
#        Settings → Deploy keys → Add key   (بلا "Allow write access")
#   3) ويُحوَّل المنبعُ إلى SSH:
#        git -C /opt/muhta/repo remote set-url origin git@github.com:raaniqcom-create/M.git
#
# والسطرُ `GIT_SSH_COMMAND` أدناه يُثبّت المفتاحَ في الأمر نفسِه، لأنّ cron
# يعمل ببيئةٍ عاريةٍ لا تقرأ `~/.ssh/config` — وهذا وجهُ عطبٍ يظهر بعد أسبوع.
set -euo pipefail
ROOT=/opt/muhta
REPO=$ROOT/repo
HOST=${MUHTA_HOST:-muhta.187.124.112.104.sslip.io}
KEY=${MUHTA_DEPLOY_KEY:-$ROOT/deploy_key}
[ -f "$KEY" ] && export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new"
cd "$REPO"
if ! git fetch -q origin main; then
  echo "== $(date -Is) fetch فشل — المستودعُ خاصّ. راجع مفتاحَ النشر في رأس هذا الملفّ." >&2
  exit 1
fi
if [ "${1:-}" != "force" ] && [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then exit 0; fi
git reset -q --hard origin/main
echo "== $(date -Is) deploying $(git log -1 --pretty='%h %s')"

# المفاتيحُ الثلاثةُ عامّةٌ (تُشحن في حزمة الموقع) وتُخبز وقتَ البناء.
set -a; . "$ROOT/.env"; set +a
docker build -q -t muhta:latest -f deploy/vps/Dockerfile \
  --build-arg NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
  --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="$NEXT_PUBLIC_SUPABASE_ANON_KEY" \
  --build-arg NEXT_PUBLIC_VAPID_PUBLIC_KEY="$NEXT_PUBLIC_VAPID_PUBLIC_KEY" \
  .
docker rm -f muhta >/dev/null 2>&1 || true
docker run -d --name muhta --restart always --network coolify \
  -l traefik.enable=true \
  -l "traefik.http.routers.muhta-http.rule=Host(\`$HOST\`)" \
  -l traefik.http.routers.muhta-http.entryPoints=http \
  -l traefik.http.routers.muhta-http.middlewares=redirect-to-https \
  -l "traefik.http.routers.muhta-https.rule=Host(\`$HOST\`)" \
  -l traefik.http.routers.muhta-https.entryPoints=https \
  -l traefik.http.routers.muhta-https.tls.certresolver=letsencrypt \
  -l traefik.http.services.muhta-svc.loadbalancer.server.port=80 \
  muhta:latest >/dev/null
docker image prune -f >/dev/null
echo "== up: https://$HOST"
