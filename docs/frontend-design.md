# Frontend-terv

> **Bővített terv** a beadandó utáni továbbfejlesztéshez; nem karbantartott. Az MVP-hatókör: [roadmap](roadmap.md), a halasztott elemek: [backlog](backlog.md).

Vue 3 (`<script setup lang="ts">`), TypeScript strict, Vite, Pinia, Vue Router.

## Nézetek

| Útvonal | Nézet | Hitelesítés |
|---|---|---|
| `/login`, `/register` | bejelentkezés, regisztráció | vendég |
| `/websites` | webhelyek listája | igen |
| `/websites/:websiteId` | oldalak, média, deploymentek fülek | igen |
| `/websites/:websiteId/pages/:pageId/edit` | vizuális szerkesztő | igen |

Egy router guard irányít át a `/login`-ra; az auth állapot a `useAuthStore`-ból jön.

## Szerkesztő elrendezése

```
┌──────────────────────────────────────────────────────────────┐
│ Oldal neve   ● Mentetlen   [Mentés] [Előnézet] [Publikálás]   │
├────────────┬───────────────────────────────┬─────────────────┤
│ Komponens- │  Vászon                       │ Tulajdonságok   │
│ választó   │  ┌─────────────────────────┐  │ (a kijelölt     │
│  Hero      │  │ Hero          ↑ ↓ ✕     │  │  komponens      │
│  Szöveg    │  ├─────────────────────────┤  │  űrlapja)       │
│  Kép       │  │ Szöveg        ↑ ↓ ✕     │  │                 │
│  Gomb      │  └─────────────────────────┘  │                 │
│  Galéria   │                               │                 │
└────────────┴───────────────────────────────┴─────────────────┘
```

Keskeny képernyőn a két oldalsáv fiókként nyílik. A Publikálás és a Rollback gomb aktív deployment alatt le van tiltva.

## Állapotkezelés

| Store | Tartalom |
|---|---|
| `useAuthStore` | aktuális felhasználó, login, logout |
| `useEditorStore` | betöltött oldal, komponenslista, kijelölés, `lock_version`, mentési állapot (`clean`, `dirty`, `saving`, `saved`, `error`) |

Minden más adat (listák, deploymentek) nézetszintű, composable-on keresztül töltődik.

## Komponensregistry

A `src/editor/componentRegistry.ts` típusonként rögzíti:

```ts
interface ComponentDefinition<P> {
  type: ComponentType          // 'hero' | 'text' | 'image' | 'button' | 'gallery'
  label: string                // magyar megjelenítési név
  defaults: () => P
  canvas: Component            // vászonnézet
  inspector: Component         // tulajdonságszerkesztő
}
```

A típusokat és az alapértékeket a backend (`GET /api/v1/component-types`) is közli. Egy automatizált teszt ellenőrzi, hogy a két registry típuskészlete azonos.

## API-kommunikáció

- Egy közös kliens (`src/api/client.ts`): alap URL, `withCredentials`, XSRF-fejléc, első íráskor CSRF-cookie lekérése, egységes hibatípus (`ApiError`: státusz, üzenet, mezőhibák).
- `useAsync`-jellegű composable a loading, empty és error állapothoz.
- A 401-es válasz a `/login`-ra irányít; 409-nél a szerkesztő megtartja a helyi állapotot, és újratöltést vagy felülvizsgálatot kínál.

## Drag & drop és akadálymentesség

- Sorrendezés húzással, és alternatívaként billentyűzettel (fel/le gombok, fókuszkezelés); a változásról `aria-live` értesítés.
- A drag & drop megvalósítása (natív HTML5 vagy könyvtár) a T5.5 feladat előtt eldöntendő, mert új függőséget jelenthet.

## Előnézet

A backend `GET /pages/{page}/preview` HTML-jét sandboxolt iframe jeleníti meg (`sandbox="allow-same-origin"`, `allow-scripts` nélkül; a hitelesített képkéréseket teszt igazolja). Mentetlen módosításnál a felület figyelmeztet, hogy az előnézet és a publikálás a mentett állapotból dolgozik.

## Mentetlen módosítások

`beforeunload` és router `beforeRouteLeave` figyelmeztetés `dirty` állapotban.

## Megjelenés

Közös design tokenek CSS változókban; a vászon és a publikált kimenet azonos komponens-CSS-t használ (a backend renderer stíluslapja), így a megjelenés egyezik.

