#!/usr/bin/env bash
# نشرُ المحطة على الخادم الخاصّ — نسخةٌ احتياطيّة. يعمل من cron كلَّ دقيقتين:
# إن لم يتغيّر main لا يفعل شيئاً.
#   /opt/muhta/deploy.sh        ← ينشر فقط إن جاءت دفعةٌ جديدة
#   /opt/muhta/deploy.sh force  ← يعيد البناءَ والتشغيل الآن
#
# النمطُ نفسُه المجرَّبُ في /opt/station/deploy.sh — جارُه على الخادم نفسِه.
set -euo pipefail
ROOT=/opt/muhta
REPO=$ROOT/repo
HOST=${MUHTA_HOST:-muhta.187.124.112.104.sslip.io}
cd "$REPO"
git fetch -q origin main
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
