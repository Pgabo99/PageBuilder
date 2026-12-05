# Architektúra

## Cél és rendszerhatár

A PageBuilder vizuális weboldalszerkesztő: a felhasználó webhelyeket és oldalakat hoz létre 13 komponenstípusból (címsor, szöveg, gomb, kártyák, oszlopok, becsukható részek, elválasztó, térköz, értesítés, idézet, statisztika, közösségi média, lábléc; a forrás: `frontend/src/utils/components.ts` `componentTypes`, backend `PageContentRules::TYPES`), majd queue jobbal statikus HTML-ként publikálja őket. Egyetemi Cloud és DevOps beadandó, MVP-hatókörrel ([roadmap](roadmap.md)); a halasztott elemek a [backlogban](backlog.md).

A rendszeren belül: SPA, Laravel API, queue worker, MySQL, Redis, publikált statikus fájlok, opcionális monitoring és kézi backup. Kívül: felhasználók, GitHub (repó, Actions, GHCR). Ténylegesen futó környezet a Docker Compose (lokális és CI); az Azure + k3s a **tervezett, nem telepített** célarchitektúra.

### Futó rendszer (Docker Compose)

```mermaid
flowchart LR
  user([Felhasználó / látogató]) -->|HTTP 127.0.0.1:8080| nginx
  gh[GitHub Actions] -->|image push| ghcr[(GHCR)]
  gh -->|image tag PR| repo[(Git repó)]

  subgraph compose[Docker Compose]
    nginx[Nginx<br/>SPA, /sites, FastCGI]
    vite[Vite dev szerver]
    php[PHP-FPM<br/>Laravel API]
    worker[Queue worker]
    mysql[(MySQL)]
    redis[(Redis)]
    sites[(sites-data kötet)]
    subgraph mon["profil: monitoring"]
      prom[Prometheus]
      bb[blackbox exporter]
      nl[nginxlog exporter]
      graf[Grafana]
    end
  end

  nginx --> vite
  nginx --> php
  php --> mysql & redis
  worker --> mysql & redis
  worker -->|ír| sites
  nginx -->|olvas| sites
  prom --> bb & nl
  bb -->|próba| nginx
  nl -->|napló| nginx
  graf --> prom
  backup["scripts/backup.sh<br/>kézi"] -->|mysqldump| files[(backups/)]
  mysql -.-> backup
```

### Tervezett célarchitektúra (nem telepített)

A `infra/` (Terraform) és a `deploy/` (manifestek, Argo CD `Application`) kész, de Azure-erőforrás nem jött létre, és k3s-en nem futottak. A `deploy/app` kind clusteren az Argo CD szinkronjával igazoltan fut (`scripts/gitops-check.sh`, a kézi `GitOps` workflow; [devops](devops.md)); a clusteres rollback nem igazolt. A Traefik/Let's Encrypt, a clusterben futó monitoring, a backup CronJob és az Azure Blob nincs megvalósítva.

```mermaid
flowchart LR
  user([Felhasználó]) -->|HTTPS| traefik
  gh[GitHub Actions] -->|image push| ghcr[(GHCR)]
  gh -->|image tag PR| repo[(Git repó)]

  subgraph vm["Azure VM – k3s (tervezett)"]
    traefik[Traefik]
    nginx[Nginx]
    php[PHP-FPM]
    worker[Queue worker]
    mysql[(MySQL)]
    redis[(Redis)]
    argocd[Argo CD]
  end

  traefik --> nginx --> php
  php --> mysql & redis
  worker --> mysql & redis
  argocd -->|pull| repo
  argocd -->|pull| ghcr
```

## Belépési pontok