### Design tokenek (`frontend/src/assets/main.css`)

- **Felületek:** három réteg (`--color-bg` < `--color-surface` < `--color-surface-raised`), plusz `--color-field` (űrlapmező); a mezők kerete `--color-border-strong` (legalább 3:1), a gomboké halkabb `--color-border-control`. Az akcentus egységes (indigó-ibolya, `--color-primary*`), az állapotokat áttetsző rétegek adják (`--state-hover/active`), így bármely felületen működnek.
- **Skálák:** sugár (`--radius-sm/md/lg`; a vezérlők `--radius`, a panelek `--radius-lg`), árnyék (`--shadow-xs/sm/pop`), betű (`--text-*`, `--weight-*`, `--leading-*`), ikon (`--icon-*`), térköz (`--space-*`), mozgás (`--motion-*`, `--ease`).
- **Téma:** a sötét téma önálló paletta (kék-fekete rétegek, halkabb keretek), nem a világos invertálása; minden színtokent felülír. A szöveg és az interaktív színek kontrasztja legalább 4,5, a mezőkeret legalább 3:1 – ezt a `styles.spec.ts` ellenőrzi mindkét témára.
- **Állapotszínek:** `--color-danger`, `--color-success`, `--color-warning` (a „nem mentett” jelzés borostyán, nem piros).
- **Mozgás:** `prefers-reduced-motion` esetén az animációs tokenek 0 ms-ra állnak.
- A komponensek nyers színt, sugarat vagy árnyékot nem használnak; kivétel a publikált oldal egyezését szolgáló előnézet (`PagePreview`), mert a felhasználók oldalainak megjelenése nem változik.

### Űrlapelemek

- Egységes vezérlőmagasság (`--control-height`): szöveges mező, legördülő, színminta, ikonválasztó csempe. A mező kerete `--color-border-strong`, fókuszra akcentus és `--color-primary-soft` gyűrű; a hibát `aria-invalid` és a mező alatti üzenet jelzi.
- `CheckboxField`, `RadioField`, `SwitchField`: a natív input (billentyűzet, képernyőolvasó, form) a háttérben marad, a megjelenés a közös `.choice*` CSS-ből jön (`main.css`); a kapcsoló `role="switch"`. Az ikonválasztó ugyanerre a mintára épül (`.choice__face`).

### Gombok és ikongombok

- `.btn` változatok: elsődleges (alap), `--secondary`, `--ghost` (halk), `--danger-soft` (finom veszélyes: piros szöveg, hoverre jelenik meg a háttér), `--danger` (kitöltött, csak megerősítő ablakban). Egy nézeten egy kitöltött elsődleges gomb van.
- `IconButton`: Feather ikon (`uiIcons`), kötelező `label` (aria-label és natív súgó; az ikon nem helyettesíti a megnevezést), változatok `secondary`/`ghost`/`danger`, méret `sm`/`md`. Érintőképernyőn (`pointer: coarse`) a gombok legalább 44 px-esek.

### Tooltip, badge, ablak és toast

- `AppTooltip`: hoverre (400 ms késleltetéssel) és billentyűzetes fókuszra jelenik meg, Escape zárja; `role="tooltip"`, az első fókuszálható elemhez `aria-describedby`-jal kötve; `position: fixed`, szükség esetén lent. Az `IconButton` minden ikongombot ezzel burkol (a megnevezés a súgó, natív `title` nincs).
- `BadgeLabel` (`neutral`/`info`/`success`/`warning`/`danger`): a színt mindig szöveg kíséri, a pont dekoratív; a háttér 12%-os keverék, mindkét témában AA kontraszttal.
- `ConfirmDialog`: natív `<dialog>`; a belépő/kilépő animációt CSS végzi (`@starting-style`, `allow-discrete`), ahol a böngésző nem támogatja, azonnal vált; veszélyes kérdésnél figyelmeztető ikon.
- `ToastHost`: ikon a fajtához (siker/hiba), `TransitionGroup` belépő/kilépő animáció, `role="status"` / `"alert"`.

### App shell

