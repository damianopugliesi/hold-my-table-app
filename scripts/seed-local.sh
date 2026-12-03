#!/usr/bin/env bash
# Seeds the LOCAL backend with one published restaurant configured like the first real one.
#
# Local only: never run it in CI, never against production. It does not start the backend and
# does not touch containers. Requires bash, curl and jq.
#
#   scripts/seed-local.sh            # prints e-mail, password and slug at the end
#
# Optional environment: API_BASE (default http://localhost:8080), MAILPIT_BASE (default
# http://localhost:8025). Every run creates a NEW owner and restaurant (unique suffix).
# Day of week follows the contract range 1..7 (ISO: 1 = Monday ... 7 = Sunday).
set -euo pipefail

API_BASE="${API_BASE:-http://localhost:8080}"
MAILPIT_BASE="${MAILPIT_BASE:-http://localhost:8025}"
API="$API_BASE/api/v1/manager"

fail() { echo "seed-local: $*" >&2; exit 1; }

for tool in curl jq; do
  command -v "$tool" >/dev/null 2>&1 || fail "'$tool' is required but not installed."
done

# Preflight (docs/backend-testing.md): stop, never start anything, if a service is down.
ready="$(curl -s --max-time 5 "$API_BASE/actuator/health/readiness" || true)"
[ "$(printf '%s' "$ready" | jq -r '.status? // empty' 2>/dev/null)" = "UP" ] \
  || fail "backend not ready at $API_BASE (expected {\"status\":\"UP\"}). Start it yourself as described in docs/backend-testing.md, then retry. Nothing was created."
curl -s --max-time 5 -o /dev/null -f "$MAILPIT_BASE/api/v1/info" \
  || fail "Mailpit not reachable at $MAILPIT_BASE. Start it yourself (backend docker compose), then retry. Nothing was created."

# api METHOD PATH [JSON_BODY]: prints the response body, fails with status and error code only.
TOKEN=""
api() {
  local method="$1" path="$2" body="${3:-}" out status
  local args=(-s --max-time 20 -X "$method" -H "Accept: application/json" -w $'\n%{http_code}')
  [ -n "$TOKEN" ] && args+=(-H "Authorization: Bearer $TOKEN")
  [ -n "$body" ] && args+=(-H "Content-Type: application/json" --data "$body")
  out="$(curl "${args[@]}" "$API$path")" || fail "$method $path: no answer from the backend."
  status="${out##*$'\n'}"
  out="${out%$'\n'*}"
  case "$status" in
    2??) printf '%s' "$out" ;;
    *) fail "$method $path -> HTTP $status $(printf '%s' "$out" | jq -r '.code? // empty' 2>/dev/null)" ;;
  esac
}

suffix="$(date +%s)$RANDOM"
EMAIL="seed-$suffix@example.test"
# Finite read (no SIGPIPE under pipefail). Upper, lower, digit and symbol are always present.
PASSWORD="Seed-$(head -c 9 /dev/urandom | od -An -tx1 | tr -d ' \n')-9a!"
RESTAURANT="Osteria Seed $suffix"
SLUG="osteria-seed-$suffix"

echo "1/9 sign up"
api POST /auth/register "$(jq -n --arg e "$EMAIL" --arg p "$PASSWORD" --arg r "$RESTAURANT" \
  '{email:$e,password:$p,fullName:"Seed Owner",restaurantName:$r,locale:"it"}')" >/dev/null

echo "2/9 verify e-mail (reading the link from Mailpit)"
verify_token=""
for _ in $(seq 1 30); do
  id="$(curl -s --max-time 5 -G "$MAILPIT_BASE/api/v1/search" --data-urlencode "query=to:\"$EMAIL\"" \
    | jq -r '.messages[0].ID // empty' 2>/dev/null || true)"
  if [ -n "$id" ]; then
    verify_token="$(curl -s --max-time 5 "$MAILPIT_BASE/api/v1/message/$id" \
      | jq -r '[.Text, .HTML] | map(. // "") | join(" ")' \
      | grep -oE 'verify-email\?token=[A-Za-z0-9._~-]+' | head -n 1 | cut -d= -f2 || true)"
    [ -n "$verify_token" ] && break
  fi
  sleep 2
done
[ -n "$verify_token" ] || fail "no verification e-mail for $EMAIL in Mailpit after 60 s (outbox worker slow or rate limited)."
api POST /auth/verify-email "$(jq -n --arg t "$verify_token" '{token:$t}')" >/dev/null