| Belépési pont | Útvonal | Elérés |
|---|---|---|
| Szerkesztő SPA | `/` | nyilvános, hitelesítés után használható |
| REST API | `/api/v1/*` | Sanctum SPA cookie (CSRF: `/sanctum/csrf-cookie`); auth: `register`, `login`, `logout`, `user`; `websites` és `pages` (CRUD, csak a saját webhelyek; az oldal komponensei a `content` JSON-ban); `POST websites/{id}/publish` (202, queue job) |
| Publikált webhelyek | `/sites/{slug}/` | nyilvános, statikus |
| Health | `/up` | nyilvános |
| Grafana, Prometheus | — | opcionális `monitoring` profil, csak `127.0.0.1` (`GRAFANA_PORT`, `PROMETHEUS_PORT`) |

## Perzisztens állapot

| Tároló | Tartalom | Mentés |
|---|---|---|
| MySQL | felhasználók, webhelyek, oldalak (`content` JSON), publikálási állapot | kézi `scripts/backup.sh` (`backups/`), ütemezés nincs |
| Publikált oldalak | statikus HTML | újragenerálható |
| Redis | session, queue, cache | AOF, nem mentett |

## Környezetek

| Környezet | Futtatás |
|---|---|
| Lokális | Docker Compose |
| CI | GitHub Actions, ideiglenes Compose-stack |
| Production (terv) | Azure VM, k3s, Argo CD: a konfiguráció kész, de nincs kitelepítve; a kind + Argo CD szinkron igazolt, a clusteres rollback nem |

## Szerkesztő és animációk

