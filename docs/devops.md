# DevOps

> **Hatókör:** nincs Azure-kitelepítés; a Terraform és a `deploy/` kész és tesztelt, de nem telepített, a bizonyíték helyben (Compose) vagy CI-ban fut; a kind + Argo CD szinkron igazolt (helyben és CI-ban), a rollback nem futott le ([roadmap](roadmap.md)). Az Azure-specifikus szakaszok (TLS, Blob backup, Application Insights) a kitelepítéshez szólnak.
>
> A „Lokális környezet” és a „CI (MVP)” szakasz aktuális; a többi **bővített terv** a beadandó utáni továbbfejlesztéshez, nem karbantartott. Az MVP-hatókör: [roadmap](roadmap.md), a halasztott elemek: [backlog](backlog.md).

## Repó-szerkezet

```
backend/    Laravel API (PHP-FPM image)
frontend/   Vue SPA (build az Nginx image-be)
e2e/        Playwright
load/       k6 szkriptek (terv, a könyvtár nem létezik)
docker/     Dockerfile-ok, Nginx-konfiguráció (lokális és éles közös alap)
deploy/     sima Kubernetes-manifestek (nincs Kustomize): app/ (az alkalmazás), argocd/ (Application)
infra/      Terraform (lapos, egyetlen stack), grafana/ (provisioning, dashboardok)
scripts/    smoke, e2e, backup/restore, gitops, monitoring ellenőrzések
docs/
```

## Lokális környezet (Docker Compose)

Szolgáltatások: `nginx`, `backend` (PHP-FPM), `worker`, `mysql`, `redis`, `frontend` (Vite dev szerver). Mindegyiken healthcheck van, az indítás `service_healthy` feltétellel. A gépen csak Docker és Git kell. Rögzített image tagek, commitolt lock fájlok, `.env.example`.

- A hitelesítő adatok egyetlen forrása a gyökér `.env`; a backend `DB_*` változóit a Compose adja, és ezek elsőbbséget élveznek a `backend/.env`-vel szemben.
- Teszt-adatbázis: `<MYSQL_DATABASE>_testing`, külön, csak arra jogosult felhasználóval (`docker/mysql/init/`); a `phpunit.xml` `force="true"`-val a `mysql_testing` kapcsolatot, `array` sessiont és cache-t, `sync` queue-t ír elő.
- A backend healthcheckje a PHP-FPM `/ping` végpontja (`cgi-fcgi`).
- Nginx: egyetlen host port (`127.0.0.1:${NGINX_PORT:-8080}`); csak a `backend/public` van mountolva, így a `.env` és a többi backend-fájl nem érhető el HTTP-n; az `APP_URL`-t a Compose adja.
- Publikált webhelyek: a `sites-data` kötet (`/var/www/sites`, `PUBLISH_PATH`): kizárólag a worker írja és törli (a webes PHP-FPM más felhasználóként fut, és nem is csatlakozik a kötetre), az Nginx csak olvassa. Az Nginx `/sites/{slug}/` alatt szolgálja ki (dev és prod konfig), `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'self'; base-uri 'none'; form-action 'none'` fejléccel: inline és idegen origin scriptje nem fut, csak a publikáláskor másolt `scroll-reveal.js` (görgetéses animáció); a rejtett (ideiglenes) könyvtárak tiltottak. Production Kubernetes-ben a megosztott kötet a T6-ban készül.
- Worker: a backend image-éből (`x-backend` anchor), `queue:work --timeout=60`, ami kisebb a Redis queue `retry_after` (90 s) értékénél; healthcheck: `pgrep`.
- Közös origin: az Nginx az `/api`, `/sanctum`, `/up` útvonalat a Laravelhez, minden mást a Vite dev szerverhez (WebSocket/HMR) továbbít; a rejtett fájlokat mindkét irányban tiltja (kivétel a Vite `/node_modules/.vite/` függőségei). A frontend `node_modules` named volume-ban van; a HMR a `NGINX_PORT`-on, pollinggal (Windowsos bind mount) működik.
- A `DB_TEST_*` változók és a tesztfelhasználó csak a lokális és a CI-környezetben léteznek; az éles backend környezetébe nem kerülnek (a `mysql_testing` kapcsolat ott hitelesítő adat nélkül nem használható).

## E2E (Playwright)

- `scripts/e2e.sh` a Compose `e2e` profiljával fut: saját projekt (`pagebuilder-e2e`, fix név), saját adatbázis, volume-ok és port (`e2e/e2e.env`, csak placeholderek); a `down -v` takarítás csak ezt a projektet érinti. A Playwright (hivatalos image, verzió és digest rögzítve) az `nginx` hálózati névterében fut, így az alkalmazás `http://localhost` címen érhető el, és a Sanctum stateful hosztja külön beállítás nélkül egyezik.
- Az auth-korlát (regisztráció és belépés közös, IP-nkénti) alapértéke 5/perc. Az `AUTH_THROTTLE_PER_MINUTE` csak pozitív egész értékkel írja felül; minden más (0, negatív, szöveg, üres) az alapértékre esik vissza, így elírás nem kapcsolja ki a korlátot. Csak az E2E-projekt emeli.
- Egy böngésző (Chromium), egy worker; hibánál trace és képernyőkép a HTML-riportban. A CI `e2e` jobja ugyanezt a szkriptet futtatja; hibánál a riport és a trace `playwright-report` artifactként töltődik fel (7 nap, `actions/upload-artifact` SHA-ra rögzítve). Az adatok futásidőben generáltak, valódi hozzáférési adat nincs bennük. Nem kötelező ellenőrzés, és a `publish` sem függ tőle, amíg a stabilitása nem bizonyított.

## CI (MVP)