- Fejléc (`AppHeader`): logó (akcentus jelvény ikonnal), „Webhelyeim” navigáció, belépve a `UserMenu` (avatar a név kezdőbetűivel, név, e-mail-cím, témaváltó, kijelentkezés), kijelentkezve az ikonos `ThemeToggle`. Mobilon (≤ 40 rem) csak az avatar látszik, így a fejléc nem tör sorba és nem nyúlik túl.
- `ActionMenu`: általános, ARIA `menu` szerepkörű lenyíló (nyilak, Home/End, Escape, Tab, kívülre kattintás; zárás után a fókusz a gyújtóra tér vissza); a panel `position: fixed`, szükség esetén felfelé nyílik. A tételek a `.menu__item` gombok; a kártyák és listák hárompontos menüje (U4, U9) is ezt használja.
- Konténerek: lista és adatlap `60rem`, szerkesztő `80rem` (korábban 48 és 72).

### Komponenskártya (szerkesztő)

- Fejléc: húzófogantyú, típusikon-csempe (`componentTypes` ikonja), név és rövid összefoglaló, látható fel/le ikongombok és a hárompontos `ActionMenu` (másolás, majd elkülönítve a veszélyes stílusú törlés; a láblécnél nincs másolás). Hibás, összecsukott kártyán `BadgeLabel` jelzi a hibát.
- Aktív kártya: akcentuskeret, puha gyűrű és bal oldali akcentussáv, az ikon akcentusszínű; a nyitott beállítások vékony vonallal válnak el a fejléctől.
- A szerkesztő lista- és rácsoszlopa `minmax(0, 1fr)`, így a kártyák mobilon sem nyúlnak túl a nézeten.

### Szerkesztő elrendezése

- **Tapadó eszköztár** (`.editor-bar`, a fejléc alatt): vissza link, „Oldal szerkesztése”, mentési állapot (`BadgeLabel`: „Mentve” zöld, „Nem mentett módosítások” borostyán; mentés közben betöltésjelző), nézetváltó (csak keskeny képernyőn) és a Mentés gomb – hosszú tartalomnál is mindig látszik. A Mentés az eszköztár első `.btn` gombja.
- **Oldalbeállítások**: összecsukható (`AppCollapse`), alapból egy sor a cím és a webcím összefoglalásával; hibás cím vagy webcím esetén magától kinyílik, zárt állapotban hibajelzés látszik.
- **Kétpaneles elrendezés** (≥ 64 rem): tartalom és előnézet egymás mellett (`1fr` / `1.1fr`), az előnézet tapad és saját görgetésű; az előnézet külön **vászon** felületen áll (`--color-canvas`).
- **Keskeny képernyő**: a „Szerkesztés / Előnézet” nézetváltó dönt, melyik panel látszik (`data-view`); az előnézetben egy elemre kattintva visszavált a szerkesztőre. A nézet- és összecsukási állapot lokális, nem mentett tartalom.
- `--header-height` token az app fejléc és az eszköztár tapadási pozíciójához.

### Beállítási csoportok

- `SettingsGroup` (az `AppCollapse`-ra épül): összecsukható csoport fejléccel (`aria-expanded`/`aria-controls`); a hibás mezőt tartalmazó csoport magától kinyílik (`invalid`), zárt állapotban hibajelzés látszik. A mezők kétoszlopos rácson állnak, ahol a szélesség engedi (`auto-fit`, mobilon egy oszlop); a többsoros mező, az ikonválasztó és a listák teljes szélességűek.
- Csoportok: címsor (Tartalom nyitva; Megjelenés, Ikon zárva), gomb (Tartalom; Megjelenés), kártyák (Elrendezés; a kártyalista mellett), idézet (Tartalom; Forrás), értesítődoboz (Tartalom; Ikon). Az egyszerű szerkesztők (szöveg, térköz, elválasztó, lábléc, statisztika, közösségi, becsukható részek) nem kapnak csoportot.
- A csoportok nyitott állapota lokális (nem mentett tartalom). Tesztben a zárt csoportok mezői nincsenek a DOM-ban: `openGroups` (Vitest), `openGroup` (Playwright).

### Listák és adatlapok

