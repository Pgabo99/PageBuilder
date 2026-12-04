#!/usr/bin/env bash
# Katasztrófa-gyakorlat (adatbázis ÉS publikált webhelyek kötete, sites-data): adatvesztés, élő visszaállítás,
# ellenőrzés az adatbázisban, HTTP-n és fájlszinten, mért RPO/RTO, KIZÁRÓLAG az elkülönített
# "pagebuilder-recovery" projekten és mesterséges adattal (e2e/e2e.env placeholderei, saját port és volume-ok).
# A fejlesztői stack és adatai érintetlenek: minden destruktív lépés előtt ellenőrzi a projekt, az adatbázis és
# az adatok azonosságát. A takarítás hiba esetén is lefut, és csak ennek a projektnek az erőforrásait törli.
# Követelmény: bash, curl, docker compose; a repó gyökeréből vagy bárhonnan fut.
set -euo pipefail

cd "$(dirname "$0")/.."

PROJECT=pagebuilder-recovery
EXPECTED_DB=pagebuilder_e2e
export COMPOSE_PROJECT_NAME="$PROJECT"
export NGINX_PORT=18082
BASE="http://localhost:$NGINX_PORT"
export DC="docker compose --env-file e2e/e2e.env"
work="$(mktemp -d)"
export BACKUP_DIR="$work/backups"

