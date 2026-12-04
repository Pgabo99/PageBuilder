#!/usr/bin/env bash
# A backup.sh és a restore.sh védelmeinek offline tesztje. A DC egy kamu parancs, amely naplózza a hívását:
# ha egy védelem tilt, a szkript nem érintheti az adatbázist és a webhelykötetet, tehát a napló üres marad.
# A backup.sh tesztje másik kamu DC-vel fut (lásd lent): a csonka és az üres webhelykötet-mentés elutasítása.
set -uo pipefail

cd "$(dirname "$0")/.."
RESTORE="$PWD/scripts/restore.sh"

failures=0
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

ok() { echo "OK   $1"; }
bad() { echo "HIBA $1" >&2; failures=$((failures + 1)); }

printf '#!/bin/sh\necho "$@" >> "%s/dc.log"\nexit 1\n' "$work" >"$work/fake-dc"
chmod +x "$work/fake-dc"
export DC="$work/fake-dc"

# Egy ép és egy sérült mentés (mesterséges tartalom).
printf 'mesterseges\n' | gzip >"$work/jo.sql.gz"
(cd "$work" && { sha256sum jo.sql.gz 2>/dev/null || shasum -a 256 jo.sql.gz; } >jo.sql.gz.sha256)
cp "$work/jo.sql.gz" "$work/serult.sql.gz"
printf '0000000000000000000000000000000000000000000000000000000000000000  serult.sql.gz\n' >"$work/serult.sql.gz.sha256"
printf 'mesterseges\n' | gzip >"$work/nincs-ellenorzo.sql.gz"

# guard <név> <várt kilépési kód> <a kimenetben szereplő szöveg> <argumentumok...>
guard() {
  local name="$1" expected="$2" text="$3"
  shift 3
  : >"$work/dc.log"
  out="$(env "${ENVS[@]}" bash "$RESTORE" "$@" 2>&1)"
  code=$?
  [ "$code" = "$expected" ] && ok "$name: kilépési kód $expected" || bad "$name: kilépési kód $code (várt: $expected)"
  grep -qF -- "$text" <<<"$out" && ok "$name: üzenet: $text" || bad "$name: hiányzó üzenet: $text (kimenet: $out)"
  [ ! -s "$work/dc.log" ] && ok "$name: az adatbázis nem érintett" || bad "$name: a szkript hívta a DC-t: $(cat "$work/dc.log")"
}

ENVS=(X=1)
guard "nincs argumentum" 2 "Használat"
guard "hiányzó mentésfájl" 2 "Nincs ilyen mentés" "$work/nincs.sql.gz"
guard "hiányzó checksum-fájl" 2 "Hiányzik a checksum-fájl" "$work/nincs-ellenorzo.sql.gz"
guard "hibás checksum" 2 "Checksum-eltérés" "$work/serult.sql.gz"
guard "ismeretlen kapcsoló" 2 "Ismeretlen kapcsoló" "$work/jo.sql.gz" --torol-mindent
guard "élő visszaállítás megerősítés nélkül" 2 "CONFIRM_RESTORE_LIVE=yes" "$work/jo.sql.gz" --live
ENVS=(CONFIRM_RESTORE_LIVE=no)
guard "élő visszaállítás hibás megerősítéssel" 2 "CONFIRM_RESTORE_LIVE=yes" "$work/jo.sql.gz" --live
ENVS=(X=1)
guard "hiányzó manifeszt" 2 "Nincs ilyen manifeszt" "$work/jo.sql.gz" --expect "$work/nincs.manifest"

