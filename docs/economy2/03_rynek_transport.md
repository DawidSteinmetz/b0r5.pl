# HOLOLINK ECONOMY 2.0 — część 3: rynek planetarny i transport (17|12|16)

Zakres: rozdziały V–VI zadania (`00_prompt.md`, rozdz. 12–17): podaż i popyt planet, dynamiczne ceny, NPC ostatniej szansy, transport w stylu OpenTTD, czas podróży i stany ładunku, węzły i łańcuchy dostaw.

Podstawa:
- `01_audyt.md`, rozdz. 4–6 i wiążący rozdz. 9;
- `02_obiekty_towary_produkcja.md`, zwłaszcza rozdz. 3 (podmioty), 7 (magazyny i rezerwacje), 8 (silnik rozliczeń) i 12.1 (lista „do ustalenia w części 3”).

Ta część buduje na modelu części 2 i niczego w nim nie projektuje od nowa. Nie zmienia kodu ani bazy. Pieniądze pojawiają się tylko jako punkty styku z częścią 4 (rozdz. 12).

---

## 1. Jak czytać

### 1.1. Oznaczenia

| Znak | Znaczenie |
|---|---|
| **ISTNIEJE** | Działa w kodzie i zostaje bez zmian. |
| **ROZBUDOWA** | Jest w kodzie, ta część go zmienia albo dopisuje do niego kolumny lub funkcje. |
| **NOWE** | Nie ma tego w kodzie. |
| *[kalibracja]* | Wartość początkowa do testów, do ustalenia w grze. |
| *[założenie]* | Decyzja projektowa, której kod nie wymusza. Uzasadnienie jest obok. |

### 1.2. Co sprawdzono w kodzie

Stan: `main` po commicie `a3ed045`. `api/ttd.php`, `api/ttd_swiat.php`, `api/publiczne.php`, `api/gielda.php` są w kopii roboczej takie same jak w HEAD. Schemat czytano z `git show HEAD:api/schema.sql` i z plików migracji.

| Fakt | Gdzie |
|---|---|
| Cena rynku: `cena = baza × kurs + marza × poziom`. `marza = 0,071 × baza^0,57 × ttd_niedobor_marza()`. `poziom = (zuz − prod)/obrót + min(1, max(0, indeks − 1,3)) + premia` (premia stoczni, −1 dla obiegu `wlasne`). `glebia = 40 mln / baza × clamp(√(obrót × baza / 10⁸), 0,25; 5)` | `api/ttd.php:ttd_rynek_ceny` l. 1113 |
| Cena z zapasem: `poziom − 0,5 × zapas / glebia`, obcięty do −2,5…+3, a cena nie niżej niż 0,4 × baza | `ttd.php:ttd_cena` l. 1206 |
| Zapas wygasa wykładniczo z półokresem 2 doby (`TTD_ZAPAS_POLOKRES_S`). Odczyt `ttd_zapas` bierze `FOR UPDATE`, wygasza od `max(0, t − czas_s)`. Zapis `ttd_zapas_zmien` **nadpisuje** `czas_s` chwilą kursu, także wcześniejszą niż zapisana | `ttd.php` l. 860, 1181, 1191 |
| Kurs NPC zmienia zapas przez `ttd_npc_zapas` z `czas_s = GREATEST(czas_s, ?)`, więc nie cofa zegara, ale dodaje zmianę bez wygaszenia | `api/ttd_swiat.php` l. 386 |
| Ceny kursu (`ttd_ceny_nogi`): kupno na A i sprzedaż na B liczone **obie w chwili końca rozładunku** `tk`, z przesunięciem o pół ładunku (zakup drenuje A, dostawa zalewa B). Ta sama cena dla kupującego i sprzedającego: brak spreadu | `ttd.php` l. 1005 |
| `ttd_rozlicz`: jedna transakcja, `SELECT … FOR UPDATE` na aktywnych trasach `ORDER BY t.id`. Pętla trasa po trasie, w trasie kurs po kursie (do `TTD_KURSOW_NA_RAZ = 300`). Saldo z `wczytaj('bank')` na początku, księgowanie zbiorcze `zmien('bank')` na końcu | `ttd.php` l. 1379–1657 |
| `ttd_wchlon` (chłonność rozwoju): komentarz „kursy różnych tras rozliczają się po kolei, nie po czasie: zegar chłonności nigdy się nie cofa” | `ttd.php` l. 1890 |
| `ttd_magazyn`: „dostępne od ręki” = 2 × produkcja (albo 0,5 × obrót) + zapas. `ttd_czas_portu`: odprawa 30 min × mnożnik jakości portu + przeładunek + czekanie na brakujący towar (najwyżej 30 dób) | `ttd.php` l. 937, 947 |
| `ttd_czasy`: lot = 2 × 1,5 h (wznoszenie, dolot) + skok `min(40, 3 + pc/150)` h × hipernapęd/2, z bonusami kapitana | `ttd.php` l. 882 |
| `ttd_dostarczone`: miejsce na straty, dziś zwraca całość. Komentarz: wynik ma zależeć tylko od trasy i `tk` | `ttd.php` l. 1339 |
| `ttd_trasy` (101 + 104–121): dwa porty, jeden towar na nogę, tryb `handel`/`fracht`, ładunek powrotny `p_*`, `noga`, `zatrzymaj_po` (`rozladunek`/`powrot`/`na_a`/`zaplata`). `ilosc_t` DECIMAL(12,1) | schema HEAD l. 22933; migracje |
| `ttd_kursy`: dziennik kursów, indeks (`trasa_id`, `koniec_s`) **bez UNIQUE**, kaskadowe usuwanie z trasą | schema HEAD l. 23163 |
| `ttd_ladunek_z_wejscia`: walidacja ładunku: kategoria statku, ładowność w tonach, wymagania przewozu (`ttd_sprawdz_przewoz`), fracht wymaga opłaty | `ttd.php` l. 148 |
| NPC: kursy wybierane z rynków `skad` (poziom < −0,2) i `dokad` (> 0,2). Ładunek ≤ 0,6 głębi i ≤ 0,6 kasy. Rozliczenie do 12 kursów na żądanie. Kursy starsze niż 3 doby (`TTD_NPC_ZALEGLOSC_S`) rozliczane bez ruszania rynków | `ttd_swiat.php` l. 329–424 |
| Kurs towaru CDEX mnoży cenę na wszystkich planetach (0,5–2) w dniu chwili `$t`. `gielda_podaz` przy nadrabianiu bierze dzisiejsze zapasy | `api/gielda.php` l. 419, 437 |
| `publ_rynek` (mapa, dane publiczne) liczy cenę **bez zapasu** i bez rozwoju. Kursy tras liczą z zapasem. Ta sama planeta ma więc dwie różne ceny | `api/publiczne.php` l. 81–108 |
| Dane rynku: Kuat — `durastal` prod 0, zużycie 150 000 t/dobę, indeks 1,503; `ruda_zelaza` zużycie 15 690 001 t/dobę, indeks 1,963. Eksporterzy durastalu: np. Calus 1 248 000 t/dobę, indeks 0,7. Eksporterzy rudy: np. Talay 2 953 000 t/dobę | `api/migracje/050_gosp_rynek.sql` |
| Statek z przykładów: `kontenerowiec` 6 000 t, 3 500 kr/dobę, przeładunek 6 000 t/h, hipernapęd 2 | `ttd.php:TTD_KLASY` |
| `planety_gry`: `typ_planety`, `urbanizacja`. Kolumny populacji, podatków ani bezpieczeństwa nie ma (`gen_populacja` to wagi gatunków, nie liczba mieszkańców) | schema HEAD |

Nie uruchamiano niczego: lokalnie nie ma PHP ani MySQL. Liczby w przykładach policzono ręcznie ze wzorów powyżej.

### 1.3. Ustalenia wiążące i jak je stosuje ta część

| Ustalenie | Zastosowanie |
|---|---|
| Jedno źródło towarów i cen: `gosp_towary` + `gosp_rynek` | Wszystkie ceny (mapa, Firma, transport, NPC, obiekty) z jednej funkcji kwotowania (5.2). `handel.php` dostaje plan wygaszenia (11). |
| Podmiot = (rodzaj, id) z `gosp_podmioty`, ID konta gracza wszędzie | Przewoźnik, posiadacz ładunku, kontrahent transakcji to pary `*_rodzaj` + `*_id`. |
| Bank od zera, saldo ≥ 0, braki z linii kredytowej | Transport pyta księgę o „dostępne środki” (saldo + wolny limit). Brak środków ma zachowanie opisane w 12.2. Banku tu się nie projektuje. |
| Cron to przyspieszenie | Ten sam wynik bez crona. Watermark rozliczeń (6.3) i limit pracy na żądanie. |
| Wysokie tempo: rzadsze, zbiorcze zapisy, sumy zgodne | Rozliczenie w pamięci, zapis raz na koniec. Kursy zbiorcze w oknach. Zapas rynku liniowy, więc niezależny od kolejności (6.2). |
| O2 (założenie zlecającego): obiekty prowadzi firma | Etap 1: przewoźnikiem i posiadaczem ładunku jest firma. Kolumny dopuszczają gracza. |
| O5 (założenie zlecającego, zastąpione w części 2, 4.5.3 podziałem produkcji planety na obiekty wyłonione) | Gracz jest uczestnikiem rynku. Jego podaż przesuwa ceny lokalnie (zapas), a rynek galaktyczny tylko przez kurs CDEX. Skutki dla balansu w 10.4. |
| O1/O6 (odpowiedź autora po części 2): produkcja planety to setki obiektów NPC wyłanianych z ziarna; każda firma może kupić kopalnię, hutę, port albo stocznię, a specjalizacja firmy daje tylko pakiet startowy | **Podaż gracza jest częścią dotychczasowej produkcji planety, a nie dodatkiem**: obiekt w trybie `gra` wychodzi z tła rynku przez `gosp_produkcja_tla` (4.5; część 2, 4.5.5). Terminal portu gracza dostaje opłaty portowe i może mieć własne nabrzeże z przepustowością (8.7; część 2, 5.2 i 10.9). |
| O3 (odpowiedź autora po części 2): energia jest zasobem planety; elektrownie spalają paliwo, a brak paliwa daje realne problemy energetyczne | Bilans energii i współczynnik zasilania E liczy część 2 (6.4: `gosp_energia`, `gosp_energia_odcinki`). Przy niedoborze prąd dostają kolejno Imperium, szpitale, przemysł i cywile (decyzja O8, część 2, 6.4.2). Ta część opisuje skutki E i E_g dla rynku i cen, popyt na paliwo elektrowni i dostawy paliwa do węzła (4.6), a dostawy paliwa jako osobny strumień transportu (10.5). |

---

## 2. Przegląd: co powstaje

```
                        gosp_planety (NOWE: profil planety)
                                │
 gosp_rynek (ROZBUDOWA: planeta_id) ──► rynek_kwotuj(planeta, towar, t)  ◄── kurs CDEX, wydarzenia (część 4)
        │                                 │  ref / skup / sprzedaż / NPC
        ▼                                 ▼
 ttd_zapasy (ROZBUDOWA: zapas liniowy, cena referencyjna, chłonność skupu)
        ▲                     ▲                         ▲
        │ zakup/sprzedaż      │ skup/dostawa NPC        │ sprzedaż/zakup loco
        │                     │                         │
 ttd_trasy (ROZBUDOWA) ─► gosp_ladunki (NOWE: towar w drodze) ─► gosp_obiekty / gosp_stany (część 2)
        │                     ▲                         ▲
        ▼                     │                         │
 ttd_kursy (ROZBUDOWA: zbiorcze, UNIQUE)     gosp_npc_budzety, gosp_npc_rezerwy (NOWE)
                                                        │
 gosp_rozliczenie (NOWE: watermark i blokada rozliczeń) gosp_zlecenia (NOWE: stałe zlecenia obiektów)
 gosp_transakcje_rynku (NOWE: dziennik transakcji z rynkiem i NPC)
 gosp_energia (część 2, 6.4: E, zapas paliwa) ──► rynek_kwotuj (W_energia), prod_tla, zuz_tla; dostawy paliwa do węzła
 gosp_terminale (NOWE: własne nabrzeże terminalu, 8.7)
```

| Byt | Ocena | Rozdział |
|---|---|---|
| Profil ekonomiczny planety | ISTNIEJE (`gosp_rynek`, rozwój), NOWE `gosp_planety` | 3 |
| Popyt i podaż, konsumpcja, nasycenie, chłonność | ISTNIEJE (zapas i jego wygaszanie), NOWE chłonność skupu | 4 |
| Obiekty przejęte z tła, skutki energii planety dla rynku | ROZBUDOWA `ttd_rynek_bazowy` (model obiektów i energii: część 2, 4.5 i 6.4) | 4.5, 4.6 |
| Siedem cen i jedno kwotowanie | ROZBUDOWA `ttd_rynek_ceny`/`ttd_cena`, NOWE `rynek_kwotuj` | 5 |
| Chronologia rozliczeń, zapas niezależny od kolejności | ROZBUDOWA `ttd_rozlicz`, `ttd_zapas_zmien`, NOWE `gosp_rozliczenie` | 6 |
| NPC: dostawca i skup ostatniej szansy | NOWE | 7 |
| Transport: punkty obiektów, tryby, priorytety, ryzyko | ROZBUDOWA `ttd_trasy` | 8 |
| Czas podróży, stany, ładunek w drodze | ROZBUDOWA `ttd_czasy`, NOWE `gosp_ladunki` | 9 |
| Węzły i łańcuchy dostaw | NOWE (na obiektach części 2) | 10 |
| Wygaszenie `handel.php` | ROZBUDOWA → usunięcie | 11 |
| Pieniądze — punkty styku z częścią 4 | — | 12 |
| MG, przypadki brzegowe, testy, wdrożenie | NOWE | 13–15 |

---

## 3. Profil ekonomiczny planety (rozdz. 12)

### 3.1. Co już jest (ISTNIEJE)