- Két szerkesztési mód ugyanazon az adatmodellen: kétoszlopos (űrlap és előnézet) és vizuális (a vászonon szerkesztés). A vizuális módban oldalsáv (a webhely oldalai, komponensválasztó), beszúrási pontok minden elem között, üres oszlopban és accordion részben is, valamint húzás beágyazva is (oszlopba, accordion részbe, azok között és vissza). Részletek: [frontend-design](frontend-design.md#szerkesztési-módok-kétoszlopos-vizuális).
- Belépési animáció komponensenként (`animation`: áttűnés, beúszás három irányból, felnagyítás). Indítás oldalbetöltéskor (CSS) vagy görgetéskor (`animation_trigger: scroll`): az utóbbihoz a `SitePublisher` a `resources/site/scroll-reveal.js`-t másolja a webhely gyökerébe, és csak akkor, ha valamelyik oldal használja. Ezért a publikált oldalak CSP-je `script-src 'self'` (Q32).

## Felhasználói folyamatok

Négy folyamat: az első hármat Playwright E2E-teszt fedi (`scripts/e2e.sh`, CI `e2e` job), a negyediket (helyreállítás) a `recovery-drill.sh` gyakorolja (CI `recovery` job).

### 1. Regisztráció, szerkesztés, mentés

Teszt: `e2e/tests/editing.spec.ts` (belépési pont: `helpers.ts` `signUp`, `createWebsite`, `createPage`).

1. `/register`: a SPA lekéri a CSRF-sütit (`/sanctum/csrf-cookie`), majd `POST /api/v1/register` (a `throttle:auth` korlát alatt); siker után a felhasználó be van léptetve.
2. Webhely létrehozása (`POST /api/v1/websites`, egyedi webcím), majd oldalé (`POST /api/v1/websites/{id}/pages`); minden hozzáférés Policy-n át, idegen erőforrásra 404.
3. A szerkesztőben komponensek felvétele, szerkesztése, sorrendezése; az állapot csak a böngészőben él (a „Nem mentett módosítások” jelzés).
4. Mentés: `PUT /api/v1/pages/{id}`; a `content` JSON a `PageContentRules` szerint validált (422 hibánál a hiba a mezők mellett jelenik meg).
5. Oldalfrissítés után a mentett tartalom töltődik vissza.

### 2. Publikálás sorban

Teszt: `e2e/tests/publishing.spec.ts`.

```mermaid
sequenceDiagram
  participant S as SPA
  participant A as API (PublishController)
  participant R as Redis queue
  participant W as Worker (PublishWebsite)
  participant P as SitePublisher
  participant N as Nginx
  S->>A: POST /api/v1/websites/{id}/publish
  A->>A: 409 ha már queued/running; 422 ha nincs oldal
  A->>R: PublishWebsite(websiteId), állapot: queued
  A-->>S: 202
  loop polling
    S->>A: GET website (publish_status)
  end
  R->>W: job felvétele
  W->>W: állapot: running
  W->>P: publish(website)
  P->>P: oldalak renderelése ideiglenes könyvtárba, majd atomi csere
  W->>W: állapot: succeeded, published_at, published_slug
  N-->>S: /sites/{slug}/ statikus HTML
```

- Állapotok (`PublishStatus`): `queued` (várakozik) → `running` (folyamatban) → `succeeded` (kész) vagy `failed` (hibás). A felület ezeket mutatja, a kész állapotnál a publikálás idejével és a megnyitás linkkel.
- A job azonosítót kap (nem modellt), idempotens, `tries = 3`, `backoff` 5 és 30 s, `timeout` 60 s.
- Átnevezett webcímnél a régi `published_slug` könyvtára törlődik; webhely törlésekor a `RemovePublishedSite` job takarít.

### 3. Hibaút

Tesztek: `e2e/tests/errors.spec.ts`; a job-hibát a Pest feature tesztek fedik.

- **Hibás belépés:** `POST /api/v1/login` 422-t ad a magyar „Hibás e-mail-cím vagy jelszó.” üzenettel (`lang/hu/auth.php`), a SPA az űrlapon jelzi; munkamenet nem jön létre, a védett útvonal `/login`-ra irányít, az API 401-et ad. Túl sok kísérletnél (alapból 5/perc IP-nként, `throttle:auth`, `AUTH_THROTTLE_PER_MINUTE`) 429 a válasz (`AuthTest`, `AuthThrottleTest`).
- **Publikálás oldal nélküli webhelyen:** a végpont 422-t ad („A webhelynek nincs oldala.”), a job nem indul, az állapot nem változik, publikált tartalom nincs (`/sites/{slug}/` 404).
- **Sikertelen publikálás (job-hiba):** a `SitePublisher` az új verziót ideiglenes könyvtárba építi, és csak a végén cseréli rename-mel; hiba esetén az előző verzió érintetlen marad (a cserénél sikertelen aktiválás visszaállítja). A retryk elfogytával a `failed()` az állapotot `failed`-re állítja általános üzenettel (belső részlet nem szivárog ki, csak a napló tartalmazza). Ez a rendszer egyetlen „rollback”-ja: a felhasználó korábbi verzióra nem tud visszalépni ([publishing](publishing.md)).

### 4. Helyreállítás

Szkriptek: `scripts/backup.sh`, `scripts/restore.sh`, `scripts/recovery-drill.sh` (CI `recovery` job); a mért RPO és RTO: [devops](devops.md#backup-és-restore-helyi-megvalósítva).

1. `backup.sh`: `mysqldump` az alkalmazás felhasználójával a `backups/` alá, `.sha256`-tal.
2. `restore.sh`: checksum-ellenőrzés, alapból külön `<db>_restore` adatbázisba; az élő felülírás csak `--live` és `CONFIRM_RESTORE_LIVE=yes` mellett.
3. `recovery-drill.sh`: eldobható `pagebuilder-recovery` projektben végigjátssza: indítás, mentés, adatvesztés, élő visszaállítás manifeszttel (`--expect`), szolgáltatások újraindítása, smoke teszt.
4. A publikált oldalak nem részei a mentésnek: a `sites-data` kötet tartalma a webhelyek újrapublikálásával újragenerálható.

## Döntésnapló

Az indoklás és az elvetett alternatívák az [AI auditban](ai-audit.md). A Q1–Q28 döntések a **bővített tervre** vonatkoznak, nagyrészt nem megvalósítottak (a Q-sorok „terv” jelölésűek, ahol eltér a megvalósult); az MVP-ben a Q30 az irányadó, a Q29, Q31 és Q32 megvalósult.

Jelölés: a Q1–Q28 sorok a bővített terv döntései (nem megvalósított, kivéve a Q4 címzést és a Q12 egy tulajdonost); a Q29–Q32 megvalósult.

| # | Döntés | Részletek | Audit |
|---|---|---|---|
| Q1 | Azure VM, k3s és Argo CD | [devops](devops.md) | AI-003 |
| Q2 | Azure for Students | [devops](devops.md) | AI-004 |
| Q3 | Release-kötet, atomi symlink-csere | [publishing](publishing.md) | AI-005 |
| Q4 | Címzés: `/sites/{slug}/` | [publishing](publishing.md) | AI-006 |
| Q5 | Publikálási egység: webhely | [publishing](publishing.md) | AI-007 |
| Q6 | Csak olvasható JSON-pillanatkép | [database-design](database-design.md) | AI-008 |
| Q7 | MySQL a clusterben | [devops](devops.md) | AI-009 |
| Q8 | GitOps ugyanebben a repóban | [devops](devops.md) | AI-010 |
| Q9 | Lokális, CI, production | [devops](devops.md) | AI-011 |
| Q10 | Média másolása a release-be | [publishing](publishing.md) | AI-012 |
| Q11 | Közös Blade renderer | [publishing](publishing.md) | AI-013 |
| Q12 | Egy tulajdonos | [security](security.md) | AI-014 |
| Q13 | Négy MVP folyamat (terv: szerkesztés, sikeres és sikertelen publikálás, rollback); megvalósult: szerkesztés, publikálás, hibaút, helyreállítás, a rollback nincs | [Felhasználói folyamatok](#felhasználói-folyamatok), [testing-strategy](testing-strategy.md) | AI-015 |
| Q14 | Metrikák és SLO-k | [devops](devops.md) | AI-016 |
| Q15 | Application Insights availability test | [devops](devops.md) | AI-017 |
| Q16 | k6 terheléses teszt | [testing-strategy](testing-strategy.md) | AI-018 |
| Q17 | CI biztonsági vizsgálatok | [security](security.md) | AI-019 |
| Q18 | Egy aktív deployment webhelyenként | [publishing](publishing.md) | AI-020 |
| Q19 | Rollback mint deployment | [publishing](publishing.md) | AI-021 |
| Q20 | Traefik, cert-manager, Nginx | [devops](devops.md) | AI-022 |
| Q21 | Azure DNS-név, LE staging → production | [devops](devops.md) | AI-023, AI-024 |
| Q22 | Privát média `X-Accel-Redirect`-tel | [api-design](api-design.md) | AI-025 |
| Q23 | Explicit mentés, optimista zárolás | [api-design](api-design.md) | AI-026 |
| Q24 | Sealed Secrets, Key Vault, OIDC | [security](security.md) | AI-027 |
| Q25 | Backup-szabályzat | [devops](devops.md) | AI-028 |
| Q26 | Hitelesítési hatókör | [security](security.md) | AI-029 |
| Q27 | Komponensmezők, registry | [database-design](database-design.md) | AI-030 |
| Q28 | Törölt céloldal kezelése | [database-design](database-design.md) | AI-031 |
| Q29 | Redis-perzisztencia (AOF), MySQL 9.7 LTS | [architecture](architecture.md), `compose.yaml` | AI-041 |
| Q30 | MVP-egyszerűsítés: JSON-komponensek (kezdetben 3 típus, azóta 13), egyszerűsített publikálás, Traefik ACME, sima manifestek | [roadmap](roadmap.md), [backlog](backlog.md) | AI-044 |
| Q31 | Nincs Azure-kitelepítés: Terraform és `deploy/` megtartva; bizonyíték: Compose, CI, helyi backup és restore; kind + Argo CD szinkron helyben és a kézi `GitOps` workflowban; a rollback nem bizonyított | [roadmap](roadmap.md) | AI-050 |
| Q32 | Publikált oldalak CSP-je: `script-src 'self'` a görgetéses animáció külső szkriptjéhez (inline és idegen origin tiltott) | [security](security.md), [frontend-design](frontend-design.md) | AI-060 |