- **Webhelylista**: kártyarács (`.card-grid`, `auto-fill` min. 18 rem), a kártya egyetlen link nyíl-jelzéssel; széles képernyőn több oszlop, mobilon egy.
- **Sorok** (`.list__item`): a cím linkje a teljes sorra kiterjed (`::after`), így a sor egyetlen link (egérrel, érintéssel és billentyűzettel is használható; fókuszkor a sor kapja a gyűrűt). Hover: erősebb keret, finom árnyék; a cím akcentusszínű.
- **Műveletek**: a gyakori művelet a sor megnyitása; a ritkák az `ActionMenu`-ben vannak (`.list__actions`, a menü a kiterjesztett link fölött; a nyitott menüt tartalmazó sor magasabb rétegre kerül). Oldal: Szerkesztés, majd elkülönítve a veszélyes stílusú Törlés. Webhely: a fejlécben a Szerkesztés gomb és a menü („Webhely törlése”). A törlés megerősítése változatlan.
- A hierarchia: egy kitöltött elsődleges gomb (Publikálás), az „Új oldal” és a „Szerkesztés” másodlagos.

### Húzófogantyú és húzás-visszajelzés

- A fogantyú `grip-vertical` ikon (1,5 × 2 rem célterület), hoverre háttér és sötétebb szín, húzáskor akcentusszín és `grabbing` kurzor; `aria-label`/`title`: „Húzd az átrendezéshez”. Érintőképernyőn nincs HTML5 húzás, ott a fel/le gomb marad; a billentyűzetes átrendezés (fel/le) változatlan.
- Húzás közben a húzott kártya a helyén marad, halványan, kicsit kisebben és szaggatott kerettel; a helykitöltő akcentussávos, „Ide kerül: …” feliratú sáv, amely rövid kifakulással jelenik meg (`--motion-fast`, reduced-motion alatt azonnal). A lista húzás közben nem ugrál (nincs CSS-átmenet), a drop utáni áthelyeződés animált (`list-anim-move`).

### Publikálási panel

- Az állapotot `BadgeLabel` jelzi (Nincs publikálva / Sorban áll / Folyamatban / Publikálva / Hibás), a szöveges állapotsor (`role="status"`) megmarad, így az állapot nem csak színnel közvetített.
- A „Legutóbbi publikálás részletei” `AppCollapse`-szal nyílik (alapból zárt): állapot, időpont, teljes cím, hiba. Az API csak a legutóbbi publikálást adja, külön előzménylista nincs (backend-változtatás nélkül; lásd `docs/backlog.md`). A polling és a publikálás működése változatlan.

### Üres állapotok és skeleton

- `EmptyState`: ikon-csempe, cím, rövid leírás és a fő művelet (slot); a `StatusBlock` `empty-title`/`empty-text`/`empty-icon` propokkal és `empty-action` slottal használja. A műveletgomb szövege eltér a fejléc gombjától („Első webhely létrehozása” vs. „Új webhely”), így a szelektorok nem ütköznek.
- `SkeletonList`: a `StatusBlock` `skeleton="list|cards"` propja kapcsolja be (webhelylista, oldallista); a szöveges állapot (`role="status"`) azonnal jelen van, a váz a `useDelayedFlag` késleltetése után jelenik meg (nincs villogás), reduced-motion alatt nem animált. A szerkesztő betöltése a közös `AppLoader`-t használja.
- Az üres szerkesztő-oldal ugyanezt az `EmptyState`-et mutatja; az ikon a `type` készletből jön (`icon-kind`).

### Bejelentkezés és regisztráció

- `AuthCard`: közös keret (márkajel-csempe, h1 cím, rövid bevezető, `footer` slot az átirányító linknek); az űrlapmezők, a hibák és a betöltésjelző a korábbi `FormField`/`useForm`/`AppLoader` maradnak, funkcionális változás nincs.
- Mobilon (≤ 40 rem) a kártya a teljes szélességet és magasságot kitölti, keret és árnyék nélkül.

### Oszlopkonténer

- A `columns` komponens 2–3 oszlopot tartalmaz, oszloponként legfeljebb 20 beágyazott komponenssel; oszlopba konténer és lábléc nem tehető (egy beágyazási szint, a szerver is ellenőrzi). Az oldal 100 komponenses korlátja a beágyazottakkal együtt érvényes.
- `ColumnsEditor`: az oszlopszám csökkentésekor az elhagyott oszlopok elemei az utolsó megmaradó oszlopba kerülnek (nem vesznek el). A beágyazott elemek a közös `ComponentEditor`-ral (késleltetett importtal a körkörös függés miatt), húzófogantyú nélkül, fel/le gombbal rendezhetők.
- Az aktív elem egyetlen azonosító: az oszlopkonténer nyitva marad, amíg az aktív elem ő maga vagy a beágyazott elemei egyike (`holdsComponent`); a beágyazott szerkesztők az `useEditorContext` kontextuson át kezelik az aktív elemet.
- Az előnézet rekurzív (`PagePreview nested`), a publikálttal azonos rácson; kis képernyőn az oszlopok egymás alá törnek.
- A beágyazott elem további műveletei közt „Áthelyezés: N. oszlopba”: a cél oszlop végére kerül, azonosítója és állapota megmarad; teli (20 elemes) célnál letiltott. Az accordion részeiben nincs ilyen menüelem.