Rynek każdej planety to wiersze `gosp_rynek` (planeta, towar, obieg) z produkcją i zużyciem na dobę. Dane dla ponad 1000 planet dała migracja 138. Ten model już daje **różne gospodarki**:
- Kuat: zero własnej produkcji durastalu, zużycie 150 000 t/dobę, indeks 1,503 (importer daleko od producentów). Ruda: 15,7 mln t/dobę zużycia. To stoczniowy pożeracz metalu z zadania.
- Coruscant: migracja 102 opisuje go jako „największą gospodarkę galaktyki”, z ogromnym importem żywności, paliwa i metali (PKB ok. 260 mld kr/dobę).
- Eksporterzy (Calus, Er'Kit, Talay…): produkcja bez zużycia, indeks 0,7.

Do tego:
- rozwój planety od dostaw (`ttd_wklad`, `ttd_rozwoj`) powiększa produkcję i zużycie;
- jakość portu (`ttd_port_jakosc`) wynika z urbanizacji, lądowisk, hangarów i obrotu.

Wniosek: specjalizacja planet istnieje i leży w danych, nie w kodzie. **Nie dokładamy drugiego modelu specjalizacji.** Dokładamy tylko pola, których brakuje do cen, transportu i części 4.

### 3.2. Tabela `gosp_planety` (NOWE)

```sql
CREATE TABLE gosp_planety (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  populacja_mln DECIMAL(14,3) NULL COMMENT 'szacunek; NULL = liczony z PKB (3.3)',
  bezpieczenstwo TINYINT UNSIGNED NOT NULL DEFAULT 3 COMMENT '1 (bezprawie) … 5 (Jądro): ryzyko transportu (8.6)',
  sytuacja ENUM('stabilna','napieta','kryzys','wojna','blokada') NOT NULL DEFAULT 'stabilna'
    COMMENT 'ustawia MG albo wydarzenie (część 4); blokada zamyka rynek i port',
  rynek_otwarty TINYINT(1) NOT NULL DEFAULT 1 COMMENT '0 = brak handlu loco i rozładunków na rynek',
  specjalizacja VARCHAR(200) NOT NULL DEFAULT '' COMMENT 'opis dla UI; model to gosp_rynek',
  npc_aktywny TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'dostawca i skup ostatniej szansy (7)',
  zmieniono_s BIGINT NOT NULL,
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

Wiersz powstaje leniwie. Brak wiersza oznacza wartości domyślne, więc migracja nie musi zakładać tysiąca wierszy.

Mapa wymagań z rozdz. 12 na dane:

| Wymaganie | Skąd | Ocena |
|---|---|---|
| populacja | `populacja_mln` albo szacunek z PKB (3.3) | NOWE |
| poziom rozwoju | `planety_gry.urbanizacja` + `ttd_rozwoj` | ISTNIEJE |
| PKB | `publ_pkb` (dziś statyczne), okno czasu i wzrost — część 4 | ROZBUDOWA (część 4) |
| zasoby naturalne | `gosp_rynek.produkcja_t_doba` (tło) + `gosp_zloza` (część 2) | ISTNIEJE + NOWE (cz. 2) |
| zdolności produkcyjne | tło `gosp_produkcja` + obiekty `gosp_obiekty` (tryb `gra`) | ISTNIEJE + NOWE (cz. 2) |
| zapotrzebowanie, konsumpcja | `gosp_rynek.zuzycie_t_doba` × rozwój + zapotrzebowanie obiektów (cz. 2, 10.5) | ISTNIEJE |
| infrastruktura | `ttd_port_jakosc`, profile obiektów | ISTNIEJE |
| podatki | część 4 (podatek obrotowy i cło jako stawki planety) | punkt styku |
| bezpieczeństwo | `bezpieczenstwo` | NOWE |
| sytuacja polityczna | `sytuacja` | NOWE |
| nasycenie rynku | liczone: `nasycenie = zapas / glebia` i zajęta chłonność (4.3) | NOWE (liczone) |
| energia | współczynnik zasilania E i zapas paliwa węzła z `gosp_energia` (część 2, 6.4); skutki dla rynku w 4.6 | część 2 |

Uzasadnienie wąskiej tabeli: każda dodatkowa kolumna to dane do utrzymania dla ponad 1000 planet. Populacja i podatki są potrzebne dopiero w części 4 (PKB na mieszkańca, podatki). Bezpieczeństwo i sytuacja są potrzebne już tu (ryzyko, blokady).

### 3.3. Wartości startowe *[kalibracja]*

- `bezpieczenstwo`: z regionu (`mapa_planety.region`): Jądro 5, Kolonie i Wewnętrzne Rubieże 4, Środkowe 3, Zewnętrzne 2, Dzikie i Nieznane 1. **Mapowanie numerów regionów trzeba odczytać z danych przy migracji.** Kod regionu to TINYINT bez słownika w schemacie.
- `populacja_mln`, gdy NULL: `PKB_doba / pkb_na_mieszkanca_doba(urbanizacja)`, z 3 / 8 / 20 kr na mieszkańca na dobę dla urbanizacji brak / niska / wysoka. To tylko liczba do UI i do PKB na mieszkańca w części 4.
- `specjalizacja`: tekst z migracji 048/102/138 (pole `uwagi` wierszy rynku), np. „importer; stocznie”.

### 3.4. `gosp_rynek.planeta` → `planeta_id` (ROZBUDOWA, punkt 12.1.9 części 2)

```sql
ALTER TABLE gosp_rynek
  ADD COLUMN planeta_id INT UNSIGNED NULL AFTER planeta,
  ADD KEY ix_gosp_rynek_pid (planeta_id, towar, obieg);
UPDATE gosp_rynek r JOIN mapa_planety p ON p.nazwa = r.planeta SET r.planeta_id = p.id;
-- to samo dla ttd_zapasy (5.4) i ttd_chlonnosc
```

Klucz główny (`planeta`, `towar`, `obieg`) zostaje, bo czytają go `publiczne.php`, widoki z migracji 096 i `ttd_*`. Nowy kod używa `planeta_id`, stary dalej działa na nazwie. Pełne przejście na id i usunięcie nazwy z kluczy to porządek w części 5. Nazwy planet są UNIQUE, więc oba klucze są równoważne.

---

## 4. Podaż, popyt, konsumpcja i nasycenie

### 4.1. Model dziś (ISTNIEJE) i co znaczy

Rynek planety to tło w równowadze: `prod` i `zuz` na dobę. Gracz i NPC wytrącają go z niej:
- dostawa podnosi `zapas`, więc cena spada;
- zakup obniża `zapas`, więc cena rośnie;
- zapas wraca do zera z półokresem 2 doby.

**To wygaszanie jest modelem konsumpcji i produkcji tła**: nadwyżkę planeta zużyje, a brak dorobi. Nie trzeba osobnego symulatora konsumpcji, bo równowaga tła jest jawnie w danych, a gracze widzą tylko odchylenie.

Ten model zostaje. Ma dwie potwierdzone wady, które ta część usuwa:
1. **Zapas zależy od kolejności rozliczeń** (`ttd_zapas_zmien` nadpisuje `czas_s`; 1.2). Naprawa w 6.2.
2. **Rynek kupi każdą ilość.** Cena spada tylko o marże (−2,5 marży to dla rudy ok. 1,5 kr/t przy cenie 40 kr/t), więc nadmiar praktycznie nic nie kosztuje. Wraz z kopalniami graczy (część 2) każda kopalnia sprzedawałaby cały urobek na miejscu po pełnej cenie, a transport byłby zbędny. Naprawa: chłonność skupu (4.3) i NPC skup ostatniej szansy (7).

### 4.2. Popyt obiektów graczy

Zapotrzebowanie obiektu (część 2, 10.5) jest liczone, nie zapisywane. Na rynek działa przez **transakcje**: zakup na rynku drenuje zapas i podnosi cenę jak każdy zakup. Nie dopisujemy go do `gosp_rynek.zuzycie_t_doba`. To dane tła, a obiekt gracza jest uczestnikiem, nie tłem (O5). Popyt obiektów widać w danych publicznych jako osobną liczbę „zapotrzebowanie zakładów” na planecie (suma 10.5 części 2). To sygnał dla przewoźników, a nie wejście do ceny.

### 4.3. Chłonność skupu (NOWE)

Ile towaru rynek planety kupi w ciągu doby po cenie rynkowej, ponad równowagę tła:

```
C(planeta, towar) = max(C_min, κ(poziom) × obrót × (1 + rozwój))     [t/dobę]

κ = 0,005  gdy poziom ≤ −0,5   (planeta jest eksporterem: sama ma nadmiar)
  = 0,03   gdy −0,5 < poziom < 0,5
  = 0,10   gdy poziom ≥ 0,5    (importer: chętnie kupi)
C_min = 0,25 × prog_rynku_t   (domyślnie 500 t; drobny handel także tam, gdzie nie ma wiersza rynku)
```
*[kalibracja: κ i C_min]*

Zajęta chłonność `skup_zajete_t` maleje liniowo o C na dobę. To ten sam wzór co dzisiejsze `ttd_wchlon` dla rozwoju (ISTNIEJE), tylko z inną pojemnością. Sprzedaż na rynek:
- w granicach wolnej chłonności idzie po cenie skupu (5.3) i podnosi zapas;
- ponad nią nie zostanie przyjęta przez rynek. Reszta trafia do NPC skupu (7.3), jeśli sprzedający na to pozwoli, albo zostaje u sprzedającego (w magazynie albo na statku, stan „oczekuje na rozładunek”, 9.3).

Przykłady:

| Rynek | Obrót [t/dobę] | poziom | κ | C [t/dobę] |
|---|---|---|---|---|
| Talay, ruda (eksporter) | 2 953 000 | −1 | 0,005 | 14 765 |
| Kuat, ruda (importer) | 15 690 001 | 1,663 | 0,10 | 1 569 000 |
| Kuat, durastal (importer) | 150 000 | 1,203 | 0,10 | 15 000 |
| Calus, durastal (eksporter) | 1 248 000 | −1 | 0,005 | 6 240 |
| planeta bez wiersza rynku | 0 | 0 | — | 500 |

Kopalnia gracza z części 2 (55 000 t/dobę) na Talay sprzeda na miejscu ok. 14 800 t/dobę. Resztę musi wywieźć albo oddać NPC poniżej ceny. Właśnie to daje transportowi rację bytu (10.4).

**Czy chłonność dotyczy dzisiejszych tras TTD?** Tak, rozładunek na rynek B też ją zajmuje. Ograniczenie musi być jedno dla wszystkich, inaczej sprzedaż loco obeszłoby się trasą „na tę samą planetę”. Dla dzisiejszych tras rzadko wiąże: kontenerowiec 6 000 t co 1,3 doby to 4 600 t/dobę, a importerzy mają C od kilkunastu tysięcy t/dobę. Trafi głównie w trasy do eksporterów, które i dziś są na granicy opłacalności. *[założenie]*

### 4.4. Nasycenie (liczone)

`nasycenie = zapas / glebia` (> 0: nadmiar, < 0: niedobór) oraz `zajetosc_skupu = skup_zajete_t / C`. Obie liczby pokazuje karta planety (mapa i telefon). Nie mają kolumn, bo wynikają z `ttd_zapasy`.

### 4.5. Produkcja tła a obiekty przejęte przez graczy (ROZBUDOWA `ttd_rynek_bazowy`; model obiektów: część 2, 4.5)

Część 2 (4.5.1–4.5.5) ustala model: produkcja planety to setki obiektów NPC wyłanianych z ziarna (`P:X:i`). Każdy ma udział `gosp_obiekty.udzial` (ułamek produkcji `Q` towaru `towar_glowny`, Σ udziałów = 1). Obiekt w trybie `gra` przestaje być tłem. Rynek bierze z części 2 jedną funkcję, `gosp_produkcja_tla(P, X)` (4.5.5 części 2). Ta część dopisuje do niej drugą stronę bilansu, czyli zużycie, i zasilanie grup odbiorców E_g (4.6; część 2, 6.4.2):

```
prod_tla(P, X, t) = Q × (1 + rozwoj(P)) × (1 − Σ udzial obiektów P, X w trybie 'gra') × E_przemysl(P, t)
                    = gosp_produkcja_tla(P, X, t) × E_przemysl(P, t)           (część 2, 4.5.5 i 6.4.3)
zuz_tla(P, X, t)  = (zuz × (1 + rozwoj(P)) − Σ nakład_nom(X) obiektów P w trybie 'gra') × e_zuz(P, X, t)
e_zuz(P, X, t)    = 1 − w × (1 − E_g(P, t)),   g = grupa, która zużywa towar X
nakład_nom(X)     = W0_i × nakład X na jednostkę wyrobu w recepturze obiektu
                    (gosp_wylanianie.receptura, część 2, 4.5.2 i 10.2), W0_i = udzial_i × Q wyrobu
```

Udział kopalni, której złoże się wyczerpało, wraca do tła w chwili `udzial_do_s`, gdy ktoś odkryje następne złoże (część 2, 4.5.8).

Grupa zużywająca towar zależy od kategorii (stała `GOSP_ZUZYCIE_GRUPA`) *[założenie, w do kalibracji]*:

| Kategoria towaru | Grupa | w |
|---|---|---|
| `bron` | `imperium` | 1 |
| `medycyna` | `szpitale` | 1 |
| `zywnosc`, `rolnictwo`, `luksus`, `przyprawy`, `kultura`, `tekstylia` | `cywile` | 0,5 |
| pozostałe | `przemysl` | 1 |
| paliwo elektrowni tej planety (`gosp_energia.paliwo`) | E całej planety zamiast E_g | 1 |

Cywile mają w = 0,5, bo bez prądu ludzie dalej jedzą i ubierają się. Przy kolejności zasilania cywile tracą prąd pierwsi i nieraz całkowicie, więc przy w = 1 głodna planeta przestałaby kupować żywność, a jej cena by spadła.

**Wahania produkcji** towarów wydobywanych (część 2, 4.5.8) wchodzą tylko do `poziom₀` (5.3), jako `prod_tla × wahania(P, X, t)` w liczniku. Obrót, `glebia` i chłonność liczą się ze średniej. Wahania czyta się dla chwili `t`, tak jak kurs CDEX, więc ich schodki nie są zdarzeniami osi czasu.

Funkcje (NOWE, w module rynku, z pamięcią żądania): `gosp_produkcja_tla()` z części 2 i `gosp_zuzycie_tla(P, X)`. Druga czyta indeks `ix_gosp_obiekty_udzial` (część 2, 4.2) po obiektach przetwórczych planety w trybie `gra`. Wynik jest obcięty do 0 (huta gracza nie może zużyć więcej „z tła”, niż tło zużywa). Kwotowanie (5.2) używa `prod_tla`, `zuz_tla` w miejscu `prod`, `zuz` w `poziom₀`, w `glebia` i w obrocie do chłonności. Przejście obiektu między trybami (`wylonione` ↔ `gra`, część 2, 4.5.5) to zdarzenie rodzaju 1 (6.3), więc rynek zmienia się dokładnie od jego chwili. Tak samo zmiana E (4.6) i chwila `udzial_do_s` (rodzaj 2).

To rozstrzyga pytanie z części 2 (12.1 p. 11): **zużycie też się pomniejsza**, ale tylko o nakład obiektów przetwórczych w trybie `gra`. Kopalnia gracza zmniejsza tylko produkcję tła. Obiekty nazwane z migracji (`tryb = 'tlo'`, część 2, 4.5.6) niczego nie zmieniają. Obiekt zbudowany od zera nie ma udziału, więc też nie zmienia tła, a jego podaż wchodzi na rynek wyłącznie przez sprzedaż.

Skutki dla rynku:
- **Gracz nic nie dokłada ponad tło.** Jeśli sprzeda urobek na miejscu, rynek wraca do równowagi sprzed przejęcia. Jeśli wywiezie go gdzie indziej, planeta ma go mniej: na planecie, która sama zużywa ten towar, cena rośnie (to sygnał, żeby sprzedawać lokalnie). Na eksporterze prawie się nie zmienia.
- **Kto dotąd odbierał urobek?** Na eksporterze — linie eksportowe tła (`gosp_linie`). Po przejęciu kopalni urobek należy do gracza i linie go nie wywożą. Lokalny skup przyjmie tylko chłonność eksportera (4.3), resztę gracz wywozi sam albo oddaje skupowi ostatniej szansy (7.3). Ten skup zastępuje linie eksportowe tła, które przestały dotyczyć tego obiektu.
- **Przejęta huta** przestaje być odbiorcą tła (`zuz_tla` rudy maleje o jej nakład). Jej wyrób znika z podaży durastalu planety, więc jeśli gracz jej nie zaopatruje i nie sprzedaje wyrobu na miejscu, durastal drożeje, a ruda tanieje.
- **`gielda_podaz`** (ISTNIEJE) czyta po wdrożeniu `prod_tla` i `zuz_tla`, a nie `gosp_rynek` wprost, tak samo jak kwotowanie (jedno źródło).
- **Zgodność wstecz:** dopóki nikt nie przejął obiektu i E = 1, `prod_tla = prod × (1 + rozwój)`, `zuz_tla = zuz × (1 + rozwój)`, a ceny są jak dziś. Wyjątkiem są towary wydobywane, których `poziom₀` waha się o najwyżej 0,1 marży wokół dzisiejszej wartości.

### 4.6. Energia planety — skutki dla rynku (ROZBUDOWA; model energii: część 2, 6.4)

**Jeden model.** Energię liczy część 2: tabela `gosp_energia` (6.4.1), odcinki współczynnika zasilania E w `gosp_energia_odcinki`, bilans D, C i E (6.4.2), elektrownie graczy jako jeden węzeł energetyczny z planetą (6.4.4), rozliczenie węzła przed obiektami (8.3) i jego blokada (8.6 p. 2). Ta część **nie liczy własnego pokrycia energii** i nie ma własnych tabel energii. Czyta E planety, E_g grup odbiorców (kolejność Imperium, szpitale, przemysł, cywile: część 2, 6.4.2) i zapas paliwa węzła i opisuje tylko skutki dla rynku, cen i transportu.

**Paliwa elektrowni** to towary z listy części 2 (6.4): `paliwo`, `plazma_naboo`, `tibanna`, `ogniwa_paliwowe`. Paliwo konkretnej planety to `gosp_energia.paliwo` (z ziarna, z preferencją paliwa produkowanego na planecie). Inne towary paliwowe z katalogu (`tibanna_czysta`, `rhydonium`, `koaksjum`) są w etapie 1 zwykłymi towarami rynku, a `paliwo` służy też jako paliwo statków (8.5).

**Odcinki E.** E zmienia się tylko w chwilach wyznaczonych przez część 2: zmiana D albo C (zdarzenie na obiekcie lub elektrowni planety), zapas = 0, zapas = maks, zmiana `dostawa_mnoznik` (6.4.2, 8.2 p. 2). Między nimi E jest stałe, więc rynek **nie kwantuje** E i nie potrzebuje własnych progów. Każda zmiana E to zdarzenie rodzaju 2 (6.3). Kwotowanie odczytuje E i E_g z `gosp_energia_odcinki` dla chwili `t`, bez blokady.

**Zapas paliwa węzła w chwili t** (do cen i do mapy) liczy się analitycznie z wiersza `gosp_energia`, bez zapisu: `zapas(t) = clamp(zapas_t + nachylenie × (t − rozliczono_s), 0, zapas_maks_t)`, gdzie nachylenie to `dZapas/dt` z 6.4.2 części 2 w bieżącym odcinku. To jest dokładne, bo każde zdarzenie zmieniające nachylenie najpierw rozlicza węzeł (część 2, 8.3).

**Skutki:**

| Na co | Skutek | Ocena |
|---|---|---|
| obiekty gry na planecie | E_g grupy obiektu mnoży tempo wydobycia i produkcji (część 2, 6.4.2, 9.3, 10.3) | część 2 |
| produkcja i zużycie tła | `prod_tla` × E_przemysl, `zuz_tla` × e_zuz (4.5; część 2, 6.4.3) | ROZBUDOWA |
| popyt rynku na paliwo elektrowni | niedobór węzła `N(t) = max(0, zużycie węzła − dostawa_tla_t_doba × dostawa_mnoznik)` [t/dobę] dopisuje się do `zuz_tla(P, paliwo)` (część 2, 6.4.3: „dodatkowe zużycie paliwa planety”) | NOWE |
| cena paliwa elektrowni | `W_energia = 1 + 1,0 × (1 − E) + 0,5 × brak_zapasu`, `brak_zapasu = clamp(1 − zapas(t) / (0,5 × zapas_maks_t), 0, 1)`; mnoży `B` (5.3) | NOWE |
| cena towarów energochłonnych z produkcji planety | `W_energia = 1 + 0,3 × s_k × (1 − E_przemysl)` na `B`; `s_k` według kategorii towaru: przemysł, technika, budownictwo, pojazdy, chemia 0,8; surowiec 0,6; żywność, rolnictwo 0,3; inne 0,5 *[kalibracja]* | NOWE |
| NPC dostawca (7.4) | paliwo elektrowni planety ma limit dobowy ×2 i pierwszeństwo budżetu | NOWE |

`W_energia` mnoży się z `W_wyd` z części 4 i razem są obcięte do 0,3–3. Mnożnik działa na `B`, a nie na poziom, bo marża paliwa jest mała (paliwo: 2,72 kr/t przy cenie 600 kr/t). Sam poziom ruszyłby cenę o mniej niż 1%, a kryzys energetyczny ma być wyraźny. `s_k` dotyczy tylko ceny. Produkcja tła maleje z całym E_przemysl. Cena paliwa zależy od E całej planety, więc rośnie już wtedy, gdy brakuje prądu tylko cywilom. W równowadze z części 2 (zapas 30 dób = 0,5 × zapas_maks, E = 1) `W_energia = 1` i `N = 0`, więc ceny są jak dziś.

**Dostawy paliwa do węzła (NOWE).** Część 2 przewiduje „dostawy graczy” w bilansie zapasu (6.4.2). Rynek realizuje je bez nowego rodzaju punktu trasy. Rozładunek towaru `gosp_energia.paliwo` na rynek planety (sprzedaż, 5.1) trafia **najpierw do węzła**, do wolnego miejsca `zapas_maks_t − zapas(t)`, a dopiero nadmiar do `ttd_zapasy`. Cena dla przewoźnika jest ta sama (kwotowanie skupu z `W_energia`), a chłonność skupu (4.3) liczy tylko część, która poszła na rynek. Przebieg w transakcji: blokada `gosp_energia` (6.6), `gosp_energia_rozlicz(P, t)` z części 2, `zapas_t += q_wezel`, nowe nachylenie i odcinek E od chwili `t`. Kto płaci za paliwo przyjęte przez węzeł (planeta, Imperium, odbiorcy energii), ustala część 4 (16 p. 12). Elektrownia gracza ma własny magazyn `we` (część 2, 6.4.4), więc jej paliwo idzie zwykłą trasą do obiektu (8.2), a nie przez rynek.

**Blokada planety** to dla energii `dostawa_mnoznik = 0` (część 2, 6.4.2, 6.4.5), ustawiane przez to samo wydarzenie co blokada rynku (8.6). Rozładunek na zablokowanej planecie nie działa (8.6), więc w czasie blokady węzeł żyje tylko z zapasu.

**Przykład — Kuat, kryzys dostaw paliwa** *[kalibracja]*. Węzeł Kuat (wartości z ziarna, rząd wielkości jak w przykładzie 6.4.5 części 2): paliwo `paliwo` (600 kr/t), zużycie 24 000 t/dobę, dowóz tła 24 000 t/dobę, zapas 720 000 t (30 dób), `zapas_maks_t` 1 440 000 t. Wydarzenie „kryzys” ustawia `dostawa_mnoznik = 0,5` w chwili 0.
- Niedobór `N = 24 000 − 12 000 = 12 000 t/dobę` od razu dopisuje się do popytu paliwa na Kuat. Zapas węzła spada o 12 000 t/dobę.
- Po 30 dobach `zapas = 360 000 t`, więc `brak_zapasu = 1 − 360 000 / 720 000 = 0,5`, `W_energia = 1,25`, a paliwo kosztuje ok. 750 kr/t zamiast 600 (E nadal 1, obiekty pracują normalnie).
- Po 60 dobach zapas = 0. Elektrownie pracują tylko na dowozie, więc E = 12 000 / 24 000 = **0,5** (część 2, 6.4.2). Przy podziale potrzeb 10% Imperium, 4% szpitale, 55% przemysł i 31% cywile *[założenie przykładu]* Imperium i szpitale pracują normalnie, przemysł na 36 / 55 = **65%**, a cywile nie mają prądu. Produkcja tła spada do 65%, zużycie żywności do 50%, a dla paliwa `W_energia = 1 + 0,5 + 0,5 = 2,0`: paliwo kosztuje ok. 1 200 kr/t.
- Kontenerowiec z 6 000 t paliwa dostaje wtedy ok. 3,6 mln kr ponad zwykłą cenę (600 kr/t × 6 000 t), czyli setki razy więcej niż zwykła marża kursu. Dwa takie kursy na dobę (12 000 t) pokrywają niedobór: od chwili rozładunku zapas przestaje spadać, a E w następnym odcinku wraca do 1. To jest strumień transportu, którego chce autor (10.5).

**Sprzedaż energii przez elektrownię gracza** (taryfa, kto płaci) to punkt styku z częścią 4. Rynek potrzebuje od elektrowni gracza tylko tego, co liczy węzeł z części 2 (6.4.4).

---

## 5. Ceny (rozdz. 13)

### 5.1. Siedem cen — definicje

| Cena | Definicja | Kto jej używa | Ocena |
|---|---|---|---|
| **bazowa** | `gosp_towary.cena_bazowa_kr_t` | wszystkie wzory, PKB według cen bazowych | ISTNIEJE |
| **rynkowa (środkowa)** | `ttd_cena(rynek, zapas)` w chwili t, z kursem CDEX i wydarzeniami | przesunięcia ceny, mapa | ISTNIEJE (ROZBUDOWA: wydarzenia, jedno źródło) |
| **referencyjna** | średnia wykładnicza ceny rynkowej, półokres 1 doba (5.5) | NPC, kontrakty, subwencje, wycena zapasów, PKB | NOWE |
| **skupu** (bid: rynek kupuje od gracza) | cena rynkowa po dostawie połowy partii − δ | sprzedaż na rynek z trasy albo z obiektu | NOWE (dziś = cena rynkowa) |
| **sprzedaży** (ask: rynek sprzedaje graczowi) | cena rynkowa po zakupie połowy partii + δ | zakup ładunku, zakup do obiektu | NOWE (dziś = cena rynkowa) |
| **NPC** | dostawca: ≥ 1,30 × referencyjna; skup: 0,60–0,70 × referencyjna (7) | tylko NPC ostatniej szansy | NOWE |
| **kontraktowa** | uzgodniona w kontrakcie; dopuszczalny przedział 0,5–2,0 × referencyjnej w chwili podpisania | część 4 | punkt styku |
| **subwencjonowana** | cena transakcji + dopłata z programu (kr/t); **nie zmienia ceny rynku** | część 4 | punkt styku |

Kursy NPC floty świata (`ttd_npc_kurs`) dalej kupują i sprzedają po cenie rynkowej (ISTNIEJE). To zwykli uczestnicy rynku, a nie „cena NPC” z zadania.

### 5.2. Jedno kwotowanie (ROZBUDOWA)

Dziś ceny liczą trzy miejsca: `ttd_ceny_nogi` (z zapasem), `publ_rynek` (bez zapasu) i `handel_cena` (inny katalog). Nowa funkcja w `api/ttd.php` jest jedynym źródłem:

```php
// Kwotowanie rynku planety w chwili $t dla partii $q (w jednostce towaru; 0 = cena krańcowa).
function rynek_kwotuj(int $planetaId, string $towar, int $t, float $q = 0.0): array
// → ['ref' => …, 'rynkowa' => …, 'skup' => …, 'sprzedaz' => …, 'marza' => …, 'glebia' => …,
//    'zapas' => …, 'nasycenie' => …, 'chlonnosc' => C, 'chlonnosc_wolna' => …, 'otwarty' => bool]
```

- `ttd_ceny_nogi` woła ją dla A (sprzedaż, partia = ładunek) i B (skup, partia = ładunek). Zachowuje dzisiejsze przesunięcie o pół ładunku.
- `publ_rynek` woła ją z `q = 0`, więc mapa pokazuje cenę z zapasem, tę samą co transport. To usuwa rozjazd z 1.2.
- Odczyt jest bez blokady: `ttd_zapas` z `FOR UPDATE` zostaje tylko w ścieżce zapisu.
- Ilość `q` przelicza się na tony: `q × masa_t` (część 2, 6.3). Cały model cen jest w kr/t i w tonach.

### 5.3. Wzory

```
marza    = 0,071 × baza^0,57 × niedobor_marza                                (ISTNIEJE)
poziom₀  = (zuz − prod)/obrót + min(1, max(0, indeks − 1,3)) + premia        (ISTNIEJE)
B        = baza × kurs_CDEX(t) × W_wyd(planeta, towar, t) × W_energia(planeta, towar, t)
           (ROZBUDOWA: W_wyd z części 4, W_energia z 4.6 (E z części 2, 6.4); iloczyn obcięty do 0,3–3; dziś 1)
prod, zuz → prod_tla, zuz_tla (4.5: gosp_produkcja_tla × E_przemysl, gosp_zuzycie_tla × e_zuz);
           w liczniku poziom₀ prod_tla × wahania (4.5)
P(z)     = clamp(poziom₀ − 0,5 × z / glebia, −2,5; +3)                        (ISTNIEJE)
rynkowa(z) = max(0,4 × B, B + marza × P(z))                                  (ISTNIEJE)

δ        = 0,1 × marza                                                       (NOWE: prowizja rynku) [kalibracja]
sprzedaz(q) = rynkowa(z − q_t/2) + δ        (zakup drenuje: cena rośnie w trakcie)
skup(q)     = rynkowa(z + q_t/2) − δ        (dostawa zalewa: cena spada w trakcie)
```

`q_t` to partia w tonach. Wydarzenia działają na `B`, a nie na poziom, bo kryzys „ceny paliwa ×1,8” ma dotyczyć całej ceny, a nie tylko marży. Dziś wydarzenia działają na rynki tylko przez kurs CDEX, i to galaktycznie (audyt 2.2). `W_wyd` daje zakres planety albo sektora, a dostarcza go część 4.

**Przykład — durastal Calus → Kuat, kontenerowiec 6 000 t, pełna flota (`niedobor_marza = 1`), kurs CDEX 1, zapasy zero:**

| Wielkość | Calus (A) | Kuat (B) |
|---|---|---|
| baza | 350 | 350 |
| marza = 0,071 × 350^0,57 | 2,001 | 2,001 |
| poziom₀ | −1 (eksporter, indeks 0,7) | 1 + 0,203 = 1,203 |
| glebia = 114 286 × √(obrót × 350/10⁸) | 114 286 × 2,090 = 238 860 t | 114 286 × 0,7246 = 82 810 t |
| rynkowa (z = 0) | 348,00 | 352,41 |
| partia ±3 000 t (pół ładunku) | P = −1 + 0,0063 → 348,01 | P = 1,203 − 0,0181 → 352,37 |
| ± δ (0,20) | sprzedaż **348,21** | skup **352,17** |

Zysk z różnicy cen: (352,17 − 348,21) × 6 000 = **23 760 kr** na kurs. Bez δ (dziś) wynosi 26 160 kr. Prowizja zabiera więc ok. 9% marży trasy. Żeby nie zmienić balansu dzisiejszych tras, przy wdrożeniu δ podnosimy `TTD_MARZA` z 0,071 do 0,078 (+10%). *[kalibracja]*

**Ruda Talay → Kuat:** marża = 0,071 × 40^0,57 = 0,581 kr/t. Talay 40 − 0,581 = 39,42, Kuat 40 + 0,581 × 1,663 = 40,97. Różnica 1,55 kr/t przy cenie 40 kr/t, czyli **3,9%**. To dzisiejsza skala: transport zarabia drobny ułamek wartości taniego towaru. Wnioski dla łańcuchów w 10.4.

### 5.4. Stan rynku: `ttd_zapasy` (ROZBUDOWA)

```sql
ALTER TABLE ttd_zapasy
  ADD COLUMN planeta_id INT UNSIGNED NULL AFTER planeta,
  ADD COLUMN cena_ref_kr_t DECIMAL(12,2) NULL COMMENT 'średnia wykładnicza ceny rynkowej (5.5)',
  ADD COLUMN ref_s BIGINT NULL COMMENT 'chwila świata cena_ref',
  ADD COLUMN skup_zajete_t DECIMAL(16,1) NOT NULL DEFAULT 0 COMMENT 'zajęta chłonność skupu (4.3)',
  ADD COLUMN skup_s BIGINT NULL,
  ADD COLUMN obrot_kupno_t DECIMAL(20,1) NOT NULL DEFAULT 0 COMMENT 'licznik narastający: kupiono z rynku',
  ADD COLUMN obrot_sprzedaz_t DECIMAL(20,1) NOT NULL DEFAULT 0 COMMENT 'licznik narastający: sprzedano na rynek',
  ADD KEY ix_ttd_zapasy_pid (planeta_id, towar);
```

Nazwa tabeli zostaje (ROZBUDOWA zamiast nowej `gosp_rynek_stan`). Czyta ją giełda (`gielda_podaz`), archiwum i NPC. Zmiana nazwy to koszt bez zysku w rozgrywce. Liczniki narastające obrotu dają statystyki rynku i bilans handlowy (część 4) bez sumowania dziennika.

### 5.5. Cena referencyjna i wygładzanie (NOWE)

```
w        = 0,5^((t − ref_s) / H_REF),   H_REF = 86 400 s          [kalibracja]
ref(t)   = w × ref(ref_s) + (1 − w) × rynkowa(z(t))
```

Aktualizacja następuje przy każdym zapisie wiersza `ttd_zapasy` (transakcji), z ceną rynkową tuż **przed** tą transakcją. Własna transakcja nie podnosi więc swojej referencji. Odczyt bez zapisu liczy ten sam wzór w pamięci. Brak wiersza oznacza, że referencyjna = rynkowa przy zapasie 0.

Po co: NPC (7), kontrakty, subwencje i wycena zapasów patrzą na cenę, której nie da się przesunąć jednym ruchem. Pompa ceny na godzinę rusza referencję o 1 − 0,5^(1/24) ≈ 2,8% różnicy.

### 5.6. Ograniczenia cenowe i ochrona przed manipulacją

| Mechanizm | Działanie | Ocena |
|---|---|---|
| Poziom −2,5…+3 marży | przesunięcie ceny przez handel jest ograniczone do kilku marży | ISTNIEJE |
| Podłoga 0,4 × baza, kurs CDEX 0,5–2 | cena nie spadnie do zera ani nie wystrzeli od jednego czynnika | ISTNIEJE |
| Wydarzenia 0,3–3 | obcięcie mnożnika `W_wyd` | NOWE (część 4 dostarcza mnożnik) |
| Prowizja δ po obu stronach | kupno i natychmiastowa sprzedaż (pranie, sztuczny obrót) zawsze tracą 2δ + przesunięcie ceny | NOWE |
| Średnia cena partii (pół ładunku) | duża partia płaci za własny wpływ na cenę | ISTNIEJE |
| Chłonność skupu | nie da się zalać rynku i zbić ceny dla konkurenta bez kosztu: nadmiar idzie do NPC poniżej ceny | NOWE |
| Partia polecenia loco ≤ min(wolna chłonność, glebia) | jedno polecenie przesunie cenę najwyżej o pół marży | NOWE |
| Cena referencyjna (EMA) dla NPC i kontraktów | krótka pompa nie zmienia cen NPC ani granic kontraktów | NOWE |
| Transakcje między podmiotami jednego gracza | nie przechodzą przez rynek (przekazanie towaru, część 2) i nie liczą się do PKB (część 4) | punkt styku |

**Ile da się zarobić na manipulacji?** Gracz, który wykupi rynek A, żeby zawyżyć cenę dla konkurenta, przesuwa ją najwyżej o 3 marże, czyli dla durastalu o 6 kr/t (1,7%). Przesunięcie o jedną marżę wymaga zakupu 2 × glebia, czyli ok. 478 000 t durastalu na Calus (166 mln kr kapitału). Kupno i późniejsza odsprzedaż tej partii kosztują ok. 2 × glebia × marża ≈ 0,95 mln kr. Manipulacja kosztuje więcej, niż daje, chyba że gracz sam jest głównym odbiorcą. Wtedy jest to zwykły handel.

### 5.7. Archiwum cen (ISTNIEJE, mała ROZBUDOWA)

`archiwum_notuj('rynek', …)` zostaje w `ttd_zapas_zmien`. Przy rozliczeniu zbiorczym (6.5) notuje tylko punkty początku i końca okna, a nie każdy kurs. Próg przegięcia 3% sam przycina resztę.

---

## 6. Chronologia rozliczeń (decyzja dla punktu 12.1.1 części 2)

### 6.1. Problem

Dziś (1.2) `ttd_rozlicz` idzie trasa po trasie (`ORDER BY id`), a w trasie kurs po kursie. Kurs trasy 7 z chwili 10:00 jest liczony po kursie trasy 3 z 18:00. Skutki:
- `ttd_zapas_zmien` nadpisuje `czas_s` chwilą 10:00, więc dostawa z 18:00 przestaje wygasać przez 8 h albo wygasa podwójnie (zależnie od kolejności);
- cena kursu z 10:00 widzi zapas „z przyszłości”;
- wynik zależy od tego, kiedy ktoś wywołał rozliczenie (audyt 4.3, R4).

Część 2 dokłada do tego obiekty: dostawa do huty musi przyjść w swojej chwili, bo od niej zależy start produkcji.

### 6.2. Krok A: zapas liniowy, niezależny od kolejności (ROZBUDOWA, mała zmiana)

Zapas to suma wkładów, z których każdy wygasa od swojej chwili:

```
z(t) = Σᵢ qᵢ × 0,5^((t − tᵢ)/h)        (h = 2 doby)
```

To wyrażenie jest **liniowe i przemienne**: kolejność dodawania wkładów nie ma znaczenia. Wiersz trzyma `(zapas_t, czas_s)` = wartość sumy w chwili `czas_s`. Nowa reguła zapisu:

```
ttd_zapas_zmien(planeta, towar, q, t):
  jeśli t ≥ czas_s:  zapas = zapas × 0,5^((t − czas_s)/h) + q;  czas_s = t      (jak dziś)
  jeśli t < czas_s:  zapas = zapas + q × 0,5^((czas_s − t)/h); czas_s bez zmian (NOWE: spóźniony wkład)
```

Po tej zmianie **stan rynku po rozliczeniu jest taki sam niezależnie od kolejności**. To samo dotyczy `ttd_npc_zapas` (dziś dodaje spóźnioną zmianę bez wygaszenia) i `ttd_wchlon`/`skup_zajete_t`. Tam zajęta pojemność maleje liniowo, więc spóźniony wkład dodaje się pomniejszony o zużycie od jego chwili, nie mniej niż 0.

Wciąż zależna od kolejności zostaje **cena**, którą widział spóźniony kurs: odczyt `z(t)` dla `t < czas_s` nie zna wkładów z (t, czas_s]. Krok A to naprawa jednej linii kodu, która usuwa narastający błąd stanu. Cenę naprawia krok B.

### 6.3. Krok B: jedna oś czasu dla tras, obiektów i zleceń (ROZBUDOWA `ttd_rozlicz`)

**Watermark rozliczeń** (NOWE):

```sql
CREATE TABLE gosp_rozliczenie (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  rynek_do_s BIGINT NOT NULL COMMENT 'wszystkie zdarzenia rynku ≤ tej chwili są rozliczone',
  zalegle_zdarzen INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'ile zostało przy ostatnim przebiegu (0 = na bieżąco)',
  przebieg_real_s BIGINT NOT NULL DEFAULT 0,
  CONSTRAINT ck_gosp_rozl_jeden CHECK (id = 1)
) ENGINE=InnoDB;
```

Wiersz jest jednocześnie **blokadą nr 0** (6.6). Kto chce zmienić stan rynku (zapas, chłonność, NPC), najpierw bierze `SELECT … FROM gosp_rozliczenie WHERE id = 1 FOR UPDATE`. Dziś tę rolę gra przypadkiem `FOR UPDATE` na wszystkich aktywnych trasach.

**Źródła zdarzeń** (kolejka wirtualna: nie ma tabeli kolejki, każde źródło umie podać swoje następne zdarzenie):

| Źródło | Następne zdarzenie | Rodzaj (priorytet przy równym czasie) |
|---|---|---|
| polecenie gracza albo MG | chwila polecenia = `czas_teraz()` | 1 `polecenie` |
| wydarzenie gospodarcze (część 4) | początek i koniec | 2 `wydarzenie` |
| odkrycie następnego złoża (część 2, 4.5.8) | `udzial_do_s` | 2 `wydarzenie` |
| ładunek w drodze (`gosp_ladunki`: trasy, dostawy NPC) | `plan_przylot_s` + rozładunek | 3 `rozladunek` |
| trasa (`ttd_trasy`) | koniec załadunku na A (zakup lub wydanie z obiektu); start cyklu | 4 `zaladunek`, 5 `start_cyklu` |
| zlecenie stałe obiektu (`gosp_zlecenia`, 8.8) | `nastepne_s` | 6 `zlecenie` |

Kurs floty NPC (`ttd_swiat`) dołącza w kroku C (6.7).

**Algorytm** (nowa funkcja `rynek_rozlicz_do(int $T)`, wołana z `ttd_rozlicz` w miejscu dzisiejszej pętli tras):

```
1. BEGIN; blokada 0 (gosp_rozliczenie); W = rynek_do_s
2. trasy aktywne FOR UPDATE (ORDER BY id — jak dziś); ładunki w drodze z przylotem ≤ T;
   zlecenia z nastepne_s ≤ T; obiekty, których dotyczą (z konfiguracji tras, ładunków i zleceń),
   FOR UPDATE rosnąco po id (część 2, 8.6) — zbiór znany przed pętlą, więc kolejność blokad jest stała
3. kopiec (min-heap) po kluczu (czas, rodzaj, id źródła); każde źródło wkłada swoje następne zdarzenie ≤ T
4. dopóki kopiec niepusty i budżet nieprzekroczony:
     e = zdejmij najmniejsze
     wykonaj e w pamięci:
       - rynek: wiersz ttd_zapasy wczytany i zablokowany przy pierwszym dotknięciu, potem tylko w pamięci
       - obiekt: gosp_obiekt_rozlicz(obiekt, e.czas) (część 2), potem przyjęcie albo wydanie
       - pieniądze: saldo w pamięci (dostępne środki z księgi na starcie, 12.2)
     źródło e wkłada następne zdarzenie (jeśli ≤ T)
5. zapisz: wiersze rynku, trasy, ładunki (stan na koniec, 9.4), kursy zbiorcze (6.5),
   ruchy obiektów (część 2), księgowania zbiorcze (część 4 — ostatnie)
6. rynek_do_s = czas ostatniego zdarzenia, jeśli budżet się skończył, inaczej T; zalegle_zdarzen; COMMIT
```

Deterministyczny porządek: `(czas_s, rodzaj, id_zrodla, nr_kolejny)`. Dwa przebiegi na tym samym stanie dają te same zdarzenia w tej samej kolejności.

**Ceny są liczone w chwili swojego zdarzenia.** Zakup ładunku liczy się na **końcu załadunku na A** (S + L), a nie jak dziś w chwili rozładunku na B. Sprzedaż liczy się na końcu rozładunku na B. To zmiana zachowania (ROZBUDOWA): kurs płaci cenę z chwili, w której naprawdę kupił. Między tymi chwilami towar jest „w drodze” (9.3).

**Budżet na żądanie:** `RYNEK_ZDARZEN_NA_RAZ = 3 000` zdarzeń albo 1,5 s realnego czasu pętli *[kalibracja]*. To następca `TTD_KURSOW_NA_RAZ = 300` na trasę. Zdarzenie jest tanie (rachunek w pamięci), więc limit globalny jest bezpieczniejszy niż limit na trasę.

**Polecenia przy zaległości.** Polecenie, które dotyka rynku (sprzedaż loco, zmiana trasy), najpierw woła `rynek_rozlicz_do(czas_teraz())`. Jeśli po nim `rynek_do_s < czas_teraz()` (zaległość większa niż budżet), polecenie dostaje 503 „Trwa nadrabianie rozliczeń świata — spróbuj za chwilę” z liczbą zaległych zdarzeń. Polecenia nie wolno wykonać przed starszymi zdarzeniami, bo zepsułoby to chronologię. W grze 1:1 zaległość nie przekracza budżetu. W instancji przy x3600 bez crona może się zdarzyć po długiej przerwie. Wtedy kilka kolejnych żądań odpytujących (krok świata) nadrabia ją w ciągu sekund.

**Obiekty bez zdarzeń transportu** idą dalej jak w części 2 (`gosp_rozlicz_do`, osobne krótkie transakcje). Reguła z części 2 8.3 („obiekt nie jest rozliczany dalej niż najstarsze nieprzetworzone zdarzenie, które go dotyczy”) zamienia się w prostszą: **obiekt jest rozliczany najwyżej do `rynek_do_s`**. Reguła „spóźnionej dostawy” z części 2 przestaje być potrzebna po kroku B.

### 6.4. Dlaczego wynik nie zależy od chwili wywołania

- Każde zdarzenie wykonuje się raz, w swojej chwili, na stanie po wszystkich wcześniejszych zdarzeniach.
- Wejścia, które dziś są „bieżące” (1.2: `gielda_podaz`, koszty stałe), zostają w części 4 (koszty) i części 5 (giełda). Ta część nie dodaje nowych.
- Zdarzenia z tą samą chwilą mają ustalony porządek.
- Przerwanie przebiegu w połowie (budżet) zostawia watermark na ostatnim wykonanym zdarzeniu, więc następny przebieg zaczyna dokładnie od niego.

Wyjątek: decyzje zależne od pieniędzy, gdy część 4 dopuści wpływy spoza tej pętli (przelew gracza). Przelew jest poleceniem (rodzaj 1) i ma swoją chwilę, więc też wchodzi w porządek.

### 6.5. Wysokie tempo: zapisy rzadkie i zbiorcze, sumy zgodne

1. **Rozliczenie w pamięci, zapis na końcu.** Liczba zapisów zależy od liczby dotkniętych wierszy, nie od liczby kursów. Przy x3600 sto kursów jednej trasy to jedna aktualizacja trasy, jeden wiersz rynku A, jeden B i kilka wierszy kursów zbiorczych.
2. **Kursy zbiorcze** (ROZBUDOWA `ttd_kursy`):

```sql
ALTER TABLE ttd_kursy
  ADD COLUMN okno_s BIGINT NULL COMMENT 'początek okna: koniec_s wyrównany w dół do okno_dl (część 2, 8.5)',
  ADD COLUMN kursow INT UNSIGNED NOT NULL DEFAULT 1,
  ADD COLUMN strata_t DECIMAL(12,1) NOT NULL DEFAULT 0,
  ADD COLUMN ladunek_id BIGINT UNSIGNED NULL COMMENT 'gosp_ladunki: kurs z obiektem albo zleceniem',
  MODIFY ilosc_t DECIMAL(14,1) NOT NULL;
-- po uzupełnieniu okno_s dla starych wierszy (= koniec_s):
ALTER TABLE ttd_kursy ADD UNIQUE KEY uq_ttd_kursy_okno (trasa_id, powrot, okno_s);
```

Okno = `max(3600, tempo × 60)` s świata, czyli to samo co ruchy magazynu w części 2. W grze 1:1 cykl kursu trwa wiele godzin, więc jedno okno to jeden kurs i dziennik wygląda jak dziś. Przy x3600 (okno 60 h) kilka kursów trafia do jednego wiersza: `ilosc_t`, `przychod`, `koszt` są sumami, `cena_a`/`cena_b` są średnimi ważonymi ilością. `INSERT … ON DUPLICATE KEY UPDATE` sumuje, a UNIQUE daje idempotencję bez kolumny klucza.

3. **Sumy zgodne.** Zbiorczość dotyczy tylko zapisu. Pętla (6.3) wykonuje każde zdarzenie osobno w pamięci, więc stan rynku, tony i pieniądze są **identyczne** z rozliczeniem co minutę. Różnica jest najwyżej zaokrągleniem przy zapisie: ceny w wierszu do 0,01, kwoty do 1 kr na okno, a nie na kurs.
4. **Wymiar pracy przy x3600.** 1 h realna = 150 dób świata. 30 tras graczy po ok. 1,3 doby cyklu daje ok. 3 500 kursów, czyli ok. 10 000 zdarzeń (start, załadunek, rozładunek). To 3–4 przebiegi budżetu, które cron albo krok świata zrobi w kilkanaście sekund realnych. Bez crona: kolejne odczyty co 5 s (`swiat_pora`).
5. **Zamknięty wzór dla serii (optymalizacja na później).** Ciąg n identycznych kursów jednej trasy, w którego czasie żadne inne zdarzenie nie dotyka jej rynków, ma zapas jako szereg geometryczny: z_k = q(1 − rᵏ)/(1 − r) + z₀rᵏ, r = 0,5^(T_c/h). Cena jest liniowa w z (poza obcięciem), więc przychód z n kursów to suma szeregu w O(1). Silnik może tego użyć jako skrótu bez zmiany wyniku. To odpowiednik „n cykli hurtem” z produkcji w części 2. Nie jest potrzebny w etapie 1.

### 6.6. Kolejność blokad (rozszerza część 2, 8.6)

0. `gosp_rozliczenie` (wiersz 1) — **każda** transakcja, która zmienia stan rynku albo ładunków;
1. `ttd_trasy` (aktywne, rosnąco po id);
1a. `gosp_energia` planet dotkniętych w pętli (rozładunek paliwa do węzła, 4.6), rosnąco po `planeta_id`, a w nim elektrownie graczy (część 2, 8.6 p. 2);
2. `gosp_obiekty` (rosnąco po id, zbiór ustalony przed pętlą);
3–6. jak w części 2: `gosp_zloza`, `gosp_stany`, `gosp_rezerwacje`, `gosp_kolejka`;
7. `gosp_ladunki` (rosnąco po id);
8. `ttd_zapasy`, `ttd_chlonnosc`, `gosp_npc_budzety`, `gosp_npc_rezerwy` (przy pierwszym dotknięciu w pętli, ale **zawsze pod blokadą 0**, więc kolejność między nimi nie grozi zakleszczeniem);
9. księga finansowa (część 4) — ostatnia;
10. dokumenty `zmien()` (`firmy`, `ttd_swiat`) — **poza** transakcją rynku, jak dziś `ttd_swiat_krok` po `commit`.

Polecenia, które nie dotykają rynku (np. kolejka produkcji), nie biorą blokady 0. Działają według części 2 i nie czekają na rozliczenie świata.

### 6.7. Krok C: flota NPC na tej samej osi (ROZBUDOWA, etap późniejszy)

Flota NPC żyje w dokumencie `ttd_swiat` pod blokadą `zmien()` i rozlicza się po `commit` tras. Do czasu przeniesienia kursów NPC do tabeli (część 5, migracja `ttd_swiat`):
- działa krok A, więc zapisy NPC nie psują stanu rynku;
- zostaje reguła `TTD_NPC_ZALEGLOSC_S` (kursy starsze niż 3 doby bez wpływu na rynek);
- kursy NPC są przetwarzane po trasach graczy, z cenami w swoich chwilach.

Po przeniesieniu (tabela `ttd_npc_statki` z kursem w kolumnach) statki NPC są zwykłym źródłem zdarzeń w kopcu. Wtedy wynik jest w pełni chronologiczny. Do tego czasu odstępstwo jest jawne i ograniczone: dotyczy tylko cen, które widzą NPC, a nie stanu.

---

## 7. NPC — ostatnia linia zaopatrzenia (rozdz. 14)

### 7.1. Zasady

1. **NPC działa dopiero za rynkiem.** Dostawca sprzedaje tylko wtedy, gdy rynek nie ma towaru od ręki (`ttd_magazyn.dostepne_t` < potrzebne). Skup kupuje tylko to, czego rynek nie przyjął (chłonność, 4.3).
2. **Zawsze gorzej niż handel z graczem.** Dostawca ≥ 1,30 × referencyjna, a więc drożej niż import przez gracza (importer płaci rynkowa ≈ ref + 1–3 marże). Skup ≤ 0,70 × referencyjna, a więc taniej niż każdy rynek.
3. **Ograniczony budżet i zasoby.** Jeden budżet na planetę, wspólny dla skupu i dostawcy. Dzienne limity ilości.
4. **Mierzalny wpływ.** Każda transakcja NPC trafia do `gosp_transakcje_rynku` i liczników budżetu. Panel MG pokazuje emisję i pochłanianie pieniądza przez NPC (część 4).

### 7.2. Dane (NOWE)

```sql
CREATE TABLE gosp_npc_budzety (
  planeta_id INT UNSIGNED NOT NULL PRIMARY KEY,
  budzet_kr DECIMAL(16,2) NOT NULL COMMENT 'stan w chwili czas_s',
  maks_kr DECIMAL(16,2) NOT NULL COMMENT 'β × PKB_doba (7.5)',
  odnowa_kr_doba DECIMAL(16,2) NOT NULL COMMENT 'maks_kr / 7',
  czas_s BIGINT NOT NULL,
  skup_kr DECIMAL(20,2) NOT NULL DEFAULT 0 COMMENT 'licznik narastający: zapłacono graczom',
  dostawy_kr DECIMAL(20,2) NOT NULL DEFAULT 0 COMMENT 'licznik narastający: zapłacili gracze',
  import_kr DECIMAL(20,2) NOT NULL DEFAULT 0 COMMENT 'licznik narastający: koszt sprowadzenia towaru',
  mnoznik_mg DECIMAL(4,2) NOT NULL DEFAULT 1.00 COMMENT 'MG: 0 wyłącza NPC na planecie',
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id)
) ENGINE=InnoDB;

