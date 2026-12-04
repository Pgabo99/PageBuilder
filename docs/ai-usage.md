# AI-használat

A projekt jelentős része AI-asszisztenssel (Claude Code) készült. Az egyes döntések: [AI audit napló](ai-audit.md).

## Eszközök

- Claude Code a repó szabályaival: `CLAUDE.md`, `.claude/rules/`, korlátozott `settings.json` engedélyek (AI-001).
- Subagentek (`.claude/agents/`): `frontend-developer`, `test-engineer`, `code-reviewer`, `ui-reviewer`, `documentation-writer`. Kisebb feladatokhoz Sonnet modell, a koordináció és az összetett tervezés a főagensnél marad.
- Mire használták: implementáció, tesztírás (Pest, Vitest, Playwright), kódellenőrzés, dokumentáció, CI-hibák elemzése és javítása.

## A hallgató szerepe

A követelményeket és a nagyobb döntéseket a hallgató adja; ez az audit naplóban követhető. Példák: költségalapú döntések (AI-023, AI-049), hatókörváltozás (AI-050), új image-ek letöltésének engedélyezése (AI-050, AI-052), a biztonsági kikötések (AI-053), valamint a döntések módosítása vagy elutasítása (a „módosítva elfogadva” bejegyzések kiegészítései). A státusz csak tényleges visszajelzés alapján kerül a naplóba, egyébként „függőben”.

## Folyamat

issue → branch → implementáció és tesztek → PR → CI → lokális kódellenőrzés (lehetőleg külön reviewer subagenttel) → merge zöld CI-n.

Őszintén: a PR-okon **nincs GitHub-review**, és a merge-t a hallgatói fiók végzi. A kapuzást a branch protection és a CI végzi (tesztek, Trivy, secret-ellenőrzés), nem emberi PR-review. A hallgató lokális átnézése nem hagy PR-oldali nyomot. Korábban a merge jóváhagyáshoz volt kötve (AI-038), a jelenlegi szabály az önálló merge zöld CI és hibátlan review esetén (AI-065; a váltás időpontját a napló nem rögzíti).

## Példák

- **AI-023:** az AI saját domaint ajánlott, a hallgató költség miatt elutasította; Azure DNS-név lett (AI-024).
- **AI-043:** AI okozta hiba: az init szkript hibás változatai jelszó nélküli `''@'%'` felhasználót hoztak létre a fejlesztői MySQL-en, és engedély nélkül letöltött image is történt. Azonnali törlés, utólagos ellenőrzés, új szabály: jogosultsági szkript izolált környezetben, új image csak engedéllyel.
- **AI-048:** a Trivy-kapu HIGH találatát (libxml2) csomagfrissítéssel javították, a kapu gyengítése nélkül.
- **AI-037:** a `/code-review` 10 találatot adott a T1.1-re; a javításokat és az elvetéseket a napló rögzíti.
- **AI-060:** a CSP `script-src 'self'` a felhasználó kifejezett jóváhagyásával, az `unsafe-inline` elvetésével.
- **AI-064:** az `overlays.spec` flaky vizsgálata: az ok hipotézis, a javítás (#340) függőben.

## Ismert korlátok

- A kód nagy része AI által generált; a minőséget a tesztek, a CI-kapuk és a kódellenőrzés biztosítja, nem teljes körű emberi átolvasás.
- Nincs kötelező emberi PR-review, és a lokális review nem hagy PR-oldali nyomot.
- Az audit napló nem teljes: csak a jelentős döntések szerepelnek benne, egyes bejegyzések utólagosak (pl. AI-061).

## Rögzített szabályok (`CLAUDE.md`, `.claude/rules/`)

- Small Issues/Commits/PRs/Context; egy issue, egy branch, atomi magyar commitok, AI-attribúció nélkül; `main`-re közvetlen commit tilos.
- Engedélyhez kötött: új függőség és Docker image, destruktív művelet (törlés, `migrate:fresh`, `docker volume rm`, `terraform destroy`), felhőerőforrás (`terraform apply`, előtte költségbecslés), admin merge és a branch protection megkerülése.
- Biztonság: titok csak környezeti változóban, validáció, Policy és 404 idegen erőforrásra; hibajavításkor a biztonsági ellenőrzések érvényben maradnak.
- Jóváhagyás kell: jelentős architektúra- vagy adatbázis-változás, biztonsági szabály módosítása, a hatókör bővítése.
