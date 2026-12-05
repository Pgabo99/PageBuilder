#!/usr/bin/env bash
# MySQL- és webhelykötet-visszaállítás a backup.sh mentéséből.
#
# Használat:
#   scripts/restore.sh <mentés.sql.gz> [--expect <manifeszt>] [--expect-sites <fájllista>]
#                                                               külön <adatbázis>_restore adatbázisba tölt; a kötet
#                                                               archívumát csak ellenőrzi (nem ír a kötetre)
#   scripts/restore.sh <mentés.sql.gz> --live                   az élő adatbázist dobja el és tölti újra, a
#                                                               sites-data kötet tartalmát is lecseréli
#   scripts/restore.sh --manifest [adatbázis]                   táblánkénti sorszám és checksum (alap: az élő adatbázis)
#   scripts/restore.sh --sites-manifest                         a publikált fájlok sha256-listája (sites-data)
#
# Az élő visszaállítás destruktív: csak --live és CONFIRM_RESTORE_LIVE=yes együtt engedélyezett; előtte érdemes
# leállítani a backend és worker szolgáltatást. A manifeszt (tábla, sorszám, CHECKSUM TABLE) az ellenőrzés alapja:
# --expect esetén eltérésnél a szkript hibával áll le; --expect nélkül, külön adatbázisnál az élő adatbázissal
# összeveti és jelzi az eltérést (a mentés óta történt írás miatt az normális). A kötet-archívum (<mentés>.sites.tar.gz,
# ha létezik) ugyanilyen checksum-védelem alatt áll, és az adatbázis érintése előtt ellenőrzött; --expect-sites esetén
# a visszaállított fájlok listája egyezzen a megadottal. A kötetet az élő visszaállítás egy eldobható worker-konténerből
# írja (a worker a kötet egyetlen író szolgáltatása). Környezet: DC (alap: docker compose).
set -euo pipefail

cd "$(dirname "$0")/.."

DC="${DC:-docker compose}"