CREATE TABLE gosp_npc_rezerwy (
  planeta_id INT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL COMMENT 'towar kupiony przez skup, w chwili czas_s',
  czas_s BIGINT NOT NULL,
  skup_dzis DECIMAL(18,3) NOT NULL DEFAULT 0 COMMENT 'wykorzystany limit dobowy skupu (maleje liniowo)',
  dostawy_dzis DECIMAL(18,3) NOT NULL DEFAULT 0 COMMENT 'wykorzystany limit dobowy dostawcy',
  PRIMARY KEY (planeta_id, towar),
  FOREIGN KEY (planeta_id) REFERENCES mapa_planety (id),
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod)
) ENGINE=InnoDB;
```

Wiersze powstają leniwie, przy pierwszej transakcji NPC na planecie. Budżet odnawia się liniowo do `maks_kr`. Rezerwa wygasa z półokresem 7 dób (`NPC_REZERWA_POLOKRES_S`), bo tło ją zużywa albo wywozi. Limity dobowe maleją liniowo jak chłonność. Wszystko jest liczone wzorem przy odczycie, więc NPC nie potrzebuje crona.

Podmiot NPC w rejestrze części 2: `('npc', 'rynek:<planeta_id>')`, zakładany leniwie. Daje drugą stronę dla księgi (część 4) i posiadacza towaru w dostawie NPC (9.3).

### 7.3. Skup ostatniej szansy

Warunki: planeta ma `npc_aktywny = 1` i `rynek_otwarty = 1`, towar ma `handlowy = 1` i `legalnosc = 'wolny'`, budżet > 0.

```
L_skup = 0,02 × obrót × (1 + rozwój), nie mniej niż C_min        [t/dobę]  [kalibracja]
q      = min(oferowane, L_skup − skup_dzis)
k(B)   = 0,60 + 0,10 × B / Bmax                                  (0,70 przy pełnym budżecie, 0,60 przy pustym)
zapłata P rozwiązuje: P = q × ref × (0,60 + 0,10 × (B − P/2)/Bmax)
  → P = q × ref × k(B) / (1 + 0,05 × q × ref / Bmax)