# Webhelykötet-archívumok az adatbázis-mentés mellett (név: <mentés>.sites.tar.gz).
mkdir "$work/tartalom"
printf 'mesterseges
' >"$work/tartalom/index.html"
sites_pair() { # <név> <archívum-parancs>
  cp "$work/jo.sql.gz" "$work/$1.sql.gz"
  cp "$work/jo.sql.gz.sha256" "$work/$1.sql.gz.sha256"
  sed -i "s/jo\.sql\.gz/$1.sql.gz/" "$work/$1.sql.gz.sha256"
}
sites_sha() { (cd "$work" && { sha256sum "$1" 2>/dev/null || shasum -a 256 "$1"; } >"$1.sha256"); }
sites_pair sk-nincs-ellenorzo
tar -cf - -C "$work/tartalom" . | gzip >"$work/sk-nincs-ellenorzo.sites.tar.gz"
sites_pair sk-serult
tar -cf - -C "$work/tartalom" . | gzip >"$work/sk-serult.sites.tar.gz"
printf '0000000000000000000000000000000000000000000000000000000000000000  sk-serult.sites.tar.gz
' >"$work/sk-serult.sites.tar.gz.sha256"
sites_pair sk-nem-gzip
printf 'nem tomoritett
' >"$work/sk-nem-gzip.sites.tar.gz"
sites_sha sk-nem-gzip.sites.tar.gz
sites_pair sk-ures
tar -cf - -T /dev/null | gzip >"$work/sk-ures.sites.tar.gz"
sites_sha sk-ures.sites.tar.gz
guard "hiányzó webhelykötet-checksum" 2 "Hiányzik a checksum-fájl: $work/sk-nincs-ellenorzo.sites.tar.gz.sha256" "$work/sk-nincs-ellenorzo.sql.gz"
guard "hibás webhelykötet-checksum" 2 "Checksum-eltérés: a webhelykötet-mentés" "$work/sk-serult.sql.gz"
guard "nem tömörített webhelykötet-mentés" 2 "tömörítése hibás" "$work/sk-nem-gzip.sql.gz"
guard "üres webhelykötet-mentés" 2 "nem tartalmaz fájlt" "$work/sk-ures.sql.gz"
guard "hiányzó fájllista" 2 "Nincs ilyen fájllista" "$work/jo.sql.gz" --expect-sites "$work/nincs.list"
: >"$work/ures.list"
guard "fájllista webhelykötet-mentés nélkül" 2 "Nincs webhelykötet-mentés" "$work/jo.sql.gz" --expect-sites "$work/ures.list"
guard "élő visszaállítás webhelykötettel megerősítés nélkül" 2 "CONFIRM_RESTORE_LIVE=yes" "$work/sk-nem-gzip.sql.gz" --live

# backup.sh: kamu DC, amely a mysql és az nginx hívásokat utánozza.
cat >"$work/backup-dc" <<'FAKE'
#!/bin/sh
case "$*" in
  *'printf %s'*) printf 'testdb' ;;
  *mysqldump*) printf -- '-- Dump completed on 2026-01-01
' ;;
  *'tar -cf'*)
    [ "$FAKE_SITES" = ures ] && exit 1
    tar -cf - -C "$FAKE_CONTENT" .
    ;;
  *) exit 1 ;;
esac
FAKE
chmod +x "$work/backup-dc"
backup_env=(DC="$work/backup-dc" BACKUP_DIR="$work/mentesek" FAKE_CONTENT="$work/tartalom")
out="$(env "${backup_env[@]}" FAKE_SITES=van bash scripts/backup.sh 2>&1)" && code=0 || code=$?
[ "$code" = 0 ] && ok "backup: sikeres mentés" || bad "backup: kilépési kód $code ($out)"
for suffix in sql.gz sql.gz.sha256 sites.tar.gz sites.tar.gz.sha256; do
  ls "$work"/mentesek/testdb-*."$suffix" >/dev/null 2>&1 && ok "backup: .$suffix létrejött" || bad "backup: hiányzik a .$suffix"
done
sites_file="$(ls "$work"/mentesek/testdb-*.sites.tar.gz)"
(cd "$work/mentesek" && { sha256sum -c "$(basename "$sites_file").sha256" || shasum -a 256 -c "$(basename "$sites_file").sha256"; } >/dev/null 2>&1) &&
  ok "backup: a webhelykötet checksumja ép" || bad "backup: a webhelykötet checksumja hibás"
gzip -dc "$sites_file" | tar -tf - | grep -q 'index.html' && ok "backup: az archívum tartalmazza a fájlt" || bad "backup: az archívumból hiányzik a fájl"
rm -rf "$work/mentesek"
out="$(env "${backup_env[@]}" FAKE_SITES=ures bash scripts/backup.sh 2>&1)" && code=0 || code=$?
[ "$code" = 1 ] && ok "backup: üres webhelykötet: kilépési kód 1" || bad "backup: üres webhelykötet: kilépési kód $code"
grep -qF 'kötet üres' <<<"$out" && ok "backup: üres webhelykötet: üzenet" || bad "backup: hiányzó üzenet (kimenet: $out)"
[ -z "$(ls "$work/mentesek" 2>/dev/null)" ] && ok "backup: üres webhelykötetnél nem marad mentés" || bad "backup: maradt fájl: $(ls "$work/mentesek")"

[ "$failures" = 0 ] && echo "Minden teszt sikeres." || { echo "$failures teszt hibás." >&2; exit 1; }
