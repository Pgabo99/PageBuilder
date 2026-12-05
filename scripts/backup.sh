#!/usr/bin/env bash
# Mentés a futó Compose-stackről: backups/<adatbázis>-<UTC idő>.sql.gz (MySQL) és .sites.tar.gz (a publikált
# webhelyek kötete, sites-data), mindkettő .sha256-tal. Csak olvas.
# A jelszó a konténer környezetéből jön (MYSQL_PWD), így nem kerül a parancssorba és a folyamatlistába.
# Az alkalmazás felhasználójával fut (legkisebb jogosultság). Kimenet (stdout): az adatbázis-mentés útvonala
# (a kötet-archívum neve ugyanaz .sites.tar.gz végződéssel).
# A kötetet az Nginx (csak olvasható csatolás) konténeréből archiválja. Nem pillanatkép: a publikálás könyvtárcseréje
# (átnevezés) miatt minden webhelykönyvtár ép, de a mentés közben publikált webhely régi vagy új változata kerülhet be;
# ha egy könyvtár menet közben tűnik el, a tar hibával leáll, és a mentést újra kell futtatni. Az átmeneti, "."-tal
# kezdődő könyvtárakat kihagyja. Üres kötetet (nincs publikált webhely) elutasít.
# Környezet: BACKUP_DIR (alap: backups), DC (alap: docker compose; pl. --env-file megadásához).
# A mentés valódi felhasználói adatot (e-mail, jelszó-hash) tartalmazhat: a backups/ nincs verziókezelésben.
set -euo pipefail

cd "$(dirname "$0")/.."

DC="${DC:-docker compose}"
dir="${BACKUP_DIR:-backups}"

sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$@"; else shasum -a 256 "$@"; fi; }

umask 077
mkdir -p "$dir"

db="$($DC exec -T mysql sh -c 'printf %s "$MYSQL_DATABASE"')"
file="$dir/$db-$(date -u +%Y%m%dT%H%M%SZ).sql.gz"
sites="${file%.sql.gz}.sites.tar.gz"
trap 'rm -f "$file.partial" "$sites.partial"' EXIT

# --single-transaction: konzisztens pillanatkép zárolás nélkül (InnoDB).
# --set-gtid-purged=OFF: a MySQL 9 image-ben a GTID alapból be van kapcsolva, és az AUTO érték FLUSH TABLES-t kérne
# (RELOAD jog kellene az app-felhasználónak); egy önálló adatbázis visszaállításához a GTID-utasítások sem kellenek.
# A maszkolási szabályokról szóló figyelmeztetés (nincs SELECT jog a mysql sémára; a projekt nem használ ilyet)
# ártalmatlan, csak azt a sort szűrjük, minden más hiba látszik.
$DC exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump --single-transaction --set-gtid-purged=OFF --routines --triggers --no-tablespaces -u"$MYSQL_USER" "$MYSQL_DATABASE"' \
  2> >(grep -v 'column_masking_policy' >&2) |
  gzip >"$file.partial"

# Ép tömörítés és teljes dump: a mysqldump a végén kiírja a "Dump completed" sort.
gzip -t "$file.partial"
gzip -dc "$file.partial" | tail -n 1 | grep -q 'Dump completed' || {
  echo "HIBA: a mentés csonka (nincs 'Dump completed' sor)." >&2
  exit 1
}

# Publikált webhelyek: a "[!.]*" kihagyja az átmeneti ".<slug>.new-*" és ".<slug>.old-*" könyvtárakat; üres kötetnél
# a teszt hibára fut, így a tar nem is indul.
$DC exec -T nginx sh -c 'cd /var/www/sites && set -- [!.]* && [ -e "$1" ] && exec tar -cf - "$@"' |
  gzip >"$sites.partial" || {
  echo "HIBA: a publikált webhelyek mentése sikertelen vagy a kötet üres." >&2
  exit 1
}
gzip -t "$sites.partial"
[ -n "$(gzip -dc "$sites.partial" | tar -tf - | head -n 1)" ] || {
  echo "HIBA: a webhelykötet-mentés üres." >&2
  exit 1
}

mv "$file.partial" "$file"
mv "$sites.partial" "$sites"
(cd "$dir" && sha256 "$(basename "$file")" >"$(basename "$file").sha256")
(cd "$dir" && sha256 "$(basename "$sites")" >"$(basename "$sites").sha256")

echo "Mentés kész: $file és $sites" >&2
echo "$file"