P ≤ B (inaczej q zmniejszone tak, by P = B)
```

Towar trafia do `gosp_npc_rezerwy`, a nie na rynek (zapas), żeby nie liczyć go dwa razy. Budżet maleje o P.

**Przykład — Talay, ruda, kopalnia gracza oddaje nadwyżkę:** ref = 39,42 kr/t, obrót 2 953 000 t/dobę, więc L_skup = 59 060 t/dobę. Budżet Talay: przyjmijmy PKB 2 mld kr/dobę, β = 0,05%, więc Bmax = 1 000 000 kr, pełny.
Gracz oddaje 20 000 t: q × ref = 788 400. P = 788 400 × 0,70 / (1 + 0,05 × 0,7884) = 551 880 / 1,0394 = **530 950 kr** (26,55 kr/t, czyli 67% ceny). Budżet spada do 469 050 kr. Następna partia dostanie już najwyżej k = 0,647.
Na rynku Talay ta sama ruda w granicach chłonności (14 765 t) poszłaby po ok. 39,4 kr/t. Wywieziona na Kuat — po ok. 40,8 kr/t, bez limitu chłonności.

### 7.4. Dostawca ostatniej szansy

Warunki jak przy skupie. Dodatkowo rynek ma niedobór: zakup przekracza `dostepne_t` z `ttd_magazyn`.

```
L_dost  = 0,05 × obrót × (1 + rozwój), nie mniej niż C_min     [t/dobę]  [kalibracja]
u       = dostawy_dzis / L_dost                                  (wykorzystanie limitu 0…1)
cena    = ref × (1,30 + 0,20 × u)                               (1,30–1,50 × referencyjna)
źródło: 1) rezerwa planety (od ręki); 2) import z najbliższego eksportera:
        czas = 1,5 × ttd_czasy(odległość do eksportera, hipernapęd 2)['lot_s'] + 6 h,
        koszt importu (zużywa budżet) = ref_eksportera × q + marza × q
