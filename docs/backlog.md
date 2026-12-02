# Backlog

A beadandó után, igény szerint. A részletes, bővített terv a `docs/` többi tervfájljában van (fejlécükkel jelölve).

## Alkalmazás

- Médiafeltöltés és képkomponens; további komponenstípusok (a kártyák és a becsukható részek elkészültek); WYSIWYG
- Komponenstáblák (morph map) a JSON oszlop helyett
- Optimista zárolás (409), autosave, elhagyási figyelmeztetés
- Billentyűzetes sorrendezés
- Előnézet sandboxolt iframe-ben
- Publikálási előzmények, naplók, oldalverziók, pillanatképből rollback, atomi aktiválás, manifest
- Scheduler: beragadt publikálások, release-megőrzés, médiatörlés
- Szerepkörök; e-mail-megerősítés, jelszó-visszaállítás, 2FA, OAuth; rate limit finomhangolása
- Saját domain és aldomaines címzés

- A 419-es CSRF-újrapróbálás böngészős ellenőrzése (jelenleg csak unit teszt fedi)
- Magyar nyelvű backend-validációs üzenetek (a Laravel nyelve `en`)

## DevOps

- Tényleges kitelepítés (`terraform apply`, k3s VM), Traefik HTTPS (Let's Encrypt), VM-en kívüli (Azure Blob) backup
- Kustomize-overlayek, staging környezet
- Sealed Secrets, Key Vault, titok-rotáció
- Terraform távoli state zárolással
- cert-manager, CSP
- Gitleaks, SBOM, image-aláírás, CodeQL
- Nem root, multi-stage fejlesztői image-ek
- JSON-naplózás, Laravel `/metrics`, Alertmanager, blackbox exporter, Application Insights, Loki
- k6 terheléses mérés
- Heti automatikus restore-teszt, DR-gyakorlat, runbookok, Velero, point-in-time restore
- Redis cache elkülönítése (külön adatbázis vagy példány)
- A fejlesztői környezet válaszideje (0,4–4,5 s, Windowsos bind mount)
- Beállítási csoportok nyitott állapotának megőrzése a komponens összecsukása után (jelenleg újranyitáskor a csoportok alapállapotba állnak); a kártyák, lábléc, statisztika, közösségi és becsukható részek listaszerkesztői nem kapnak csoportot.
- Publikálási előzménylista (több korábbi publikálás): az API jelenleg csak a legutóbbi állapotot adja; backend- és adatmodell-változtatást igényel.
- Oszlopok: komponens áthelyezése oszlopok között és húzással (a #154-gyel együtt).
- Belépési animáció görgetésre indítva (IntersectionObserver vagy `animation-timeline: view()`); CSP-kompatibilis, külső statikus fájl kell.
- Összecsukható csoportok szerkesztője és előnézete (#206/2): a backend kész (ikon, `open`, `exclusive`, beágyazott komponensek egy szinten); az AccordionEditor és a PagePreview bővítése hátra van.
