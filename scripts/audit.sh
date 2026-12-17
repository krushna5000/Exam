#!/usr/bin/env bash
# Build-output audit. Usage: SUPABASE_SERVICE_ROLE_KEY=... UPSTASH_REDIS_REST_TOKEN=... npm run audit
set -u
npx next build >/dev/null 2>&1 || { echo "build failed"; exit 1; }
fail=0
for v in SUPABASE_SERVICE_ROLE_KEY UPSTASH_REDIS_REST_TOKEN; do
  val="${!v:-}"; [ "${#val}" -lt 16 ] && { echo "skip $v (not set or shorter than 16 chars, would false-match)"; continue; }
  if grep -rqF -- "$val" .next/static; then echo "FAIL: $v found in client bundle"; fail=1; else echo "PASS: $v not in client bundle"; fi
done
# Student pages must not ship the correct-answer key (admin pages legitimately do)
if grep -rlE "correct_?[oO]ption_?[iI]d" .next/static | grep -v "/admin/" | grep -q .; then
  echo "FAIL: correct-option key in a non-admin chunk"; fail=1
else echo "PASS: correct-option key only in admin chunks"; fi
for f in $(find src/app/api -name route.ts | grep -v "api/auth/"); do
  grep -qE "requireAdmin|requireStudent" "$f" || { echo "FAIL: $f has no auth guard"; fail=1; }
done
exit $fail