echo "3/9 log in"
TOKEN="$(api POST /auth/login "$(jq -n --arg e "$EMAIL" --arg p "$PASSWORD" '{email:$e,password:$p}')" | jq -r '.accessToken')"
[ -n "$TOKEN" ] && [ "$TOKEN" != "null" ] || fail "login returned no access token."

echo "4/9 restaurant data and booking settings"
profile="$(api GET /restaurant)"
api PUT /restaurant "$(printf '%s' "$profile" | jq --arg slug "$SLUG" \
  '{name,slug:$slug,timezone,phone:"+390612345678",email,addressLine:"Via dei Test 1",city:"Roma",postalCode:"00100",countryCode,defaultLocale,supportedLocales,version}')" >/dev/null
settings="$(api GET /restaurant/booking-settings)"
api PUT /restaurant/booking-settings "$(printf '%s' "$settings" | jq '.confirmationMode = "MANUAL"')" >/dev/null

echo "5/9 area Sala (INDOOR) with 5 tables"
sala="$(api POST /areas '{"name":"Sala","kind":"INDOOR","bookableOnline":true,"sortOrder":1}' | jq -r '.id')"
for n in 1 2 3 4 5; do
  api POST /tables "$(jq -n --arg a "$sala" --argjson n "$n" \
    '{areaId:$a,label:("T"+($n|tostring)),kind:"TABLE",minSeats:1,maxSeats:4,sortOrder:$n}')" >/dev/null
done

echo "6/9 area Bancone (COUNTER) with a shared counter of 10 seats, max 4 per party"
bancone="$(api POST /areas '{"name":"Bancone","kind":"COUNTER","bookableOnline":true,"sortOrder":2}' | jq -r '.id')"
api POST /tables "$(jq -n --arg a "$bancone" \
  '{areaId:$a,label:"Bancone",kind:"COUNTER",minSeats:1,maxSeats:10,maxPartySize:4,sortOrder:1}')" >/dev/null

echo "7/9 area Aperitivo with one table"
aperitivo="$(api POST /areas '{"name":"Aperitivo","kind":"OUTDOOR","bookableOnline":true,"sortOrder":3}' | jq -r '.id')"
api POST /tables "$(jq -n --arg a "$aperitivo" \
  '{areaId:$a,label:"A1",kind:"TABLE",minSeats:1,maxSeats:4,sortOrder:1}')" >/dev/null

echo "8/9 shifts (Tuesday to Sunday)"
for day in 2 3 4 5 6 7; do
  # Dinner: ROLLING every 15 min, 19:00 to 22:00, Sala only (the counter has its own FIXED shifts).
  api POST /shifts "$(jq -n --arg a "$sala" --argjson d "$day" \
    '{areaId:$a,name:"Cena",dayOfWeek:$d,start:"19:00",lastSeating:"22:00",seatingMode:"ROLLING",slotInterval:15,durationMin:105}')" >/dev/null
  # Omakase: FIXED seatings 19:00 and 21:15 on the counter.
  api POST /shifts "$(jq -n --arg a "$bancone" --argjson d "$day" \
    '{areaId:$a,name:"Omakase",dayOfWeek:$d,start:"19:00",lastSeating:"21:15",seatingMode:"FIXED",seatings:["19:00","21:15"],durationMin:120}')" >/dev/null
  # Aperitivo: ROLLING, limited to the aperitivo area.
  api POST /shifts "$(jq -n --arg a "$aperitivo" --argjson d "$day" \
    '{areaId:$a,name:"Aperitivo",dayOfWeek:$d,start:"17:30",lastSeating:"18:30",seatingMode:"ROLLING",slotInterval:15,durationMin:75}')" >/dev/null
done

echo "9/9 publish"
api POST /restaurant/publish >/dev/null
onboarding="$(api GET /restaurant/onboarding)"
[ "$(printf '%s' "$onboarding" | jq -r '.published')" = "true" ] || fail "restaurant not published: missing steps $(printf '%s' "$onboarding" | jq -c '.missingSteps')"

echo
echo "Seed done (local only). Throwaway values, never commit them."
echo "  e-mail:     $EMAIL"
echo "  password:   $PASSWORD"
echo "  slug:       $SLUG"
echo "  restaurant: $RESTAURANT"