```

Import to **dostawa w drodze** (`gosp_ladunki`, `rodzaj = 'npc_dostawa'`, 9.3) do obiektu kupującego albo na rynek planety. Gracz płaci przy zamówieniu, a budżet NPC rośnie o zapłatę przy dostawie i maleje o koszt importu przy zamówieniu. Budżet przekraczający `maks_kr` jest ucinany. Nadwyżkę ponad maks traktujemy jako pieniądz wycofany z obiegu (część 4).

**Przykład — huta gracza na Kuat potrzebuje 4 000 t durastalu, rynek Kuat ma od ręki mniej** (planeta importuje i nie ma produkcji):
- ref Kuat 352,4 kr/t, u = 0, więc cena 1,30 × 352,4 = **458,1 kr/t**, razem 1 832 480 kr;
- import z Calus: przyjmijmy 1 200 pc, lot 14 h, więc czas 1,5 × 14 + 6 = **27 h**;
- koszt importu dla budżetu: (348,0 + 2,0) × 4 000 = 1 400 000 kr.
- Przewoźnik-gracz dowiezie ten durastal kontenerowcem w ok. 17 h i sprzeda go za ok. 352 kr/t. **Gracz wygrywa z NPC o 30% ceny i o 10 h.** Zasada „NPC nie odbiera zarobku” wynika ze wzoru, a nie z dobrej woli.

### 7.5. Budżet: wielkość i odnowa *[kalibracja]*

```
Bmax = β × PKB_doba(planeta) × mnoznik_mg,  β = 0,0005;  odnowa = Bmax / 7 na dobę
```

Coruscant (260 mld kr/dobę): Bmax = 130 mln kr. Mała planeta (50 mln kr/dobę): 25 000 kr, czyli NPC praktycznie nie istnieje, a gracze są jedyną linią zaopatrzenia. To zamierzone: im dalej od Jądra, tym ważniejszy transport graczy.

### 7.6. Mierzalny wpływ

- `gosp_transakcje_rynku` (7.7): każda transakcja ze stroną NPC.
- Liczniki `skup_kr`, `dostawy_kr`, `import_kr` w budżecie.
- Panel MG „NPC na planecie”: budżet, wykorzystanie limitów, emisja netto = skup + import − dostawy, rezerwy.
- Część 4 (PKB): skup NPC to sprzedaż na eksport tła, dostawa NPC to import tła.

### 7.7. Dziennik transakcji z rynkiem (NOWE)

```sql
CREATE TABLE gosp_transakcje_rynku (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  planeta_id INT UNSIGNED NOT NULL,
  towar VARCHAR(40) NOT NULL,
  strona ENUM('kupno','sprzedaz') NOT NULL COMMENT 'z punktu widzenia podmiotu',
  kontrahent ENUM('rynek','npc_skup','npc_dostawca') NOT NULL,
  podmiot_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  podmiot_id VARCHAR(40) NOT NULL,
  obiekt_id INT UNSIGNED NULL COMMENT 'sprzedaż/zakup loco z obiektu',
  trasa_id BIGINT UNSIGNED NULL,
  ilosc DECIMAL(18,3) NOT NULL,
  kursow INT UNSIGNED NOT NULL DEFAULT 1 COMMENT '> 1: wiersz zbiorczy okna (6.5)',
  cena_kr_t DECIMAL(12,2) NOT NULL COMMENT 'średnia ważona',
  wartosc_kr BIGINT NOT NULL,
  ref_kr_t DECIMAL(12,2) NOT NULL COMMENT 'cena referencyjna w chwili transakcji',
  od_s BIGINT NOT NULL, do_s BIGINT NOT NULL,
  op VARCHAR(64) NOT NULL COMMENT 'klucz operacji; ten sam idzie do księgi (część 4)',
  UNIQUE KEY uq_gosp_tr_op (op),
  KEY ix_gosp_tr_planeta (planeta_id, towar, do_s),
  KEY ix_gosp_tr_podmiot (podmiot_rodzaj, podmiot_id, do_s),
  FOREIGN KEY (podmiot_rodzaj, podmiot_id) REFERENCES gosp_podmioty (rodzaj, id)
) ENGINE=InnoDB;
```

Kursy tras typu `handel` (rynek ↔ rynek) **nie** piszą tu wierszy, bo mają `ttd_kursy` (z cenami i kwotami). Tabela zbiera to, czego dziś nie ma gdzie zapisać: sprzedaż i zakup loco z obiektów, transakcje z NPC i zlecenia stałe. Dziennik przycina krok `gosp_archiwum` (część 2) tak samo jak ruchy.

---

## 8. Transport w stylu OpenTTD (rozdz. 15)

### 8.1. Co zostaje (ISTNIEJE)

Trasa A ⇄ B na jednym statku: tryb `handel` (kupno na A, sprzedaż na B) i `fracht` (anonimowi nadawcy płacą kr/t, do 60% różnicy cen), ładunek powrotny, zatrzymanie po rozładunku albo powrocie, czekanie na zapłatę, kapitanowie z bonusami, kategorie ładunku statku, limity unikatów i rang (`ttd_sprawdz_przewoz`), dolot, zmiana kapitana w trakcie. **Wszystkie dzisiejsze trasy działają po wdrożeniu bez zmiany danych:** nowe kolumny mają wartości domyślne oznaczające „rynek planety”.

### 8.2. Punkt załadunku i rozładunku: rynek albo obiekt (ROZBUDOWA)

```sql
ALTER TABLE ttd_trasy
  ADD COLUMN a_obiekt_id INT UNSIGNED NULL COMMENT 'NULL = rynek planety A; inaczej obiekt na planecie A',
  ADD COLUMN b_obiekt_id INT UNSIGNED NULL COMMENT 'NULL = rynek planety B',
  ADD COLUMN p_a_obiekt_id INT UNSIGNED NULL COMMENT 'noga powrotna: załadunek na B (NULL = rynek B)',
  ADD COLUMN p_b_obiekt_id INT UNSIGNED NULL COMMENT 'noga powrotna: rozładunek na A (NULL = rynek A)',
  MODIFY tryb ENUM('handel','fracht','przewoz','zlecenie') NOT NULL DEFAULT 'handel',
  MODIFY p_tryb ENUM('handel','fracht','przewoz','zlecenie') NOT NULL DEFAULT 'handel',
  ADD COLUMN zlecenie_id VARCHAR(64) NULL COMMENT 'kontrakt części 4 (tryb zlecenie)',
  ADD COLUMN p_zlecenie_id VARCHAR(64) NULL,
  ADD COLUMN przewoznik_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL DEFAULT 'firma',
  ADD COLUMN przewoznik_id VARCHAR(40) NULL COMMENT 'NULL = firma_id (zgodność); nowe trasy wypełniają',
  ADD COLUMN zaladunek ENUM('dostepne','pelny') NOT NULL DEFAULT 'dostepne'
    COMMENT 'pelny = czekaj na pełny ładunek (z obiektu), najwyżej czekaj_maks_s',
  ADD COLUMN czekaj_maks_s INT UNSIGNED NOT NULL DEFAULT 86400,
  ADD COLUMN nadmiar ENUM('rynek','czekaj','npc_skup') NOT NULL DEFAULT 'rynek'
    COMMENT 'co z ładunkiem, którego cel nie przyjmie (9.3)',
  ADD COLUMN priorytet TINYINT UNSIGNED NOT NULL DEFAULT 5 COMMENT '1 najwyższy; kolejność rezerwacji ze wspólnego magazynu',
  ADD COLUMN ilosc_auto TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = ilość z zapotrzebowania obiektu B (10.3)',
  ADD COLUMN cykl INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'licznik narastający cykli (klucze operacji)',
  ADD CONSTRAINT fk_ttd_trasy_aob FOREIGN KEY (a_obiekt_id) REFERENCES gosp_obiekty (id),
  ADD CONSTRAINT fk_ttd_trasy_bob FOREIGN KEY (b_obiekt_id) REFERENCES gosp_obiekty (id),
  ADD CONSTRAINT fk_ttd_trasy_pa FOREIGN KEY (p_a_obiekt_id) REFERENCES gosp_obiekty (id),
  ADD CONSTRAINT fk_ttd_trasy_pb FOREIGN KEY (p_b_obiekt_id) REFERENCES gosp_obiekty (id),
  ADD KEY ix_ttd_trasy_obiekty (a_obiekt_id, b_obiekt_id);
```

Obiekt musi leżeć na planecie swojego końca trasy (`gosp_obiekty.planeta_id = planeta_a/planeta_b`). Sprawdza to zapis trasy (ROZBUDOWA `ttd_trasa_zapisz`).

**Cztery tryby nogi — co się dzieje z towarem i pieniędzmi:**

| Tryb | Załadunek | Rozładunek | Posiadacz w drodze | Pieniądze (część 4) | Ocena |
|---|---|---|---|---|---|
| `handel` | zakup: rynek A (cena sprzedaży) **albo** wydanie z obiektu A, jeśli to towar przewoźnika | sprzedaż: rynek B (cena skupu) **albo** przyjęcie do obiektu B przewoźnika | przewoźnik | zakup / sprzedaż | ISTNIEJE (rynek ↔ rynek); ROZBUDOWA (obiekty) |
| `fracht` | „nadawcy” na rynku A (anonimowi, jak dziś) | „odbiorcy” na rynku B | nikt z graczy: towar tła | opłata kr/t od odbiorców | ISTNIEJE; tylko rynek ↔ rynek |
| `przewoz` | wydanie z obiektu A (towar przewoźnika albo jego firmy) | przyjęcie do obiektu B | przewoźnik | brak transakcji, tylko koszty statku | NOWE |
| `zlecenie` | wydanie z obiektu A z rezerwacji zleceniodawcy | przyjęcie do obiektu B albo sprzedaż na rynek B na rachunek zleceniodawcy | **zleceniodawca** | stawka przewozu według kontraktu | NOWE (umowy: część 4) |

`przewoz` to sedno łańcucha dostaw: kopalnia → huta tej samej firmy bez kupna i sprzedaży. `handel` z obiektem B to zaopatrzenie (kup na rynku A, dowieź do własnej huty). `handel` z obiektem A to odbiór urobku na sprzedaż (z własnej kopalni na rynek B).

**Załadunek z obiektu** (punkt 12.1.2 części 2):
1. Start cyklu S (statek w porcie A): `gosp_obiekt_rozlicz(A, S)` (część 2), potem rezerwacja `cel = 'transport'`, `cel_id = 'trasa:<id>:<cykl>:<noga>'`, `wygasa_s = S + L + 1 h`, na `min(ilość trasy, dostępne)`. Kolejność między trasami przy tej samej chwili: `priorytet`, potem id trasy. Przy `zaladunek = 'pelny'` i braku towaru: zdarzenie „sprawdź” w chwili szacowanego dopełnienia (tempo urobku z podglądu obiektu, część 2 8.3), najwyżej do `S + czekaj_maks_s`. Potem ładuje, co jest.
2. Koniec załadunku (S + L): wydanie z rezerwacji (`gosp_stan_wydaj`, ruch `wydanie`, `zrodlo = 'ladunek:<id>'`) i rekord ładunku w drodze (9.3).

**Rozładunek do obiektu:** `gosp_obiekt_rozlicz(B, tk)`, potem `gosp_stan_przyjmij`. Przyjęcie częściowe (część 2, 7.7) zostawia resztę na statku. Resztę obsługuje reguła `nadmiar` (9.3).

### 8.3. Ilości i jednostki (punkt 12.1.5 części 2)

- `ilosc_t` trasy zostaje w **tonach** (ładowność `TTD_KLASY` jest w tonach). Ilość w jednostce towaru = `ilosc_t / masa_t`, zaokrąglone w dół do 0,001. Dla wszystkich dzisiejszych towarów `masa_t = 1`, więc nic się nie zmienia.
- Objętość (`gosp_towary.objetosc_m3`) **nie ogranicza** ładowni w etapie 1, bo `TTD_KLASY` nie ma pojemności w m³. Dopisanie `pojemnosc_m3` klasom i sprawdzenie `min(masa, objętość)` to etap późniejszy *[założenie]*.
- Warunki składowania (część 2) a `warunki_transportu` (migracja 106): jeden słownik. `gosp_towary.skladowanie` (zwykły, chłodzony, ciśnieniowy, zabezpieczony, płynny) mapuje się na wymaganie przewozu sprawdzane w `ttd_sprawdz_przewoz` (klasa statku ma kategorie; chłodzony towar wymaga statku z kategorią `zywnosc`/`medycyna` albo flagi chłodni). Mapowanie jest tabelą w kodzie `TTD_WARUNKI_STATKU`. Pełny model ładowni specjalnych to etap późniejszy.

### 8.4. Wiele przystanków, linie i wiele statków (ROZBUDOWA, etap 2 — ogólnie)

- **Wiele przystanków:** nowa tabela `ttd_trasy_przystanki` (`trasa_id`, `nr`, `planeta_id`, `obiekt_id` NULL, `akcja` zaladunek/rozladunek/oba, `towar`, `ilosc_t`, `tryb`, `postoj_min_s`). Trasa A ⇄ B to szczególny przypadek dwóch przystanków. Dzisiejsze kolumny `planeta_a`/`planeta_b`/`p_*` zostają jako widok zgodności. Silnik zdarzeń (6.3) obsługuje to bez zmian: każdy przystanek to zdarzenie załadunku albo rozładunku. Statek wiezie kilka ładunków naraz (kilka wierszy `gosp_ladunki`), a suma ton ≤ ładowność.
- **Linia (wspólne rozkazy z OpenTTD):** `ttd_trasy.linia_id`. Kilka tras z tym samym planem i różnymi statkami. Edycja planu linii zmienia wszystkie, a rozliczenie się nie zmienia (każdy statek = jedna trasa). Rozwiązuje to „jeden statek na trasę” bez zmiany modelu rozliczenia.
- **Przewóz dla innych firm:** tryb `zlecenie` (8.2) plus kontrakt (część 4). Etap 1 może go uruchomić bez rynku kontraktów: zleceniodawca nadaje przewoźnikowi uprawnienie `magazyn` w swoim obiekcie A (część 2, 4.3) i rezerwację z `cel = 'transport'`.

### 8.5. Koszty operacyjne i paliwo

| Koszt | Dziś | Projekt | Ocena |
|---|---|---|---|
| utrzymanie statku | `utrzymanie_kr_doba` z klasy, bonus Mechaniki, naliczane co dobę | bez zmian (pobiera część 4) | ISTNIEJE |
| pensje kapitanów, najem | `ttd_koszty_doby` | bez zmian | ISTNIEJE |
| paliwo | wliczone w utrzymanie | **osobny koszt kursu w tonach paliwa kupionych na rynku A** (8.5.1) | NOWE (etap 2) |
| opłaty portowe | brak | stawka planety za przeładunek (część 4: podatki planety) | punkt styku |
| składowanie w cudzym obiekcie | brak | stawka zarządcy obiektu kr/t/dobę (część 4) | punkt styku |

**8.5.1. Paliwo (etap 2) *[kalibracja]*:**

```
paliwo_t = 0,02 × ladownosc_t^0,6 × (2 + pc / 100) × (2 / hipernapęd)^0,5      na jeden lot
```

Kupowane po cenie sprzedaży towaru `paliwo` na rynku A w chwili startu lotu, jako zakup z drenażem zapasu (popyt na paliwo w portach!). Utrzymanie klas obniżamy wtedy o średni dzisiejszy udział paliwa (ok. 30%), żeby koszt całkowity się nie zmienił. Przykład: kontenerowiec, 1 200 pc, hipernapęd 2: 0,02 × 6000^0,6 × 14 × 1 = 0,02 × 185,6 × 14 = **52 t** paliwa na lot. Przy cenie bazowej paliwa z migracji 050 to rząd kilkunastu tysięcy kr na kurs. **Do sprawdzenia przy wdrożeniu**: cenę paliwa trzeba odczytać z danych i dobrać współczynnik 0,02 tak, żeby paliwo było ok. 30% dzisiejszego utrzymania.

### 8.5a. Magazyny firm (WDROŻONE, `api/ttd_magazyny.php`, migracja 185, SQL 110)

Firma buduje magazyn na dowolnej widocznej planecie, jeden na planetę: 500 t (40 tys. kr), 5 000 t (150 tys.), 50 000 t (800 tys.), 500 000 t (5 mln); utrzymanie 50 / 200 / 1 200 / 6 000 kr na dobę. Ceny budowy to wartości przy przeciętnych materiałach: na planecie mnoży je koszt permabetonu (40%), durastali (40%) i prefabrykatów (20%) z dowozem (`ttd_magazyn_materialy`: `cena_indeks` albo odległość do najbliższego producenta, razy kurs giełdowy i wydarzenia). Rozbudowa za różnicę ceny, rozbiórka pustego oddaje połowę dzisiejszej ceny. Trasa z `ttd_trasy.magazyn_strata` nie sprzedaje poniżej kosztu zakupu za tonę: część ładunku przeznaczona na rynek idzie do magazynu w porcie rozładunku, a czego nie zmieści, idzie na rynek. Zakup schodzi z rachunku od razu, a w wyniku kursu i finansach liczy się dopiero przy sprzedaży z magazynu. Wyprzedaż: najwyżej co godzinę świata, od ceny równej średniemu kosztowi zakupu i wybranemu zyskowi (0–10%), tylko tyle ton, żeby cena po dostawie nie spadła poniżej tego progu.

### 8.5b. Czarny rynek (WDROŻONE, `api/ttd_przemyt.php`, migracja 186, SQL 111)

Statek wozi zakazaną przesyłkę w skrytkach, obok zwykłego ładunku. Przesyłka należy do zleceniodawcy, więc firma nic nie kupuje: dostaje zapłatę za dostarczenie. Pojemność to `skrytki_t` klasy i dobudowa (15 000 kr za tonę, do 4% ładowni i 15 t). Zapłata zależy od rodzaju przesyłki, odległości, różnicy nadzoru Imperium między planetami i zaufania półświatka.

Kontrola celna przy rozładunku: 25% × nadzór planety × uwaga celników na ten rodzaj × podejrzenia wobec firmy, najwyżej 60%. Rozstrzyga ją stały rozkaz trasy i rzut EotE kapitana: liczyć na skrytki, dać łapówkę albo wyrzucić przesyłkę. Wpadka to utrata zapłaty, grzywna 3 × zapłata i odszkodowanie dla zleceniodawcy 1 × zapłata.

Reputacja firmy: podejrzenia Imperium (spadają o 1,5 na dobę; od 60 firma nie dostaje nowych kontraktów Imperialnych) i zaufanie półświatka (do +60 punktów procentowych zapłaty, do −40% ryzyka napadu piratów).

### 8.5c. Uszkodzenia i polisy (WDROŻONE, `api/ttd_polisy.php`, migracja 187, SQL 112)

Abordaż uszkadza statek: naprawa kosztuje 1–2% ceny klasy, po odpartym abordażu 0,5–1%. Trasa może mieć polisę na ładunek i na statek. Składka za kurs = ryzyko napadu × przeciętna strata przy stałym rozkazie × wartość × 1,3 × szkodowość firmy (0,8–3, z 60 dni) × napady przy porcie docelowym (1–2, z 30 dni). Odszkodowanie to 90% straty. Nowa polisa obejmuje kursy od następnego załadunku.

### 8.6. Ryzyko, opóźnienia, uszkodzenia, blokady (ROZBUDOWA `ttd_dostarczone`)

> **Wdrożone 20.12.2026 jako piraci** (`api/ttd_piraci.php`, migracja 183, SQL 106). Zamiast losowego incydentu w locie: napad tylko przy wyjściu z nadprzestrzeni na krawędzi systemu docelowego, gdy wywiad piratów zna godzinę przylotu dużego łupu. Ultimatum trwa godzinę świata (statek stoi, rozładunek dłuższy), gracz wydaje rozkaz (wyrzucić, targować się, przebić się), bez rozkazu kapitan ustępuje (żądanie 10–14%). Abordaż tylko po nieudanej próbie przebicia. Ochrona kontrwywiadowcza trasy: ryzyko ×0,1 za stałą opłatę od zawinięcia do portu (`ttd_kontrwywiad_port`: 20 kr + 200 kr × dzikość regionu × wpływy syndykatu), bez związku z wartością ładunku. `ttd_dostarczone` usunięte, napad planuje się na początku cyklu (`ttd_piraci_plan`). Opis niżej to pierwotny projekt.

Dzisiejszy hak `ttd_dostarczone($n, $statek, $ilosc, $tk)` dostaje treść. Wynik zależy **tylko** od trasy, cyklu i chwili (wymóg z komentarza w kodzie), bo losowanie idzie z ziarna jak `ttd_los` (ISTNIEJE):

```
ryzyko_lotu = r0 × (6 − min(bezp_A, bezp_B)) / 5 × (1 + 0,25 × skoki_przez_niebezpieczne) × W_wyd_ryzyko(t)
            × (1 − 0,08 × uzbrojenie_klasy) × (1 − 0,05 × ranga_kapitana)
r0 = 0,004 na lot      [kalibracja: przy bezpieczeństwie 1 ok. 2% lotów ma incydent]

los = ttd_los("ryzyko|trasa:<id>|cykl:<n>|noga:<k>", "incydent", 10000) / 10000
incydent, gdy los < ryzyko_lotu; jego rodzaj (drugi los):
  70% opóźnienie:    +U(2 h, 24 h) do przylotu, ładunek cały          → stan „opóźniony”
  25% uszkodzenie:   strata U(5%, 30%) ładunku (kruchy ×2, zywy ×2)  → ruch strata w ładunku
   5% utrata:        cały ładunek, statek wraca pusty                 → stan „utracony”