die() { echo "HIBA: $*" >&2; exit 2; }
usage() { die "Használat: scripts/restore.sh <mentés.sql.gz> [--live] [--expect <manifeszt>] [--expect-sites <fájllista>] | --manifest [adatbázis] | --sites-manifest"; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

# mysql root-ként a konténerben; a jelszó a konténer környezetéből jön, nem a parancssorból.
mysql_root() { $DC exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' _ "$@"; }
valid_name() { [[ "$1" =~ ^[A-Za-z0-9_]+$ ]] || die "Érvénytelen adatbázisnév: $1"; }

# Táblánként: név, sorszám, CHECKSUM TABLE (rendezve).
manifest() {
  local db="$1" tables t rows sum
  valid_name "$db"
  tables="$(mysql_root -N -B -e "SELECT table_name FROM information_schema.tables WHERE table_schema='$db' AND table_type='BASE TABLE' ORDER BY table_name" | tr -d '\r')"
  for t in $tables; do
    rows="$(mysql_root -N -B -e "SELECT COUNT(*) FROM \`$db\`.\`$t\`" | tr -d '\r')"
    sum="$(mysql_root -N -B -e "CHECKSUM TABLE \`$db\`.\`$t\`" | tr -d '\r' | cut -f2)"
    printf '%s\t%s\t%s\n' "$t" "$rows" "$sum"
  done
}

# A publikált fájlok sha256-listája (útvonal szerint rendezve); az Nginx csak olvasható csatolásából olvas. A rejtett
# (átmeneti) könyvtárak kimaradnak, mint a mentésből is.
sites_manifest() {
  $DC exec -T nginx sh -c 'cd /var/www/sites && find . -type f ! -path "./.*" | sort | xargs -r sha256sum' | tr -d '\r'
}
# Ugyanez egy könyvtárra a hoszton (a mentésből kicsomagolt tartalomhoz).
# A sed a Windowson (Git Bash) kiírt bináris jelölőt ("*") egységesíti a konténer kimenetével.
dir_manifest() { (cd "$1" && find . -type f | LC_ALL=C sort | xargs -r -d '\n' sha256sum | sed 's/^\([0-9a-f]*\) [ *]/\1  /'); }

dump=""
live=no
expect=""
expect_sites=""
mode=restore
manifest_db=""

[ $# -gt 0 ] || usage
if [ "$1" = "--manifest" ]; then
  mode=manifest
  manifest_db="${2:-}"
elif [ "$1" = "--sites-manifest" ]; then
  mode=sites-manifest
else
  while [ $# -gt 0 ]; do
    case "$1" in
      --live) live=yes ;;
      --expect)
        shift
        expect="${1:-}"
        ;;
      --expect-sites)
        shift
        expect_sites="${1:-}"
        ;;
      -*) die "Ismeretlen kapcsoló: $1" ;;
      *) dump="$1" ;;
    esac
    shift
  done
fi

if [ "$mode" = "manifest" ]; then
  [ -n "$manifest_db" ] || manifest_db="$($DC exec -T mysql sh -c 'printf %s "$MYSQL_DATABASE"')"
  manifest "$manifest_db"
  exit 0
fi
if [ "$mode" = "sites-manifest" ]; then
  sites_manifest
  exit 0
fi

# Védelmek: minden ellenőrzés az adatbázis és a kötet bármilyen érintése előtt fut.
[ -n "$dump" ] || usage
[ -f "$dump" ] || die "Nincs ilyen mentés: $dump"
[ -f "$dump.sha256" ] || die "Hiányzik a checksum-fájl: $dump.sha256"
(cd "$(dirname "$dump")" && sha256 -c "$(basename "$dump").sha256" >/dev/null 2>&1) || die "Checksum-eltérés: a mentés sérült vagy módosult."
[ -z "$expect" ] || [ -f "$expect" ] || die "Nincs ilyen manifeszt: $expect"
[ -z "$expect_sites" ] || [ -f "$expect_sites" ] || die "Nincs ilyen fájllista: $expect_sites"
if [ "$live" = yes ] && [ "${CONFIRM_RESTORE_LIVE:-}" != "yes" ]; then
  die "Az élő visszaállítás destruktív: állítsd be a CONFIRM_RESTORE_LIVE=yes változót."
fi

# A webhelykötet archívuma az adatbázis-mentés mellett: ugyanaz a név .sites.tar.gz végződéssel. Ha van, ugyanazok a
# védelmek vonatkoznak rá, és tartalma még a visszaállítás előtt kicsomagolva ellenőrződik.
sites="${dump%.sql.gz}.sites.tar.gz"
has_sites=no
if [ -f "$sites" ]; then
  has_sites=yes
  [ -f "$sites.sha256" ] || die "Hiányzik a checksum-fájl: $sites.sha256"
  (cd "$(dirname "$sites")" && sha256 -c "$(basename "$sites").sha256" >/dev/null 2>&1) || die "Checksum-eltérés: a webhelykötet-mentés sérült vagy módosult."
elif [ -n "$expect_sites" ]; then
  die "Nincs webhelykötet-mentés: $sites"
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [ "$has_sites" = yes ]; then
  gzip -t "$sites" || die "A webhelykötet-mentés tömörítése hibás."
  mkdir "$work/sites"
  gzip -dc "$sites" | tar -xf - -C "$work/sites" || die "A webhelykötet-mentés nem csomagolható ki."
  dir_manifest "$work/sites" >"$work/sites-archive.manifest"
  [ -s "$work/sites-archive.manifest" ] || die "A webhelykötet-mentés nem tartalmaz fájlt."
fi

db="$($DC exec -T mysql sh -c 'printf %s "$MYSQL_DATABASE"')"
valid_name "$db"
if [ "$live" = yes ]; then target="$db"; else target="${db}_restore"; fi

start="$(date +%s)"
[ "$live" = yes ] && echo "FIGYELEM: az élő adatbázis ($db) eldobása és újratöltése." >&2

mysql_root -e "DROP DATABASE IF EXISTS \`$target\`; CREATE DATABASE \`$target\`"
gzip -dc "$dump" | mysql_root "$target"
manifest "$target" >"$work/restored.manifest"

tables="$(wc -l <"$work/restored.manifest" | tr -d ' ')"
echo "Visszaállítva: $target ($tables tábla)" >&2

status=0
if [ -n "$expect" ]; then
  if diff <(tr -d '\r' <"$expect") "$work/restored.manifest" >"$work/diff.txt"; then
    echo "ELLENŐRZÉS: a visszaállított adatbázis egyezik a manifesztel." >&2
  else
    echo "ELTÉRÉS a manifesztől (tábla, sorszám, checksum):" >&2
    cat "$work/diff.txt" >&2
    status=1
  fi
elif [ "$live" = no ]; then
  manifest "$db" >"$work/live.manifest"
  if diff "$work/live.manifest" "$work/restored.manifest" >"$work/diff.txt"; then
    echo "ELLENŐRZÉS: egyezik az élő adatbázissal." >&2
  else
    echo "Eltér az élő adatbázistól (a mentés óta történt írás esetén ez várt):" >&2
    cat "$work/diff.txt" >&2
  fi
fi

if [ "$has_sites" = yes ]; then
  if [ "$live" = yes ]; then
    echo "FIGYELEM: a sites-data kötet tartalmának lecserélése." >&2
    # Eldobható worker-konténer: a worker az egyetlen író, és így akkor is működik, ha a szolgáltatás le van állítva.
    gzip -dc "$sites" | $DC run --rm --no-deps -T worker sh -c 'cd /var/www/sites && find . -mindepth 1 -maxdepth 1 -exec rm -rf {} + && tar -xf -' ||
      die "A sites-data visszaállítása sikertelen."
    sites_manifest >"$work/sites-restored.manifest"
    if diff "$work/sites-archive.manifest" "$work/sites-restored.manifest" >"$work/sites-diff.txt"; then
      echo "Visszaállítva: sites-data ($(wc -l <"$work/sites-restored.manifest" | tr -d ' ') fájl)" >&2
    else
      echo "ELTÉRÉS: a kötet tartalma nem egyezik az archívummal:" >&2
      cat "$work/sites-diff.txt" >&2
      status=1
    fi
    compare_with="$work/sites-restored.manifest"
  else
    echo "A webhelykötet-mentés ép ($(wc -l <"$work/sites-archive.manifest" | tr -d ' ') fájl); a kötetet külön visszaállításkor nem írjuk felül." >&2
    compare_with="$work/sites-archive.manifest"
  fi
  if [ -n "$expect_sites" ]; then
    if diff <(tr -d '\r' <"$expect_sites") "$compare_with" >"$work/sites-diff.txt"; then
      echo "ELLENŐRZÉS: a webhelyfájlok egyeznek a megadott listával." >&2
    else
      echo "ELTÉRÉS a megadott fájllistától:" >&2
      cat "$work/sites-diff.txt" >&2
      status=1
    fi
  fi
fi

echo "Visszaállítás ideje: $(($(date +%s) - start)) s" >&2
exit "$status"