### Belépési animáció

- Minden tartalmi komponensen (a lábléc kivételével, az oszlopba ágyazottakon és a konténeren is) választható az `animation` mező: `fade-in`, `slide-up`, `slide-left`, `slide-right`, `scale-in`; hiánya vagy üres értéke: nincs animáció (a régi tartalom változatlan). A szerkesztőben az „Animáció” beállítási csoport adja.
- A publikált oldalon oldalbetöltéskor, CSS-szel, JavaScript nélkül játszódik le (`transform`/`opacity`, helyfoglalás marad, nincs elrendezésugrás); csak animált komponens kap `<div class="anim anim--…">` burkolót, a renderer futáskor is szűri az értéket; `prefers-reduced-motion: reduce` mellett nincs animáció. A görgetésre indítás (IntersectionObserver) az alábbi `animation_trigger` szerint megvalósult.
- Az előnézet a kijelölt elemen mutatja be (kijelöléskor és az érték váltásakor egyszer; a tokenek reduced-motion alatt 0 ms).
- Indítás (`animation_trigger`): `load` (alapértelmezett, hiánya is ez) vagy `scroll` (amikor az elem láthatóvá válik). A görgetésesre `anim--scroll` kerül; az oldal `<head>`-jében külső `<script src="/sites/<slug>/scroll-reveal.js">` (`resources/site/scroll-reveal.js`, `IntersectionObserver`, egyszer fut) csak akkor van, ha az oldalon (beágyazva is) van görgetéses animáció; a `SitePublisher` ilyenkor másolja a fájlt a webhely gyökerébe, egyébként nincs szkript és fájl. A szkript futásakor kerül a `html`-re a `pb-reveal` osztály, és csak ekkor rejtett a még nem látott elem (`opacity`, nincs elrendezésugrás): JavaScript nélkül, hibánál és `prefers-reduced-motion` alatt (a szkript ki sem kapcsol) minden azonnal látható. Az előnézet a trigger értékétől függetlenül a kijelölésre játssza le.

### Összecsukható csoportok

- Az accordion részei opcionálisan `icon`, `open` (alapból nyitott) és `components` (beágyazott komponensek) mezőt kapnak, a komponens `exclusive` mezőt (egyszerre egy rész nyitva: közös `name` a `details` elemeken, JavaScript nélkül; régi böngészőben több is nyitva maradhat). A régi accordion változatlan.
- Egy beágyazási szint: a részbe konténer, másik accordion és lábléc nem tehető; az oszlopba ágyazott accordionban nincs beágyazás (a szerver is ellenőrzi, a renderer futáskor is szűr).
- A `NestedComponentList` az oszlopok és a részek közös beágyazott listája (szerkesztés, fel/le, másolás, törlés, hozzáadás). A konténer (oszlop, accordion) nyitva marad, amíg az aktív elem a beágyazottak egyike (`holdsComponent`).
- Az előnézet rekurzív; a beágyazott elemre kattintás a beágyazott elemet jelöli ki.

### Beállítási csoportok állapota

- A `SettingsGroup` nyitott állapota komponensenként és csoportcímenként megmarad a szerkesztő élete alatt (a szerkesztői kontextus `groupState` térképe, kulcs: `<komponens-azonosító>:<csoportcím>`): az összecsukott komponens csoportjai megszűnnek, újranyitáskor ugyanúgy állnak. Szerkesztői állapot: nem része a mentett tartalomnak és a pillanatképnek (nincs „Nem mentett módosítás”). Kontextus nélkül (önálló használat, tesztek) az állapot helyi. A hibás mezőt tartalmazó csoport továbbra is magától kinyílik.

### Beszúrás (`insertAt`)

