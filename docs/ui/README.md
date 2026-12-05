# UI képernyőképek

Előtte-utána képernyőképek a vizuális modernizálás issue-ihoz (`u1-before/`, `u1-after/`, …). Elnevezés: `{dashboard|website|editor|editor-open}-{light|dark}[-mobile]`; a mobil képek 390 px széles nézetet mutatnak. A képek kizárólag demó adatból készülnek (elkülönített E2E Compose-projekt, generált demó fiók), személyes adatot nem tartalmaznak.

Az U8 mintaképei (`u8-after/`) egy ideiglenes mintablokkal készültek, mert a checkbox, a rádió és a kapcsoló egyelőre nincs használva a felületen; az ikonválasztó a valós szerkesztőből való.

Az U2 „előtte” állapota megegyezik az `u1-after/` képeivel (azonos nézetek).

Az U10 képei (`u10-after/`) a tooltip (hover), a siker-toast és a veszélyes megerősítő ablak (világos és sötét) kivágásai; előtte a natív súgó (`title`), az egyszerű toast és az ikon nélküli ablak volt.

Az U3 „előtte” állapota megegyezik az `u2-after/` és `u1-after/` képeivel (azonos nézetek).

Az U4 „előtte” állapota megegyezik az `u3-after/editor-light.jpg` és az `u1-after/editor-*` képeivel; a mobil túlnyúlás javítása az `u4-after/editor-light-mobile.png`-n látszik.

Az U6 „előtte” állapota az `u4-after/` képeivel azonos nézetek; az új elrendezést (tapadó eszköztár, összecsukható oldalbeállítások, előnézet-vászon, mobil nézetváltó) az `u6-after/` mutatja.

Az U5 „előtte” állapota: egyetlen hosszú mezőoszlop (lásd `u4-after/editor-light.jpg`, a címsor szerkesztője ~700 px); az új csoportosítást az `u5-after/` mutatja.

A `monitoring/grafana-dashboard.png` a Grafana dashboardot mutatja valódi adatokkal (elkülönített `pagebuilder-monitoring` projekt, placeholder env; helyi Windows 11 + Docker Desktop környezet, ~10 perc adat, 9 publikálás; a próbák válaszideje itt lassú, lásd `docs/devops.md`).

Az U9 „előtte” állapota az `u2-after/website-*` és `u1-after/dashboard-*` képeivel azonos nézetek (egyoszlopos lista, minden sorban „Törlés” gomb); az új kártyás listákat és menüket az `u9-after/` mutatja.

Az U7 „előtte” állapota: unicode fogantyú (⠿), halvány elem és szaggatott helykitöltő (lásd `u4-after/`); az új fogantyút és húzás-visszajelzést az `u7-after/` kivágásai mutatják (a húzott állapot a böngészőben szimulált `dragstart`/`dragover` eseményekkel készült).

U12 (publikálási panel): `u12-after/` – nyugalmi, publikált és részletek nyitva (világos/sötét).

U11 (üres állapotok, skeleton): `u11-after/` – üres webhelylista, oldallista és szerkesztő-oldal, skeleton (a késleltetett betöltés szimulált lassú hálózattal készült).

U13 (bejelentkezés, regisztráció): `u13-after/` – login világos/sötét, regisztráció fókuszban, mobil (390 px).

Oszlopkonténer (#173): `oszlopok/` – szerkesztő világos/sötét, beágyazott elem nyitva, előnézet mobilon (390 px, az oszlopok egymás alatt).

Belépési animáció (#204): `belepesi-animacio/` – az „Animáció” csoport a szerkesztőben, az előnézet a kijelölt elemen mutatja be (világos/sötét).

Összecsukható csoportok (#206): `accordion-csoportok/` – szerkesztő és előnézet (ikon, alapból nyitott rész, exkluzív mód, beágyazott komponensek), világos/sötét.

Oszlopok közti áthelyezés (#286): `oszlopok-athelyezes/` – az „Áthelyezés: N. oszlopba” menüelem világos/sötét témában.

Vizuális szerkesztő (#154): `visual-editor/` – a kétoszlopos (`columns-*`) és a vizuális (`visual-*`) mód világos/sötét témában, asztali (1280 px) és mobil (390 px) nézetben; a vizuális képeken az oldalsáv (mobilon összecsukva), a `+` beszúrási pontok és a kijelölt elem alatti szerkesztő látszik (demó adat).

Beágyazott húzás (#304): `nested-drag/` – húzás közben a cél beszúrási pont (accordion rész) kiemelt, a húzott elem melletti, semmit sem változtató pontok halványak; világos és sötét téma, asztali nézet (demó adat).