```

`skoki_przez_niebezpieczne` liczy się w etapie 1 jako 0. Wymaga to szlaków (etap późniejszy). Pole `uzbrojenie` z `TTD_KLASY` (dziś „przygotowane dla piratów”, nic nie zmienia) zaczyna działać.

Kto ponosi stratę: posiadacz ładunku (8.2). W trybie `zlecenie` odpowiedzialność przewoźnika i ubezpieczenie rozstrzyga kontrakt (część 4). Statek się nie niszczy (utrata statku to decyzja MG albo wydarzenie). Nie ma też zniszczenia „po cichu”: każda strata ma rekord (9.3) i wiersz `ttd_kursy.strata_t`.

**Blokada trasy:** planeta z `rynek_otwarty = 0` albo `sytuacja = 'blokada'`, albo blokada z części 4 (ISB, wydarzenie). Blokada odcina też import tła: w jej czasie zapas każdego towaru, którego planeta jest importerem, maleje w tempie importu netto `d = max(0, zuz_tla − prod_tla)` na dobę, z normalnym wygasaniem: `z(t) = −(d/λ)(1 − e^(−λt))`, `λ = ln 2 / 2 doby`. Na Kuat (ruda, zużycie 15 690 001 t/dobę) po 1 dobie blokady z = −45,27 mln × 0,2929 ≈ −13,3 mln t. To daje drożyznę bez osobnego mechanizmu. To samo wydarzenie ustawia `dostawa_mnoznik = 0` węzła energetycznego (część 2, 6.4.2), więc kryzys energetyczny przychodzi po wyczerpaniu zapasu paliwa węzła (4.6). Skutki dla transportu:
- start cyklu na zablokowanej planecie nie rusza; trasa przechodzi w stan „oczekujący” z komunikatem;
- ładunek w drodze do zablokowanej planety czeka na orbicie („oczekuje na rozładunek”, 9.3) do zniesienia blokady albo do decyzji gracza („zawróć”: rozładunek w porcie wylotu). Silnik sprawdza blokadę przy każdym zdarzeniu (granica: początek i koniec blokady to zdarzenia rodzaju 2).

### 8.7. Terminale portu w rękach gracza (ROZBUDOWA; model terminali: część 2, 5.2 i 10.9)

Część 2 ustala model: port planety ma jakość 1–5 (`ttd_port_jakosc`, ISTNIEJE), a na planecie wyłania się tyle terminali, ile wynosi ta jakość (obiekty profilu `port`, klucz `P:port:i`, część 2, 4.5 i 10.9). Terminal kupuje się jak kopalnię. Nazwane porty i terminale tła (`port`, `terminal`) może ożywić MG. Właściciel terminalu dostaje opłaty portowe, a rozbudowa terminalu podnosi jakość portu planety. Ta część ustala, jak terminal działa w transporcie: kto płaci, ile i komu, oraz co znaczy przepustowość (część 2, 12.1 p. 13).

**Jakość jest jedna na planetę.** Tempo przeładunku i odprawa (`TTD_PORT_TEMPO`, `TTD_PORT_ODPRAWA`) zależą od jakości portu planety, tak jak dziś. Terminal nie ma własnej jakości. Jego rozbudowa podnosi jakość całego portu (część 2, 10.9; etap późniejszy), więc korzystają wszyscy przewoźnicy, a właściciel zarabia na większym ruchu.

**Udział terminalu w ruchu.** Terminal ma `gosp_obiekty.udzial` z podziału ziarnem jak w części 2 (4.5.3, n = jakość portu, Σ udziałów = 1). Każdy przeładunek, który nie wskazuje terminalu, trafia do terminalu wybranego deterministycznie: `ttd_los("port:<trasa>:<cykl>:<noga>:<zal|roz>")` z wagami udziałów. Przeładunek płaci **stawkę portową planety** × q (stawka: część 4). Opłata idzie do właściciela tego terminalu: `swiat` dla terminalu NPC, gracz albo firma dla terminalu w trybie `gra`. W oczekiwaniu właściciel dostaje więc `udzial × opłaty portowe planety`, bez żadnej tabeli i bez wyboru po stronie przewoźnika. Ruch NPC (krok C, 6.7) przy obecnym modelu nie płaci opłat, więc dochód terminalu zależy od ruchu graczy *[założenie; włączenie floty NPC to decyzja części 4]*.

**Własne nabrzeże (NOWE, opcjonalne).** Właściciel terminalu może prowadzić obsługę tras, które **wskazały** jego terminal (np. własna flota, partnerzy z umowy). Część 2 nie ma tabeli parametrów portu, więc ta tabela niczego nie dubluje:

```sql
ALTER TABLE ttd_trasy
  ADD COLUMN a_terminal_id INT UNSIGNED NULL COMMENT 'obiekt profilu port na A; NULL = przydział z udziałów (wyżej)',
  ADD COLUMN b_terminal_id INT UNSIGNED NULL,
  ADD CONSTRAINT fk_ttd_trasy_ate FOREIGN KEY (a_terminal_id) REFERENCES gosp_obiekty (id),
  ADD CONSTRAINT fk_ttd_trasy_bte FOREIGN KEY (b_terminal_id) REFERENCES gosp_obiekty (id);

-- Parametry obsługi tras wskazujących terminal; wiersz tylko dla terminali w trybie 'gra'.
CREATE TABLE gosp_terminale (
  obiekt_id INT UNSIGNED NOT NULL PRIMARY KEY COMMENT 'gosp_obiekty profilu port (część 2, 5.2)',
  oplata_kr_t DECIMAL(10,2) NOT NULL DEFAULT 0 COMMENT 'za tonę przeładunku tras wskazujących terminal; ≤ 3 × stawka planety',
  dostep ENUM('publiczny','umowy','wlasny') NOT NULL DEFAULT 'publiczny'
    COMMENT 'umowy = przewoźnicy z uprawnieniem; wlasny = tylko flota zarządcy',
  przepustowosc_t_doba DECIMAL(16,1) NOT NULL COMMENT 'z poziomu obiektu [kalibracja: 50 000 t × poziom]',
  zajete_t DECIMAL(16,1) NOT NULL DEFAULT 0 COMMENT 'zajęta przepustowość (maleje liniowo)',
  zajete_s BIGINT NULL,
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id)
) ENGINE=InnoDB;
```

| Cecha | Przydział z udziałów (domyślny) | Trasa wskazuje terminal gracza |
|---|---|---|
| jakość (tempo, odprawa) | jakość portu planety | jakość portu planety (ta sama) |
| przepustowość | bez limitu (jak dziś) | `przepustowosc_t_doba` terminalu |
| opłata | stawka planety, do właściciela wylosowanego terminalu | `oplata_kr_t` właściciela, najwyżej 3 × stawka planety *[kalibracja]*; własna flota płaci sobie, więc netto 0 |
| kto korzysta | każdy | według `dostep` |

**Przepustowość jak chłonność:** przeładunek q ton na wskazanym terminalu zajmuje `zajete_t`, a ono maleje liniowo o przepustowość na dobę. Gdy przy starcie załadunku albo rozładunku `zajete_t + q` przekracza dobę przepustowości, statek czeka: `czekanie = (zajete_t + q − przepustowosc) / przepustowosc × 86 400 s`. Czekanie dopisuje się do czasu portu tak jak dzisiejsze czekanie na towar w `ttd_czas_portu`. Kolejka wynika z chronologii zdarzeń (6.3), a zarządca nie ma ręcznej kolejki. Jego narzędzia to cena i `dostep`. Po co wskazywać terminal, skoro ma limit? Dla własnej floty (opłata netto 0) i dla partnerów, którym właściciel daje stawkę niższą niż planety.

**Pieniądze:** opłata to przepływ przewoźnik → właściciel terminalu w chwili końca przeładunku, z kluczem `port:<obiekt>:<trasa>:<cykl>:<noga>:<zal|roz>` (zbiorczo w oknie przy wysokim tempie). Księguje część 4.

**Wybór terminalu przez trasę:** gracz wybiera terminal w projektancie tras. Domyślny jest przydział z udziałów. Terminal, który zmienia `dostep` na niedostępny dla trasy albo wraca do NPC (tryb `wylonione`), przenosi ją na przydział z udziałów od najbliższego startu cyklu, z powiadomieniem.

**Stocznia gracza** to w rynku tylko węzeł odbioru metalu (`TTD_METALE`, część 2, 10.9). Sprzedaż statków ze stoczni gracza przez rynek statków (`ttd_swiat`) to część 4/5.

---

## 9. Czas podróży i stany transportu (rozdz. 16)

### 9.1. Algorytm czasu (ISTNIEJE + ROZBUDOWA)

```
lot_s = (2 × 1,5 h × bonus_pilotaz + skok) × 3600 × W_wyd_czas(t)            (W_wyd: część 4, dziś 1)
skok  = min(40, 3 + pc / 150) h × (hipernapęd / 2) × bonus_astronawigacja × m_szlaku
port  = (1 800 s × ODPRAWA[jakość] + q / (ładowanie_t_h × TEMPO[jakość]) × 3600) × bonus_ladunek
        + czekanie (rynek: brak towaru od ręki; obiekt: tryb 'pelny')
cykl  = port_A + lot + port_B + (port_B' + lot + port_A' z ładunkiem powrotnym | lot pusty)
```

`m_szlaku` (rodzaj trasy) = 1 w etapie 1. Szlaki hiperprzestrzenne (np. Perlemiański, Hydiański) jako mnożnik 0,8 to etap późniejszy (tabela szlaków z odcinkami). Przystanki i postoje wynikają z planu (8.4), wydarzenia i zagrożenia z `W_wyd_czas` i opóźnień losowych (8.6).

**Przykład — kontenerowiec Calus → Kuat, 1 200 pc, porty: Calus jakość 3, Kuat 5, kapitan bez bonusów, 6 000 t durastalu:**

| Etap | Wzór | Czas |
|---|---|---|
| załadunek Calus | 1 800 × 1,0 + 6 000 / (6 000 × 0,8) × 3 600 = 1 800 + 4 500 | 1 h 45 min |
| lot | 3 h + min(40, 3 + 8) × 2/2 = 3 + 11 | 14 h |
| rozładunek Kuat | 1 800 × 0,6 + 6 000 / (6 000 × 1,25) × 3 600 = 1 080 + 2 880 | 1 h 06 min |
| powrót pusty | lot | 14 h |
| **cykl** | | **30 h 51 min ≈ 1,29 doby** |

Ekonomia kursu (5.3): 23 760 kr różnicy cen − 3 500 × 1,29 = 4 500 kr utrzymania, czyli **ok. 19 260 kr na cykl**, ok. 15 000 kr na dobę.

### 9.2. Stany — trasa a ładunek

Zadanie wymaga dziewięciu stanów. Część dotyczy **trasy** (statku w planie), a część **ładunku**. Oddzielamy je, bo trasa ma stan przez cały czas, a ładunek tylko od załadunku do rozładunku:

| Stan z zadania | Czego dotyczy | Odwzorowanie | Ocena |
|---|---|---|---|
| zaplanowany | trasa | `ttd_trasy.status = 'szkic'`; ładunek: wiersz `zaplanowany` dla dostawy NPC i zleceń (część 4) | ISTNIEJE / NOWE |
| oczekujący | trasa i ładunek | trasa aktywna, statek dolatuje do A (`dolot_*`) albo czeka na towar (czekanie, tryb `pelny`) albo na zniesienie blokady | ISTNIEJE (dolot, czekanie) + NOWE (blokada) |
| załadunek | ładunek | między S a S + L: rezerwacja w obiekcie albo zakup w toku | NOWE (rekord) |
| w podróży | ładunek | między S + L a przylotem | NOWE (rekord; dziś wynika z cyklu) |
| oczekujący na rozładunek | ładunek | cel nie przyjmuje: obiekt pełny, chłonność wyczerpana przy `nadmiar = 'czekaj'`, odbiorcy frachtu nie płacą (`zatrzymaj_po = 'zaplata'`, ISTNIEJE), blokada | ISTNIEJE (zapłata) + NOWE |
| zakończony | ładunek | rozładowany w całości | NOWE |
| opóźniony | ładunek | incydent (8.6) albo wydarzenie przesunęło przylot; flaga obok stanu „w podróży” | NOWE |
| anulowany | ładunek | gracz usunął albo zatrzymał trasę przed załadunkiem; zlecenie odwołane; rezerwacja zwolniona | NOWE |
| utracony | ładunek | incydent 8.6, wydarzenie, MG | NOWE |

Trasa zachowuje dzisiejsze `status` (szkic/aktywna/wstrzymana) i `zatrzymaj_po`. Nie mnożymy jej stanów, bo istniejący kod i mapa (`mapa_ttd.js`) już na nich działają.

### 9.3. Ładunek w drodze — rekord (NOWE, punkt 12.1.3 części 2)

```sql
CREATE TABLE gosp_ladunki (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rodzaj ENUM('trasa','npc_dostawa') NOT NULL,
  trasa_id BIGINT UNSIGNED NULL,
  noga TINYINT UNSIGNED NULL,
  cykl INT UNSIGNED NULL COMMENT 'ttd_trasy.cykl w chwili załadunku',
  przewoznik_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  przewoznik_id VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL COMMENT 'czyj jest towar w drodze',
  posiadacz_id VARCHAR(40) NOT NULL,
  towar VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL COMMENT 'załadowano, w jednostce towaru',
  masa_t DECIMAL(16,3) NOT NULL,
  z_planeta_id INT UNSIGNED NOT NULL, z_obiekt_id INT UNSIGNED NULL,
  do_planeta_id INT UNSIGNED NOT NULL, do_obiekt_id INT UNSIGNED NULL COMMENT 'NULL = rynek planety',
  stan ENUM('zaplanowany','oczekujacy','zaladunek','w_podrozy','oczekuje_rozladunku','zakonczony','anulowany','utracony') NOT NULL,
  opozniony TINYINT(1) NOT NULL DEFAULT 0,
  zaladunek_od_s BIGINT NULL, zaladowano_s BIGINT NULL,
  przylot_plan_s BIGINT NULL COMMENT 'z opóźnieniem — zdarzenie rozładunku w kopcu (6.3)',
  opoznienie_s INT UNSIGNED NOT NULL DEFAULT 0,
  rozladowano_s BIGINT NULL,
  dostarczono DECIMAL(18,3) NOT NULL DEFAULT 0,
  strata DECIMAL(18,3) NOT NULL DEFAULT 0,
  strata_powod VARCHAR(120) NOT NULL DEFAULT '',
  koszt_kr BIGINT NULL COMMENT 'zakup ładunku (handel) albo zapłata NPC — tylko informacyjnie; pieniądze w księdze',
  rezerwacja_id BIGINT UNSIGNED NULL COMMENT 'źródło w obiekcie (część 2)',
  zlecenie_id VARCHAR(64) NULL COMMENT 'kontrakt — część 4',
  op VARCHAR(64) NOT NULL COMMENT 'ld:<trasa>:<cykl>:<noga> albo npc:<planeta>:<klucz polecenia>',
  UNIQUE KEY uq_gosp_ladunki_op (op),
  KEY ix_gosp_ladunki_zdarzenie (stan, przylot_plan_s),
  KEY ix_gosp_ladunki_trasa (trasa_id, noga, stan),
  KEY ix_gosp_ladunki_cel (do_obiekt_id, stan),
  KEY ix_gosp_ladunki_posiadacz (posiadacz_rodzaj, posiadacz_id, stan),
  CONSTRAINT ck_gosp_ladunki CHECK (ilosc > 0 AND dostarczono >= 0 AND strata >= 0 AND dostarczono + strata <= ilosc),
  FOREIGN KEY (trasa_id) REFERENCES ttd_trasy (id) ON DELETE SET NULL,
  FOREIGN KEY (towar) REFERENCES gosp_towary (kod),
  FOREIGN KEY (posiadacz_rodzaj, posiadacz_id) REFERENCES gosp_podmioty (rodzaj, id),
  FOREIGN KEY (przewoznik_rodzaj, przewoznik_id) REFERENCES gosp_podmioty (rodzaj, id)
) ENGINE=InnoDB;
```

**Jednoznaczne przypisanie towaru.** Towar jest zawsze w dokładnie jednym miejscu:
- w magazynie obiektu (`gosp_stany`);
- w ładunku (`gosp_ladunki`, `ilosc − dostarczono − strata`);
- na rynku (zapas tła);
- w rezerwie NPC.

Przejścia między nimi zachodzą w jednej transakcji: wydanie z obiektu i `INSERT` ładunku razem, rozładunek i przyjęcie razem. `ON DELETE SET NULL` na trasie: usunięcie trasy nie kasuje ładunku w drodze. Dziś `ttd_kursy` ma `ON DELETE CASCADE`, co przy ładunkach z obiektów zgubiłoby towar. Usunięcie trasy z ładunkiem w drodze dowozi go do celu albo jest odrzucane (wybór w poleceniu).

**Kiedy rekord powstaje — rzadkie zapisy.** Rekord istnieje dla każdego ładunku, który **w chwili zapisu rozliczenia** jest między załadunkiem a rozładunkiem, a także dla każdego ładunku z obiektem, zleceniem albo NPC. Kursy rynek ↔ rynek, które zaczęły się i skończyły w obrębie jednego przebiegu pętli (x3600), nie tworzą wierszy. Ich ślad to `ttd_kursy` (zbiorczo), a towar nie przechodził przez żaden magazyn. Przy x1 prawie każdy kurs ma swój wiersz (1 INSERT i 1 UPDATE na kurs), co przy kilkudziesięciu trasach jest bez znaczenia. Wiersze `zakonczony`/`anulowany` przycina krok `gosp_archiwum` po 7 dobach świata, a `utracony` i z `opozniony = 1` po 90 dobach *[kalibracja]*.

**Podgląd bez zapisu.** Stan „teraz” liczy się z wiersza i czasu: `w_podrozy` przechodzi w `oczekuje_rozladunku` w chwili `przylot_plan_s` bez zapisu, tak jak podgląd obiektów w części 2. Mapa (`ttd_statki_w_locie`) może brać pozycję statku z rekordu zamiast odtwarzać ją z cyklu.

**Nadmiar przy rozładunku** (reguła `nadmiar` trasy; ładunki NPC zawsze `czekaj`):

| `nadmiar` | Obiekt B pełny albo chłonność B wyczerpana |
|---|---|
| `rynek` (domyślnie) | reszta sprzedana na rynku B w granicach chłonności (tylko gdy posiadacz = przewoźnik, tryb `handel`/`przewoz`); co się nie zmieści — jak `czekaj` |
| `npc_skup` | reszta do skupu NPC (7.3) w granicach jego limitów i budżetu; co się nie zmieści — jak `czekaj` |
| `czekaj` | stan `oczekuje_rozladunku`, statek stoi; zdarzenie „spróbuj ponownie” co 6 h świata albo przy zdarzeniu wydania z obiektu B; po 3 dobach powiadomienie gracza *[kalibracja]* |

Statek z ładunkiem w stanie `oczekuje_rozladunku` nie zaczyna nowego cyklu, tak jak dziś przy czekaniu na zapłatę frachtu.

### 9.4. Przejścia stanów

```
           (szkic trasy)                         (start cyklu S)
 zaplanowany ───────────► oczekujacy ────────────────► zaladunek ──(S+L, wydanie/zakup)──► w_podrozy
     │                        │  brak towaru, blokada        │                                │ (+opóźnienie: opozniony=1)
     │ anuluj                 │ anuluj                       │ anuluj (rezerwacja zwolniona)  │ incydent 5%
     ▼                        ▼                              ▼                                ▼
  anulowany               anulowany                      anulowany                         utracony
                                                                                              │ przylot
                               ┌──────────── cel nie przyjmuje (pełny, blokada, zapłata) ◄────┤
                               ▼                                                              ▼
                     oczekuje_rozladunku ──(miejsce / zniesienie / nadmiar)──────────► zakonczony
