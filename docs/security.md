# Biztonság

> **Bővített terv** a beadandó utáni továbbfejlesztéshez; nem karbantartott. Az MVP-hatókör: [roadmap](roadmap.md), a halasztott elemek: [backlog](backlog.md).

Általános szabályok: `.claude/rules/security.md`. Ez a dokumentum a projekt-specifikus fenyegetéseket és kontrollokat rögzíti.

## Fenyegetések és kontrollok

| Fenyegetés | Kontroll |
|---|---|
| IDOR (más webhelyének elérése) | Policy minden végponton; a gyerekerőforrás a webhely tulajdonosán keresztül jogosult; idegen erőforrásra 404; tesztek |
| Idegen hivatkozás mentéskor | a `media_id` és a `target_page_id` azonos webhelyhez tartozásának validálása |
| XSS a komponensekben | Blade escaping; korlátozott Markdown (`html_input: strip`, `allow_unsafe_links: false`); URL-séma whitelist (`https`, `mailto`); nincs `v-html` szanitizálás nélkül |
| XSS feltöltött fájlon keresztül | SVG tiltva; MIME-ellenőrzés tartalom alapján; UUID fájlnév; `X-Content-Type-Options: nosniff` |
| Közös origin a publikált webhelyeken | a publikált oldalak nem tartalmaznak felhasználói JS-t; CSP a `/sites/` alatt: `default-src 'none'`, `script-src 'self'` (megvalósult; kizárólag a publikáláskor másolt `scroll-reveal.js`; a webhely könyvtárába felhasználói fájl nem kerülhet, az oldal-slug `[a-z0-9-]`, a kimenet csak `index.html`; inline és idegen origin tiltott) |
| Privát média kiszivárgása | csak hitelesített végponton; `internal` Nginx-location; `Cache-Control: private, no-store`; path traversal ellen a DB-ből képzett útvonal |
| CSRF | Sanctum SPA, XSRF-cookie |
| Session-eltérítés | Secure, HttpOnly, SameSite cookie; regenerálás loginkor; érvénytelenítés logoutkor; Redis session |
| Brute force | rate limit a login és a regisztráció végponton |
| SQL injection | Eloquent és Query Builder paraméterkötéssel |
| Belső szolgáltatások kitettsége | csak a Traefik publikus; `/metrics`, Grafana, Argo CD és Prometheus csak belül; NSG; NetworkPolicy |
| Titokszivárgás | Sealed Secrets; GitHub Secrets; OIDC; Gitleaks; nincs titok a naplóban és az artifactban |
| Sérülékeny függőség vagy image | `composer audit`, `npm audit`, Trivy; HIGH/CRITICAL blokkolja az élesítést |
| Ellátási lánc a CI-ban | SHA-ra rögzített actionök, rögzített eszközverziók, minimális `permissions` |

## SPA-oldali fejlécek (halasztva)

**Jelenlegi korlát:** a SPA-t kiszolgáló Nginx (`default.conf`, `prod.conf`) csak `X-Frame-Options` és `X-Content-Type-Options` fejlécet küld; a SPA-hoz nincs `Content-Security-Policy` és `Referrer-Policy`. A CSP csak a felhasználói tartalmat kiszolgáló `/sites/` alatt van érvényben. A SPA XSS-védelme ezért a keretrendszer escapingjén múlik (nincs `v-html`, nincs iframe), nem böngészőoldali szabályon.

**Halasztott javaslat (#350):** csak `prod.conf`-ban, `location /`: `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'` és `Referrer-Policy: strict-origin-when-cross-origin`. Bevezetés előtt `Content-Security-Policy-Report-Only` móddal, böngészős ellenőrzéssel; a Vite dev szerverre (HMR, eval) nem alkalmazható. A konfiguráció nem változott.

**Terv és megvalósult:** a táblázat a bővített terv. Megvalósult: IDOR (Policy, 404), Blade escaping és a saját Markdown-részhalmaz (`App\Support\Markdown`, csak engedélyezett elemek; a táblázat `league/commonmark`-beállításai nem érvényesek), a publikált oldalak CSP-je, CSRF (Sanctum), a login és a regisztráció rate limitje, Eloquent, `composer audit`, `npm audit`, Trivy, SHA-ra rögzített actionök, valamint a `check-secrets.sh`. **Terv, nem megvalósított:** média (feltöltés, `X-Accel-Redirect`, a `media_id`/`target_page_id` ellenőrzés), Sealed Secrets, OIDC, Gitleaks, NetworkPolicy, `/metrics` és az Azure NSG (a Terraform kész, de nem telepített).

## Secret-ellenőrzés (megvalósítva)

A `scripts/check-secrets.sh` (CI `secrets` job, teljes előzménnyel) a Trivy fs `secret` szkennere mellett fut. A bővített terv táblázatának „Titokszivárgás” sora ennél tágabb (Gitleaks, Sealed Secrets), az MVP csak az alábbit valósítja meg.

**Hatókör:**
- nyomon követett tiltott fájlok (`.env`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.tfstate`, `*.tfvars`, `id_rsa`, `id_ed25519`; a `*.example` megengedett);
- az `.env.example` és a `*.env` fájlok jelszó jellegű kulcsainak (`PASSWORD`, `SECRET`, `TOKEN`, `APP_KEY`, `API_KEY`, `PRIVATE`) értéke csak üres, `null` vagy ismert placeholder (`change-me…`, `e2e-placeholder…`) lehet;
- a Git-előzmény minden ágon: valaha commitolt tiltott fájlnevek, és öt nagy megbízhatóságú tartalmi minta (privát kulcs fejléc, GitHub-token, AWS-hozzáférési kulcs, Azure-tárolókulcs, Slack-token).

**Korlát:** ismert fájlnevekre és néhány jól felismerhető formátumra keres. Tetszőleges jelszót, egyedi formátumú tokent, tömörített vagy bináris fájl tartalmát nem ismer fel, ezért nem állítjuk, hogy minden lehetséges secretet megtalál. A fájlszintű értékvizsgálatot a Trivy végzi.

**Kimenet:** csak típus és hely (fájl, sor, kulcsnév, commit), az érték soha; így a CI-napló sem tartalmazza. A szkript csak olvas: nem ír át előzményt, nem rotál secretet. Találatnál a rotálás és az esetleges history rewrite kézi döntés. Tesztje (`scripts/test-check-secrets.sh`) kizárólag mesterséges értékeket használ.

## Jogosultsági modell

Egy tulajdonos webhelyenként (`websites.user_id`). Nincs admin és nincs megosztás. Legkisebb jogosultság: külön DB-felhasználó az alkalmazásnak, nem root konténerek, szűk Azure RBAC (backup: írás, restore: olvasás).

## Hitelesítés

Regisztráció, login, logout. A jelszópolicy központi (`Password::defaults()`, legalább 8 karakter), a jelszótárolás Laravel Hash, az e-mail cím egyedi. Opcionális: e-mail-megerősítés, jelszó-visszaállítás, 2FA, OAuth.

## Biztonsági kivételek

Scanner-kivétel csak bejegyzéssel ebben a táblában, és a megfelelő ignore fájlban (pl. `.trivyignore`), hivatkozással.

| Azonosító | Komponens | Indoklás | Jóváhagyta | Lejárat |
|---|---|---|---|---|
| — | — | — | — | — |