- `.github/workflows/ci.yml` PR-ra és `main`-re: `backend` (Pint, Pest) és `frontend` (Oxlint/ESLint, Prettier, `type-check`, Vitest) job, ugyanazon a Compose-stacken, mint lokálisan; lockfile alapú telepítés, fájlmódosítás nélküli ellenőrzések; hitelesítő adatként csak a `.env.example` placeholderei (eldobható CI-adatbázis).
- `install` job: a README első indítási lépései tiszta checkouton (`.env.example` placeholderekkel), majd `scripts/smoke.sh`: szolgáltatások, health, SPA és felhasználói út az API-n. A GitHub-runnerek nem futtatnak Linux-konténert Windowson és macOS-en, ezért ott a CI nem ellenőriz; a Windows-ellenőrzés kézi (a README rögzíti).
- `monitoring` job: `scripts/monitoring-check.sh`, lásd „Monitoring (helyi, megvalósítva)”; nem kötelező ellenőrzés.
- `recovery` job: `scripts/recovery-drill.sh`, lásd „Backup és restore (helyi, megvalósítva)”; nem kötelező ellenőrzés.
- `secrets` job: `scripts/check-secrets.sh` és tesztje, teljes előzménnyel ([security.md](security.md#secret-ellenőrzés-megvalósítva)); nem kötelező ellenőrzés.
- `e2e` job: Playwright, lásd „E2E (Playwright)”.
- `security` job, párhuzamosan: Trivy fs (`--scanners vuln,secret`, `aquasec/trivy` digest alapján), `composer audit --locked`, `npm audit`. Minden súlyosság megjelenik, csak a HIGH és CRITICAL blokkol; automatikus javítás nincs, sérülékenység figyelmen kívül hagyása csak külön jóváhagyással (`.trivyignore`, indoklással). A Trivy az npm fejlesztői függőségeket alapból nem vizsgálja, ezeket az `npm audit` lefedi.
- `images` job: a production image-ek buildje és `trivy image` vizsgálata; teljes riport, de csak a javítható HIGH/CRITICAL blokkol (`--ignore-unfixed`, csak itt; AI-045).
- Production image-ek: PHP (`docker/php/Dockerfile`, `prod` target: a Composer nélküli `runtime` stage-re épül, fejlesztői csomagok és tesztek nélkül, `www-data`), Nginx (`docker/nginx/Dockerfile`, a gyökér az allowlistes build context: Vite build + `backend/public`, `prod.conf`, `nginx` felhasználó, 8080). A backend és a worker ugyanazt a PHP image-et használja.
- `manifests` job: a `deploy/app` Kubernetes-manifestek séma szerinti ellenőrzése (`kubeconform` v0.8.0, SHA-256-tal ellenőrzött letöltés, `-strict`); clustert nem igényel, a `publish` előfeltétele. Nem fedi az Argo CD CRD-ket (`deploy/argocd`).
- `publish` job (csak `main` push, minden ellenőrzés után): build, Trivy-kapu mindkét image-re, majd push: `ghcr.io/<owner>/pagebuilder-backend:<commit SHA>` és `pagebuilder-nginx:<commit SHA>`; `latest` tag nincs, a deploy és a rollback a SHA-ra épül. `GITHUB_TOKEN`, `packages: write` csak ebben a jobban. A push után digest alapján letölti és füstteszteli az image-eket; a tag és a digest a futás összefoglalójában. A csomagok nyilvánosak: a `source` label a nyilvános repóhoz köti őket, és annak láthatóságát öröklik; titkot nem tartalmaznak, így a k3s-nek nem kell pull secret (AI-046).
- `main` branch protection (nyilvános repó, ingyenes csomag): kötelező PR, kötelező és naprakész `backend`, `frontend`, `security`, `images`, `e2e`, `secrets`, `install` és `terraform` ellenőrzés (2026-12-05-től; mindegyik minden PR-on fut, útvonalszűrő nélkül; a `recovery`, `monitoring` és `scripts` job futik, de nem kötelező), 0 jóváhagyás, force push és törlés tiltva, adminra is.

## Image-ek

| Image | Tartalom | Build |
|---|---|---|
| `ghcr.io/<owner>/pagebuilder-backend` | PHP-FPM, Laravel; a worker is ezt használja más paranccsal | multi-stage (Composer → runtime), nem root |
| `ghcr.io/<owner>/pagebuilder-nginx` | Nginx és a SPA buildje | multi-stage (Node build → Nginx), nem root |

Tag: commit SHA; release esetén SemVer is.

### SBOM (CycloneDX)

A `publish` job a GHCR-be pusholt, digest alapján visszatöltött image-ekről (a ténylegesen publikált tartalomról) CycloneDX SBOM-ot készít a meglévő Trivyvel, és feltölti a `sbom-<commit SHA>` CI-artifactként (90 nap megőrzés). Tartalma:

- `sbom-backend-<SHA>.cdx.json`, `sbom-nginx-<SHA>.cdx.json`: a csomagok (OS és alkalmazásfüggőségek), a metaadatban az image azonosítója és hivatkozása;
- `manifest-<SHA>.json`: a commit SHA, az image-címkék (`...:<SHA>`) és a digestek (`...@sha256:...`) összekapcsolása.

Visszakeresés: GitHub → Actions → a `main` futás (a commit merge-ének CI-ja) → Artifacts → `sbom-<SHA>`; vagy `gh run download <futás-azonosító> -n sbom-<SHA>`. A futás azonosítója a commitból: `gh run list --branch main --commit <SHA>`. Ellenőrzés: `jq '.bomFormat, (.components|length)' sbom-backend-<SHA>.cdx.json`; a digest egyezése: `jq -r '.images' manifest-<SHA>.json` az Összefoglaló (step summary) táblázatával. Reprodukálás: `docker pull <digest>`, majd `trivy image --format cyclonedx <digest>` (a CI-ban rögzített Trivy-verzióval); a komponenslista azonos, az időbélyeg és a sorozatszám eltér. Az SBOM nem aláírt és nem attesztált (lásd [backlog](backlog.md)).

## CI/CD

```mermaid
flowchart LR
  pr[Pull request] --> lint[Lint: Pint, ESLint, vue-tsc]
  pr --> test[Pest]
  pr --> e2e[Playwright Compose-stacken]
  pr --> scan1[composer/npm audit, Trivy fs és config deploy-ra, secret-ellenőrzés]
  main[Merge main-re] --> build[Image build]
  build --> scan2[Trivy image scan<br/>HIGH/CRITICAL = stop]
  scan2 --> push[Push GHCR]
  push --> bump[Tag-bump PR a deploy/app-ban]
```

Az Argo CD sync és a clusteres smoke teszt nem a PR-ágon fut, hanem a kézzel indítható `GitOps` workflowban (lásd „GitOps-ellenőrzés kind-en”). A PR-ágon továbbá futnak az `install`, `e2e`, `recovery`, `monitoring`, `scripts` és `terraform` jobok.

- Az actionök commit SHA-ra rögzítettek, a `permissions` minimális (alapból `contents: read`; a tag-commit job `contents: write`, a push `packages: write`).
- A tag-commit nem indít újabb buildet (a `deploy/**` útvonal kizárva).
- A scan-eredmények CI-artifactként elérhetők; SARIF-feltöltés, ha az előfizetés támogatja.
- Kivétel (pl. `.trivyignore`) csak indoklással, jóváhagyással és lejárati dátummal ([security.md](security.md)).

## GitOps, deploy és rollback

> **Bizonyítottság:** igazolt a tag-bump PR (#85). Az Argo CD szinkron kind-en igazolt (T6.4/2a); az első telepítés, a verzióváltás és a rollback (`git revert`) kind-clusteren igazolt (T6.4/2b, lásd lent); az Azure/k3s-en nem futott.

- Az Argo CD a `main` ág `deploy/app` könyvtárát szinkronizálja (`deploy/argocd/application.yaml`: automated sync, self-heal, prune). A kézzel létrehozott `pagebuilder-secrets` nem része a gitnek, ezért a prune nem érinti.
- A tag-commit PR-ban érkezik (a branch protection érvényben marad, lásd „Tag-bump PR”); alkalmazás-rollback: a tag-commit `git revert`-je; az Argo CD visszaállítja az előző image-et. Minden deploy és rollback commitként visszakereshető.
- A weboldal felhasználói rollbackje **nincs megvalósítva** ([publishing.md](publishing.md)); az alkalmazás szintjén csak az atomi csere és az előző verzió megőrzése hibás publikálásnál (`SitePublisher`) létezik. Az alkalmazás-rollback (`git revert`) fent leírt módja is csak terv.

### Tag-bump PR

A `publish` után a `bump` job (csak `main` push; `contents` és `pull-requests: write` jog kizárólag itt): ellenőrzi, hogy mindkét image elérhető a GHCR-ben (`docker manifest inspect`), a `scripts/set-image-tag.sh` cseréli a címkéket a `deploy/app`-ban (tesztje: `scripts/test-set-image-tag.sh`, CI `scripts` job), majd `deploy/image-<sha7>` branchet és PR-t nyit.

- **Kézi lépések:** a bot-PR `pull_request` futása `action_required` állapotban megáll; a PR oldalán az „Approve and run workflows” gombbal indul el, és a kötelező ellenőrzések ekkor teljesülnek. Utána a merge is kézi. A branch protection változatlan; nincs PAT, GitHub App és automatikus jóváhagyás.
- **Igazolt (#85):** a `workflow_dispatch`-csel indított CI check-jei a PR head commitján zöldek voltak, mégis `BLOCKED` maradt a PR; a futás jóváhagyása és lefutása után `CLEAN`. Ezért nincs dispatch és `actions: write` jog.
- Hurok ellen: a `push` trigger `paths-ignore: deploy/**`, így a bump merge-e nem épít újabb image-et (a #85 merge-e után nem indult futás). A PR-ellenőrzésekre ez nem hat.
- Az automatikus PR assignee-je a repó tulajdonosa; milestone és label nincs rajta.
- Előfeltétel: Settings → Actions → General → „Allow GitHub Actions to create and approve pull requests” (a workflow alapjogosultsága `read` marad).
- Ha a bump nem használható, kézzel: `scripts/set-image-tag.sh <sha>`, saját PR.

### GitOps-ellenőrzés kind-en (T6.4/2a)

`bash scripts/gitops-check.sh` (Linux vagy Git Bash; CI: `GitOps` workflow, csak kézi indítás): eldobható `pagebuilder-gitops` kind-klaszter, Argo CD, a `deploy/app` szinkronja a GitHubon lévő `main` ágról, majd smoke teszt a `nginx` Service-en át (`port-forward`). Távoli ágat nem hoz létre. A takarítás hiba esetén is lefut, de csak az ebben a futásban létrehozott klasztert törli; meglévő azonos nevű klaszterhez nem nyúl (`GITOPS_KEEP=1`: hibakereséshez megtartja).

- **Pinnelt:** kind v0.33.0 (ellenőrző összeg a szkriptben), `kindest/node` v1.37.0 digesttel, Argo CD v3.6.1 (a manifeszt összege és a három image digestje a szkriptben). A titkok a futásban generált, eldobható értékek.
- **Igazolt (helyi futás, Windows 11, Docker Desktop, 2026-11-22):** az `Application` `Synced/Healthy`; a futó image-címke megegyezik a szinkronizált revízió manifesztjeivel; a smoke teszt (`/up`, SPA, regisztráció, publikálás a workeren és a `sites-data` PVC-n át, kiszolgálás) sikeres. Idő: 3 perc 18 s (klaszter 32 s, Argo CD 48 s, szinkron 109 s); a node-konténer 1,9 GiB memóriát használt. 
- **Igazolt (CI, `GitOps` workflow, `main` 808ff1c, `ubuntu-latest`):** a 45032500870-es futás sikeres: `Synced/Healthy`, a futó image-ek egyeznek a revízióval, a smoke teszt sikeres; a futás 2 perc 44 s (klaszter 40 s, Argo CD 55 s, szinkron 51 s), a node-konténer 1,58 GiB memóriát használt. **Az első futás (45031524938, ugyanaz a kód) sikertelen volt:** az `argocd-redis` pod `ImagePullBackOff` állapotban maradt (a `public.ecr.aws` image-et nem sikerült letölteni), az Argo CD telepítése lejárt, az `Application` nem jött létre. A pull-hiba pontos oka nem rögzült (a diagnosztika az `argocd` névtér eseményeit nem írja ki); gyanú a névtelen letöltési korlát vagy átmeneti hálózati hiba, ez nincs bizonyítva. Kódmódosítás nélküli újrafuttatás sikeres volt, tehát a CI-futás nem determinisztikusan stabil.
- **Leletek:** (1) a kind-ben nincs ingress-vezérlő, ezért az Ingress nem kap címet, és az Argo `Progressing`-ben tartaná az alkalmazást; a szkript csak az Ingress egészségellenőrzését írja felül (a k3s-ben a Traefik ad címet, ezt nem igazoltuk). (2) A telepítő által kezelt `argocd-cm` ugyanazzal a field managerrel újraalkalmazva elveszti a címkéit, és az Argo `Unknown` állapotban marad; ezért külön field manager kell. (3) A worker az első indításkor a MySQL készenléte előtt újraindul, majd magától helyreáll.
- **Nem igazolt:** a Traefik Ingress, az Azure/k3s (a verzióváltás és a rollback kind-en igazolt, lásd lent).

### Verzióváltás és rollback kind-en (T6.4/2b)

`GITOPS_DRILL=1 bash scripts/gitops-check.sh` (CI: `GitOps` workflow, `drill` bemenet; `contents: write` csak ehhez, a main-t nem módosítja). A szkript egy eldobható `gitops-drill-<futás-azonosító>` ágat hoz létre külön munkafában, az `Application` ezt az ágat követi. A Gitben tárolt kívánt állapot módosítása az egyetlen beavatkozás; a rollback a verzióváltó commit `git revert`-je. Minden lépés után: `Synced/Healthy` a várt revíziónál, a futó pod-ok image-címkéi egyeznek a revízió manifesztjeivel (a GitHubról olvasva), és a smoke teszt (regisztráció, publikálás, kiszolgálás) sikeres. A két címke a `deploy/app` git-előzményeiből jön (a korábbi és a jelenlegi, mindkettő valóban publikált). Az ág a futás végén törlődik.

Igazolás: [`GitOps` futás 47506535654](https://github.com/Pgabo99/PageBuilder/actions/runs/47506535654) (`feature/346-gitops-rollback`, `ubuntu-latest`, 2026-12-05), kind v0.33.0, Argo CD v3.6.1:

| Lépés | Eredmény | Git-commit | Idő |
|---|---|---|---|
| kind + Argo CD | telepítve | – | 38 s + 24 s |
| 1. első telepítés (címke `5d9c103`) | Synced/Healthy, futó image = Git, smoke OK | kiinduló ág-commit | 58 s |
| 2. verzióváltás `5d9c103` → `4ba7065` | Synced/Healthy a `c56d7bc` revíziónál, smoke OK | `c56d7bc` | 226 s |
| 3. rollback `git revert` | Synced/Healthy a `b9dbea6` revíziónál, `5d9c103` fut, smoke OK | `b9dbea6` | 236 s |

Korlátok: helyi kind, nem a k3s; nincs valódi TLS és Traefik; a GitOps-forrás a GitHub-repó egy eldobható ága; az adatbázis-séma nem változott a két verzió közt, ezért a rollback adat-visszafordítását nem igazoltuk; a futás kézi indítású, nem kötelező check.

### Argo CD bootstrap (a VM és a k3s létrejötte után, egyszer)

A VM-en (SSH, `sudo k3s kubectl`; a k3s API kívülről zárt):

```
V=v3.6.1   # rögzített, 2 hétnél régebbi kiadás
sudo k3s kubectl create namespace argocd
sudo k3s kubectl apply -n argocd --server-side -f https://raw.githubusercontent.com/argoproj/argo-cd/$V/manifests/install.yaml
# Memória: a nem használt komponensek leállítása
sudo k3s kubectl -n argocd scale deploy argocd-dex-server argocd-notifications-controller argocd-applicationset-controller --replicas=0
# A titkok létrehozása: lásd "Alkalmazás-manifesztek", majd az Application:
sudo k3s kubectl apply -f https://raw.githubusercontent.com/Pgabo99/PageBuilder/main/deploy/argocd/application.yaml
```

- A telepítő a hivatalos kiadási címkéről jön; futtatás előtt érdemes átnézni.
- Az Argo CD UI-nak nincs nyilvános portja (NSG, nincs Ingress): `sudo k3s kubectl -n argocd port-forward svc/argocd-server 8081:443` és SSH-tunnel (`ssh -L 8081:localhost:8081 …`). A kezdeti admin jelszó: `sudo k3s kubectl -n argocd get secret argocd-initial-admin-secret -o jsonpath='{.data.password}' | base64 -d`.
- Az Argo CD saját erőforrás-limitjei a T7 (megfigyelés) idején mérhetők; a `kubectl top` mutatja a valós használatot.

## Infrastruktúra (Terraform, Azure)

Egyetlen stack az `infra/` könyvtárban (az MVP-ben nincs bootstrap-stack és Key Vault):

| Erőforrás | Megjegyzés |
|---|---|
| Resource group, VNet, alhálózat | az alhálózaton `Microsoft.Storage` service endpoint (ingyenes) |
| NSG | bejövő: 80/443 az internetről, 22 csak `ssh_allowed_cidr`-ről; minden más (k3s API 6443, MySQL, Redis, Prometheus, Grafana) az Azure `DenyAllInbound` miatt zárt |
| Statikus publikus IP | `<dns_label>.<régió>.cloudapp.azure.com` |
| Linux VM (Ubuntu 24.04) | méret a `vm_size` változóból (alap `Standard_B2s`, 4 GB), csak SSH-kulcs, cloud-init: k3s |
| Backup storage account | LRS, privát konténer, tiltó hálózati alapértelmezés (csak a VM alhálózata és a `backup_allowed_ips`), `backup_retention_days` utáni törlés |
| Leállítási ütemezés | opcionális (`auto_shutdown_time`), a felejtett VM költsége ellen |

Használat (a Terraform konténerből fut; `az login` és `terraform.tfvars` a felhasználó dolga, a `terraform.tfvars.example` alapján):

```
docker run --rm -v "$PWD/infra:/work" -w /work hashicorp/terraform:1.17.1 init
... plan / apply     # az apply csak külön jóváhagyással
```

- A state lokális (`terraform.tfstate`), a `.gitignore` kizárja a state-et, a `*.tfvars` és a `*.tfplan` fájlokat; a `.terraform.lock.hcl` commitolt. A state titkot nem tartalmaz (az SSH-nek csak a nyilvános kulcsa kerül be).
- Tesztek: `terraform fmt -check`, `validate` és `terraform test` (mock provider, a NSG-portok, a kulcsos belépés, a privát backup-tároló és a változó-validációk ellenőrzése); a CI `terraform` jobja futtatja. Az `apply` a CI-ban nincs.
- A k3s a hivatalos telepítővel (`get.k3s.io`) települ a `stable` csatornáról (`k3s_channel`); a kubeconfig csak rootnak olvasható.
- Trivy `config` scan (2026-11-21): az NSG HTTP/HTTPS-szabálya (AZU-0047, CRITICAL) és a NIC publikus IP-je (AZU-0076) a publikus weboldal miatt szándékos; a tárolónaplózás, a CMK, az infrastruktúra-szintű titkosítás és a georedundancia (AZU-0057/0058/0060/0061) többletköltség vagy -komponens (Log Analytics, Key Vault, GRS), az MVP-ben nincs. A hálózati alapértelmezés (AZU-0012) javítva.
- A VM leállítható (deallocate), amikor nincs használatban.
- **Költségbecslés** (West Europe, Azure Retail Prices API, 2026-11-21, 730 óra/hó, becslés, nem számla): `Standard_B2s` (4 GB) VM, 64 GB Standard SSD és statikus IPv4 együtt ~43,6 USD/hó 24/7, ~8,6 USD/hó leállítva (lemez, IP, tároló). A 4 GB-os méret döntése: a becsült memóriaigény ~2,5–3,4 GB a ~3,8 GB használhatóból (mérés nélkül), túl szűk esetén `Standard_B2ms` (8 GB, ~70,1 USD/hó). A teljes számítás: [m6-terv](m6-terv.md) (archív). Az `apply` előtt külön jóváhagyás kell a `plan` és a költség ismeretében.

## Alkalmazás-manifesztek (`deploy/app`)

Sima manifestek, egy `pagebuilder` namespace-ben; az Argo CD ezt a könyvtárat szinkronizálja (T6.2/2).

| Fájl | Tartalom |
|---|---|
| `00-namespace-config.yaml` | namespace és `pagebuilder-config` ConfigMap (titok nélkül) |
| `mysql.yaml`, `redis.yaml` | StatefulSet + ClusterIP Service + PVC (5 Gi, 1 Gi); csak a clusteren belül érhetők el |
| `backend.yaml` | PHP-FPM Deployment, `migrate` initContainer, Service (9000) |
| `worker.yaml` | queue worker (`Recreate`), `sites-data` PVC: az egyetlen író |
| `nginx.yaml` | Nginx Deployment (a `sites-data` csak olvasható), Service, Traefik Ingress |

- **Titkok** a `pagebuilder-secrets` Secretben vannak, nem a gitben. Egyszeri létrehozás (a klaszter létrejötte után, az Argo CD előtt):
  ```
  kubectl create namespace pagebuilder
  kubectl -n pagebuilder create secret generic pagebuilder-secrets     --from-literal=APP_KEY="base64:$(openssl rand -base64 32)"     --from-literal=MYSQL_PASSWORD="$(openssl rand -base64 24 | tr -d '/+=')"     --from-literal=MYSQL_ROOT_PASSWORD="$(openssl rand -base64 24 | tr -d '/+=')"
  ```
  Az `APP_KEY` elvesztése a titkosított adatok (pl. sessionök) érvénytelenné válásával jár; a jelszavak a MySQL első indításakor kerülnek az adatbázisba.
- **Image-ek**: `ghcr.io/pgabo99/pagebuilder-{backend,nginx}:<teljes commit SHA>`; a tag a backend (3 helyen) és az nginx manifestben van, a CI (T6.4) cseréli. A `sites-data` RWO PVC-t a worker és az Nginx egy node-on osztja meg (egy VM).
- **Erőforrások** (a 4 GB-os VM-hez, [m6-terv](m6-terv.md)): requestek összesen ~0,7 GB, limitek ~1,5 GB az alkalmazás podjaira; a MySQL kis buffer poollal és kikapcsolt performance schemával fut.
- **Biztonság**: minden pod nem root felhasználóval, `readOnlyRootFilesystem`, minden capability eldobva, `seccomp: RuntimeDefault`; írható csak az `emptyDir` (tmp, Blade-gyorsítótár, `bootstrap/cache`, MySQL socket) és a PVC. A MySQL, Redis, backend és Nginx nem root, read-only módját helyben `docker run`-nal kipróbáltuk; a k3s-en még nem futott.
- Trivy `config` (2026-11-21), elfogadott találatok: CPU-limit hiánya (LOW, a throttling elkerülésére), UID/GID ≤ 10000 (LOW, az image-ek fix felhasználói), `ghcr.io` nem „megbízható registry” (MEDIUM, saját image-ek), a ConfigMap „érzékeny tartalma” (MEDIUM, téves: csak felhasználónevek és hosztok, a jelszavak Secretben).
- A `APP_URL`, `SANCTUM_STATEFUL_DOMAINS` és `SESSION_SECURE_COOKIE` értékét a T6.3 (HTTPS, tényleges DNS-név) állítja át; addig a bejelentkezés `http://localhost`-ról (port-forward) használható.

## Platformkomponensek a clusterben (terv, nem megvalósított)

Megvalósult belőle: csak az Argo CD (kind-en, a `gitops-check.sh`-ban). Terv: Argo CD, Sealed Secrets, cert-manager (ClusterIssuer: Let's Encrypt staging, majd production), kube-prometheus-stack (Alertmanager nélkül), mysqld-exporter, redis-exporter, blackbox exporter. Mindegyik deklaratívan, rögzített chartverzióval, erőforráskorlátokkal.

## TLS (terv, nem megvalósított)

- Hosztnév: `<label>.<region>.cloudapp.azure.com`.
- Előbb Let's Encrypt staginggel teszteljük, siker után production. HTTP→HTTPS átirányítás.
- Ismert kockázat: a közös `azure.com` limit miatt az első igénylés elbukhat (AI-024). Ilyenkor újrapróbálás, végső esetben DuckDNS.
- A Laravel `TrustProxies` csak a cluster belső hálózatát fogadja el.

## Monitoring (helyi, megvalósítva)

Opcionális Compose-profil: `docker compose --profile monitoring up -d --wait` (a futó stack mellé; az alap `up` nem indítja). Prometheus (megőrzés 2 nap), blackbox exporter, Grafana: verzió- és digest-pinnelt image-ek; a portok csak `127.0.0.1`-en (`PROMETHEUS_PORT`, `GRAFANA_PORT`). A konfiguráció: `docker/monitoring/`, a Grafana provisioning és a dashboard: `infra/grafana/`. A Grafana admin-jelszava placeholder (`GRAFANA_ADMIN_PASSWORD`, az `.env.example`-ben); helyi használatra szolgál, máshol az első indítás előtt cserélendő.

**Két réteg, külön jelölve** (minden sorozaton `layer` címke):

| Réteg | Forrás | Mit mér | Állít-e SLO-t |
|---|---|---|---|
| `synthetic` | blackbox exporter, 5 s-os próbák az Nginxen át: `/up` (`api_health`), `/` (`spa`) | rendelkezésre állás és válaszidő, forgalomtól függetlenül | igen (alább) |
| `real` | az Nginx tényleges hozzáférési naplója, `prometheus-nginxlog-exporter` | a ténylegesen kiszolgált kérések száma státuszkódonként és válaszideje (`pagebuilder_nginx_*`, `real:*` szabályok) | nem, csak mért forgalom |

**SLO-k** (szintetikus, 15 perces ablak; a 30 napos cél hosszú távú, azt elegendő mérési adat nélkül nem állítjuk):

| SLO | SLI (recording rule) | Cél |
|---|---|---|
| Rendelkezésre állás | `slo:synthetic_availability:ratio_15m` = `avg_over_time(probe_success[15m])` | ≥ 99% |
| Válaszidő | `slo:synthetic_latency_p95:seconds_15m` = `quantile_over_time(0.95, probe_duration_seconds[15m])` | < 500 ms |

- **Megfelelés csak fedett ablaknál:** a `slo:synthetic_window_coverage:ratio_15m` az ablak mért hányada (180 minta = 100%). A `slo:synthetic_*_slo_met:bool_15m` sorozatoknak csak ≥ 95%-os lefedettségnél van értékük; előtte nincs adat (a dashboardon „Nincs elég mérési adat"), tehát nincs megfelelési állítás.
- **Mérhetőség igazolva** (`scripts/monitoring-check.sh`, CI `monitoring` job, elkülönített `pagebuilder-monitoring` projekt, placeholder env, saját portok): a célpontok futnak; a Grafana adatforrása és dashboardja működik; a backend leállítására a `probe_success{probe="api_health"}` 0-ra esik, miközben az SPA-próba 1 marad (a metrika a hibás útvonalat jelzi); a rendelkezésre állás SLI a kiindulási érték alá csökken, és az újraindítás utáni helyreállás után is tükrözi a kiesést az ablakban.
- **Mért érték, környezetfüggő:** a p95 válaszidő a helyi Windows 11 + Docker Desktop környezetben **2,05 s** volt (30 s-os ablak), tehát a 0,5 s-os SLO itt nem teljesül: minden `/up` kérés a bind mountról tölti be a Laravelt (lásd a backlog „fejlesztői környezet válaszideje" elemét). A válaszidő környezetfüggő, ezért az ellenőrzés a mérhetőséget igazolja, az értéket kiírja a küszöb mellett, de nem kényszeríti rá.
- **Leletek a megvalósítás közben:** (1) a Vite dev szerver `403`-mal elutasítja az ismeretlen `Host: nginx` fejlécet, ezért a próbák `Host: localhost` fejléccel mennek; (2) hideg indulásnál az első kérések lassúak és a próba időtúllépésébe futnak, ezért a monitoring a bemelegített stack mellé indul (a Prometheus az Nginx egészségére vár); (3) az újraindított backend után az Nginxet újra kell indítani (lásd a helyreállítást).
- Nem része: Alertmanager, Loki, node-exporter, Kubernetes-monitoring.

**Valódi forgalmi réteg (`layer="real"`, nem SLO):**
- Az Nginx fejlesztői konfigurációja (`docker/nginx/default.conf`) a szokásos stdout-napló mellett egy második, időzített naplót ír a `nginx-timed-logs` kötetre. A `log_format timed` szándékosan minimális: `$request_method $status $request_time`, tehát **nem kerül bele IP-cím, útvonal vagy query string**. A blackbox próbák saját `User-Agent` fejlécet kapnak (`pagebuilder-blackbox`), és az Nginx ezt a naplóból kihagyja, így a napló csak valódi kéréseket tartalmaz. **Ez az Nginx-konfig és a kötet az alapstack része** (nem csak a profilé): funkcionálisan nem változtat semmin, de az Nginx a profil nélkül is ír egy kis naplófájlt, amit senki nem olvas.
- **A napló mérete korlátos:** a `nginx-timed-logs` kötet 16 MiB-os tmpfs (memóriában van), és a stack leállításakor törlődik. A sorok ~16 bájtosak, tehát kb. 1 millió kérés fér bele; betelés esetén az Nginx tovább szolgál ki, de a valódi forgalmi számlálók nem nőnek tovább (újraindítással, `docker compose down` + `up`, törlődik). Rotálás nincs.
- Az exporter (`prometheus-nginxlog-exporter` v1.11.0, a projekt hivatalos forrása; saját image, lásd lent) a naplót tail-eli (csak az induláskor utáni sorokat), és a kérésszámot (`method`, `status` címkével; a `method` a `relabel_configs`-ból jön a `$request_method` mezőből), a válaszidő-hisztogramot (`..._hist_*`) és a `parse_errors_total` számlálót adja. A `format` azonos a `log_format`-tal; a `monitoring-check.sh` a két sort összeveti, futás közben pedig a `parse_errors_total` értékének 0-nak kell lennie, és a napló minden sora illeszkedik a `metódus státusz válaszidő` mintára.
- A `real:http_requests:rate5m`, `real:http_success_ratio:ratio_5m` (5xx-mentes arány) és `real:http_latency_p95:seconds_5m` szabályoknak forgalom nélkül nincs értékük (a dashboardon „Nincs forgalom"). A valódi forgalomra nem állítunk SLO-t.
- **Bizonyíték** (`scripts/monitoring-check.sh`): kiindulásnál a valódi forgalmi számláló 0 (a próbák nincsenek benne); ismert mennyiségű kérés (7 × `/up` → 200, 3 × `/api/v1/user` → 401, 2 × ismeretlen végpont → 404) pontosan ennyivel növeli a számlálókat, és 20 s múlva sem nő tovább (a próbák nem számítanak bele); nincs parse-hiba; a `layer="real"` és a `layer="synthetic"` sorozatok nem keverednek.
- **Az exporter image-e saját Dockerfile-ból épül** (`docker/nginxlog-exporter/Dockerfile`, `scratch` alapú, nem root): a projekt hivatalos `v1.11.0` image-e 2023-ban Go 1.18.10-zel épült, és a Trivy 0.76.2 45 HIGH/CRITICAL találatot adott (4 CRITICAL, 41 HIGH), mind a Go standard könyvtárban; a projekt nem ad ki újabb image-et (az utolsó commit 2023-ból való). Ugyanez a módosítatlan forrás (`go install ...@v1.11.0`, a Go modulproxyról, sumdb-ellenőrzéssel) **Go 1.27.4-gyel** (`golang:1.27.4-alpine3.24`, digest-pinnelve) hibátlanul lefordul, és a Trivy az új image-en **0 HIGH/CRITICAL** találatot ad (1 MEDIUM, 1 UNKNOWN; titok nincs). A CI `images` jobja ezt az image-et is építi, és a production image-ekkel azonos Trivy-kapun (`--ignore-unfixed`, HIGH/CRITICAL blokkol) vizsgálja. Kockázat: a forrás karbantartatlan (nem kap javítást), és a Go-verzió frissítése a Dockerfile kézi feladata. Enyhítés: csak az opcionális profilban fut, a 4040-es portja nincs a hostra kiadva (csak a Prometheus éri el a Compose-hálózaton), a napló csak olvasható mount, nem root (`65534`), `read_only`, `cap_drop: ALL`, `no-new-privileges`, titkot nem kezel. A többi monitoring-image (Prometheus, blackbox, Grafana) pinnelt upstream kiadás, a CI nem vizsgálja.
- **Leletek:** (1) a blackbox nem küld `Blackbox Exporter` User-Agentet, ezért az első szűrés a próbákat a valódi forgalomba engedte; a saját UA ezt javította; (2) az exporter a `method` címkét alapból csak a `$request` mezőből képzi; a minimális naplóformátumhoz a `relabel_configs` adja a `$request_method`-ból.

**Alkalmazásmetrikák és strukturált napló (megvalósítva):**
- A backend `/metrics` végpontja (`App\Support\Metrics`, külső kliensfüggőség nélkül) Prometheus-szövegformátumban adja: `pagebuilder_publish_total{status="succeeded|failed"}` (a `failed` a végleg elbukott jobokat számolja), `pagebuilder_publish_duration_seconds` hisztogram (csak a sikeres futások), `pagebuilder_queue_length` (a sorban várók). A számlálók a közös cache-ben (production: Redis) élnek, így a worker és a webréteg ugyanazt látja; a címkék kis kardinalitásúak (nincs webhely- vagy felhasználóazonosító).
- A végpont csak az Nginx **belső, nem publikált 9102-es portján** érhető el (a nyilvános szerver nem továbbítja; az E2E ezt is ellenőrzi). A Prometheus `app` jobja (`nginx:9102`) olvassa. Hitelesítése nincs: a védelem a hálózati elzárás (Compose-ban nincs publikálva, Kubernetesben a Service csak a 8080-at teszi ki).
- Napló: a `json` csatorna (`LOG_CHANNEL=json`, Compose és `deploy/app`) soronként egy JSON-objektumot ír stderr-re. Minden sorban ott a `request_id` (`extra`), amelyet az `AssignRequestId` middleware ad (szigorúan formázott bejövő `X-Request-Id` átvehető, különben UUID; a válasz visszaadja), és a sorba tett jobba is átöröklődik. A publikálás naplója csak webhely-azonosítót, időtartamot és hiba esetén a kivételosztályt tartalmazza: jelszó, e-mail, felhasználói tartalom vagy kivételüzenet nem kerül bele.
- **Dashboard:** a `pagebuilder-slo` dashboard „Alkalmazás” sora (sorban várók, sikeres/sikertelen publikálás 1 óra, futásidő p95 és átlag, publikálások állapot szerint); képernyőkép: [`docs/ui/monitoring/grafana-dashboard.png`](ui/monitoring/grafana-dashboard.png) (valódi adat: 9 sikeres smoke-publikálás, helyi Windows 11 + Docker Desktop, elkülönített projekt). A `monitoring-check.sh` ellenőrzi, hogy a hat célpont (köztük az `app`) fut, és a publikálási és queue-metrikák olvashatók.
- **Mérési környezetek:** a helyi mérés (Docker Desktop, bind mount) lassú: az `api_health` p95 itt 3,3 s, a rendelkezésre állás a rövid minta alatt 95,3% (az indulási szakasz a mintában van), ezért az SLO-k itt nem teljesülnek. A CI-futás (`monitoring` job, Linux, natív fájlrendszer) külön környezet, más válaszidőkkel; a két érték nem hasonlítható össze, és egyik sem helyettesíti a hosszú távú mérést. Rövid szintetikus mérésből a 30 napos rendelkezésre állás nem állítható.
- Korlát: a hisztogram nem tartalmaz sikertelen futásidőt; a számlálók a cache törlésekor nullázódnak (Prometheus `rate()` kezeli).

## Megfigyelhetőség (bővített terv, nem megvalósított)

Megvalósult: a fenti „Monitoring (helyi, megvalósítva)”. Nincs Application Insights, k6 és node-/kube-state-exporter.

**Metrikaforrások:** Traefik (HTTP), Laravel `/metrics` (`promphp/prometheus_client_php`, Redis tároló, csak clusteren belül), node-exporter, kube-state-metrics, mysqld- és redis-exporter, backup- és restore-metrikák.

**Szabályok:** nincs magas kardinalitású címke (`user_id`, `website_id`); rövid megőrzés (pl. 7 nap); erőforráskorlátok. Ha a 4 GB RAM kevés, egyszerűsített stack jön (Prometheus és Grafana operator nélkül).

**Dashboardok:** JSON-ként verziózva (`infra/grafana/`), provisioninggel betöltve.

**Elérhetőség:** belül blackbox exporter, kívül Application Insights Standard test (API `/up` és egy publikált oldal).

**Naplózás:** JSON a stdout-ra (Laravel `stderr` csatorna JSON formatterrel, Nginx JSON access log). A Loki opcionális.

### SLI és SLO (terv; a megvalósult két szintetikus SLO fent van)

| SLI | SLO (30 nap, hosszú távú cél) | Forrás |
|---|---|---|
| API-rendelkezésre állás (nem 5xx arány) | ≥ 99% | Traefik |
| API-latencia p95 | < 500 ms | Traefik |
| Publikált oldalak rendelkezésre állása | ≥ 99,5% | Traefik, Application Insights |
| Publikálás sikeraránya (validációs hiba nélkül) | ≥ 95% | `/metrics` |
| Publikálási idő p95 (queue-várakozással) | < 60 s | `/metrics` |

A beadandóban rövidebb ablakban, reprodukálható k6 terheléssel demonstráljuk ([testing-strategy.md](testing-strategy.md)). A 30 napos SLO teljesülését elegendő mérési adat nélkül nem állítjuk.

## Titokkezelés

**Megvalósult:** a clusterbeli titkok kézzel létrehozott `pagebuilder-secrets` Secretben vannak (lásd „Alkalmazás-manifesztek”), a CI csak `GITHUB_TOKEN`-t használ a GHCR-hez, a repóban placeholder `.env.example` van, és a `scripts/check-secrets.sh` ellenőriz ([security.md](security.md)).

**Terv, nem megvalósított:** Sealed Secrets (titkosítva a gitben), a controller kulcsa Azure Key Vaultban, OIDC. Runbookok nincsenek (a `docs/runbooks/` nem létezik); a helyreállítás leírása a „Backup és restore” szakaszban van.

## Backup és restore (helyi, megvalósítva)

- **Hatókör:** a MySQL és a publikált webhelyek kötete (`sites-data`, `PUBLISH_PATH=/var/www/sites`). A feltöltött médiát és a konfigurációt (`.env`) nem menti.
- `scripts/backup.sh`: `mysqldump --single-transaction --set-gtid-purged=OFF` az alkalmazás felhasználójával (legkisebb jogosultság), a jelszó a konténer környezetéből jön (`MYSQL_PWD`), a mentés `backups/` alá kerül (gitignore), `.sha256`-tal; csonka dumpot (hiányzó `Dump completed` sor) elutasít. A `--set-gtid-purged=OFF` azért kell, mert a MySQL 9 image-ben a GTID alapból be van kapcsolva, és az `AUTO` érték `FLUSH TABLES`-t kérne (RELOAD jog az app-felhasználónak nincs, és nem is adjuk); az egy adatbázis visszaállításához a GTID-utasítások nem kellenek. A maszkolási szabályokról szóló mysqldump-figyelmeztetést (nincs SELECT jog a `mysql` sémára, a projekt nem használ ilyet) a szkript szűri.
- `sites-data` mentése: a `backup.sh` az Nginx (csak olvasható csatolás) konténeréből `tar`-ral archiválja a kötetet `<db>-<idő>.sites.tar.gz` néven, `.sha256`-tal; az átmeneti (`.`-tal kezdődő) publikálási könyvtárakat kihagyja; csonka (hibás gzip) vagy üres archívumot, illetve üres kötetet elutasít (nincs publikált webhely = a mentés hibával áll le).
- `restore.sh` és a kötet: a `<mentés>.sites.tar.gz` ugyanazt a checksum-védelmet kapja, és az adatbázis érintése előtt kicsomagolva ellenőrződik (ép gzip, van benne fájl). Külön adatbázisba töltésnél a kötethez nem ír. `--live` (és `CONFIRM_RESTORE_LIVE=yes`) esetén egy eldobható `worker`-konténerből (`compose run --rm --no-deps`, a worker a kötet egyetlen írója) kiüríti és újratölti a kötetet, majd a fájlok sha256-listáját összeveti az archívuméval; `--expect-sites <lista>` egy külső (pl. mentés előtti) listával is. `--sites-manifest` a kötet aktuális sha256-listáját írja ki.
- `scripts/restore.sh`: checksum-ellenőrzés, majd alapból külön `<db>_restore` adatbázisba tölt (root, jelszó a konténer környezetéből). Manifeszt (`--manifest`: tábla, sorszám, `CHECKSUM TABLE`) a visszaállítás ellenőrzéséhez: `--expect <manifeszt>` eltérésnél hibával áll le. Az élő adatbázis felülírása csak `--live` és `CONFIRM_RESTORE_LIVE=yes` mellett lehetséges. Minden védelem az adatbázis érintése előtt fut (teszt: `scripts/test-backup-restore.sh`, CI `scripts` job).
- **Katasztrófa-gyakorlat** (`scripts/recovery-drill.sh`, CI `recovery` job): kizárólag a `pagebuilder-recovery` projekten (`e2e/e2e.env` placeholderei, saját port és volume-ok), mesterséges adattal. Minden destruktív lépés előtt ellenőrzi a Compose-projekt nevét és a mysql konténer projekt-címkéjét, az adatbázis nevét, és hogy az adatbázisban csak `smoke-*` felhasználó van; a takarítás hiba esetén is fut, csak a saját projekten. Lépések: indítás, felhasználói út publikálással (smoke teszt: regisztráció, webhely, oldal, publikálás), manifeszt és fájllista, mentés, a mentés utáni adat (második felhasználói út), **adatvesztés** (az élő adatbázis eldobása és a `sites-data` kiürítése; a `/sites/<slug>/` 404-et ad, az alkalmazás nem működik; előtte a projekt, az adatbázis és a kötet projekt-címkéjének ellenőrzése), élő visszaállítás `--expect` manifeszttel és `--expect-sites` fájllistával, a backend, worker és Nginx újraindítása, majd ellenőrzés: (a) adatbázis (manifeszt, a felhasználó, webhely és oldal megvan, a mentés utáni webhely nincs), (b) HTTP (a `/sites/<slug>/` tartalmazza az egyedi szöveget, és a válasz sha256-a azonos a mentés előttivel; a mentés utáni webhely 404), (c) fájlok (a visszaállított sha256-lista egyezik a mentés előttivel), (d) új smoke teszt.
  - **Lelet:** a backend újraindítása után az Nginx 502-t adott, mert az induláskor oldja fel a `backend` címét, az újraindított konténer pedig új IP-t kapott; ezért az Nginx újraindítása a helyreállítás része.
  - **Mérés:** RPO = az utolsó mentés óta eltelt idő (ütemezés nincs, ezért termelésben a két kézi mentés közti idő; a gyakorlatban a mentés kezdete és az adatvesztés közti, tervezett rés a második felhasználói út miatt), ezért nem állítunk termelési értéket. RTO = az adatvesztéstől a teljes ellenőrzés sikeréig (a felderítés és az emberi reakcióidő nincs benne); a gyakorlat lépésenként bontja (szolgáltatások leállítása, visszaállítás, újraindítás, adatbázis-, HTTP-, fájl- és smoke ellenőrzés). Másodperc felbontás; a mentés kezdetét használjuk, ami a pillanatkép valódi idejénél kicsit korábbi (óvatos becslés). Az értékek a mérés gépére, Docker-környezetére és adatmennyiségére (néhány sor) vonatkoznak, nem általánosíthatók.

  | Futás | Hatókör | RPO | RTO | leállítás | restore + manifeszt | újraindítás | ellenőrzés (DB, HTTP, fájl, smoke) | mentés | mentés mérete (DB, sites-data) |
  |---|---|---|---|---|---|---|---|---|---|
  | helyi (Windows 11, Docker Desktop, 2026-12-04) | DB + sites-data | 44 s | 90 s | 18 s | 13 s | 12 s | 47 s (2 + 1 + 0 + 44) | 2 s | 2410, 3187 bájt |
  | CI (`ubuntu-latest`, [futás 47506996339](https://github.com/Pgabo99/PageBuilder/actions/runs/47506996339), PR #362 `main`-futása, 2026-12-05) | DB + sites-data | 6 s | 22 s | 2 s | 3 s | 12 s | 5 s (0 + 1 + 0 + 4) | 1 s | 2406, 3187 bájt |
  | helyi (Windows 11, Docker Desktop, 2026-11-21) | csak DB | 34 s | 76 s | | 13 s | | | 1 s | 2364 bájt |
  | CI (`ubuntu-latest`, PR #105) | csak DB | 5 s | 18 s | | 2 s | | | 0 s | 2353 bájt |

  A futások közti különbséget részben a környezet adja (Windowson a bind mount és a Docker Desktop lassabb), részben a hatókör (a 2026-12-04-i RTO a teljes ellenőrzést is tartalmazza, a régebbi csak a smoke tesztet). A CI a job összefoglalójába is kiírja a táblát. A webhelykötet néhány fájlos, mesterséges adat; az értékek nem általánosíthatók.
- Korlátok: a manifeszt a mentés után, külön készül, ezért folyamatos írás mellett nem pontos összehasonlítási alap (a gyakorlatban a restore külön adatbázisba tölt, és az eltérést jelzi). A `sites-data` mentése nem pillanatkép-szintű: a publikálás atomi könyvtárcseréje miatt minden webhelykönyvtár ép, de a mentés közben publikált webhelynek a régi vagy az új változata kerülhet be, és ha egy könyvtár menet közben cserélődik, a `tar` hibával áll le (a mentést ilyenkor újra kell futtatni); az adatbázis és a kötet mentése nem egyetlen időpontra konzisztens. Titkosítás nincs, offsite másolat nincs, megőrzési (rotációs) szabály nincs, ütemezés nincs (kézi indítás).

## Backup és restore (bővített terv, nem megvalósított)

Megvalósult: a fenti helyi szkriptek; nincs CronJob, Azure-tároló, release-kötet és heti restore-teszt.

| Elem | Érték |
|---|---|
| Tartalom | MySQL dump (`--single-transaction`), médiakötet, release-kötet; manifest és SHA-256 |
| Ütemezés | napi CronJob; a mentés idejére a publikálás felfüggesztve (lock) a konzisztencia érdekében |
| Cél | külön Azure storage account, titkosított tárolás, HTTPS |
| Megőrzés | 7 napi és 4 heti (lifecycle policy) |
| Jogosultság | a backup csak írhat, a restore csak olvashat |
| Restore-teszt | heti CronJob izolált ideiglenes MySQL-be; checksum- és integritás-ellenőrzés |
| Metrikák | `backup_last_success_timestamp`, `restore_test_last_success_timestamp`; a mentés elmaradása látható a dashboardon |
| Cél | RPO ≤ 24 óra, RTO ≤ 2 óra |

### Disaster recovery

Forgatókönyv: a VM elvész. Lépések: `terraform apply` (main) → k3s → a Sealed Secrets kulcsának visszaállítása a Key Vaultból → Argo CD bootstrap → szinkron → restore a legutóbbi backupból → ellenőrzés. Tartalék: release-újragenerálás pillanatképből. Egy ténylegesen végrehajtott gyakorlat mért RPO- és RTO-értékekkel kerül dokumentálásra.