die() { echo "HIBA: $*" >&2; exit 1; }
step() { printf '\n== %s\n' "$*"; }
now() { date +%s; }
mysql_root() { $DC exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' _ "$@"; }
rows_of() { awk -F'\t' -v t="$2" '$1 == t { print $2 }' "$1"; }

# Destruktív lépés előtt: csak a gyakorlat saját projektje, adatbázisa és mesterséges adata érintett.
assert_identity() {
  local check_data="${1:-yes}" cid label db others
  [ "$COMPOSE_PROJECT_NAME" = "$PROJECT" ] || die "a Compose-projekt neve nem $PROJECT"
  cid="$($DC ps -q mysql)"
  [ -n "$cid" ] || die "a mysql konténer nem található a $PROJECT projektben"
  label="$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$cid")"
  [ "$label" = "$PROJECT" ] || die "a mysql konténer nem a $PROJECT projekté (címke: $label)"
  label="$(docker volume inspect -f '{{index .Labels "com.docker.compose.project"}}' "${PROJECT}_sites-data")" || die "nincs ${PROJECT}_sites-data kötet"
  [ "$label" = "$PROJECT" ] || die "a sites-data kötet nem a $PROJECT projekté (címke: $label)"
  db="$($DC exec -T mysql sh -c 'printf %s "$MYSQL_DATABASE"')"
  [ "$db" = "$EXPECTED_DB" ] || die "az adatbázis neve nem $EXPECTED_DB (hanem: $db)"
  if [ "$check_data" = yes ]; then
    others="$(mysql_root -N -B -e "SELECT COUNT(*) FROM \`$db\`.users WHERE email NOT LIKE 'smoke-%@example.com'" | tr -d '\r')"
    [ "$others" = 0 ] || die "az adatbázisban nem mesterséges felhasználó is van"
  fi
  echo "Azonosság rendben: projekt $PROJECT, adatbázis $db$([ "$check_data" = yes ] && echo ', csak mesterséges adat')"
}

cleanup() {
  if [ "$COMPOSE_PROJECT_NAME" = "$PROJECT" ]; then $DC down -v --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$work"
}
trap cleanup EXIT

step "Előkészítés: tiszta indulás a saját projekten"
$DC down -v --remove-orphans >/dev/null 2>&1 || true
# A backend/.env és a vendor a hosttal közös; meglévő APP_KEY-t nem írunk felül.
[ -f backend/.env ] || cp backend/.env.example backend/.env
$DC build backend frontend
[ -d backend/vendor ] || $DC run --rm --no-deps backend composer install --no-interaction --no-progress
grep -q '^APP_KEY=.\+' backend/.env || $DC run --rm --no-deps backend php artisan key:generate
$DC run --rm --no-deps backend chmod -R a+rwX storage bootstrap/cache
$DC run --rm --no-deps frontend npm ci --no-fund --no-audit
$DC up -d --wait mysql redis backend worker frontend nginx
$DC exec -T backend php artisan migrate --force

step "Mesterséges adat az alkalmazás felhasználói útján, publikálással (smoke teszt)"
SMOKE_OUT="$work/site.txt" bash scripts/smoke.sh
slug="$(sed -n 1p "$work/site.txt")"
marker="$(sed -n 2p "$work/site.txt")"
bash scripts/restore.sh --manifest >"$work/before.manifest"
bash scripts/restore.sh --sites-manifest >"$work/before-sites.manifest"
[ -s "$work/before-sites.manifest" ] || die "a publikált webhelynek nincs fájlja a mentés előtt"
page_before="$(curl -fsS "$BASE/sites/$slug/" | sha256sum | cut -d' ' -f1)"
curl -fsS "$BASE/sites/$slug/" | grep -q "$marker" || die "a publikált oldal nem tartalmazza a szöveget a mentés előtt"

step "Mentés"
t_backup_start="$(now)"
backup="$(bash scripts/backup.sh)"
t_backup_done="$(now)"

step "A mentés után keletkező adat (ez elvész a katasztrófában)"
sleep 1 # különböző másodpercben induljon a második felhasználó
SMOKE_OUT="$work/site2.txt" bash scripts/smoke.sh
slug2="$(sed -n 1p "$work/site2.txt")"
bash scripts/restore.sh --manifest >"$work/pre-disaster.manifest"

step "Katasztrófa: az élő adatbázis eldobása és a sites-data kiürítése"
assert_identity yes
t_disaster="$(now)"
mysql_root -e "DROP DATABASE \`$EXPECTED_DB\`"
exists="$(mysql_root -N -B -e "SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='$EXPECTED_DB'" | tr -d '\r')"
[ "$exists" = 0 ] || die "az adatvesztés nem történt meg"
# Eldobható worker-konténer (a kötet egyetlen írója); a kötet azonosságát az assert_identity ellenőrizte.
$DC run --rm --no-deps -T worker sh -c 'cd /var/www/sites && find . -mindepth 1 -maxdepth 1 -exec rm -rf {} +'
[ -z "$(bash scripts/restore.sh --sites-manifest)" ] || die "a sites-data adatvesztése nem történt meg"
code="$(curl -sS -o /dev/null -w '%{http_code}' "$BASE/sites/$slug/")"
[ "$code" = 404 ] || die "a publikált oldal az adatvesztés után is elérhető (HTTP $code)"
if bash scripts/smoke.sh >/dev/null 2>&1; then die "az alkalmazás az adatvesztés után is működik (váratlan)"; fi
echo "Az adatvesztés megtörtént: az adatbázis és a publikált webhelyek nincsenek meg (/sites/$slug/: HTTP $code), az alkalmazás nem működik."

step "Visszaállítás az élő adatbázisra és a sites-data kötetre (csak a gyakorlat projektjén)"
$DC stop backend worker
assert_identity no
t_restore_start="$(now)"
CONFIRM_RESTORE_LIVE=yes bash scripts/restore.sh "$backup" --live --expect "$work/before.manifest" --expect-sites "$work/before-sites.manifest"
t_restore_done="$(now)"
$DC up -d --wait backend worker
# Az Nginx az induláskor oldja fel a backend címét; az újraindított backend új IP-t kaphat (különben 502).
$DC restart nginx
$DC up -d --wait nginx
t_services="$(now)"

step "Ellenőrzés a visszaállítás után"
# (a) Adatbázis: a manifeszt-egyezést a restore.sh már ellenőrizte; itt a felhasználó, a webhely és az oldal is.
for q in "users WHERE email='$slug@example.com'" "websites WHERE slug='$slug'" \
  "pages WHERE website_id=(SELECT id FROM \`$EXPECTED_DB\`.websites WHERE slug='$slug')"; do
  n="$(mysql_root -N -B -e "SELECT COUNT(*) FROM \`$EXPECTED_DB\`.$q" | tr -d '\r')"
  [ "$n" -ge 1 ] || die "az adatbázisból hiányzik: $q"
done
n="$(mysql_root -N -B -e "SELECT COUNT(*) FROM \`$EXPECTED_DB\`.websites WHERE slug='$slug2'" | tr -d '\r')"
[ "$n" = 0 ] || die "a mentés után létrehozott webhely visszaállt (váratlan)"
echo "Adatbázis rendben: felhasználó, webhely és oldal visszaállt; a manifeszt egyezik."
t_db_ok="$(now)"
# (b) HTTP: a publikált oldal elérhető, tartalma azonos a mentés előttivel; a mentés utáni webhely nincs meg.
curl -fsS "$BASE/sites/$slug/" | grep -q "$marker" || die "a visszaállított oldal nem tartalmazza a szöveget ($marker)"
page_after="$(curl -fsS "$BASE/sites/$slug/" | sha256sum | cut -d' ' -f1)"
[ "$page_after" = "$page_before" ] || die "a visszaállított oldal tartalma eltér a mentés előttitől"
code="$(curl -sS -o /dev/null -w '%{http_code}' "$BASE/sites/$slug2/")"
[ "$code" = 404 ] || die "a mentés utáni webhely elérhető a visszaállítás után (HTTP $code)"
echo "HTTP rendben: /sites/$slug/ elérhető és azonos; a mentés utáni webhely nincs meg (404)."
t_http_ok="$(now)"
# (c) Fájlok: a visszaállított kötet fájllistája és checksumjai egyeznek a mentés előttivel.
bash scripts/restore.sh --sites-manifest >"$work/after-sites.manifest"
diff "$work/before-sites.manifest" "$work/after-sites.manifest" || die "a visszaállított fájlok eltérnek a mentés előttitől"
files="$(wc -l <"$work/after-sites.manifest" | tr -d ' ')"
echo "Fájlok rendben: $files fájl, a sha256-lista egyezik a mentés előttivel."
t_files_ok="$(now)"
# (d) Alkalmazásszint: új felhasználói út (regisztráció, publikálás, kiszolgálás) a visszaállított rendszeren.
bash scripts/smoke.sh
t_recovered="$(now)"

users_before="$(rows_of "$work/before.manifest" users)"
users_pre="$(rows_of "$work/pre-disaster.manifest" users)"
[ "$users_pre" -gt "$users_before" ] || die "a forgatókönyv érvénytelen: nincs mentés utáni adat"

rpo=$((t_disaster - t_backup_start))
rto=$((t_recovered - t_disaster))
backup_bytes="$(wc -c <"$backup" | tr -d ' ')"
sites_bytes="$(wc -c <"${backup%.sql.gz}.sites.tar.gz" | tr -d ' ')"
summary="$(cat <<EOF
### Katasztrófa-gyakorlat eredménye (pagebuilder-recovery, mesterséges adat)

| Mérés | Érték |
|---|---|
| RPO (a mentés kezdete és az adatvesztés között) | ${rpo} s |
| RTO (az adatvesztéstől a teljes ellenőrzés sikeréig) | ${rto} s |
| ebből a szolgáltatások leállítása | $((t_restore_start - t_disaster)) s |
| ebből a visszaállítás (adatbázis, sites-data) és a manifeszt-ellenőrzés | $((t_restore_done - t_restore_start)) s |
| ebből a szolgáltatások újraindítása | $((t_services - t_restore_done)) s |
| ebből az adatbázis-ellenőrzés | $((t_db_ok - t_services)) s |
| ebből az oldal HTTP-ellenőrzése | $((t_http_ok - t_db_ok)) s |
| ebből a fájlellenőrzés | $((t_files_ok - t_http_ok)) s |
| ebből az alkalmazásszintű smoke teszt | $((t_recovered - t_files_ok)) s |
| mentés időtartama (adatbázis és sites-data) | $((t_backup_done - t_backup_start)) s |
| mentés mérete (adatbázis, sites-data) | ${backup_bytes}, ${sites_bytes} bájt |
| elveszett felhasználó (a mentés után keletkezett) | $((users_pre - users_before)) (${users_pre} → ${users_before}) |
| visszaállított webhelyfájlok | ${files} fájl, sha256-lista egyezik |
| adatintegritás | a táblák sorszáma és checksumja egyezik; a /sites/<slug>/ oldal tartalma azonos |
EOF
)"
echo
echo "$summary"
[ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "$summary" >>"$GITHUB_STEP_SUMMARY"
echo
echo "A gyakorlat sikeres."
