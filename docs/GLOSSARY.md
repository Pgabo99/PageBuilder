# Fogalomtár

A dokumentáció és a kód egységes szóhasználata. A „terv” jelölésű fogalom a bővített tervben szerepel, nincs megvalósítva.

| Fogalom | Jelentés |
|---|---|
| Webhely (`website`) | A felhasználó egy publikálható egysége: név, webcím (`slug`), megjelenés (téma, kiemelőszín, paletta), oldalak. A publikálás webhelyszintű. |
| Oldal (`page`) | A webhely egy oldala: cím, webcím a webhelyen belül, sorrend, `content`. A legkisebb sorrendű oldal a kezdőlap. |
| Komponens | Az oldal egy építőeleme (13 típus: `componentTypes`, `PageContentRules::TYPES`); a `pages.content` JSON-ban él. |
| Konténer | Más komponenseket tartalmazó komponens: oszlopok és becsukható részek (accordion); egy beágyazási szint. |
| Beágyazott komponens | Oszlopban vagy accordion részben álló komponens (nem lehet benne konténer, lábléc). |
| Lábléc (`footer`) | Oldalanként legfeljebb egy, a publikált oldal végén álló komponens; nem animálható és nem mozgatható húzással. |
| Registry | A komponenstípusok frontendbeli leírása (`utils/components.ts`) és a backend validációs szabályai (`PageContentRules`); a kettő konzisztens. |
| Slug (webcím) | `[a-z0-9-]` azonosító; a webhelyé a publikált cím (`/sites/{slug}/`, globálisan egyedi), az oldalé a webhelyen belül egyedi. |
| Szerkesztő | Az oldal szerkesztőfelülete, két móddal: kétoszlopos (űrlap és előnézet) és vizuális (vászon). |
| Vászon | A vizuális mód előnézet-felülete, amelyen az elemek közvetlenül kijelölhetők és húzhatók. |
| Beszúrási pont | A vásznon az elemek előtt, között és után (üres oszlopban, részben is) megjelenő hely új elem felvételére vagy húzás céljára. |
| Slot (rés) | Beszúrási pozíció egy listában (`dropSlot`: hány elem közepe van a kurzor felett); a `path.slot` az oszlop vagy accordion-rész azonosítója. Nem a Vue-slot. |
| Mozgatás (`moveComponent`) | Meglévő komponens áthelyezése másik beszúrási pontra, a beszúrás szabályaival. |
| Belépési animáció | A komponens megjelenése (áttűnés, beúszás, felnagyítás): oldalbetöltéskor (`load`, CSS) vagy görgetéskor (`scroll`, `scroll-reveal.js`). |
| Palette | A webhely egyedi színei (háttér, szöveg, elsődleges szín), kontrasztfigyelmeztetéssel. |
| Publikálás | Az oldalak statikus HTML-lé renderelése és az élő könyvtár cseréje queue jobbal (`PublishWebsite`, `SitePublisher`). |
| Publikálási állapot | `queued` (várakozik), `running` (folyamatban), `succeeded` (kész), `failed` (hibás); a `websites` táblán. |
| Staging könyvtár | A publikálás ideiglenes, rejtett könyvtára (`.{slug}.new-…`); sikeres építés után cseréli a `{slug}` könyvtárat. |
| Atomi csere | Az élő könyvtár `rename`-mel való cseréje; hiba esetén az előző verzió marad. |
| Release, deployment, rollback (terv) | Módosíthatatlan publikált verzió, a publikálás rekordja és a korábbi verzióra visszalépés ([publishing](publishing.md)); nincs megvalósítva. |
| Worker | A queue jobokat feldolgozó konténer (`queue:work`); az egyetlen, amelyik a `sites-data` kötetre ír. |
| `sites-data` | A publikált webhelyek közös kötete: a worker írja, az Nginx olvassa. |
| Sanctum SPA hitelesítés | Süti- és CSRF-alapú hitelesítés (`/sanctum/csrf-cookie`), token nélkül. |
| Policy | Jogosultsági osztály; idegen erőforrásra 404 (IDOR ellen). |
| CSP | Content-Security-Policy; a publikált oldalakon `script-src 'self'`, azaz csak a webhelyről másolt szkript fut. |
| GitOps | A kívánt állapot a gitben (`deploy/app`), az Argo CD szinkronizálja a clusterbe. |
| Tag-bump PR | A CI által nyitott pull request, amely a `deploy/app` image-címkéit az új commit SHA-ra cseréli. |
| SLI / SLO | Szolgáltatásszint-mutató és -cél: szintetikus rendelkezésre állás (≥ 99%) és p95 válaszidő (< 500 ms), 15 perces ablakon. |
| Szintetikus és valódi réteg | `layer="synthetic"`: a blackbox próbák; `layer="real"`: az Nginx naplójából mért forgalom (nem SLO). |
| RPO / RTO | A helyreállításnál a maximális adatvesztés ideje és a helyreállítás ideje; a `recovery-drill.sh` méri. |
| Manifeszt (backup) | Táblánkénti sorszám és `CHECKSUM TABLE` a visszaállítás ellenőrzéséhez (`restore.sh --manifest`, `--expect`). |
| E2E | Böngészős végponttól végpontig teszt (Playwright), külön Compose-projektben (`pagebuilder-e2e`). |