- A `utils/components.ts` tiszta, immutábilis `insertAt(content, path, component)` és `insertionError(content, path, type)` függvénye adja a beszúrás szabályait. A `path`: `{ parentId: string | null; slot?: string; index: number }`; a `slot` az oszlop vagy az accordion-rész azonosítója (a tömbindexek húzás és mozgatás közben eltolódnak).
- Szabályok (a backenddel összhangban): oszlopba nem tehető oszlopkonténer és lábléc, accordion részbe oszlopkonténer, accordion és lábléc sem; oszlop és rész legfeljebb 20, az oldal legfeljebb 100 komponenst tartalmazhat a beágyazottakkal együtt; oldalanként legfeljebb egy lábléc. Tiltott beszúrásnál az `insertAt` `null`-t ad, az `insertionError` magyar indoklást (a választó `disabled` tiltásához).
- A `PageEditorView.add()` és a felső szintű választó tiltásai erre épülnek (viselkedés-megőrzően). A `NestedComponentList` egyelőre saját, azonos szabályú logikát használ; a vizuális mód beszúrási pontjai (#300) közös útvonalon az `insertAt`-ot hívják.

### Szerkesztési módok (kétoszlopos, vizuális)

- Két nézet ugyanazon az adatmodellen: a `usePageEditor` adja az állapotot (`form`, mentés, aktív elem, lista-műveletek), a `PageEditorView` csak nézet-állapotot és DOM-ot (fókusz, húzás) tart. A módváltás nem újramountol és nem veszít adatot.
- `useEditorMode`: alapértelmezett a kétoszlopos mód; a választás `localStorage`-ban él (`editor-mode`, try/catch, hibás érték → kétoszlopos). A `VISUAL_MODE_AVAILABLE` (`editorModeAvailability.ts`) rejti a váltót és a vizuális módot, ha ki kell vezetni.
- A vizuális vászon a `PagePreview` `interactive` + `insertable` módja: fókuszálható elemek (levél: `role="button"`, `aria-pressed`; konténer: `role="group"`), Enter/szóköz kijelöl; a kijelölt legfelső szintű elem alatt az `after-item` slotban a `ComponentEditor` áll (a beágyazottak a konténer szerkesztőjében). Az `activate` ilyenkor a `data-editor-id` jelölőt keresi.
- Beszúrási pontok (`InsertionPoint`): minden elem előtt/között/után, üres oszlopban és accordion részben is; a lábléc mögött nincs pont (`path.index` a tartalomtömb indexe). A kategorizált `ComponentPicker` `inline` módban nyílik; a letiltott típusok indoklása az `insertionError`-ból jön. Érintőképernyőn (`pointer: coarse`) mindig látszik, 44 px magas.
- Oldalsáv (`EditorSidebar`, csak vizuális módban): a webhely oldalai `RouterLink`-ekkel, az inline `ComponentPicker` a lista végére szúr; keskeny képernyőn alapból összecsukott (az állapot oldalváltás után is megmarad). Oldalváltásnál az `onBeforeRouteUpdate` (azonos útvonal, más oldal-azonosító) és az `onBeforeRouteLeave` védi a mentetlen módosítást; a `usePageEditor.load` kérésszámlálóval védi az elavult választ.
- Húzás: az oldalsáv elemei (`draggable` picker; a `li` húzható, mert a böngészők gombról nem indítanak húzást) a beszúrási pontra, a vászon elemei (lábléc nélkül, beágyazva is) bármely érvényes beszúrási pontra húzhatók: felső szintről oszlopba vagy accordion részbe, oszlopok és részek között, oszlopon belül, vissza a felső szintre; az oldalsávról új elem is behúzható a konténerekbe. A `MOVE_DRAG_TYPE` értéke a komponens azonosítója; az `utils/components.ts` `moveError`/`moveComponent` függvénye a beszúrás (`insertionError`) szabályait a kivétel utáni tartalmon alkalmazza (lábléc nem mozgatható, oszlopba nincs konténer és beágyazott elemes accordion, elemszám-korlátok), a `usePageEditor.moveTo` egyetlen cserével végzi. A beszúrási pont drop-célpont; a nézet által nyilvántartott húzás (`drag`) alapján a tiltott pont (a húzott elem melletti, semmit sem változtató pontok is) halvány és nem fogad (nincs kiemelés), ismeretlen típust és idegen adatot sem; tiltott, sikertelen vagy megszakított húzás nem módosít; a kimenetet `aria-live` jelzi. Billentyűzetes és érintős alternatíva: a `+` pont, a komponensszerkesztő fel/le gombjai.