```

Każde przejście to zdarzenie w kopcu (6.3), więc wykonuje się w swojej chwili, niezależnie od chwili rozliczenia.

---

## 10. Węzły i łańcuchy dostaw (rozdz. 17)

### 10.1. Węzły = obiekty części 2 + rynek planety

| Węzeł z zadania | Czym jest | Co robi w łańcuchu |
|---|---|---|
| źródło | `kopalnia`, `wydobycie_gazu` (część 2) | urobek w strefie `wy`; trasy odbierają (`handel`/`przewoz`) |
| magazyn | `magazyn` (jedna strefa, posiadacze wielu firm) | bufor między taktem produkcji a taktem statków; składowanie na zlecenie |
| stacja przeładunkowa | `port` (tło albo gracz, 8.7) albo `magazyn` gracza na planecie węzłowej | rozładunek z jednej trasy i załadunek na drugą bez zmiany posiadacza; łączy linie krótkie z dalekimi |
| fabryka, huta | `huta`, `fabryka`, `przetwornia`, `kompleks` | przyjmuje nakłady (`we`), wydaje wyroby (`wy`) |
| elektrownia | węzeł energetyczny planety (`gosp_energia`) i elektrownie graczy (profil `elektrownia`, część 2, 5.2 i 6.4.4) | odbiorca paliwa: tło przez rozładunek na rynek (4.6), elektrownia gracza przez swój magazyn `we`; od nich zależy E planety |
| stocznia | dziś `ttd_swiat.st[]` (ISTNIEJE); obiekt `stocznia` tła albo gracza z magazynem metalu (część 2, 10.9) | dostawa metalu na planetę stoczni zasila budowę statków |
| odbiorca końcowy | rynek planety (zużycie tła), `baza_wojskowa`, `centrum_handlowe`, kontrakt (część 4) | towar znika z obiegu graczy |

Rynek planety jest węzłem zawsze dostępnym: źródłem (zakup) i odbiorcą (sprzedaż) z ograniczeniem chłonności.

### 10.2. Przemieszczanie między węzłami

Trasa łączy dwa węzły. Łańcuch to ciąg tras, w którym wyjście jednej jest wejściem następnej. Między nimi towar leży w magazynie węzła, więc trasy nie muszą być zsynchronizowane. Tak jak w OpenTTD przystanek buforuje ładunek. Nic nowego w danych: łańcuch istnieje przez to, że trasa 1 ma `b_obiekt_id = X`, a trasa 2 `a_obiekt_id = X`. Widok „łańcuch” w UI (część 5) składa go z tras po obiektach.

### 10.3. Automatyczne zaopatrzenie

`ilosc_auto = 1` na trasie z obiektem B: przy starcie cyklu ilość = `min(ładowność, zapotrzebowanie_B × czas_cyklu + niedobór do min_zapas_B − w drodze do B)`, nie mniej niż 10% ładowności. Zapotrzebowanie liczy część 2 (10.5). Trasa nie wozi więcej, niż huta przerobi, i reaguje na zmianę kolejki bez polecenia gracza.

**Zlecenia stałe obiektu** (sprzedaż i zakup loco na rynku planety, telefon: „sprzedawaj nadwyżkę”):

```sql
CREATE TABLE gosp_zlecenia (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  obiekt_id INT UNSIGNED NOT NULL,
  strefa ENUM('we','wy') NOT NULL,
  towar VARCHAR(40) NOT NULL,
  posiadacz_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  posiadacz_id VARCHAR(40) NOT NULL,
  strona ENUM('sprzedaz','kupno') NOT NULL,
  tryb ENUM('nadwyzka','do_poziomu') NOT NULL COMMENT 'sprzedaz: wszystko ponad min_zapas | kupno: do zadanego stanu',
  poziom DECIMAL(18,3) NULL COMMENT 'do_poziomu: docelowy stan',
  cena_graniczna_kr_t DECIMAL(12,2) NULL COMMENT 'sprzedaz: nie taniej niż; kupno: nie drożej niż',
  npc TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = dopuść NPC skup/dostawcę po wyczerpaniu rynku',
  okres_s INT UNSIGNED NOT NULL DEFAULT 21600 COMMENT 'co ile; w praktyce max(okres_s, okno_s)',
  nastepne_s BIGINT NOT NULL,
  status ENUM('aktywne','wstrzymane','usuniete') NOT NULL DEFAULT 'aktywne',
  klucz VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_gosp_zlecenia_klucz (klucz),
  KEY ix_gosp_zlecenia_zdarzenie (status, nastepne_s),
  FOREIGN KEY (obiekt_id) REFERENCES gosp_obiekty (id),
  FOREIGN KEY (posiadacz_rodzaj, posiadacz_id) REFERENCES gosp_podmioty (rodzaj, id)
) ENGINE=InnoDB;
```

Każde wykonanie to zdarzenie rodzaju 6 (6.3) z kluczem `op = 'zl:<id>:<nastepne_s>'`. Przy wysokim tempie `okres_s` rośnie do okna (6.5), więc zapisów jest tyle, ile okien.

### 10.4. Dlaczego sprawna logistyka zarabia więcej niż handel

Cztery mechanizmy, każdy z liczbą:

1. **Chłonność loco.** Kopalnia rudy na Talay (55 000 t/dobę: W0 = 40 000 t × jakość 1,1 × wydajność poziomu 2 (1,25), przykład z części 2, 9.5) sprzeda na miejscu 14 765 t/dobę po ok. 39,4 kr/t, czyli ok. 582 000 kr/dobę. Reszta (40 235 t) przez skup NPC poszłaby po ok. 26 kr/t, i to tylko do wyczerpania budżetu. Wywieziona trasami na Kuat, gdzie chłonność to 1,57 mln t/dobę, idzie po ok. 40,8 kr/t. Logistyka podwaja sprzedaż kopalni.
2. **Wartość dodana łańcucha.** Ruda i węgiel dowiezione do własnej huty (`przewoz`): 5 000 t rudy (197 000 kr) + 2 000 t węgla (60 000 kr) dają 2 880 t durastalu (ok. 1 000 000 kr na rynku importera). Łańcuch kopalnia → huta → Kuat zamienia 1,55 kr/t marży transportu rudy na ok. 250 kr/t wartości dodanej na tonie wyrobu. Bez transportu huta stoi (część 2, 10.6).
3. **Przewaga nad NPC.** Gracz-przewoźnik dostarcza o 30–50% taniej i szybciej niż dostawca ostatniej szansy (7.4), więc odbiorcy w łańcuchu (huty i fabryki innych graczy) zawsze wolą przewoźnika.
4. **Kontrakty i subwencje** (część 4): stała dostawa ma cenę kontraktową i dopłaty za tonę dowiezioną (np. 15 kr/t za metal na Kuat). Ta dopłata to wielokrotność marży rynkowej rudy.

Kopalnia gracza nie jest dodatkową podażą. To jeden z obiektów wyłonionych z produkcji planety (część 2, 4.5.3: `typowa_doba` 40 000 t, udziały ok. 0,6–5%). Na Talay (2 953 000 t/dobę) to ok. 74 kopalnie po 15–150 tys. t/dobę, a przykład 55 000 t jest typowy. Liczby niżej pozostają więc w mocy. Zmienia się tylko interpretacja: gracz przejmuje urobek, który dotąd wywoziły linie tła, i to on musi go teraz wywieźć.

**Problem skali do kalibracji (sygnał dla części 4).** Przy dzisiejszych cenach i W0 z części 2 kopalnia rudy przynosi ok. 580 000 kr/dobę przy utrzymaniu 6 000 kr/dobę. Kontenerowiec zarabia ok. 15 000 kr/dobę. Wydobycie jest więc ok. 40 razy bardziej dochodowe niż transport, a to odwraca intencję zadania. Rekomendacja: **opłata wydobywcza** (royalty) dla właściciela złoża albo Imperium, w kr/t urobku, rzędu 50–70% ceny bazowej surowca, pobierana przez część 4 w chwili wydobycia (ruch `wydobycie`). Do tego licencja na złoże. Ta część ustawia ceny i chłonność; stawkę opłaty i koszty obiektów kalibruje część 4. Nie zmieniamy podziału z części 2 (4.5.3), który zastąpił założenie O5.

### 10.5. Paliwo jako strumień transportu

Paliwa elektrowni (4.6) to pierwszy towar, którego brak ma skutek poza ceną: dławi obiekty i produkcję całej planety. Projekt robi z tego czytelny strumień:
- **mapa i telefon** pokazują E planety oraz zapas paliwa węzła w dobach jego zużycia (`zapas(t)` z 4.6), a planety z E < 1 albo z `brak_zapasu > 0` są wyróżnione w zakładce Transport;
- **zapotrzebowanie elektrowni gracza** wchodzi do automatycznego zaopatrzenia (10.3) jak nakłady huty;
- **cena** paliwa elektrowni rośnie z `W_energia` (do ×2,5), więc przy kryzysie kurs paliwa jest wielokrotnie bardziej opłacalny niż zwykły (przykład w 4.6);
- **elektrownia gracza bez paliwa** znika z mocy C węzła (część 2, 6.4.4), obniża E całej planety, a przez to moc obiektów innych graczy. Zaopatrzenie elektrowni jest więc usługą, za którą inni zarządcy chętnie zapłacą (kontrakt, część 4);
- **NPC dostawca** dla paliwa elektrowni planety ma podwójny limit (4.6), ale cenę ≥ 1,30 × ref, więc przewoźnik i tak wygrywa.

---

## 11. Wygaszenie `handel.php` i magazynu firm (punkt 12.1.8 części 2)

| Krok | Co | Ocena |
|---|---|---|
| 1 | `firma` (GET): `handel_ceny_dnia()` zastąpione `rynek_kwotuj()` dla planet z katalogu firmy. Ceny w aplikacji Firma = ceny mapy | ROZBUDOWA `firmy.php` |
| 2 | `firma_operacja szlak_zapisz/szlak_zglos`: odmowa nowych szlaków z komunikatem „Szlaki zastąpił transport galaktyczny (mapa → Transport)” | ROZBUDOWA |
| 3 | `handel_automaty()` wyłączone (aktywne szlaki dostają status `wygaszony`, bez wypłat) | ROZBUDOWA |
| 4 | `firmy…dane.magazyn[]`: w prealfie **zerowany** przy wdrożeniu (ustalenie P3 dopuszcza zerowanie firm i sald). Jeśli MG chce zachować towar: jednorazowy skrypt zakłada obiekt `magazyn` (tryb `gra`, właściciel = firma) na planecie pozycji i przenosi ilości jako ruch `korekta_mg` | NOWE (skrypt opcjonalny) |
| 5 | Po jednym wydaniu bez zgłoszeń: usunięcie `api/handel.php`, akcji `szlak_*`, `mg_szlak_status`, `katalog.towary` (część 5, ze specu dokumentu) | usunięcie |

`katalog.planety[].specyfika` (mnożniki towaru na planecie) **nie** przechodzi do `gosp_rynek`. Tamte planety i ceny to inny, starszy model. Jeśli MG chce zachować konkretną specjalizację, robi to korektą rynku (13.1).

---

## 12. Pieniądze — punkty styku z częścią 4 (bez projektowania banku)

### 12.1. Przepływy, które tworzy ta część

| Przepływ | Strony (podmioty) | Chwila | Klucz operacji (idempotencja) |
|---|---|---|---|
| zakup ładunku (handel) | przewoźnik → rynek planety A | koniec załadunku | `k:<trasa>:<cykl>:<noga>:zakup` albo zbiorczo `kw:<trasa>:<noga>:<okno>:zakup` |
| sprzedaż ładunku (handel) | rynek B → przewoźnik | koniec rozładunku | `…:sprzedaz` |
| fracht | odbiorcy tła → przewoźnik | koniec rozładunku (dziś osobny wpis bez scalania — zostaje) | `…:fracht` |
| stawka zlecenia | zleceniodawca → przewoźnik | według kontraktu (rozładunek) | `zl:<zlecenie>:<ladunek>` |
| sprzedaż/zakup loco | rynek ↔ posiadacz | chwila polecenia albo zlecenia | `op` z `gosp_transakcje_rynku` |
| skup i dostawa NPC | `npc:rynek:<planeta>` ↔ podmiot | transakcja / zamówienie | `op` z `gosp_transakcje_rynku` |
| paliwo (etap 2) | przewoźnik → rynek A | start lotu | `…:paliwo` |
| opłaty portowe, składowanie | przewoźnik → planeta albo zarządca portu (8.7) / zarządca obiektu | koniec przeładunku / doba | `port:<obiekt>:<trasa>:<cykl>:<noga>:<zal\|roz>`; składowanie — część 4 |
| utrzymanie, pensje, odsetki | jak dziś (`ttd_koszty_doby`) | doba | część 4 |

**Rynek planety nie jest rachunkiem.** Zapłata rynkowi to wypływ z gospodarki graczy (pieniądz trafia do tła), a zapłata od rynku to wpływ. Część 4 rozstrzyga, czy ma to być jeden techniczny podmiot `('swiat','rynek')` dla bilansu emisji, czy osobne rachunki planet (podatki).

### 12.2. Saldo ≥ 0 a transport

- Na starcie przebiegu pętli (6.3) dla każdego przewoźnika pobiera się `dostepne = saldo + wolny limit linii kredytowej` (funkcja części 4). Dalej saldo liczy się w pamięci. Zakup ładunku wymaga `koszt ≤ dostepne`. Dzisiejsze zachowanie przy braku zostaje (ISTNIEJE): noga powrotna leci pusta, noga główna wstrzymuje trasę z alarmem.
- **Nie ma ujemnego salda z transportu.** Koszty stałe (utrzymanie) to sprawa części 4: najpierw linia kredytowa, potem zaległości. Ta część tylko nie kupuje ładunku, na który nie ma środków.
- Księgowanie jest **ostatnią blokadą** (6.6) i zapisuje się raz na przebieg: jedna operacja na (podmiot, rodzaj, okno) z kluczem z 12.1. Dzisiejsze scalanie `ttd_ksieguj` po czasie realnym (10 min) znika, bo okna są w czasie świata (R3 audytu).
- Subwencje (część 4) wypłaca się **za ładunek**, a nie za trasę ani za kurs: klucz `sub:<program>:<ladunek_id>` albo dla kursów zbiorczych `sub:<program>:<trasa>:<noga>:<okno>`. To rozwiązuje „ochronę przed wielokrotnym pobieraniem dopłat za ten sam towar” (rozdz. 20): ładunek ma UNIQUE `op`, a dostawa przyjęta do obiektu i potem znów wywieziona to inny ładunek, ale z tym samym towarem. Część 4 musi więc dodatkowo wykluczyć dopłatę do towaru, który wyjechał z obiektu docelowego programu w ciągu N dób (lista „do ustalenia”).

---

## 13. Działania MG

### 13.1. Akcje (NOWE)

| Akcja | Metoda | Co robi | Ślad |
|---|---|---|---|
| `mg_rynek` | GET | planeta: kwotowania wszystkich towarów, zapas, nasycenie, chłonność, NPC, ostatnie transakcje; zaległość rozliczeń (`gosp_rozliczenie`), ostatni cron (`swiat_kroki`) | — |
| `mg_rynek_korekta` | POST | trwała zmiana tła: `gosp_rynek.produkcja_t_doba`/`zuzycie_t_doba`/`cena_indeks` z powodem; działa od chwili zapisu | `gosp_rynek_korekty` |
| `mg_rynek_zapas` | POST | jednorazowe pchnięcie zapasu (+/− t) albo wyzerowanie: „interwencja” | `gosp_rynek_korekty` |
| `mg_planeta_zapisz` | POST | `gosp_planety`: bezpieczeństwo, sytuacja, rynek otwarty, NPC aktywny | `gosp_rynek_korekty` |
| `mg_npc_budzet` | POST | `mnoznik_mg`, doładowanie budżetu, wyzerowanie rezerw | `gosp_rynek_korekty` |
| `mg_ladunek` | POST | ręczna zmiana stanu ładunku: dostarcz teraz, utrata, anuluj (z powodem) | `gosp_rynek_korekty` + ruchy części 2 |
| `mg_przeplywy` | GET | przepływy towaru między planetami w oknie (z `ttd_kursy`, `gosp_transakcje_rynku`, `gosp_ladunki`), z filtrem towaru i podmiotu | — |

```sql
CREATE TABLE gosp_rynek_korekty (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  czas_s BIGINT NOT NULL,
  rodzaj ENUM('tlo','zapas','planeta','npc','ladunek') NOT NULL,
  planeta_id INT UNSIGNED NULL, towar VARCHAR(40) NULL, ladunek_id BIGINT UNSIGNED NULL,
  pole VARCHAR(40) NOT NULL,
  bylo VARCHAR(80) NOT NULL, jest VARCHAR(80) NOT NULL,
  kto_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  kto_id VARCHAR(40) NOT NULL,
  powod VARCHAR(300) NOT NULL,
  klucz VARCHAR(64) NOT NULL,
  UNIQUE KEY uq_gosp_rk_klucz (klucz),
  KEY ix_gosp_rk_planeta (planeta_id, czas_s)
) ENGINE=InnoDB;
```

Każda akcja MG, która zmienia rynek, jest **poleceniem** (rodzaj 1 w 6.3): najpierw rozlicza świat do teraz, a działa od teraz, nigdy wstecz. Wspólny dziennik działań MG dla całej gry ustala część 5. Ta tabela pokrywa obszar tej części, tak jak `gosp_obiekty_historia` w części 2.

**Korekta tła a migracje.** Dziś dane rynku zmieniają tylko migracje (audyt, mech. 31). Korekta MG zmienia ten sam wiersz `gosp_rynek`. Ryzyko: ponowne wykonanie migracji z danymi rynku nadpisze korektę. Reguła: migracje danych rynku używają `INSERT … ON DUPLICATE KEY UPDATE` tylko dla wierszy bez korekt (`WHERE NOT EXISTS` w `gosp_rynek_korekty`). Do zapisania w `SQL/README.md` przy wdrożeniu.

### 13.2. Czego MG nie robi

Nie ustawia ceny wprost. Cena zawsze wynika ze wzoru (5.3), a MG rusza wejścia: tło, zapas, wydarzenie (część 4). Dzięki temu nie ma „cen zamrożonych”, które psują wycenę kontraktów i PKB.

---

## 14. Przypadki brzegowe i testy

### 14.1. Przypadki brzegowe

| # | Przypadek | Oczekiwane zachowanie |
|---|---|---|
| R1 | Dwie trasy dostarczają ten sam towar na Kuat w odstępie 1 min; rozliczenie pierwsze dla trasy o wyższym id | Kopiec (6.3) wykonuje dostawy w kolejności czasu; trasa wcześniejsza dostaje wyższą cenę. Wynik jak przy rozliczaniu co minutę |
| R2 | Spóźnione `ttd_npc_zapas` z chwili wcześniejszej niż `czas_s` wiersza | Krok A (6.2): wkład dodany z wygaszeniem do `czas_s`; stan rynku jak przy kolejności chronologicznej |
| R3 | Zaległość 150 dób przy x3600, brak crona, gracz wysyła sprzedaż loco | Pierwsze żądanie nadrabia budżet; jeśli zostało, polecenie dostaje 503 z liczbą zaległych zdarzeń; po kolejnych krokach świata przechodzi. Żadnego zdarzenia nie wykonano poza kolejnością |
| R4 | Cron i żądanie gracza rozliczają równolegle | Blokada 0: drugie czeka, a potem widzi `rynek_do_s` = T i nie ma nic do zrobienia |
| R5 | Trasa z obiektu A, w którym gracz w tej samej chwili sprzedaje loco ten sam towar | Obie operacje biorą blokadę 0 i `FOR UPDATE` stanu; rezerwacja trasy (start cyklu) albo wcześniejsza sprzedaż — kto pierwszy w czasie; nigdy podwójne wydanie |
| R6 | Huta pełna, statek przylatuje z rudą, `nadmiar = 'czekaj'` | Przyjęcie częściowe, reszta na statku (`oczekuje_rozladunku`); cykl huty zwalnia miejsce, a zdarzenie wydania z huty budzi ładunek (6 h najpóźniej) |
| R7 | Trasa usunięta z ładunkiem w drodze | Wybór w poleceniu: „dowieź i zakończ” (ładunek dalej w kopcu, `trasa_id` NULL po usunięciu) albo odmowa; nigdy kasowanie towaru |
| R8 | Utrata ładunku z rezerwacji zleceniodawcy | Ruch wydania już był przy załadunku, więc strata dotyczy ładunku (posiadacz = zleceniodawca); kontrakt (część 4) dostaje zdarzenie `ladunek_utracony` |
| R9 | NPC skup przy pustym budżecie | q = 0, reszta wraca według `nadmiar` (statek czeka albo towar zostaje w obiekcie); komunikat „skup planety wyczerpał budżet, odnowa ok. N h” |
| R10 | Dostawca NPC: dwa zamówienia ponad limit dobowy w jednej sekundzie | Blokada 0 i wiersz rezerwy; drugie dostaje resztę limitu albo odmowę; cena rośnie z `u` |
| R11 | Gracz pompuje cenę zakupem, żeby podbić cenę skupu NPC | NPC liczy od referencyjnej (EMA 1 doba): godzinna pompa przesuwa ją o ok. 2,8% różnicy, a pompa kosztuje 2δ + drenaż |
| R12 | Planeta zablokowana w trakcie lotu | Zdarzenie początku blokady; ładunek przy przylocie przechodzi w `oczekuje_rozladunku`; koniec blokady to zdarzenie, które go budzi |
| R13 | Zmiana tempa x60 → x3600 w środku okna | Okno kursów się zmienia (nowe wiersze w nowych oknach), stany i sumy nie, bo zdarzenia liczy się w czasie świata |
| R14 | Pauza instancji | `czas_teraz()` stoi, kopiec pusty, nic się nie zapisuje |
| R15 | Towar o `masa_t ≠ 1` (np. astromechy w sztukach) | Ładowność w tonach: 6 000 t = 187 500 szt.; ceny w kr/t × masa; rezerwacje i stany w sztukach |
| R16 | Ładunek dla obiektu, który w czasie lotu został zajęty (ISB, część 2) | Przyjęcie dozwolone (towar zajęcia nie dotyczy, chyba że zajęcie obejmuje „wszystko”); w przeciwnym razie `oczekuje_rozladunku` + powiadomienie |
| R17 | Dzisiejsza trasa rynek ↔ rynek po wdrożeniu | Kolumny domyślne: zachowanie jak dziś, poza: δ (z kompensacją marży), zakup w chwili załadunku, chłonność B |
| R18 | Rozładunek 6 000 t paliwa elektrowni, gdy węzeł ma wolne 2 000 t | 2 000 t do `gosp_energia.zapas_t` (rozliczenie węzła do chwili rozładunku, nowy odcinek E), 4 000 t na rynek z chłonnością skupu; cena ta sama dla całego ładunku (4.6) |
| R19 | Terminal wskazany przez trasę wraca do NPC albo zmienia `dostep` w czasie lotu | Przeładunek w toku kończy się na starych warunkach; od najbliższego startu cyklu trasa korzysta z przydziału z udziałów (8.7), z powiadomieniem |

### 14.2. Testy (czyste funkcje, do `narzedzia/` jak `narzedzia/mostek/test_silnik.py`)

| Test | Sprawdza |
|---|---|
| T1 Kolejność zapasu | 100 dostaw w losowej kolejności daje ten sam `zapas` co w kolejności czasu (krok A), z dokładnością 0,1 t |
| T2 Chronologia | dwie trasy na wspólnym rynku: rozliczenie 0 → 10 dób jednym wywołaniem = 14 400 wywołań co minutę (zapas, tony i kwoty identyczne co do 1 kr na okno) |
| T3 Budżet i watermark | przerwanie po k zdarzeniach i dokończenie daje wynik jak jeden przebieg |
| T4 Ceny | przykład 5.3: 348,21 / 352,17 i 23 760 kr; ruda 39,42 / 40,97 |
| T5 Chłonność | Talay: 14 765 t przyjęte, reszta odrzucona; zwolnienie liniowe w ciągu doby |
| T6 NPC skup | przykład 7.3: 530 950 kr; budżet 469 050 kr; nigdy P > B; nigdy cena > 0,70 ref |
| T7 NPC dostawca | cena ≥ 1,30 ref; czas importu z odległości; limit dobowy |
| T8 Czas kursu | przykład 9.1: 30 h 51 min |
| T9 Ryzyko | ten sam (trasa, cykl, noga) zawsze ten sam incydent; częstość przy r0 i bezpieczeństwie 1 ≈ 2% na 10 000 losowań |
| T10 Bilans towaru | dla każdego towaru: Σ zmian stanów obiektów + Σ ładunków w drodze + Σ strat = Σ wydobycia i produkcji − Σ sprzedaży na rynek + Σ zakupów z rynku (część 2, 11.3 rozszerzony o ładunki) |
| T11 Idempotencja | powtórzenie przebiegu tego samego okna po wycofanej transakcji: te same klucze `op`, zero duplikatów w `ttd_kursy` (UNIQUE okna) i `gosp_transakcje_rynku` |
| T12 Zbiorczość | x3600: liczba wierszy `ttd_kursy` na trasę ≤ 1 na 60 h świata; sumy jak w T2 |
| T13 Energia | przykład 4.6 (Kuat, `dostawa_mnoznik = 0,5`): `N` = 12 000 t/dobę od chwili 0; po 30 dobach `W_energia` = 1,25; po 60 dobach E = 0,5, E_przemysl = 0,655, E_cywile = 0 (z odcinka części 2), `prod_tla` × 0,655, zużycie żywności × 0,5 i `W_energia` = 2,0; rozładunek 6 000 t paliwa zwiększa zapas węzła, a nie `ttd_zapasy`, i daje nowy odcinek E od chwili rozładunku; wynik niezależny od chwili wywołania |
| T14 Obiekty z tła | przed przejęciem i przy E = 1 `prod_tla = prod × (1 + rozwój)`, a ceny jak dziś (towary wydobywane: przy `wahania` = 1, w grze ±0,1 marży); po wyczerpaniu kopalni gracza `prod_tla` wraca do tej wartości dokładnie w `udzial_do_s`; przejęcie huty zmniejsza `zuz_tla` rudy o `nakład_nom`, a kopalni tylko `prod_tla`; po przejęciu i sprzedaży całego urobku na miejscu zapas wraca do stanu bez przejęcia |
| T15 Terminale | przydział z udziałów: ten sam przeładunek zawsze w tym samym terminalu (`ttd_los`), a na 10 000 przeładunków udziały terminali zgodne z `udzial` (±2 pkt proc.); trasa wskazująca terminal — przepustowość: kolejne przeładunki czekają zgodnie ze wzorem 8.7; opłata ≤ 3 × stawka planety; `dostep = 'wlasny'` odrzuca cudze trasy |

Test spójności z bazą (`mg_zaklad_spojnosc` z części 2) dostaje punkt „ładunki”: `ilosc − dostarczono − strata ≥ 0`, brak ładunku w stanie `w_podrozy` z `przylot_plan_s < rynek_do_s` (zaległe zdarzenie, którego pętla nie wzięła).

---

## 15. Zgodność wstecz, migracje, etapy

### 15.1. Migracje (numery nada wdrożenie; każda w `SQL/hololink` i `SQL/hololink_i1`)

1. `gosp_planety`; `gosp_rynek.planeta_id`; `ttd_zapasy` + kolumny (5.4); `ttd_chlonnosc.planeta_id`;
2. `gosp_rozliczenie` (wiersz 1 z `rynek_do_s = najstarszy start_s aktywnych tras` albo teraz);
3. `ttd_kursy` + kolumny, uzupełnienie `okno_s = koniec_s`, UNIQUE. **Uwaga:** stare wiersze mogą mieć duplikaty (`trasa_id`, `koniec_s`), bo dziś nie ma UNIQUE. Migracja najpierw scala duplikaty (sumy) albo w prealfie czyści `ttd_kursy` (ustalenie P3);
4. `ttd_trasy` + kolumny (8.2); `przewoznik_id = firma_id` dla istniejących;
5. `gosp_ladunki`, `gosp_transakcje_rynku`, `gosp_zlecenia`;
6. `gosp_npc_budzety`, `gosp_npc_rezerwy`;
7. `gosp_rynek_korekty`;
8. `gosp_terminale`, `ttd_trasy.a_terminal_id`/`b_terminal_id` (po migracji kolumn `gosp_obiekty` z części 2, 4.2, i po `gosp_energia`, `gosp_energia_odcinki` z części 2, 13 p. 10). Ta część nie zakłada własnych tabel energii.

Wszystkie są bezpieczne do ponownego wykonania (`information_schema`, `IF NOT EXISTS`, jak 106 i 138). Zależą od migracji części 2 (`gosp_podmioty`, `gosp_obiekty` rozbudowane, `gosp_stany`).

**Wycofanie:** tabele 2, 5–7 są nowe (`DROP` w odwrotnej kolejności). Kolumny w `ttd_trasy`, `ttd_kursy`, `ttd_zapasy`, `gosp_rynek` mają wartości domyślne, a stary kod ich nie czyta, więc mogą zostać. Wyjątek: `ttd_trasy.tryb` jako ENUM z nowymi wartościami. Przed cofnięciem trzeba zmienić trasy `przewoz`/`zlecenie` na `handel` albo je usunąć (skrypt w pakiecie wycofania).

### 15.2. Etapy (wpięcie w plan rozdz. 36)

| Etap (rozdz. 36) | Zakres tej części | Kryterium ukończenia | Zależy od |
|---|---|---|---|
| 6. Transport 1:1 — krok A | 6.2 (zapas liniowy, NPC, chłonność rozwoju) | T1; brak zmian zachowania tras poza stanem rynku | — (można od razu, jedna funkcja) |
| 6. Transport 1:1 — krok B | 6.3–6.6, `gosp_rozliczenie`, `ttd_kursy` zbiorcze, zakup w chwili załadunku | T2, T3, T11, T12 | krok A |
| 7. Dynamiczne ceny | 5 (kwotowanie, δ + kompensacja marży, referencyjna, mapa = transport), 4.3 (chłonność), 3 (`gosp_planety`) | T4, T5; `publ_rynek` = `ttd_ceny_nogi` dla q = 0 | krok B (referencyjna liczona chronologicznie) |
| 6. Transport — obiekty | 8.2, 9.3–9.4, 10.3 (trasy z obiektami, ładunki w drodze, zlecenia stałe) | T10; łańcuch kopalnia → huta → rynek w testach części 5 | etapy 3–4 części 2 |
| 8. NPC | 7 | T6, T7; panel MG NPC | etap 7 |
| 7. Dynamiczne ceny — tło i energia | 4.5 (`gosp_produkcja_tla`, `gosp_zuzycie_tla`), 4.6 (E i zapas węzła w cenach, dostawy paliwa do węzła), blokada jako odcięcie importu | T13, T14 | etap 7 + obiekty wyłonione (część 2, 4.5) i `gosp_energia` (część 2, 6.4) |
| 6. Transport — terminale | 8.7 (przydział z udziałów, `gosp_terminale`, `a_terminal_id`/`b_terminal_id`) | T15 | terminale wyłonione (część 2, 5.2 i 10.9), stawka portowa (część 4) |
| 6. Transport — ryzyko | 8.6, 9.2 (opóźnienia, utraty) | T9 | ładunki w drodze |
| później | 8.4 (przystanki, linie), 8.5.1 (paliwo), 6.7 (NPC na osi), szlaki | — | część 5 (migracja `ttd_swiat`) |
| porządek | 11 (wygaszenie `handel.php`) | brak wywołań `handel_*` | etap 7 |

---

## 16. Do ustalenia w części 4

1. **Interfejs księgi dla rozliczeń zbiorczych:** `ksiega_dostepne(podmiot)` (saldo + wolny limit) czytane na starcie pętli i `ksiega_ksieguj(op, z, do, kwota, rodzaj, tytul, czas_s)` z kluczami z 12.1. Księga jako ostatnia blokada (6.6).
2. **Rynek planety i NPC jako strony księgi:** jeden techniczny podmiot (`swiat:rynek`) czy rachunki planet (podatki, cła)? Jak liczyć emisję i pochłanianie pieniądza przez rynek i NPC (7.6) w bilansie pieniądza.
3. **Opłata wydobywcza i kalibracja kosztów obiektów** wobec marż transportu (10.4): kopalnia zarabia dziś ok. 40 razy więcej niż statek.
4. **Mnożnik wydarzeń** `W_wyd(planeta, towar, t)` dla ceny (5.3), czasu (9.1) i ryzyka (8.6), z listą chwil zmian jako zdarzeniami rodzaju 2 (6.3). Dziś wydarzenia mają dokładność doby (`Y-m-d`).
5. **Blokady i embarga ISB** jako źródło `rynek_otwarty`/`sytuacja` i zdarzeń początku/końca (8.6). Kto może blokować i z jakim skutkiem finansowym.
6. **Kontrakty przewozowe** (tryb `zlecenie`, `zlecenie_id`): odpowiedzialność za stratę, kary za opóźnienie (stan `opozniony` z `opoznienie_s`), ubezpieczenie.
7. **Subwencje za ładunek:** klucz `sub:<program>:<ladunek_id>` i wykluczenie towaru, który wraca w obieg (12.2).
8. **Cena kontraktowa:** potwierdzenie przedziału 0,5–2,0 × referencyjnej przy podpisaniu (ochrona przed praniem pieniędzy, 5.1).
9. **Podatki planety:** podatek obrotowy od transakcji z rynkiem (`gosp_transakcje_rynku`, `ttd_kursy`) i opłaty portowe; czy zmieniają cenę skupu i sprzedaży, czy są osobnym kosztem.
10. **Koszty stałe przewoźnika** (utrzymanie, pensje, odsetki): przejście z `ttd_koszty_doby` liczonych z bieżącej floty na okresy z chwilami zmian floty (audyt 4.3, wejście „bieżące”).
11. **PKB z przepływów:** usługi transportowe = przychód frachtu, stawki zleceń i marża handlu (`ttd_kursy`); bilans handlowy planety z `obrot_kupno_t`/`obrot_sprzedaz_t` (5.4) i `gosp_transakcje_rynku`.
12. **Energia:** taryfa za energię z elektrowni gracza (kto płaci: planeta, obiekty, Imperium), kto płaci za paliwo przyjęte przez węzeł energetyczny planety (4.6), dopłaty kryzysowe do dostaw paliwa przy E < 1 (subwencja „kryzysowa” z rozdz. 20) i czy brak energii zwalnia z części kosztów stałych obiektów.
13. **Terminale portu:** stawka portowa planety (płaci każdy przeładunek; górna granica opłaty własnego nabrzeża = 3 × stawka), księgowanie opłat do właściciela terminalu i czy ruch floty NPC też płaci (8.7; część 2, 10.9).
14. **Cena zakupu obiektu wyłonionego od NPC i cena odkupu** (kopalnia, huta, elektrownia, terminal, stocznia; część 2, 4.4, 4.5 i 12.2 p. 11). Propozycja części 2 do oceny: wartość ≈ W0 × cena referencyjna × 120 dób *[kalibracja]*, odkup przez NPC ok. 60–70% (jak skup ostatniej szansy, 7.3), limit udziałów jednego podmiotu w produkcji planety. Z tej części: cena referencyjna to EMA z 5.5, a dla terminalu, który nie ma towaru, W0 × ref trzeba zastąpić oczekiwanym dochodem z opłat (`udzial × opłaty portowe planety`, 8.7). Opłata wydobywcza z p. 3 obniża tę wartość.
15. **Giełda:** `gielda_podaz` czyta `ttd_zapasy` z dzisiejszym stanem przy nadrabianiu dni. Po kroku B można liczyć podaż z dziennika (`ttd_kursy`, `gosp_transakcje_rynku`) w dniu notowania.

## 17. Pytania do autora

Żadne z rozstrzygnięć tej części nie czeka na odpowiedź. Decyzje podjęte za autora (do przejrzenia, nie blokują):
- prowizja rynku δ = 0,1 marży z podniesieniem marży o 10%, żeby dzisiejsze trasy nie straciły (5.3);
- chłonność skupu obowiązuje także dzisiejsze trasy (4.3);
- zakup ładunku w chwili końca załadunku, a nie rozładunku (6.3);
- w prealfie wolno wyczyścić `ttd_kursy` i `firmy…dane.magazyn[]` przy wdrożeniu (P3 z audytu).
