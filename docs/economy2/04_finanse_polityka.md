# HOLOLINK ECONOMY 2.0 — część 4: finanse i polityka

Data: 17|12|16. Zakres: rozdziały VII–X promptu (`00_prompt.md`, rozdz. 18–26): kontrakty, przetargi i konsorcja, subwencje Imperium, ISB i wpływy polityczne, bank i operacje finansowe, utrzymanie i bankructwo, PKB planet, CDEX powiązany z gospodarką, wydarzenia gospodarcze.

Ta część opiera się na części 2 (`02_obiekty_towary_produkcja.md`) i części 3 (`03_rynek_transport.md`) i ich nie przeprojektowuje. Korzysta z ich elementów:
- rejestr `gosp_podmioty` i obiekty wyłonione z produkcji tła;
- magazyny i rezerwacje (`gosp_stany`, `gosp_rezerwacje`, `gosp_ruchy`);
- jeden silnik rozliczeń (`gosp_rozliczenie`, kopiec zdarzeń, `swiat_kroki`);
- energia `gosp_energia` z E = min(1, C/D) i kolejnością zasilania E_g: Imperium, szpitale, przemysł, cywile (część 2, 6.4.2);
- porty i terminale (`gosp_terminale`), ładunek w drodze (`gosp_ladunki`);
- NPC ostatniej szansy (`gosp_npc_budzety`) i dziennik `gosp_transakcje_rynku`.

---

## 1. Jak czytać

### 1.1. Oznaczenia

- **ISTNIEJE** — jest w kodzie (`main`, 17|12|16); podany plik i linia.
- **ROZBUDOWA** — istniejący kod lub tabela dostaje nowe kolumny albo zachowanie.
- **NOWE** — nie ma tego w kodzie.
- *[kalibracja]* — liczba robocza, do strojenia w testach (część 5).
- *[założenie]* — decyzja podjęta tutaj za autora, do przejrzenia; nic nie blokuje.

Kwoty w kredytach (kr), ilości w tonach (t). Czas świata w sekundach (`czas_s`, ta sama oś co `czas_teraz()` i `rozliczono_s` w części 2). „Doba” to doba świata (86 400 s czasu świata), rok gry ma 368 dób (`TTD_DNI_ROKU`, `PUBL_DNI_ROKU`).

### 1.2. Co sprawdzono w kodzie

| Element | Gdzie | Co wynika dla tej części |
|---|---|---|
| Bank jako jeden dokument | `api/bank.php` (414 l.): dokument `bank` = `konta[klucz] = {numer, saldo, zalozono}`, `transakcje[]`, `odbiorcy`, `dochody`; `BANK_MAX_KWOTA = 1e9`; funkcje `bank_przelej` (`ok`/`brak`/`wlasne`/`srodki`), `bank_obciaz`, `bank_uznaj`, `bank_wyciag`, `bank_rozlicz_dochody` (miesięcznie, maks. 24 zaległe, historia przycinana do 5 000) | Cały bank pod jedną blokadą dokumentu, bez klucza idempotencji, bez dwustronności (R1 audytu). `mg_bank_korekta` nie sprawdza salda i może zejść poniżej zera. Numer konta `NNNN-NNNN-NNNN` zostaje. |
| Kredyt firmy | `api/ttd.php`: `TTD_KREDYT_START` 1 000 000, `TTD_KREDYT_MAKS` 5 000 000, `TTD_KREDYT_KROK` 100 000, `TTD_KREDYT_PROCENT_ROK` 4,0; `ttd_firma_zaloz` zapisuje firmę, potem osobno `bank_uznaj` 1 mln; `ttd_kredyt` najpierw bank, potem dokument firm | Dwie operacje bez wspólnej transakcji (R2). Kredyt to liczba w `dane.ttd.kredyt`, a nie rachunek. |
| Koszty stałe przewoźnika | `ttd_koszty_doby` (l. 1290): utrzymanie statków (premia Mechaniki, najem), pensje kapitanów, odsetki = kredyt × 4% / 368 | Liczone z **bieżącej** floty za cały okres (audyt 4.3). |
| Księgowanie | `ttd_ksieguj` (l. 1213): księguje także poniżej zera; scala wpisy z 600 s **czasu realnego** po md5(strona + tytuł); fracht bez scalania | Saldo może zejść pod zero bez skutków (R9); okno w czasie realnym (R3). |
| Rozliczenie tras | `ttd_rozlicz` (l. 1379): `FOR UPDATE` tras po id, `wczytaj('bank')` na starcie (odczyt bez blokady), koszty stałe tylko gdy dt ≥ max(86 400, tempo × 600); `zmien('bank')`, alarm „pod zerem”, potem `zmien('firmy')` | Odczyt salda bez blokady (R10); koszty stałe z bieżącej floty. |
| Zakup statku | `ttd_statek_kup`: `bank_obciaz`, potem statek, przy błędzie zwrot kompensacyjny | Wzorzec kompensacji zamiast transakcji (R2). |
| Giełda: transakcja | `api/gielda.php` l. 760–801, commit `7750061` | **Wyścig naprawiony** (2.4). |
| Giełda: krok kursu | `gielda_krok`: F = cena × `wydarzenia_wplyw` × `gielda_podaz` × (instancje) `ttd_gielda_wyniki`, powrót do średniej w logarytmie, σ × niepewność × eps(symbol, dzień) | Fundament jest dziś mnożnikiem ceny towaru; firmy graczy nie mają fundamentu z bilansu (rozdz. 11). |
| Podmioty giełdy | `gielda_podmiot_uzytkownika`: łączenie po nazwie postaci (`postacie` / `podmioty.nazwa`), w instancjach zakładanie w locie | Do zastąpienia kluczem `gosp_podmioty` (11.2). |
| Kasa NPC | `api/ttd_swiat.php`: `ttd_npc_dochod(symbol)` = min(80 000, 6 × max(20, cena_bazowa)^1,5) kr/dobę dopisywane do `kasa` (emisja); kasa startowa = dochód × 15; kapitan-armator 20 000; zakup statku wymaga kasa ≥ 1,3 × cena; wynik kursu `kasa = max(0, kasa + wynik)`; `TTD_SKUP_UDZIAL = 0,7` | Pieniądz NPC żyje poza bankiem (R11). Każdy z tych przepływów dostaje drugą stronę (3.6). |
| Wydarzenia | `api/wydarzenia.php` (235 l.): dokument `wydarzenia` (tabele `wydarzenia_mg`, `wydarzenia_mg_skutki`, `wydarzenia_mg_wyslane`, migracja 145), `od`/`do` jako `Y-m-d`, rodzaje skutków `ceny`, `holonet`, `kanal`; skutek ceny: planeta/rodzaj/kategoria/cel, zmiana −90…500%, narastanie ≤ 60 dób, niepewność; `wydarzenia_wplyw(obiekt, dzien)` = Π max(0,05; 1 + zmiana × udział) | Dokładność doby; skutki tylko cenowe i informacyjne (rozdz. 12). |
| PKB | `api/publiczne.php`: `publ_rynek` → `wartosc_pkb_doba = (prod + 0,3 × zuz) × cena_kr_t` (statyczne dane tła), `publ_pkb` sumuje dobę i rok | Jedyne PKB dziś; tylko tło, bez graczy i usług (rozdz. 10). |
| Wywiad | `api/wywiad.php`: kategoria `finanse` (saldo i przepływy 30 dni z dokumentu `bank`), `gospodarka` (kredyt, `ttd_koszty_doby`, magazyn, zakłady) | Po wdrożeniu czyta księgę (3.11). |
| Inni piszący do banku | `firmy.php` (kapitał założycielski l. 449, zakup budynku 577, przelew firmy 637, wyciąg 739), `firmy_npc.php` 136, `agencja.php` 54–60, `radar.php` 547 (transponder), `ruch.php` 1184 (przejazd), 1226/1236 (bankomat ↔ `karty.gotowka`), 1257 (sklep), 1285 (paliwo w hangarze), `zaplecze.php` 264, `ttd_swiat.php` 747/763/772 (sprzedaż statków, zaliczki najmu) | Każde wywołanie dostaje klucz operacji i stronę przeciwną (3.11). |
| Martwe tabele v2 | `api/schema.sql` (HEAD): `rachunki`, `ksiegowania`, `ksiegowania_pozycje`, `przelewy`, `dochody_stale`, `kredyty`, `wyplaty`, `portfele`, `inspekcje`, `inspekcje_znaleziska`, `wydarzenia`, `wydarzenia_skutki_cen`, `firmy_bilans` | Nowe tabele mają inne nazwy (prefiks `ksiega_` i `gosp_`), żeby nie kolidować; stare usuwa migracja porządkowa części 5. |

### 1.3. Ustalenia wiążące i jak je stosuje ta część

| Ustalenie | Zastosowanie |
|---|---|
| Bank od zera: relacyjna księga operacji z kluczem idempotencji; bez migracji historii; dokument `bank` wygaszony; salda można wyzerować (prealfa) | Księga podwójnego zapisu `ksiega_*` (rozdz. 3). Przeniesienie tylko sald dodatnich jako operacja otwarcia, z opcją zerowania (3.12). |
| Klucz gracza = ID konta; podmiot = (`rodzaj`, `id`) z `gosp_podmioty` | Rachunek ma klucz (`podmiot_rodzaj`, `podmiot_id`); `f:<id>` z dzisiejszego banku → (`firma`, `<id>`). |
| Saldo nigdy ujemne; koszt bez pokrycia → automatycznie z linii kredytowej do limitu; spłata tylko z dodatniego salda; firma może długo działać na kredycie | Trzy tryby obciążenia: przelew, zakup, koszt (3.5); linia kredytowa (rozdz. 4). |
| Dopiero brak gotówki i wolnego kredytu → zaległości i ścieżka bankructwa: stopniowane ostrzeżenia, dławienie przez `moc_limit` (ustawiane przez system, część 2), przejęcie, upadłość | Windykacja w etapach (rozdz. 6). |
| Kasa NPC (`ttd_swiat.wl[].kasa`) staje się rachunkami w księdze | Rachunki NPC i rachunki techniczne świata; jawny bilans emisji i pochłaniania (3.6, 3.7). |
| Wysokie tempo: zapisy rzadsze i zbiorcze, sumy zgodne | Operacje okienne i liczniki narastające (3.8). |
| Cron tylko przyspiesza | Wszystko liczone leniwie przy rozliczeniu podmiotu; cron wywołuje te same funkcje (3.10, 6.6). |
| O2: obiekty prowadzi się przez firmę (założenie przyjęte) | Koszty obiektu idą z rachunku `finansujacy` (zwykle firma). Model nie wyklucza rachunku osobistego: rachunek ma każdy podmiot z `gosp_podmioty`, także `gracz`. |

---

## 2. Przegląd: co powstaje

| Obszar | Tabele (NOWE, chyba że zaznaczono) | Rozdział |
|---|---|---|
| Księga | `ksiega_rachunki`, `ksiega_operacje`, `ksiega_pozycje`, `ksiega_blokady`, `ksiega_liczniki`, `ksiega_dochody_stale`, `ksiega_bilans_dnia` | 3 |
| Kredyt | `ksiega_kredyty` | 4 |
| Utrzymanie | `gosp_planety` + kolumny stawek (ROZBUDOWA tabeli z części 3), `gosp_oplaty_slownik` | 5 |
| Zaległości i bankructwo | `ksiega_zaleglosci`, `ksiega_windykacja`, `gosp_ograniczenia_mocy` | 6 |
| Kontrakty, przetargi, konsorcja | `gosp_kontrakty`, `gosp_kontrakty_strony`, `gosp_kontrakty_oferty`, `gosp_kontrakty_rozliczenia`, `gosp_kontrakty_historia`, `gosp_przetargi`, `gosp_przetargi_oferty` | 7 |
| Subwencje | `gosp_dotacje_programy`, `gosp_dotacje_salda`, `gosp_dotacje_wyplaty` | 8 |
| ISB | `gosp_licencje_slownik`, `gosp_licencje`, `gosp_cla`, `gosp_kontrole`, `gosp_sankcje` | 9 |
| PKB | `gosp_pkb_dzien` | 10 |
| CDEX | `podmioty` + kolumny powiązania (ROZBUDOWA), `gosp_wyceny` | 11 |
| Wydarzenia | `gosp_wydarzenia`, `gosp_wydarzenia_skutki` (zastępują dokument `wydarzenia`) | 12 |
| MG | `gosp_interwencje_mg` | 13 |

**Kolejność blokad** (rozszerza część 3, 6.6; nic nie zmienia w jej początku):

```
0 gosp_rozliczenie → ttd_trasy → gosp_energia → gosp_obiekty (id↑) → gosp_zloza → gosp_stany → gosp_rezerwacje
→ gosp_kolejka → gosp_ladunki → ttd_zapasy / NPC
→ gosp_kontrakty (id↑) → gosp_dotacje_programy (id↑) → portfele_gieldowe
→ KSIĘGA: ksiega_rachunki (id↑) → ksiega_kredyty → ksiega_blokady → ksiega_zaleglosci → INSERT ksiega_operacje / ksiega_pozycje
→ (po COMMIT) zmien() dokumentów
```

Księga jest zawsze ostatnią blokadą w transakcji. Rachunki techniczne i zbiorcze (3.3) nie są blokowane wierszowo, więc nie stają się „gorącym” wierszem.

---

## 3. Księga (bank) — rozdz. 22

### 3.1. Zasady

1. **Podwójny zapis.** Każda operacja ma co najmniej dwie pozycje, a suma kwot pozycji jednej operacji wynosi 0. Pieniądz nie powstaje ani nie znika w środku operacji: emisja to przepływ z rachunku technicznego świata (3.3).
2. **Idempotencja.** Każda operacja ma klucz `op` (UNIQUE). Ponowienie z tym samym kluczem nic nie zmienia i zwraca wynik pierwszego wykonania.
3. **Saldo ≥ 0** dla rachunków zwykłych: wymusza je kod (sprawdzenie pod blokadą) i, jeśli baza na to pozwala, `CHECK` (3.2).
4. **Jedna transakcja SQL.** Funkcje księgi nie otwierają własnej transakcji. Działają w transakcji wywołującego, więc przelew, zmiana magazynu i zmiana obiektu zatwierdzają się razem albo wcale (koniec R2).
5. **Kwoty całkowite.** Saldo i pozycje to `BIGINT` w pełnych kredytach. Ułamki kosztów ciągłych (odsetki, energia, płace) narastają w licznikach `DECIMAL` i są księgowane w całości (3.8). Kwota pojedynczej operacji ≤ `BANK_MAX_KWOTA` (1e9, ISTNIEJE), z wyjątkiem operacji MG.

### 3.2. Tabele (NOWE)

```sql
CREATE TABLE ksiega_rachunki (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  podmiot_rodzaj ENUM('gracz','firma','npc','frakcja','imperium','swiat') NOT NULL,
  podmiot_id     VARCHAR(40) NOT NULL,
  rodzaj         ENUM('glowny','techniczny','zbiorczy') NOT NULL DEFAULT 'glowny',
  numer          CHAR(14) NOT NULL COMMENT 'NNNN-NNNN-NNNN jak dziś',
  saldo          BIGINT NOT NULL DEFAULT 0 COMMENT 'dla technicznych i zbiorczych: stan utrwalony',
  utrwalono_poz  BIGINT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'zbiorczy: ostatnia pozycja wliczona do saldo',
  status         ENUM('aktywny','zamrozony','zamkniety') NOT NULL DEFAULT 'aktywny',
  zalozono_s     BIGINT NOT NULL,
  wersja         INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_ksiega_rachunki_podmiot (podmiot_rodzaj, podmiot_id, rodzaj),
  UNIQUE KEY uq_ksiega_rachunki_numer (numer),
  CONSTRAINT ck_ksiega_saldo CHECK (rodzaj <> 'glowny' OR saldo >= 0),
  CONSTRAINT fk_ksiega_rachunki_podmiot FOREIGN KEY (podmiot_rodzaj, podmiot_id)
    REFERENCES gosp_podmioty (rodzaj, id)
) ENGINE=InnoDB;

CREATE TABLE ksiega_operacje (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  op          VARCHAR(96) NOT NULL COMMENT 'klucz idempotencji',
  rodzaj      VARCHAR(32) NOT NULL COMMENT 'przelew, zakup, sprzedaz, koszt, kredyt, splata, odsetki, oplata, podatek, dotacja, kaucja, kara, mg, otwarcie, ...',
  tytul       VARCHAR(160) NOT NULL,
  czas_s      BIGINT NOT NULL COMMENT 'chwila świata (dla okna: koniec okna)',
  od_s        BIGINT NULL COMMENT 'operacja okienna: początek okna',
  okno_otwarte TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = operacja okienna jeszcze przyjmuje dopisania',
  autor_rodzaj VARCHAR(16) NULL, autor_id VARCHAR(40) NULL COMMENT 'kto zlecił (gracz, system, MG)',
  mg          TINYINT(1) NOT NULL DEFAULT 0,
  cel         VARCHAR(24) NULL, cel_id VARCHAR(64) NULL COMMENT 'trasa, obiekt, kontrakt, program, ładunek',
  zrodlo      VARCHAR(32) NOT NULL COMMENT 'moduł: ttd, gosp, gielda, bank, ruch, ...',
  utworzono   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'czas realny — tylko do audytu',
  UNIQUE KEY uq_ksiega_operacje_op (op),
  KEY ix_ksiega_operacje_czas (czas_s),
  KEY ix_ksiega_operacje_cel (cel, cel_id)
) ENGINE=InnoDB;

CREATE TABLE ksiega_pozycje (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  operacja_id BIGINT UNSIGNED NOT NULL,
  rachunek_id BIGINT UNSIGNED NOT NULL,
  kwota       BIGINT NOT NULL COMMENT '+ wpływ, − wypływ',
  czas_s      BIGINT NOT NULL COMMENT 'kopia z operacji: wyciąg bez JOIN',
  rodzaj      VARCHAR(32) NOT NULL COMMENT 'kopia: raporty bez JOIN',
  UNIQUE KEY uq_ksiega_pozycje_op_rach (operacja_id, rachunek_id),
  KEY ix_ksiega_pozycje_rach_czas (rachunek_id, czas_s),
  KEY ix_ksiega_pozycje_rach_id (rachunek_id, id),
  CONSTRAINT fk_ksiega_pozycje_op FOREIGN KEY (operacja_id) REFERENCES ksiega_operacje (id),
  CONSTRAINT fk_ksiega_pozycje_rach FOREIGN KEY (rachunek_id) REFERENCES ksiega_rachunki (id)
) ENGINE=InnoDB;
```

- Nie ma kolumny `saldo_po`: przy dopisywaniu do operacji okiennej (3.8) wartość „po” byłaby nieprawdziwa. Wyciąg liczy saldo wstecz od bieżącego (`saldo − Σ późniejszych pozycji`).
- `UNIQUE (operacja_id, rachunek_id)`: jeden rachunek ma w operacji jedną pozycję. Operacja okienna dopisuje do istniejącej pozycji (`ON DUPLICATE KEY UPDATE kwota = kwota + ?`).
- `CHECK` działa w MySQL ≥ 8.0.16 i MariaDB ≥ 10.2. Wersję serwera sprawdza wdrożenie (część 5). Gdy `CHECK` nie działa, zostaje sprawdzenie w kodzie; test spójności (14.2, T1) wykrywa naruszenie.

### 3.3. Rodzaje rachunków

| Rodzaj | Kto | Saldo | Blokada wierszowa | Uwagi |
|---|---|---|---|---|
| `glowny` | gracz, firma, NPC (firma tła, kapitan), frakcja | kolumna `saldo`, zawsze ≥ 0 | tak, `FOR UPDATE` w kolejności id | każdy podmiot ma dokładnie jeden |
| `zbiorczy` | `imperium` (skarb), opcjonalnie duże firmy NPC | `saldo` (utrwalone) + Σ pozycji o id > `utrwalono_poz` | tylko przy wypływie | wpływy z tysięcy operacji dopisuje się bez blokady wiersza; wypływ blokuje wiersz, przelicza saldo i sprawdza ≥ 0 |
| `techniczny` | świat (`swiat:*`) | może być ujemne; = Σ pozycji | nigdy | strona emisji i pochłaniania pieniądza |

Rachunki techniczne świata (podmiot `swiat`, `id` jak niżej; wiersze `gosp_podmioty` zakłada migracja):

| Rachunek | Strona czego | Przykład przepływu |
|---|---|---|
| `swiat:rynek` | rynki planet i NPC ostatniej szansy (część 3, rozdz. 7) | sprzedaż urobku na rynek, zakup ładunku, skup i dostawa NPC |
| `swiat:tlo` | gospodarka tła: ludność, usługi, stocznie NPC, odbiorcy frachtu, dochód firm NPC | płace, konserwacja, energia z elektrowni tła, zakup statku w stoczni NPC, dochód dzienny NPC |
| `swiat:bank` | kredyt | wypłata z linii kredytowej, spłata, odsetki |
| `swiat:mg` | interwencje MG | korekty, dochody stałe, zasilenie skarbu Imperium, otwarcie sald |
| `swiat:gotowka` | gotówka w ręku (`karty.gotowka`, ISTNIEJE w `ruch.php`) | bankomat: wypłata i wpłata |

**Rynek planety jako jeden rachunek techniczny (odpowiedź na pytanie z części 3, 16 p. 2).** Rynki wszystkich planet mają wspólny rachunek `swiat:rynek`. Planeta trafia do `ksiega_operacje.cel = 'planeta'`, `cel_id = <planeta_id>` i do `gosp_transakcje_rynku`, więc bilans planety da się policzyć bez osobnych rachunków. Budżet NPC (`gosp_npc_budzety`) zostaje hamulcem ilości, a nie pieniądzem. Podatki i cła nie idą do rynku, tylko na skarb Imperium (rachunek `zbiorczy`), więc osobne rachunki planet nie są potrzebne.

**Imperium** ma zwykłe saldo ≥ 0 (rachunek zbiorczy). Zasilają je opłaty wydobywcze, opłaty portowe części planetarnej, cła, licencje, grzywny i konfiskaty. Płaci z niego subwencje i nagrody kontraktów państwowych. Gdy brakuje, MG zasila skarb z `swiat:mg` z wpisem w dzienniku (rozdz. 13). Nadwyżkę ponad próg (`skarb_prog_kr`, domyślnie 500 mln *[kalibracja]*) przenosi raz na dobę do `swiat:tlo` operacja `imp_nadwyzka:<dzien>` (pochłanianie).

### 3.4. Klucz operacji

Klucz ma postać `<prefiks>:<części>` i jest deterministyczny: ta sama czynność świata daje zawsze ten sam klucz, niezależnie od tego, czy policzył ją cron, gracz, czy ponowienie po błędzie.

| Prefiks | Przepływ | Źródło klucza |
|---|---|---|
| `k:` / `kw:` / `port:` / `sub:` / `zl:` | transport (część 3, 12.1) | klucze z części 3 bez zmian |
| `rt:<op>` | transakcja z rynkiem | `op` z `gosp_transakcje_rynku` (ten sam klucz) |
| `w:<rodzaj>:<rachunek>:<okno_s>` | operacja okienna (koszty, przychody ciągłe) | 3.8 |
| `prz:<rachunek>:<nonce>` | przelew gracza | nonce z formularza (jednorazowy token sesji); podwójne kliknięcie = jedna operacja |
| `kr:<rachunek>:<czas_s>` | wypłata z linii kredytowej poza kosztem | 4.4 |
| `sp:<rachunek>:<nonce>` / `spa:<rachunek>:<okno_s>` | spłata ręczna / automatyczna | 4.5 |
| `obj:<obiekt>:<zmiana>` | zakup, sprzedaż, przejęcie obiektu | `wersja` obiektu po zmianie |
| `stk:<firma>:<nonce>` | zakup statku | jak przelew |
| `npc:<rodzaj>:<symbol>:<dzien>[:<n>]` | przepływy NPC | 3.6 |
| `doch:<id>:<okres>` | dochód stały | `ksiega_dochody_stale` (3.9) |
| `kon:<kontrakt>:<rozliczenie>` | kontrakt | rozdz. 7 |
| `dot:<program>:<podmiot>:<okno_s>` | dotacja (wariant sald, 8.3) | rozdz. 8 |
| `isb:<kontrola>` / `lic:<licencja>:<okres>` / `clo:<ladunek>` | ISB | rozdz. 9 |
| `mg:<interwencja>` | korekta MG | rozdz. 13 |
| `gielda:<transakcja>` | CDEX | 11.4 |
| `otw:<rachunek>` | otwarcie salda przy wdrożeniu | 3.12 |

Klucz ma maks. 96 znaków. Dłuższe złożenia skraca się do `<prefiks>:<sha1 z reszty>`.

### 3.5. Tryby obciążenia

| Tryb | Pokrycie | Gdy brakuje | Kiedy |
|---|---|---|---|
| `przelew` | tylko saldo − blokady | odmowa (`srodki`) | przelewy, dywidendy, wpłaty na rzecz innych podmiotów, kaucje własne |
| `zakup` | saldo − blokady, potem wolny limit kredytu | odmowa (`srodki`) | zakup ładunku, statku, obiektu, licencji, oferta w przetargu |
| `koszt` | saldo − blokady, potem wolny limit kredytu, potem zaległość | zaległość (rozdz. 6) | utrzymanie, płace, energia, odsetki, opłaty obowiązkowe, czynsze z umów, kary |
| `koszt_npc` | saldo | reszta przepada (wierzyciel dostaje mniej) | koszty i straty NPC (dziś `max(0, kasa + wynik)`) |

**Dostępne środki:**

```
dostepne_przelew(r) = saldo(r) − Σ blokady_aktywne(r)
dostepne_zakup(r)   = dostepne_przelew(r) + wolny_limit(r)      — funkcja ksiega_dostepne() dla części 3 (12.2)
wolny_limit(r)      = max(0, limit − wykorzystano)  jeśli linia aktywna i rachunek bez zaległości, inaczej 0
```

**Ograniczenia przelewu** (ochrona przed wyprowadzaniem pieniędzy):
- przelew nigdy nie korzysta z kredytu;
- rachunek z zaległością (etap windykacji ≥ 2) nie może wykonać przelewu ani wypłaty dywidendy; może tylko płacić koszty i spłacać;
- rachunek `zamrozony` (sankcja ISB, rozdz. 9) płaci tylko koszty;
- przelew na rachunek własny jest odrzucany (`wlasne`, ISTNIEJE w `bank_przelej`).

### 3.6. Rachunki NPC — koniec kasy poza bankiem (ROZBUDOWA `ttd_swiat.php`)

Każda firma tła z `ttd_swiat.wl[]` dostaje podmiot (`npc`, `<symbol>`), a każdy kapitan-armator podmiot (`npc`, `k:<nr>`). Oba mają rachunek `glowny`. Pole `kasa` w dokumencie znika; kod czyta `ksiega_dostepne()`.

| Dziś (ISTNIEJE) | Po zmianie | Klucz | Strona przeciwna |
|---|---|---|---|
| `kasa += ttd_npc_dochod(symbol)` raz na dobę | operacja `npc:doch:<symbol>:<dzien>` | doba świata | `swiat:tlo` → NPC (**emisja**) |
| kasa startowa = dochód × 15; kapitan 20 000 | operacja `otw:<rachunek>` | jednorazowo | `swiat:mg` → NPC (**emisja**) |
| zakup statku z kasy (≥ 1,3 × cena) | tryb `przelew` | `npc:statek:<symbol>:<dzien>:<n>` | NPC → `swiat:tlo` albo stocznia gracza (pochłanianie albo przychód gracza) |
| `kasa = max(0, kasa + wynik)` kursu | tryb `koszt_npc` dla straty, wpływ dla zysku | `npc:kurs:<symbol>:<dzien>` (zbiorczo na dobę) | `swiat:rynek` |
| sprzedaż statku stoczni (`TTD_SKUP_UDZIAL` 0,7) | wpływ | `npc:sprz:<symbol>:<statek>` | `swiat:tlo` → NPC |
| zaliczka najmu (l. 747–772) | przelew | `npc:najem:<umowa>:<okres>` | najemca ↔ NPC |

**Kolejność przy kroku NPC (`ttd_swiat_krok`).** Krok najpierw liczy decyzje w pamięci z odczytu dokumentu. Potem w jednej transakcji SQL księguje operacje NPC (klucze dzienne, więc ponowienie nic nie zmienia). Dokument `ttd_swiat` zapisuje `zmien()` dopiero po COMMIT, zgodnie z kolejnością blokad (rozdz. 2). Gdy proces padnie między księgą a dokumentem, następny krok zobaczy istniejącą operację `npc:statek:…`. Dopisze wtedy statek do floty bez ponownej płatności: dokument trzyma listę `zakupy_op[]`, a naprawa porównuje ją z księgą.

**Górny pułap kasy NPC** *[kalibracja]*. Dziś kasa NPC rośnie bez końca. Nadwyżkę ponad 60 × dochód dobowy przenosi się raz na dobę do `swiat:tlo` (operacja `npc:nadwyzka:<symbol>:<dzien>`, pochłanianie). Dzięki temu emisja przez dochód NPC ma naturalną granicę.

### 3.7. Emisja i pochłanianie pieniądza

Niezmiennik: **Σ sald wszystkich rachunków = 0** (podwójny zapis). Stąd:

```
M(t) = Σ saldo rachunków glowny + zbiorczy = − Σ saldo rachunków technicznych
```

M to podaż pieniądza w grze. Emisja to każdy przepływ z rachunku technicznego do zwykłego, a pochłanianie to przepływ odwrotny.

| Kanał | Emisja (technik → gra) | Pochłanianie (gra → technik) |
|---|---|---|
| `swiat:rynek` | sprzedaż towaru na rynek, skup NPC, fracht (odbiorcy tła) | zakup ładunku z rynku, dostawy NPC ostatniej szansy |
| `swiat:tlo` | dochód dzienny NPC, odkup statków (70%), odkup obiektów przez NPC, energia elektrowni graczy kupiona przez tło | płace, konserwacja, energia z części tła węzła, zakup statku i obiektu od NPC, nadwyżka skarbu, nadwyżka kasy NPC, opłaty portowe części NPC |
| `swiat:bank` | wypłata z linii kredytowej | spłata kredytu, odsetki |
| `swiat:mg` | korekty dodatnie, dochody stałe, zasilenie skarbu, otwarcie sald | korekty ujemne |
| `swiat:gotowka` | wpłata gotówki do banku | wypłata gotówki z bankomatu |

**Bilans dzienny (NOWE).** `ksiega_bilans_dnia` agreguje przepływy przez rachunki techniczne:

```sql
CREATE TABLE ksiega_bilans_dnia (
  dzien        INT NOT NULL COMMENT 'floor(czas_s / 86400)',
  rachunek_id  BIGINT UNSIGNED NOT NULL COMMENT 'rachunek techniczny',
  rodzaj       VARCHAR(32) NOT NULL,
  wplyw        BIGINT NOT NULL DEFAULT 0 COMMENT 'pochłanianie (do technicznego)',
  wyplyw       BIGINT NOT NULL DEFAULT 0 COMMENT 'emisja (z technicznego)',
  PRIMARY KEY (dzien, rachunek_id, rodzaj)
) ENGINE=InnoDB;
```

Wiersz dopisuje się `ON DUPLICATE KEY UPDATE` w tej samej transakcji co pozycja na rachunku technicznym. Bilans jest pochodny: da się go odtworzyć z `ksiega_pozycje` i tak go sprawdza test spójności (T1).

**Wskaźnik dla MG:** `ΔM_doba / M`. Alarm w panelu, gdy przez 3 doby z rzędu |ΔM/M| > 2% *[kalibracja]*. MG ma do dyspozycji dźwignie: opłatę wydobywczą, oprocentowanie, dochód NPC, pułap kasy NPC i próg skarbu. Automatycznego stabilizatora w etapie 1 nie ma *[założenie]*.

**Przykład doby** (jedna firma transportowa, jedna kopalnia gracza; liczby z 5.6):

| Przepływ | Kwota | Kierunek M |
|---|---|---|
| sprzedaż 14 800 t rudy na rynek Talay po 39 kr | +577 200 | emisja `swiat:rynek` |
| opłata wydobywcza 14 800 t × 20 kr → skarb | 0 (przesunięcie w grze) | — |
| konserwacja + płace + energia kopalni | −40 000 | pochłanianie `swiat:tlo` |
| zakup 6 000 t rudy przez przewoźnika na Talay po 39,42 | −236 520 | pochłanianie `swiat:rynek` |
| sprzedaż tej rudy na Kuat po 40,97 | +245 820 | emisja `swiat:rynek` |
| odsetki od 1 mln kredytu (4% / 368) | −109 | pochłanianie `swiat:bank` |
| **ΔM** | **+546 391** | |

### 3.8. Wysokie tempo: operacje okienne i liczniki

Przy x3600 doba świata trwa 24 s realne. Osobna operacja na każdą godzinę kosztu każdego obiektu zalałaby tabelę. Stosujemy więc te same okna co część 2 (`gosp_ruchy`) i część 3 (`ttd_kursy`):

```
okno_s = max(3600, tempo × 60)        — 1:1 → 1 h świata; x60 → 1 h; x3600 → 60 h świata (60 s realnych)
```

**Operacja okienna.** Klucz `w:<rodzaj>:<rachunek>:<okno_start_s>`. Pierwsze księgowanie w oknie tworzy operację z `okno_otwarte = 1`. Kolejne dopisują kwoty do pozycji (`ON DUPLICATE KEY UPDATE kwota = kwota + ?`) i do sald rachunków głównych. Okno zamyka się (`okno_otwarte = 0`) przy pierwszym księgowaniu w następnym oknie albo w kroku crona.

**Idempotencja w oknie** nie opiera się na kluczu operacji, bo ten sam klucz przyjmuje wiele dopisań. Opiera się na znaczniku źródła: `rozliczono_s` obiektu (część 2) albo trasy (część 3) zmienia się w tej samej transakcji co dopisanie. Ponowienie rozliczenia odcinka [a, b) po zatwierdzeniu widzi `rozliczono_s = b` i nic nie robi.

**Liczniki narastające (NOWE).** Koszty ciągłe w ułamkach kredytu narastają w `DECIMAL`, a do księgi trafia tylko całość:

```sql
CREATE TABLE ksiega_liczniki (
  zrodlo       VARCHAR(48) NOT NULL COMMENT 'obj:<id>, trasa:<id>, kredyt:<rachunek>, umowa:<id>',
  rodzaj       VARCHAR(24) NOT NULL COMMENT 'konserwacja, placa, energia, odsetki, czynsz, ochrona, licencja',
  rachunek_id  BIGINT UNSIGNED NOT NULL COMMENT 'płacący',
  naliczono    DECIMAL(20,6) NOT NULL DEFAULT 0,
  zaksiegowano BIGINT NOT NULL DEFAULT 0,
  do_s         BIGINT NOT NULL COMMENT 'naliczone do tej chwili świata',
  PRIMARY KEY (zrodlo, rodzaj)
) ENGINE=InnoDB;
```

```
do_zaksiegowania = floor(naliczono) − zaksiegowano
```

Suma zaksięgowana różni się od naliczonej o mniej niż 1 kr na licznik. Wynik nie zależy od tego, ile razy i w jakich odstępach liczono (to samo podejście co liczniki części 2, 8.5).

### 3.9. Funkcje księgi (NOWE, `api/ksiega.php`)

Wszystkie działają wewnątrz transakcji wywołującego i zakładają blokady w kolejności z rozdziału 2.

| Funkcja | Działanie |
|---|---|
| `ksiega_rachunek(rodzaj, id, utworz = true)` | id rachunku `glowny` podmiotu; zakłada go przy pierwszym użyciu (numer losowany jak dziś) |
| `ksiega_dostepne(rachunek_id, tryb)` | 3.5; bez blokady (odczyt informacyjny, np. start pętli części 3) albo z blokadą |
| `ksiega_ksieguj(op, pozycje[], meta)` | rdzeń: `INSERT ksiega_operacje` (duplikat → zwraca `juz` bez zmian), blokuje rachunki główne po id↑, sprawdza saldo ≥ 0, wstawia pozycje, aktualizuje salda i bilans dnia |
| `ksiega_przelew(op, z, do, kwota, tytul)` | tryb `przelew` |
| `ksiega_zakup(op, z, do, kwota, tytul)` | tryb `zakup`: brakującą część pobiera z linii jako pozycje `swiat:bank` → `z` w tej samej operacji |
| `ksiega_koszt(op, z, do, kwota, tytul)` | tryb `koszt`: saldo → linia → zaległość (`ksiega_zaleglosci`); wierzyciel dostaje tylko część zapłaconą |
| `ksiega_okno(rodzaj, rachunek, chwila_s, pozycje[])` | operacja okienna (3.8); wewnątrz tryb `koszt` albo wpływ |
| `ksiega_nalicz(zrodlo, rodzaj, rachunek, kwota_dec, do_s)` | licznik; zwraca całość do zaksięgowania |
| `ksiega_blokuj(klucz, rachunek, kwota, rodzaj, cel, cel_id, wygasa_s)` | 3.10 |
| `ksiega_pobierz_blokade(klucz, kwota, odbiorca, op)` / `ksiega_zwolnij(klucz)` | 3.10 |
| `ksiega_splac(rachunek, kwota, op)` | 4.5 |
| `ksiega_utrwal(rachunek)` | rachunek zbiorczy: `saldo += Σ pozycji > utrwalono_poz`, przesuwa znacznik; pod blokadą wiersza |

**Pseudokod rdzenia:**

```
ksiega_ksieguj(op, pozycje, meta):
  assert Σ pozycje.kwota = 0 and |pozycje| ≥ 2
  INSERT IGNORE ksiega_operacje (op, ...)                     — przy duplikacie czeka na COMMIT pierwszego
  if affected_rows = 0: return ['juz', operacja_id]
  glowne := pozycje.rachunek gdzie rodzaj = 'glowny', sort id↑
  SELECT ... FROM ksiega_rachunki WHERE id IN glowne FOR UPDATE
  for p in pozycje where p.kwota < 0 and rachunek glowny:
     if saldo + p.kwota < 0: ROLLBACK całej transakcji wywołującego → ['srodki']
  for p in pozycje where rachunek zbiorczy and p.kwota < 0:
     SELECT ... FOR UPDATE; ksiega_utrwal(); sprawdź saldo ≥ |p.kwota|
  INSERT ksiega_pozycje; UPDATE saldo (tylko glowny); bilans_dnia (tylko techniczny)
  return ['ok', operacja_id]
```

Sprawdzenie salda odbywa się **pod blokadą** wiersza, więc dwa równoległe obciążenia nie przejdą razem (koniec R10).

**Dochody stałe** (ISTNIEJE w `bank_rozlicz_dochody`, przeniesione do tabeli):

```sql
CREATE TABLE ksiega_dochody_stale (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rachunek_id BIGINT UNSIGNED NOT NULL,
  kwota BIGINT NOT NULL, tytul VARCHAR(160) NOT NULL,
  okres ENUM('doba','tydzien','miesiac') NOT NULL DEFAULT 'miesiac',
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  wyplacono_do_s BIGINT NOT NULL,
  autor_mg VARCHAR(40) NOT NULL,
  KEY ix_ksiega_dochody_rach (rachunek_id)
) ENGINE=InnoDB;
```

Wypłata z `swiat:mg` z kluczem `doch:<id>:<nr_okresu>`. Zaległe okresy wypłaca się wszystkie (dziś limit 24; zostaje jako bezpiecznik).

### 3.10. Blokady środków (NOWE) — kaucje, wadia, budżety, zajęcia

Analogia do `gosp_rezerwacje` z części 2, tylko dla pieniędzy:

```sql
CREATE TABLE ksiega_blokady (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  klucz       VARCHAR(96) NOT NULL,
  rachunek_id BIGINT UNSIGNED NOT NULL,
  rodzaj      ENUM('kaucja','wadium','budzet','blokada','zajecie') NOT NULL,
  cel         VARCHAR(24) NOT NULL COMMENT 'kontrakt, przetarg, program, isb, dlug',
  cel_id      VARCHAR(64) NOT NULL,
  kwota       BIGINT NOT NULL,
  pobrano     BIGINT NOT NULL DEFAULT 0,
  wygasa_s    BIGINT NULL,
  status      ENUM('aktywna','zwolniona','pobrana') NOT NULL DEFAULT 'aktywna',
  UNIQUE KEY uq_ksiega_blokady_klucz (klucz),
  KEY ix_ksiega_blokady_rach (rachunek_id, status)
) ENGINE=InnoDB;
```

- Założenie blokady wymaga `dostepne_przelew ≥ kwota` (kaucji nie bierze się z kredytu *[założenie]*: inaczej kredyt zabezpieczałby kredyt).
- Blokada nie przenosi pieniędzy. Pobranie (`ksiega_pobierz_blokade`) to operacja z rachunku na odbiorcę, z kluczem i w granicy `kwota − pobrano`.
- `zajecie` zakłada ISB albo windykacja (rozdz. 6, 9). Zajęte środki nie są dostępne nawet na koszty.
- Wygasłe blokady zwalnia leniwie każdy odczyt `dostepne` (`wygasa_s ≤ teraz`); cron tylko je sprząta.

### 3.11. Przejście modułów na księgę (ROZBUDOWA)

| Moduł | Dziś | Po zmianie |
|---|---|---|
| `api/bank.php` akcje `bank`, `bank_sprawdz`, `bank_przelew`, `bank_odbiorca_*` | dokument | te same nazwy akcji i odpowiedzi, wnętrze na `ksiega_*`; przelew wymaga `nonce` |
| `mg_bank`, `mg_bank_korekta`, `mg_bank_dochod_*` | dokument, korekta bez kontroli salda | `ksiega_ksieguj` z `swiat:mg`, wymagany powód, korekta ujemna tylko do salda (rozdz. 13) |
| `ttd_ksieguj` | scalanie 10 min czasu realnego | znika; trasy księgują przez `ksiega_okno` i klucze części 3 |
| `ttd_koszty_doby` + część `ttd_rozlicz` | bieżąca flota × czas | odcinki z chwilami zmian floty (5.4) |
| `ttd_firma_zaloz` | dokument, potem `bank_uznaj` | jedna transakcja: rachunek firmy, linia kredytowa z pierwszą wypłatą 1 mln (4.3), dopiero potem `zmien('firmy')` |
| `ttd_kredyt` | bank, potem dokument | `ksiega_kredyty` (rozdz. 4); pole `dane.ttd.kredyt` znika |
| `ttd_statek_kup` | obciążenie + zwrot kompensacyjny | `ksiega_zakup` w jednej transakcji, statek przez `zmien()` po COMMIT z naprawą jak w 3.6 |
| `firmy.php` (kapitał, budynek, przelew, wyciąg), `firmy_npc.php`, `agencja.php`, `radar.php`, `ruch.php` (przejazd, sklep, paliwo), `zaplecze.php` | `bank_obciaz`/`bank_uznaj` | `ksiega_zakup` / `ksiega_przelew` ze stroną `swiat:tlo` (usługi tła) albo właściwym podmiotem |
| `ruch.php` bankomat ↔ `karty.gotowka` | dokument + karta | operacja z `swiat:gotowka`; `karty.gotowka` zostaje poza księgą (gotówka w ręku) |
| `gielda_transakcja` | `zmien('bank')` | 11.4 |
| `wywiad.php` `finanse`, `gospodarka` | dokument `bank`, `dane.ttd.kredyt` | `ksiega_pozycje` (30 dni po `ix_ksiega_pozycje_rach_czas`), `ksiega_kredyty`, `ksiega_zaleglosci` |

Każde wywołanie dostaje klucz `op`. Gdzie dziś nie ma naturalnego klucza (sklep, przejazd), formularz niesie jednorazowy `nonce`.

### 3.12. Wdrożenie: otwarcie sald (prealfa)

Historii nie przenosimy. Migracja zakłada rachunki dla wszystkich kluczy dokumentu `bank` (`f:<id>` → (`firma`, `<id>`), ID konta → (`gracz`, `<id>`)), z tymi samymi numerami. Saldo otwarcia:
- **wariant A (zalecany, *[założenie]*):** `max(0, saldo)` jako operacja `otw:<rachunek>` z `swiat:mg`; ujemne salda przepadają;
- **wariant B:** wszystkie salda 0 (dozwolone przez autora).

Kredyty `dane.ttd.kredyt` przechodzą jako `ksiega_kredyty.wykorzystano` z wypłatą otwarcia `swiat:bank` → rachunek *[założenie]*; w wariancie B znikają. Dokument `bank` zostaje tylko do odczytu do końca etapu, potem migracja porządkowa go usuwa.

---

## 4. Kredyt — linia kredytowa (ROZBUDOWA `ttd_kredyt`)

### 4.1. Tabela (NOWE)

```sql
CREATE TABLE ksiega_kredyty (
  rachunek_id    BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  limit_kr       BIGINT NOT NULL COMMENT 'wyliczony albo z nadpisania MG',
  limit_mg_kr    BIGINT NULL COMMENT 'nadpisanie MG (NULL = wzór)',
  wykorzystano   BIGINT NOT NULL DEFAULT 0,
  stopa_rok      DECIMAL(6,3) NOT NULL DEFAULT 4.000 COMMENT '% rocznie (TTD_KREDYT_PROCENT_ROK)',
  splata_auto_prog BIGINT NULL COMMENT 'spłacaj nadwyżkę salda ponad ten próg; NULL = bez spłaty automatycznej',
  limit_liczono_s BIGINT NOT NULL,
  status         ENUM('aktywna','wstrzymana','zamknieta') NOT NULL DEFAULT 'aktywna',
  wersja         INT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB;
```

Odsetki narastają w `ksiega_liczniki` (`zrodlo = 'kredyt:<rachunek>'`, `rodzaj = 'odsetki'`).

### 4.2. Limit *[kalibracja]*

```
limit = clamp(1 000 000 + 0,5 × wycena_aktywow, 1 000 000, 50 000 000)     — chyba że limit_mg_kr
wycena_aktywow = Σ flota × cena_klasy × 0,7 (TTD_SKUP_UDZIAL) + Σ obiekty × cena_odkupu (6.5) + Σ zapasy × ref × 0,9
```

- Dziś `TTD_KREDYT_MAKS` = 5 mln stałe. Nowy limit rośnie z majątkiem, więc firma z kopalnią może finansować dalszy rozwój.
- Limit liczy się leniwie przy każdym użyciu linii, nie częściej niż raz na dobę świata (`limit_liczono_s`).
- **Spadek limitu poniżej wykorzystania** nie wywołuje natychmiastowej spłaty. Nowe wypłaty są wstrzymane, a koszty, których saldo nie pokryje, idą w zaległość. Limit może spaść najwyżej o 10% na dobę (łagodzi skok cen ref) *[kalibracja]*.
- Linia jest wspólna dla firmy, nie dla obiektu.

### 4.3. Wypłata

- **Przy założeniu firmy:** linia z limitem startowym 1 mln i wypłatą 1 mln (`kr:<rachunek>:<czas_s>`). To odpowiada dzisiejszemu `TTD_KREDYT_START`. Rachunek osobisty gracza (`gracz`) też może mieć linię, ale nie dostaje wypłaty startowej *[założenie]*.
- **Automatycznie przy koszcie i zakupie** (3.5): pozycje `swiat:bank` −d, rachunek +d w tej samej operacji co koszt; `wykorzystano += d`.
- **Ręcznie** (akcja `kredyt_wez`, ROZBUDOWA `ttd_kredyt`) w krokach `TTD_KREDYT_KROK` (100 000), do wolnego limitu. Dzisiejsza akcja zostaje, zmienia się wnętrze.

### 4.4. Odsetki

```
odsetki(a, b) = wykorzystano × stopa_rok / 100 × (b − a) / (368 × 86 400)        — naliczane w liczniku na odcinkach stałego wykorzystania
```

Licznik dzieli się na odcinki w chwilach zmiany `wykorzystano`. Odsetki są zwykłym **kosztem** (tryb `koszt`): najpierw z salda, potem z linii (kapitalizacja), dopiero potem zaległość.

**Przykład:** wykorzystano 1 000 000 kr przez 1 dobę: 1 000 000 × 0,04 / 368 = 108,70 kr. Zaksięgowane 108 kr, 0,70 zostaje w liczniku. Po 10 dobach łącznie 1 086 kr (10 × 108,70 = 1 086,96).

Zaległość ma stopę 2 × `stopa_rok` *[kalibracja]*, naliczaną w liczniku `zaleglosc:<rachunek>`.

### 4.5. Spłata

Spłata idzie **tylko z dodatniego salda** (tryb `przelew` do `swiat:bank`, `wykorzystano −= kwota`):
- ręcznie (akcja `kredyt_splac`, klucz `sp:<rachunek>:<nonce>`);
- automatycznie, gdy gracz ustawi `splata_auto_prog`: na końcu każdego okna nadwyżka salda ponad próg spłaca kredyt (`spa:<rachunek>:<okno_s>`). Domyślnie wyłączone, więc firma może długo żyć na kredycie (wymaganie autora).

Kolejność spłaty: najpierw zaległości (rozdz. 6) od najstarszej, potem odsetki narosłe w liczniku, potem kapitał.

---

## 5. Utrzymanie — rozdz. 23 (koszty)

### 5.1. Składniki kosztów obiektu (NOWE; dane profili z części 2)

| Składnik | Wzór na odcinek [a, b) o długości τ dób | Odbiorca | Uwagi |
|---|---|---|---|
| konserwacja | `utrzymanie_kr_doba` profilu × mnożnik poziomu (×1,5 na poziom, część 2) × τ | `swiat:tlo` | zawsze 100%, także przy postoju |
| płace | `personel` × `placa_kr_doba` planety × τ × f_postoju | `swiat:tlo` | f_postoju = 1, przy zatrzymaniu (moc 0) 0,3 *[kalibracja]* (postojowe) |
| energia | `energia_mw` × 24 × (0,1 + 0,9 × M) × E_g × τ × `taryfa` | węzeł energii planety (5.3) | M = moc efektywna; E_g = zasilanie grupy obiektu z części 2, 6.4.2; płaci się tylko za energię dostarczoną |
| energia receptury | `energia_mwh` × cykle × E_g × `taryfa` | jw. | przy starcie cyklu (część 2, `gosp_kolejka`) |
| koszt receptury | `koszt_kr` × cykle | `swiat:tlo` | przy starcie cyklu |
| opłata wydobywcza | `r_wyd` × cena_bazowa × urobek_t | skarb Imperium | 5.5 |
| czynsz z umowy | `stawka_kr_doba` × τ | właściciel (`gosp_obiekty_umowy`) | tryb `koszt` |
| udział z umowy | `udzial_proc` × przychód netto okna | finansujący | tylko gdy przychód netto > 0 |
| ochrona | wartość obiektu (cena odkupu) × 0,0002 × (1 − bezpieczenstwo planety) × τ | `swiat:tlo` | *[kalibracja]*; obniża ryzyko piractwa (12.4) |
| licencja | opłata roczna / 368 × τ | skarb (rozdz. 9) | tylko gdy profil lub receptura wymaga licencji |
| podatek obrotowy | `podatek_obrot_proc` planety × wartość transakcji z rynkiem | skarb | domyślnie 0 (5.7) |

Płaci rachunek `finansujacy` obiektu, a gdy go brak, `zarzadca` (część 2, role). Dzięki temu obiekt może prowadzić także gracz osobiście (O2), jeśli autor kiedyś na to pozwoli.

**Brak energii (E_g < 1) zwalnia tylko z części kosztu energii.** Konserwacja i płace idą dalej, bo obiekt istnieje i ludzie są zatrudnieni (odpowiedź na część 3, 16 p. 12).

### 5.2. Stawki planety (ROZBUDOWA `gosp_planety` z części 3)

| Kolumna | Typ | Domyślnie *[kalibracja]* | Znaczenie |
|---|---|---|---|
| `placa_kr_doba` | DECIMAL(10,2) | 150 | płaca na osobę na dobę |
| `taryfa_marza` | DECIMAL(5,3) | 1,25 | marża węzła energii nad kosztem paliwa |
| `stawka_portowa_proc` | DECIMAL(6,4) | 0,004 | opłata portowa od wartości ładunku (5.8) |
| `stawka_portowa_min_t` | DECIMAL(8,3) | 0,05 | minimum kr/t |
| `podatek_obrot_proc` | DECIMAL(6,4) | 0 | podatek od transakcji z rynkiem |
| `r_wyd` | DECIMAL(5,3) | NULL | nadpisanie opłaty wydobywczej (NULL = wartość galaktyczna) |
| `udzial_max` | DECIMAL(5,3) | NULL | nadpisanie limitu udziału (6.5; NULL = 0,25) |
| `ludnosc` | BIGINT | NULL | do PKB per capita (rozdz. 10); dane z ziarna albo od MG |

Słownik wartości galaktycznych (`gosp_oplaty_slownik`, klucz–wartość, z historią zmian w dzienniku MG): `r_wyd = 0,5`, `udzial_max = 0,25`, `skarb_prog_kr`, `kredyt_stopa`, `limit_kredytu_*`, progi windykacji (6.2).

### 5.3. Taryfa energii i przychód elektrowni (odpowiedź na część 2, 12.2 p. 12; część 3, 16 p. 12)

```
taryfa(planeta, t) = ref(paliwo, planeta, t) × paliwo_t_mwh × taryfa_marza        [kr/MWh]
```

Przykład 6.4.5 części 2: paliwo 0,05 t/MWh, cena referencyjna paliwa 600 kr/t *[założenie przykładu]* → 600 × 0,05 = 30 kr/MWh × 1,25 = **37,5 kr/MWh**.

**Kto dostaje zapłatę za energię.** Węzeł energii planety nie ma rachunku. Opłaty z okna dzieli się według udziału w wytworzonej energii (część 2, 6.4: C = moc tła × (1 − Σ udziałów elektrowni gry) + elektrownie graczy z paliwem):

```
przychód_elektrowni_i = Σ opłat okna × (wytworzone_i / wytworzone_razem)
część tła             → swiat:tlo (pochłanianie)
```

Tło też płaci za swoją potrzebę energii (`potrzeba_tla_mw` × Σ czesc_g × E_g × taryfa), ale tylko w części, którą pokrywają elektrownie graczy. Ta kwota idzie z `swiat:tlo` do ich właścicieli (emisja). Część pokryta przez elektrownie tła to przepływ wewnątrz `swiat:tlo`, więc się jej nie księguje.

**Paliwo węzła.** Paliwo dowiezione dla węzła rozładowuje się na rynek planety (część 3, 4.6). To zwykła sprzedaż rynkowi: płaci `swiat:rynek` po cenie skupu. Węzeł bierze paliwo z rynku na rachunek tła. Elektrownia gracza spala paliwo z własnego magazynu wejściowego (część 2), kupione wcześniej, więc jej przychód netto to taryfa minus koszt paliwa. Przy marży 1,25 elektrownia zarabia 25% kosztu paliwa, a dodatkowo zyskuje, gdy kupi paliwo taniej niż ref.

**Taryfa jest jedna dla wszystkich grup.** Pierwszeństwo Imperium i szpitali (część 2, 6.4.2) wynika z decyzji, a nie z ceny, więc nie da się go kupić wyższą opłatą.

**Dopłata kryzysowa do paliwa.** Warunek dotyczy E całej planety, więc program rusza już wtedy, gdy prądu brakuje tylko cywilom. Gdy E < 1 albo `brak_zapasu > 0,5` (część 2, `gosp_energia`), system zakłada (albo budzi) program dotacji `kryzys_paliwo:<planeta>` z szablonu (rozdz. 8): dopłata 30% ref paliwa za tonę rozładowaną na tej planecie, budżet z skarbu Imperium 2 mln na zdarzenie *[kalibracja]*, koniec przy E = 1 przez 3 doby. Klucz `sub:kryzys_paliwo:<planeta>:<ladunek_id>` (część 3).

### 5.4. Koszty przewoźnika na odcinkach (odpowiedź na część 3, 16 p. 10)

Dziś `ttd_koszty_doby` mnoży **bieżącą** flotę przez czas od ostatniego rozliczenia, więc statek kupiony wczoraj płaci za cały tydzień, a sprzedany nie płaci wcale (audyt 4.3).

Zasada **„rozlicz przed zmianą”**: każda zmiana floty (zakup, sprzedaż, najem, zatrudnienie kapitana) najpierw nalicza koszty do chwili zmiany w licznikach `trasa:` / `flota:<firma>`, a dopiero potem zmienia flotę. Koszt między zmianami jest stały, więc liczy się go dokładnie:

```
koszt_floty(a, b) = Σ_statki (utrzymanie_kr_doba × premia_mechanika + najem_stawka + pensja_kapitana) × (b − a) / 86 400
```

Księgowanie: `ksiega_okno('utrzymanie_floty', firma, …)` tryb `koszt`. Warunek „dt ≥ max(86 400, tempo × 600)” znika, bo liczniki działają przy dowolnej długości odcinka.

### 5.5. Opłata wydobywcza i kalibracja wobec transportu (odpowiedź na część 3, 16 p. 3)

```
opłata_wyd = r_wyd × cena_bazowa(towar) × urobek_t        r_wyd = 0,5 *[kalibracja]*
```

Pobierana w chwili wydobycia (ruch `wydobycie` w `gosp_ruchy`), w oknie razem z kosztami obiektu, na skarb Imperium. Liczona od **ceny bazowej**, nie od ref, żeby gracz nie mógł jej obniżyć, zaniżając lokalny rynek.

**Dlaczego to nie wystarcza i co domyka bilans.** Część 3 (10.4) zauważyła, że kopalnia zarabia ok. 40 razy więcej niż kontenerowiec na dobę. Porównywać trzeba jednak **zwrot z kapitału**, a nie dochód na obiekt. Kopalnię się kupuje (6.5), a jej cena rośnie z dochodem:

| | Cena zakupu | Dochód netto / doba | Zwrot |
|---|---|---|---|
| kontenerowiec (6 000 t) | 3 120 000 | ok. 15 000 | ok. 208 dób |
| kopalnia rudy, sprzedaż tylko lokalna (14 800 t/dobę) | 43 200 000 (6.5) | 14 800 × (39 − 20) − 40 000 = 241 200 | ok. 179 dób |
| kopalnia rudy z własną logistyką (u = 0,5 urobku) | 43 200 000 | ok. 360 000 | 120 dób |

(Kopalnia z części 2: W0 = 40 000 t/dobę, jakość 1,1; koszty: konserwacja 4 000 + płace 120 × 150 = 18 000 + energia 20 MW × 24 × 37,5 = 18 000, razem 40 000 kr/dobę; `energia_mw` = 20 to *[założenie przykładu]*.)

Wniosek: **sama kopalnia daje zwrot podobny do statku, a łańcuch kopalnia + transport daje wyraźnie więcej.** To odpowiada intencji promptu: logistyka jest źródłem przewagi. Opłata wydobywcza zasila Imperium, a przez nie subwencje transportowe (rozdz. 8).

### 5.6. Przykład okna kosztów kopalni (x60, okno 3 600 s świata)

Kopalnia poziomu 1 na Talay, moc 100%, E = 1, urobek 1 833 t w oknie (44 000 t/dobę / 24).

| Składnik | Obliczenie | Kwota (licznik) |
|---|---|---|
| konserwacja | 4 000 / 24 | 166,667 |
| płace | 120 × 150 / 24 | 750,000 |
| energia | 20 MW × 1 h × (0,1 + 0,9 × 1) × 1 × 37,5 | 750,000 |
| opłata wydobywcza | 0,5 × 40 × 1 833 | 36 660,000 |
| **razem** | | **38 326,667** |

Operacja `w:koszt:<rachunek_firmy>:<okno_start>` z pozycjami: firma −38 326, `swiat:tlo` +916 (konserwacja 166 + płace 750), odbiorcy energii +750 (tło według udziału, reszta elektrownie graczy), skarb +36 660. Licznik konserwacji zostawia 0,667 kr na następne okno.

### 5.7. Podatki

Podatek obrotowy od transakcji z rynkiem jest **osobnym kosztem** (pozycja w tej samej operacji co `rt:<op>`), a nie zmianą ceny skupu i sprzedaży. Stawka planety domyślnie 0, więc kalibracja części 3 zostaje nietknięta. MG albo fabuła (wydarzenie „zmiana prawa”, rozdz. 12) może ją włączyć (odpowiedź na część 3, 16 p. 9). Podatku dochodowego w etapie 1 nie ma *[założenie]*: jego rolę pełnią opłata wydobywcza, opłaty portowe i licencje.

### 5.8. Opłaty portowe (odpowiedź na część 3, 16 p. 13)

```
stawka_portowa(towar, planeta) = max(stawka_portowa_min_t, stawka_portowa_proc × ref(towar, planeta))      [kr/t za przeładunek]
opłata = stawka × tony × (załadunek + rozładunek)
```

Przykłady przy 0,4%: ruda 40 kr/t → 0,16 kr/t; durastal 350 kr/t → 1,40 kr/t. Dla rudy załadunek i rozładunek to 0,32 kr/t, czyli ok. 20% marży transportu 1,55 kr/t (część 3, 5.3). To odczuwalne, ale nie zabija trasy. Opłatę na przeładunek naliczają terminale wg udziału (część 3, 8.7). Własne nabrzeże może brać do 3 × stawka (górna granica z części 3).

**Podział opłaty:** część terminali graczy wg udziału → ich zarządcy; część NPC → `swiat:tlo`. Opłata za przeładunek na Imperialnym terminalu (jeśli MG takie ustanowi) → skarb.

**Flota NPC też płaci** *[założenie]*: zbiorczo raz na dobę na planetę (`npc:port:<symbol>:<planeta>:<dzien>`, tryb `koszt_npc`). Bez tego terminal gracza zarabiałby tylko na ruchu graczy, a jego cena (6.5) byłaby bliska zera.

---

## 6. Zaległości, windykacja i bankructwo — rozdz. 23 (ścieżka)

### 6.1. Zaległości (NOWE)

```sql
CREATE TABLE ksiega_zaleglosci (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rachunek_id BIGINT UNSIGNED NOT NULL COMMENT 'dłużnik',
  wierzyciel_id BIGINT UNSIGNED NOT NULL,
  op          VARCHAR(96) NOT NULL COMMENT 'operacja kosztu, która nie została w pełni pokryta',
  kwota       BIGINT NOT NULL,
  splacono    BIGINT NOT NULL DEFAULT 0,
  powstala_s  BIGINT NOT NULL,
  status      ENUM('otwarta','splacona','umorzona') NOT NULL DEFAULT 'otwarta',
  UNIQUE KEY uq_ksiega_zaleglosci_op_wier (op, wierzyciel_id),
  KEY ix_ksiega_zaleglosci_rach (rachunek_id, status, powstala_s)
) ENGINE=InnoDB;
```

Zaległość to **wierzytelność**, nie ujemne saldo: wierzyciel dostaje tylko to, co dłużnik zapłacił. Każdy wpływ na rachunek dłużnika najpierw spłaca zaległości od najstarszej (operacja `zal:<zaleglosc>:<wpływ_op>` w tej samej transakcji co wpływ).

### 6.2. Etapy (NOWE) *[kalibracja czasów]*

Etap liczy się z danych, a nie zapisuje przez cron: `etap(r, t) = f(najstarsza otwarta zaległość, Σ zaległości, koszty dobowe)`.

| Etap | Warunek | Skutek |
|---|---|---|
| 0 — zdrowy | brak zaległości, wolny limit ≥ 7 dób kosztów | — |
| 1 — ostrzeżenie | wolny limit + saldo < 7 dób prognozowanych kosztów | powiadomienie firmy (`ttd_powiadom_firme`, ISTNIEJE) i właściciela, raz na dobę |
| 2 — zaległość | otwarta zaległość | ostrzeżenie formalne; blokada przelewów i dywidend (3.5); stopa zaległości ×2; nowe kontrakty i przetargi zablokowane |
| 3 — ograniczenie | zaległość starsza niż 3 doby **albo** Σ > 7 dób kosztów | `moc_limit` = 0,5 dla obiektów dłużnika (6.3); trasy w trybie handlu nie kupują ładunku |
| 4 — zatrzymanie | zaległość starsza niż 10 dób | `moc_limit` = 0; płace postojowe ×0,3; trasy wstrzymane |
| 5 — zajęcie | zaległość starsza niż 30 dób **i** ≥ 24 h realne od wejścia w etap 4 | windykacja majątku (6.4) |
| 6 — upadłość | po zajęciu: zaległości > 0 i brak majątku do sprzedaży | firma `upadla`, umorzenie (6.4) |

- **Wyjście** z każdego etapu do 0 następuje w chwili spłaty wszystkich zaległości (i odzyskania 7 dób zapasu dla etapu 1). System zdejmuje ograniczenie mocy tej samej chwili.
- **Dolny próg czasu realnego** (24 h przed zajęciem) chroni gracza w instancji x3600, gdzie 30 dób świata trwa 12 minut realnych. Etapy 1–4 biegną w czasie świata, bo są odwracalne.
- Rachunek osobisty (`gracz`) przechodzi te same etapy, ale nie ma etapu 5–6 dla majątku osobistego poza obiektami i statkami, które sam finansuje *[założenie]*.

### 6.3. Dławienie przez `moc_limit` (odpowiedź na część 2, 12.2 p. 3)

`gosp_obiekty.moc_limit` ustawia tylko system (część 2). Źródeł ograniczeń jest kilka, więc przechowujemy je osobno:

```sql
CREATE TABLE gosp_ograniczenia_mocy (
  obiekt_id   INT UNSIGNED NOT NULL,
  zrodlo      ENUM('windykacja','isb','wydarzenie','mg','energia') NOT NULL,
  zrodlo_id   VARCHAR(64) NOT NULL DEFAULT '',
  limit_mocy  DECIMAL(4,3) NOT NULL COMMENT '0..1',
  od_s        BIGINT NOT NULL,
  do_s        BIGINT NULL,
  PRIMARY KEY (obiekt_id, zrodlo, zrodlo_id),
  KEY ix_gosp_ograniczenia_do (do_s)
) ENGINE=InnoDB;
```

```
moc_limit(obiekt, t) = min(1, min_{aktywne ograniczenia w t} limit_mocy)
```

Chwile `od_s` i `do_s` to granice odcinków rozliczenia obiektu (część 2, 8.2). Dla windykacji chwile wynikają z etapów, a te z `powstala_s` zaległości. Zaległość powstaje na granicy okna kosztów, więc i chwila zmiany etapu jest deterministyczna. Funkcja `ksiega_chwile_windykacji(rachunek, od, do)` zwraca te chwile do kopca zdarzeń (część 3, rodzaj 2 `wydarzenie`).

### 6.4. Zajęcie, przejęcie, porzucenie, upadłość (odpowiedź na część 2, 12.2 p. 5 i 8)

**Zajęcie (etap 5)**, w kolejności:
1. środki: `ksiega_blokady` rodzaj `zajecie` na całe saldo, natychmiast pobrane na zaległości;
2. zapasy: rezerwacje `zajecie` (`gosp_rezerwacje`, cel `dlug`) i sprzedaż do skupu NPC ostatniej szansy (część 3, 7.3: 0,60–0,70 ref) — przychód spłaca zaległości;
3. statki: sprzedaż stoczni po `TTD_SKUP_UDZIAL` (0,7);
4. obiekty: `status = 'zajety'`, przetarg otwarty (rozdz. 7) przez 7 dób świata i ≥ 24 h realne, cena wywoławcza = cena odkupu (6.5). Bez oferty → odkup przez NPC po cenie odkupu. Kopalni z wyczerpanym złożem NPC nie odkupuje: bez oferty zostaje `porzucony`, bez przychodu (część 2, 4.5.8).

Nadwyżka po spłacie zaległości i kredytu wraca na rachunek firmy, a firma wraca do etapu 0 z mniejszym majątkiem.

**Upadłość (etap 6).** Gdy majątek się skończył, a zaległości zostały:
- zaległości wobec `swiat:*` są umarzane (`status = 'umorzona'`); pieniądz został już wyemitowany przy kredycie, więc umorzenie nie zmienia M;
- zaległości wobec graczy i Imperium są umarzane, a wierzyciel dostaje wpis w historii (dowód do sporu, rozdz. 7);
- linia kredytowa się zamyka, a `wykorzystano` jest umarzane;
- firma dostaje status `upadla`, rachunek `zamkniety`; właściciel osobiście nie odpowiada (spółka) *[założenie]*;
- akcje firmy na CDEX są zawieszane z wartością 0 (rozdz. 11).

**Porzucenie obiektu** przez właściciela (akcja gracza): obiekt wraca do NPC (część 2, 4.5.5) **bez zapłaty**, a kopalnia z wyczerpanym złożem zostaje w grze jako `porzucony` (część 2, 4.5.8); zaległości związane z obiektem zostają przy firmie. Porzucenie jest zablokowane w etapach 3–6, żeby nie uciekać od windykacji.

### 6.5. Cena zakupu, odkupu i przejęcia obiektu; limit udziału (odpowiedź na część 2, 12.2 p. 4, 10 i 11; część 3, 16 p. 14)

```
Dz(obiekt)        = W0 × ref × (1 − r_wyd × cena_bazowa / ref) × u − K           — oczekiwany dochód netto na dobę
cena_zakupu       = max(koszt_budowy_kr profilu i poziomów, N × Dz)                N = 120 dób, u = 0,5 *[kalibracja]*
cena_odkupu (NPC) = 0,65 × cena_zakupu w chwili odkupu × Z / Z0                   — jak skup ostatniej szansy (0,60–0,70)
                    Z = pozostałe złoże, Z0 = złoże początkowe; obiekt bez złoża: Z / Z0 = 1
cena_od_NPC       = cena_zakupu × min(1, dni_wydobycia_do_wyczerpania / N)         — kopalnia, którą NPC wcześniej odkupili
```

**Odkup maleje razem ze złożem** *(decyzja autora, 18|12|16)*. Bez czynnika `Z / Z0` opłacałoby się kupić kopalnię, wydobyć całe złoże i oddać ją NPC za 65% ceny. Teraz każda wydobyta tona obniża odkup tak samo, kopalnia z połową złoża jest warta 32,5% ceny, a wyczerpana 0 kr. Ta sama wartość wchodzi do limitu kredytu, do windykacji i do wyceny aktywów, więc wyczerpana kopalnia nie jest też zabezpieczeniem. Pętli kup–sprzedaj nie ma: złoże starcza na co najmniej 3 lata, czyli `dni / N` jest zawsze większe niż `0,65 × Z / Z0`.

- `u` to „współczynnik zbytu”: jaka część nominalnej produkcji da się sprzedać po ref. 0,5 odpowiada przykładowi części 3 (14 800 t lokalnie + eksport).
- `K` = koszty dobowe z 5.1 przy mocy 100% i E_g = 1.
- Terminal portu (nie ma towaru): `Dz = udzial × obrót_portu_t_doba × stawka_portowa_średnia − K` (część 3, 8.7).
- Elektrownia: `Dz = udzial_mocy × moc_mw × 24 × taryfa × (1 − 1 / taryfa_marza) − K`.
- Stocznia: `Dz = udzial × średnia sprzedaż statków stoczni z 30 dób × marża stoczni − K` (dane z `ttd_swiat`).

**Przykład kopalni rudy (Talay):** Dz = 40 000 × 40 × (1 − 0,5) × 0,5 − 40 000 = 360 000 kr/dobę; cena = 120 × 360 000 = **43,2 mln kr** (koszt budowy 2,5 mln jest niższy). Odkup nietkniętej kopalni = 28,08 mln, z połową złoża = 14,04 mln, wyczerpanej = 0.

**Sprzedaż między graczami** odbywa się po cenie umówionej w kontrakcie (rozdz. 7) w paśmie 0,5–2,0 × cena_zakupu (ochrona przed praniem pieniędzy, 14.1).

**Limit udziału.** Jeden podmiot wraz z firmami tego samego właściciela (afiliacja = ten sam `gracz` jako właściciel firmy) może mieć najwyżej `udzial_max` (domyślnie 0,25) puli danego towaru na planecie (część 2, `gosp_wylanianie_planet`). Wyczerpana kopalnia liczy się do limitu tylko do chwili `udzial_do_s`; potem jej udział ma już następca w tle (część 2, 4.5.8). Zakup ponad limit jest odrzucany; MG może go nadpisać w `gosp_planety.udzial_max` z wpisem w dzienniku. Multikont gracz może obejść afiliację; to zadanie dla ISB i MG (monitoring, rozdz. 9), a nie dla kodu.

### 6.6. Rozliczenie bez crona

Etap windykacji jest funkcją czasu i danych. Każde rozliczenie podmiotu (część 3, `gosp_rozliczenie`) liczy go dla chwil z kopca zdarzeń. Cron (`swiat_kroki`, krok `windykacja`) tylko budzi rozliczenie podmiotów w etapach ≥ 1, żeby powiadomienia wyszły na czas, i wykonuje zajęcie, gdy minął próg realny. Gdy cron nie działa, zajęcie wykona pierwsze wywołanie dotykające firmy (odczyt, akcja gracza, rozliczenie rynku).

---

## 7. Kontrakty, przetargi i konsorcja — rozdz. 18–19 (ogólnie)

### 7.1. Zakres

Kontrakt to umowa między podmiotami z `gosp_podmioty`, rozliczana przez księgę. Rodzaje:

| Rodzaj | Przedmiot | Rozliczenie |
|---|---|---|
| `dostawa` | towar, ilość na okres, miejsce dostawy (obiekt albo rynek planety) | za przyjętą dostawę (ruch w `gosp_ruchy` do obiektu odbiorcy) |
| `przewoz` | zlecenie przewozu (część 3, `gosp_zlecenia`, tryb trasy `zlecenie`) | za ładunek rozładowany (`gosp_ladunki`), kary za opóźnienie |
| `najem` | obiekt albo statek | stawka na dobę (licznik, jak czynsz z `gosp_obiekty_umowy`) |
| `zarzad` | rola zarządcy, operatora albo finansującego obiektu | `gosp_obiekty_umowy` (część 2): kontrakt jest ich nadrzędnym zapisem |
| `sprzedaz` | obiekt, statek, pakiet towaru | jednorazowo, z wydaniem przedmiotu w tej samej transakcji |
| `licencja` / `technologia` | prawo do licencji lub technologii (rozdz. 9.6) | jednorazowo albo okresowo |
| `konsorcjum` | wspólne przedsięwzięcie kilku podmiotów | podział przychodu wg udziałów (7.4) |

### 7.2. Tabele (NOWE)

```sql
CREATE TABLE gosp_kontrakty (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rodzaj      VARCHAR(16) NOT NULL,
  status      ENUM('projekt','negocjacje','podpisany','w_toku','wykonany','zerwany','spor','rozstrzygniety','wygasly') NOT NULL,
  przedmiot_rodzaj VARCHAR(16) NOT NULL COMMENT 'towar, obiekt, statek, zlecenie, licencja, technologia',
  przedmiot_id VARCHAR(64) NULL,
  ilosc       DECIMAL(18,3) NULL, jednostka VARCHAR(8) NULL,
  cena_kr     BIGINT NOT NULL COMMENT 'za jednostkę albo całość (cena_za)',
  cena_za     ENUM('jednostka','calosc','doba') NOT NULL,
  ref_przy_podpisie DECIMAL(14,4) NULL COMMENT 'cena referencyjna w chwili podpisu (pasmo 0,5–2,0)',
  miejsce_planeta_id INT UNSIGNED NULL, miejsce_obiekt_id INT UNSIGNED NULL,
  od_s BIGINT NULL, do_s BIGINT NULL, termin_s BIGINT NULL,
  kaucja_kr   BIGINT NOT NULL DEFAULT 0 COMMENT 'blokada u zobowiązanego (ksiega_blokady)',
  kara_kr     BIGINT NOT NULL DEFAULT 0 COMMENT 'kara umowna za niewykonanie',
  kara_opoznienie_kr_doba BIGINT NOT NULL DEFAULT 0,
  przetarg_id BIGINT UNSIGNED NULL,
  podpisano_s BIGINT NULL,
  wersja      INT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_gosp_kontrakty_status (status, termin_s)
) ENGINE=InnoDB;

CREATE TABLE gosp_kontrakty_strony (
  kontrakt_id BIGINT UNSIGNED NOT NULL,
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL,
  rola        ENUM('zamawiajacy','wykonawca','czlonek','poreczyciel') NOT NULL,
  udzial_proc DECIMAL(6,3) NULL COMMENT 'konsorcjum',
  podpisal_s  BIGINT NULL,
  PRIMARY KEY (kontrakt_id, podmiot_rodzaj, podmiot_id),
  KEY ix_gosp_kontrakty_strony_podmiot (podmiot_rodzaj, podmiot_id)
) ENGINE=InnoDB;

CREATE TABLE gosp_kontrakty_oferty (      -- negocjacje: oferta, kontroferta
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kontrakt_id BIGINT UNSIGNED NOT NULL,
  autor_rodzaj VARCHAR(16) NOT NULL, autor_id VARCHAR(40) NOT NULL,
  warunki JSON NOT NULL COMMENT 'zmieniane pola: cena, ilość, termin, kaucja, kara',
  czas_s BIGINT NOT NULL,
  status ENUM('zlozona','przyjeta','odrzucona','zastapiona') NOT NULL,
  KEY ix_gosp_kontrakty_oferty_k (kontrakt_id, czas_s)
) ENGINE=InnoDB;

CREATE TABLE gosp_kontrakty_rozliczenia (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kontrakt_id BIGINT UNSIGNED NOT NULL,
  zrodlo_op VARCHAR(96) NOT NULL COMMENT 'ruch, ładunek albo okno, które wykonało część kontraktu',
  ilosc DECIMAL(18,3) NOT NULL, kwota BIGINT NOT NULL,
  ksiega_op VARCHAR(96) NOT NULL,
  czas_s BIGINT NOT NULL,
  UNIQUE KEY uq_gosp_kontrakty_rozl (kontrakt_id, zrodlo_op)
) ENGINE=InnoDB;

CREATE TABLE gosp_kontrakty_historia (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kontrakt_id BIGINT UNSIGNED NOT NULL,
  czas_s BIGINT NOT NULL, kto VARCHAR(64) NOT NULL,
  zdarzenie VARCHAR(32) NOT NULL, opis VARCHAR(255) NULL,
  KEY ix_gosp_kontrakty_hist (kontrakt_id, czas_s)
) ENGINE=InnoDB;
```

### 7.3. Przepływ pieniędzy i zabezpieczeń

1. **Podpis** (wszystkie strony, `podpisal_s`). W jednej transakcji: sprawdzenie pasma ceny (0,5–2,0 × `ref`; potwierdzenie dla części 3, 16 p. 8), blokada kaucji wykonawcy (`ksiega_blokady`, rodzaj `kaucja`, klucz `kon:<id>:kaucja`), opcjonalnie blokada zapłaty zamawiającego (rodzaj `budzet`, `kon:<id>:budzet`). Zamawiający bez blokady płaci w trybie `zakup` w chwili rozliczenia i może wtedy nie mieć środków (to jego ryzyko, nie wykonawcy: kaucja wykonawcy wraca).
2. **Wykonanie częściowe:** zdarzenie wykonawcze (dostawa do obiektu, rozładunek ładunku) wywołuje `kontrakt_rozlicz(kontrakt, zrodlo_op, ilosc)`. Wstawia wiersz `gosp_kontrakty_rozliczenia` (UNIQUE na `zrodlo_op`, więc ta sama dostawa nie zapłaci się dwa razy) i operację `kon:<id>:<rozliczenie_id>`, w tej samej transakcji co ruch towaru. **Nie da się rozliczyć niewykonanego kontraktu**, bo płatność powstaje tylko z ruchu albo ładunku, który istnieje w dzienniku części 2 lub 3.
3. **Termin:** przy `termin_s` (zdarzenie w kopcu) kontrakt niewykonany w całości: kara umowna pobierana z kaucji (`ksiega_pobierz_blokade`) na zamawiającego, reszta kaucji zwolniona, status `zerwany`. Kara za opóźnienie narasta w liczniku od `termin_s` do wykonania.
4. **Spór:** strona zgłasza spór (`status = 'spor'`). Wszystkie płatności i zwolnienia blokad są wstrzymane, a MG rozstrzyga akcją `mg_kontrakt_rozstrzygnij` (podział kaucji i blokady, wpis w dzienniku interwencji). Dowody to historia, rozliczenia i ładunki.
5. **Wycofanie oferty** przed podpisem nic nie kosztuje. Po podpisie wycofanie = zerwanie (kara).

### 7.4. Przetargi i konsorcja

```sql
CREATE TABLE gosp_przetargi (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  zamawiajacy_rodzaj VARCHAR(16) NOT NULL, zamawiajacy_id VARCHAR(40) NOT NULL,
  tryb ENUM('otwarty','zamkniety') NOT NULL,
  wzor_kontraktu JSON NOT NULL COMMENT 'rodzaj, przedmiot, ilość, termin, kaucja, kara',
  kryterium ENUM('cena','termin','cena_termin') NOT NULL DEFAULT 'cena',
  wadium_kr BIGINT NOT NULL DEFAULT 0,
  cena_max_kr BIGINT NULL, cena_min_kr BIGINT NULL COMMENT 'zakup / sprzedaż (np. licytacja zajętego obiektu)',
  otwarcie_s BIGINT NOT NULL, zamkniecie_s BIGINT NOT NULL,
  status ENUM('otwarty','rozstrzygniety','uniewazniony') NOT NULL,
  zwyciezca_oferta_id BIGINT UNSIGNED NULL
) ENGINE=InnoDB;

CREATE TABLE gosp_przetargi_oferty (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  przetarg_id BIGINT UNSIGNED NOT NULL,
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL,
  cena_kr BIGINT NOT NULL, termin_s BIGINT NULL,
  zaproszony TINYINT(1) NOT NULL DEFAULT 0,
  czas_s BIGINT NOT NULL,
  status ENUM('zlozona','wycofana','wygrana','przegrana') NOT NULL,
  UNIQUE KEY uq_gosp_przetargi_oferta (przetarg_id, podmiot_rodzaj, podmiot_id)
) ENGINE=InnoDB;
```

- **Otwarty:** ofertę składa każdy podmiot bez etapu windykacji ≥ 2. **Zamknięty:** tylko zaproszeni (wiersze z `zaproszony = 1` zakłada zamawiający).
- Oferta wymaga blokady wadium (`prz:<przetarg>:<podmiot>:wadium`, tryb jak kaucja). Wadia przegranych są zwalniane przy rozstrzygnięciu. Wadium zwycięzcy przechodzi w kaucję kontraktu. Zwycięzca, który nie podpisze w 1 dobie, traci wadium na rzecz zamawiającego.
- Rozstrzygnięcie leniwie przy `zamkniecie_s` (zdarzenie w kopcu), według kryterium; remis wygrywa wcześniejsza oferta.
- Oferty są jawne dopiero po zamknięciu (anty-podbijanie). Oferta podmiotu afiliowanego z zamawiającym jest odrzucana.
- Licytacja zajętego obiektu (6.4) to przetarg otwarty z `cena_min_kr` = cena odkupu i zamawiającym = `imperium` (komornik).

**Konsorcjum** to kontrakt `konsorcjum` z członkami i `udzial_proc` (suma 100). Nie ma własnego rachunku: przychód kontraktu, którego wykonawcą jest konsorcjum, dzieli się w jednej operacji na pozycje członków według udziałów (reszta z zaokrągleń do lidera). Koszty ponosi każdy członek za swój wkład (obiekt, statek). Konsorcjum, które chce mieć wspólny majątek, zakłada firmę (ISTNIEJE: `ttd_firma_zaloz`) i staje się zwykłym podmiotem.

### 7.5. Transfer technologii (odpowiedź na część 2, 12.2 p. 14)

Technologię nadaje MG (część 2, 10.8). Przekazanie między podmiotami idzie przez kontrakt `technologia`: w jednej transakcji `INSERT gosp_technologie_podmiotow (…, zrodlo = 'kontrakt:<id>')` i płatność `kon:<id>:…`. Licencja na technologię (okresowa) ma `do_s`; po wygaśnięciu wiersz traci ważność. Kradzież przez wywiad to akcja MG albo misji (`zrodlo = 'wywiad:<id>'`), bez płatności, z wpisem w dzienniku. Sprzedawca technologii jej nie traci (wiedza), chyba że kontrakt mówi `wylacznosc`, a to zatwierdza MG.

---

## 8. Subwencje Imperium — rozdz. 20 (ogólnie)

> **Wdrożone (migracja 188, SQL 113, `api/gosp_polityka.php`, `gm/gospodarka_polityka.js`, `js/aplikacje/polityka.js`)** — prościej niż w projekcie poniżej:
> cła, dotacje, licencje i blokady to jedna tabela `gosp_przepisy` (obszar: planeta, region, galaktyka; towar, kategoria albo każdy; `od_s`–`do_s`),
> do tego `gosp_licencje` i `gosp_dotacje_salda`. Ogłasza je MG w Gospodarka → Polityka. Działają na kursy OPEN TTD:
> - **Cło**: % wartości rynkowej przy rozładunku (przywóz) albo załadunku (wywóz). Bez frachtu i dostaw kontraktowych.
> - **Dotacja**: kr/t za towar spoza obszaru, tylko za dostawy netto właściciela firmy; budżet i limit na gracza.
> - **Licencja**: warunek uruchomienia trasy; trasa już działająca płaci za każdy kurs karę 10% opłaty (co najmniej 500 kr). Wniosek ze zgodą MG albo od razu.
> - **Blokada**: zawsze z terminem. Statek, który już ładuje, kończy załadunek; statek w drodze czeka z ładunkiem w porcie; nowy załadunek rusza po blokadzie.
>
> Nie wdrożono: konta ISB, sankcji na firmy, dotacji innych fundatorów niż Skarb Imperium ani licencji na zakłady. Kontrole celne przesyłek są w `api/ttd_przemyt.php`.

### 8.1. Rodzaje

`przemyslowe`, `transportowe`, `regionalne`, `strategiczne`, `wojskowe`, `kryzysowe`. Każdy program ma fundatora (domyślnie `imperium`, ale może to być frakcja albo gracz), budżet, limit na podmiot, termin i warunki.

### 8.2. Tabele (NOWE)

```sql
CREATE TABLE gosp_dotacje_programy (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kod VARCHAR(48) NOT NULL COMMENT 'np. metal_kuat, kryzys_paliwo:<planeta>',
  rodzaj VARCHAR(16) NOT NULL,
  fundator_rodzaj VARCHAR(16) NOT NULL DEFAULT 'imperium', fundator_id VARCHAR(40) NOT NULL DEFAULT 'imperium',
  podstawa ENUM('dostawa_t','wydobycie_t','produkcja_t','przewoz_t','obiekt_doba') NOT NULL,
  towar VARCHAR(40) NULL, kategoria VARCHAR(40) NULL,
  planeta_cel_id INT UNSIGNED NULL, region_cel TINYINT UNSIGNED NULL,
  stawka_kr DECIMAL(12,4) NULL COMMENT 'za jednostkę podstawy',
  stawka_proc_ref DECIMAL(6,4) NULL COMMENT 'albo % ceny referencyjnej',
  budzet_kr BIGINT NOT NULL, wyplacono_kr BIGINT NOT NULL DEFAULT 0,
  limit_podmiot_kr BIGINT NULL,
  wyklucz_dni SMALLINT UNSIGNED NOT NULL DEFAULT 14 COMMENT 'N dób dla wywozu zwrotnego',
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  status ENUM('projekt','aktywny','wstrzymany','zakonczony') NOT NULL,
  szablon VARCHAR(32) NULL COMMENT 'kryzys_paliwo — zakładany przez system',
  UNIQUE KEY uq_gosp_dotacje_kod (kod)
) ENGINE=InnoDB;

CREATE TABLE gosp_dotacje_salda (            -- netto dostaw na podmiot (z afiliacją)
  program_id INT UNSIGNED NOT NULL,
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL COMMENT 'podmiot główny grupy afiliacji',
  dostarczono DECIMAL(18,3) NOT NULL DEFAULT 0,
  wywieziono  DECIMAL(18,3) NOT NULL DEFAULT 0,
  oplacono    DECIMAL(18,3) NOT NULL DEFAULT 0,
  wyplacono_kr BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (program_id, podmiot_rodzaj, podmiot_id)
) ENGINE=InnoDB;

CREATE TABLE gosp_dotacje_wyplaty (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  program_id INT UNSIGNED NOT NULL,
  zrodlo_op VARCHAR(96) NOT NULL COMMENT 'ładunek albo okno kursów',
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL,
  ilosc DECIMAL(18,3) NOT NULL, kwota BIGINT NOT NULL,
  ksiega_op VARCHAR(96) NOT NULL, czas_s BIGINT NOT NULL,
  UNIQUE KEY uq_gosp_dotacje_wyplaty (program_id, zrodlo_op)
) ENGINE=InnoDB;
```

### 8.3. Przepływ i ochrona przed podwójną wypłatą

Przykład z promptu: **15 kr/t metalu dostarczonego na Kuat.**

1. **Aktywacja:** blokada całego budżetu na rachunku fundatora (`ksiega_blokady` rodzaj `budzet`, klucz `dot:<program>:budzet`). Budżetu nie da się przekroczyć, bo każda wypłata to pobranie z tej blokady.
2. **Zdarzenie:** rozładunek ładunku metalu na Kuat (rynek albo obiekt; część 3, `gosp_ladunki`). W transakcji rozładunku:
   - `dostarczono += t` dla grupy afiliacji przewoźnika (albo właściciela towaru przy kontrakcie `dostawa`);
   - `do_wyplaty_t = max(0, dostarczono − wywieziono − oplacono)`;
   - wypłata = `do_wyplaty_t × 15`, przycięta do reszty budżetu i limitu podmiotu; `oplacono += do_wyplaty_t`;
   - wiersz `gosp_dotacje_wyplaty` (UNIQUE `program_id, zrodlo_op`, klucz `sub:<program>:<ladunek_id>` z części 3) i pobranie z blokady.
3. **Wywóz zwrotny:** załadunek tego towaru na tej planecie przez tę samą grupę afiliacji w ciągu `wyklucz_dni` od ostatniej dostawy zwiększa `wywieziono`. Kolejna dostawa najpierw „odrabia” wywóz, zanim znów zarobi dopłatę (odpowiedź na część 3, 12.2 i 16 p. 7).
4. **Wyczerpanie budżetu** albo `do_s` → status `zakonczony`, reszta blokady zwolniona.

Trzy niezależne zabezpieczenia: UNIQUE na źródle (ten sam ładunek nie zapłaci się dwa razy), saldo netto (towar w kółko nie zapłaci się dwa razy), blokada budżetu (nie przekroczy się kwoty).

**Szablon `kryzys_paliwo`** (5.3) zakłada program automatycznie z kodem `kryzys_paliwo:<planeta>`, a gdy program istnieje, tylko go wznawia. Wymaga środków na skarbie: gdy skarb ma mniej niż budżet, program startuje z tym, co jest, a panel MG pokazuje ostrzeżenie.

---

## 9. ISB i wpływy polityczne — rozdz. 21

### 9.1. Licencje (odpowiedź na część 2, 12.2 p. 6)

```sql
CREATE TABLE gosp_licencje_slownik (
  kod VARCHAR(40) PRIMARY KEY,
  nazwa VARCHAR(120) NOT NULL,
  zakres ENUM('profil','towar','receptura','obszar','dzialalnosc') NOT NULL,
  oplata_kr BIGINT NOT NULL DEFAULT 0, oplata_rok_kr BIGINT NOT NULL DEFAULT 0,
  wydawca_rodzaj VARCHAR(16) NOT NULL DEFAULT 'imperium', wydawca_id VARCHAR(40) NOT NULL DEFAULT 'imperium',
  wymaga_zgody TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1 = wniosek rozpatruje MG/ISB',
  waznosc_dni SMALLINT UNSIGNED NULL
) ENGINE=InnoDB;

CREATE TABLE gosp_licencje (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kod VARCHAR(40) NOT NULL,
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL,
  planeta_id INT UNSIGNED NULL, region TINYINT UNSIGNED NULL COMMENT 'NULL = galaktyka',
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  status ENUM('wniosek','aktywna','zawieszona','cofnieta','wygasla','odrzucona') NOT NULL,
  powod VARCHAR(255) NULL,
  KEY ix_gosp_licencje_podmiot (podmiot_rodzaj, podmiot_id, kod, status)
) ENGINE=InnoDB;
```

- `gosp_licencja_ma(podmiot, kod, planeta, t)` (część 2) zwraca prawdę, gdy istnieje licencja `aktywna` w zakresie i w czasie. Do wdrożenia tej części zachowanie z części 2 (tylko MG) zostaje.
- Opłata jednorazowa w trybie `zakup` (`lic:<id>:wydanie`), roczna jako licznik kosztu (5.1).
- Cofnięcie albo zawieszenie licencji profilu: ograniczenie mocy `isb` = 0 dla obiektów, których dotyczy (6.3). Cofnięcie licencji towaru: zakaz zakupu i sprzedaży tego towaru na rynku przez podmiot (sprawdzenie w `rynek_kwotuj`).

### 9.2. Cła

```sql
CREATE TABLE gosp_cla (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  planeta_id INT UNSIGNED NULL, region TINYINT UNSIGNED NULL,
  towar VARCHAR(40) NULL, kategoria VARCHAR(40) NULL,
  kierunek ENUM('przywoz','wywoz') NOT NULL,
  stawka_proc DECIMAL(6,4) NOT NULL COMMENT 'od ref',
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  zrodlo VARCHAR(48) NOT NULL COMMENT 'mg, wydarzenie:<id>, sankcja:<id>'
) ENGINE=InnoDB;
```

Cło pobiera się przy rozładunku (przywóz) albo załadunku (wywóz) między regionami albo na planetę z cłem, w tej samej transakcji co przeładunek: klucz `clo:<ladunek_id>:<p|w>`, tryb `koszt`, na skarb. Domyślnie ceł nie ma *[założenie]*: to narzędzie fabularne MG i wydarzeń (embargo, wojna).

### 9.3. Kontrole celne, inspekcje, kontrabanda

`gosp_towary.kontrabanda` (ISTNIEJE, migracja 138) oznacza towary zakazane.

```sql
CREATE TABLE gosp_kontrole (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  rodzaj ENUM('celna','inspekcja_obiektu','audyt_finansowy') NOT NULL,
  cel VARCHAR(16) NOT NULL, cel_id VARCHAR(64) NOT NULL COMMENT 'ladunek, obiekt, rachunek',
  podmiot_rodzaj VARCHAR(16) NOT NULL, podmiot_id VARCHAR(40) NOT NULL,
  czas_s BIGINT NOT NULL,
  zleceniodawca VARCHAR(16) NOT NULL COMMENT 'los, isb, mg',
  wynik ENUM('czysto','grzywna','konfiskata','zatrzymanie','sankcja') NOT NULL,
  grzywna_kr BIGINT NOT NULL DEFAULT 0,
  konfiskata_t DECIMAL(18,3) NOT NULL DEFAULT 0,
  opis VARCHAR(255) NULL,
  UNIQUE KEY uq_gosp_kontrole_cel (rodzaj, cel, cel_id)
) ENGINE=InnoDB;
```

- **Kontrola losowa przy rozładunku:** `p = p0 × (2 − bezpieczenstwo) × (kontrabanda ? 3 : 1)`, p0 = 0,02 *[kalibracja]*. Los deterministyczny: `ttd_los(op ładunku)` (ISTNIEJE), więc ponowienie daje ten sam wynik, a UNIQUE na celu nie pozwala kontrolować tego samego ładunku dwa razy.
- **Wynik dla kontrabandy:** konfiskata (rezerwacja `zajecie` na ładunek, cel `isb`, przekazanie towaru do `imperium`, część 2) i grzywna 2 × wartość ref (tryb `koszt`, klucz `isb:<kontrola>`). Towar legalny bez licencji: grzywna 0,5 × wartość, bez konfiskaty.
- **Zatrzymanie** statku: opóźnienie ładunku (`opoznienie_s` w części 3) o 1–3 doby.
- **Inspekcja obiektu** i **audyt finansowy** zleca ISB albo MG. Audyt czyta księgę (przepływy z afiliowanymi, przelewy przed zaległością).

### 9.4. Sankcje, blokady, koncesje, monitoring

```sql
CREATE TABLE gosp_sankcje (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  podmiot_rodzaj VARCHAR(16) NULL, podmiot_id VARCHAR(40) NULL COMMENT 'NULL = sankcja na obszar',
  planeta_id INT UNSIGNED NULL, region TINYINT UNSIGNED NULL,
  rodzaj ENUM('zakaz_handlu','zakaz_ladowania','zamrozenie_rachunku','limit_mocy','blokada_planety','embargo_towaru') NOT NULL,
  towar VARCHAR(40) NULL,
  parametr DECIMAL(10,4) NULL COMMENT 'np. limit mocy',
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  autor VARCHAR(64) NOT NULL, powod VARCHAR(255) NOT NULL,
  KEY ix_gosp_sankcje_podmiot (podmiot_rodzaj, podmiot_id),
  KEY ix_gosp_sankcje_planeta (planeta_id)
) ENGINE=InnoDB;
```

| Sankcja | Skutek |
|---|---|
| `zakaz_handlu` | `rynek_kwotuj` odmawia podmiotowi |
| `zakaz_ladowania` | trasy podmiotu na planetę dostają stan `zablokowany` (część 3, 8.6) |
| `zamrozenie_rachunku` | `ksiega_rachunki.status = 'zamrozony'`: tylko koszty i spłaty; środki nie wychodzą |
| `limit_mocy` | `gosp_ograniczenia_mocy`, źródło `isb` |
| `blokada_planety` | `gosp_planety.sytuacja = 'blokada'`, `rynek_otwarty = 0` od `od_s` do `do_s` (odpowiedź na część 3, 16 p. 5); chwile to zdarzenia rodzaju 2 |
| `embargo_towaru` | cło 100% albo zakaz towaru na obszarze |

**Kto może.** MG zawsze. Postać z uprawnieniem ISB może zakładać kontrole, licencje (rozpatrywać wnioski) i sankcje na podmioty; blokadę planety tylko MG *[założenie]*. Sposób nadawania uprawnienia ISB (ranga, rola konta) ustala część 5.

**Koncesje** to licencje rodzaju `obszar` z limitem liczby posiadaczy na planecie (np. jedyna koncesja na port wojenny). Limit sprawdza wydanie licencji.

**Monitoring** (ROZBUDOWA `wywiad.php`): raport podmiotu z księgi (przepływy 30 dni wg kontrahentów, udział przelewów do afiliowanych, przelewy w ciągu 7 dób przed pierwszą zaległością), licencje, kontrole, sankcje. Alarm dla ISB i MG przy: obrocie z afiliowanymi > 50% przychodów, cenach kontraktów przy granicy pasma, nagłym wzroście salda gracza bez przychodów z działalności.

### 9.5. Grzywny i konfiskaty a bankructwo

Grzywna to koszt (tryb `koszt`), więc może wpędzić firmę w zaległość. Konfiskata nie jest pieniężna; towar przechodzi do `imperium` i Imperium może go sprzedać na rynek (wpływ do skarbu).

### 9.6. Pakiety startowe (odpowiedź na część 2, 12.2 p. 13)

Specjalizacja firmy (`PROFILE_FIRM`, ISTNIEJE) wybiera tylko pakiet startowy. Pakiet przyznaje `ttd_firma_zaloz` w tej samej transakcji co założenie, raz na firmę (`dane.ttd.statki_start`, ISTNIEJE, i klucz `start:<firma>`).

| Specjalizacja | Pakiet | Wartość ok. |
|---|---|---|
| transport | **5 statków najtańszej klasy `typ = 'lekki'` dostępnej w roku świata** (`od_roku ≤ rok`), wybieranej z `TTD_KLASY` po `cena_kr`; dziś `gx1` (GX1 Short Hauler, 60 t, 44 000 kr) | 220 000 |
| wydobycie | udział 1% w jednej kopalni wyłonionej na planecie siedziby (`udzial_proc` w `gosp_obiekty_umowy`, rola `finansujacy`; przydział bez zapłaty z wpisem `start`) albo, gdy brak, kredyt +500 000 | do ok. 450 000 |
| przetwórstwo / produkcja | 2 000 t surowca bazowego profilu w magazynie siedziby + 2 statki pakietu transportowego | ok. 170 000 |
| handel | 3 statki pakietu transportowego + limit kredytu +500 000 | ok. 130 000 + limit |

- Statki pakietu i towar są **emisją majątku**, nie pieniędzy; w księdze nie ma operacji, w historii obiektu i statku jest zapis `start`.
- Wszyscy dostają linię kredytową 1 mln z wypłatą (4.3).
- **W obu światach** *[założenie]*: dziś pakiet działa tylko w instancjach (`instancja_kod() === null → return`). Wartość pakietu (ok. 0,2–0,45 mln) jest mniejsza niż kredyt startowy, więc nie psuje gry właściwej. Gdy autor zechce, warunek wraca jedną stałą.
- „5 najtańszych małych kurierów” czytamy jako 5 sztuk najtańszej klasy, a nie 5 różnych klas (wtedy gx1, yt1000, tl1800, barloz, g9_rigger, razem 342 000 kr). Oba warianty to jedna linijka *[założenie]*.

---

## 10. PKB planet — rozdz. 24

### 10.1. Zasada

PKB liczymy **metodą wartości dodanej z dzienników przepływów**, a nie z sald, więc przelewy, kredyty, dywidendy i transakcje między afiliowanymi nie wchodzą wcale. Każda tona towaru jest liczona raz: jako urobek tam, gdzie ją wydobyto, i tylko jako wartość dodana tam, gdzie ją przetworzono.

| Składnik | Źródło | Wartość |
|---|---|---|
| tło | `prod_tla` i `zuz_tla` z części 3, 4.5 (z E_g, bez wahań z części 2, 4.5.8) i obecny wzór `publ_rynek` | (produkcja + 0,3 × zużycie) × cena (ISTNIEJE, `PUBL_PRZETWORSTWO`) |
| wydobycie graczy | `gosp_ruchy` rodzaj `wydobycie` | urobek × cena |
| przetwórstwo graczy | `gosp_ruchy` `produkcja` − `zuzycie` dla obiektu | (wyroby − nakłady) × cena |
| usługi transportowe | `ttd_kursy` (fracht, marża handlu), `gosp_kontrakty_rozliczenia` (przewóz), opłaty portowe | przychód usług, przypisany planecie rozładunku |
| energia | przychód elektrowni graczy − koszt paliwa | wartość dodana elektrowni |
| konsumpcja | `zuzycie_tla` × cena | do wskaźnika, nie do sumy (już w tle) |
| import / eksport | `gosp_ladunki` przy rozładunku / załadunku, `obrot_kupno_t` / `obrot_sprzedaz_t` (część 3, 5.4) | bilans handlowy = eksport − import |

**„Cena”** występuje w dwóch wersjach: **nominalnej** (`ref` z części 3, w danej dobie) i **realnej** (`cena_bazowa_kr_t`, stała). Wzrost realny jest więc wolny od inflacji cen.

### 10.2. Tabela (NOWE)

```sql
CREATE TABLE gosp_pkb_dzien (
  planeta_id   INT UNSIGNED NOT NULL,
  dzien        INT NOT NULL COMMENT 'doba świata',
  tlo_kr       BIGINT NOT NULL, tlo_real_kr BIGINT NOT NULL,
  wydobycie_kr BIGINT NOT NULL, wydobycie_real_kr BIGINT NOT NULL,
  przetworstwo_kr BIGINT NOT NULL, przetworstwo_real_kr BIGINT NOT NULL,
  uslugi_kr    BIGINT NOT NULL,
  energia_kr   BIGINT NOT NULL,
  konsumpcja_kr BIGINT NOT NULL,
  import_kr    BIGINT NOT NULL, eksport_kr BIGINT NOT NULL,
  pkb_kr       BIGINT NOT NULL COMMENT 'nominalne = tlo + wydobycie + przetworstwo + uslugi + energia',
  pkb_real_kr  BIGINT NOT NULL,
  wykorzystanie DECIMAL(5,4) NOT NULL COMMENT 'Σ produkcja faktyczna / Σ nominalna obiektów planety',
  aktywnosc    DECIMAL(5,4) NOT NULL COMMENT 'udział produkcji graczy w całości',
  zamknieto    TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (planeta_id, dzien)
) ENGINE=InnoDB;
```

- Wiersz doby liczy się leniwie przy pierwszym odczycie po końcu doby, kiedy wszystkie obiekty i trasy planety są rozliczone do jej końca (część 3, `rynek_do_s`). Do tego czasu `zamknieto = 0` i odczyt pokazuje szacunek. Cron tylko przyspiesza zamknięcie.
- Przy x3600 doba trwa 24 s realne; jeden wiersz na planetę na dobę to ok. 3 600 wierszy na planetę na rok realny dla planet aktywnych. Planety bez obiektów graczy nie dostają wierszy: ich PKB to stałe tło liczone ze wzoru (jak dziś). Wiersze starsze niż 368 dób świata agreguje się do miesięcy *[założenie]*.

**Wskaźniki pochodne** (bez zapisu): per capita = pkb / `ludnosc` (gdy znana), wzrost = pkb_real(d) / średnia pkb_real(d−30…d−1) − 1, bilans handlowy = eksport − import.

### 10.3. Przykład (Talay, jedna doba)

| Składnik | Obliczenie | Nominalne (ref 39 kr/t) | Realne (baza 40 kr/t) |
|---|---|---|---|
| tło rudy | (5 000 000 − 44 000 t przejętych przez gracza) × 39 | 193 284 000 | 198 240 000 |
| wydobycie gracza | 44 000 × 39 | 1 716 000 | 1 760 000 |
| usługi (fracht i marża rozładowane na Talay) | | 120 000 | 120 000 |
| **PKB** | | **195 120 000** | **200 120 000** |

Przejęcie kopalni przez gracza nie zmienia PKB (tło traci tyle, ile zyskuje gracz; część 2, 4.5.3). Wyczerpanie kopalni obniża PKB do chwili odkrycia następnego złoża (część 2, 4.5.8). PKB rośnie dopiero wtedy, gdy gracz produkuje więcej (udoskonalenia, lepsze M i E) albo gdy powstaje wartość dodana (przetwórstwo, transport).

### 10.4. Zmiana w danych publicznych (ROZBUDOWA `publiczne.php`)

`publ_pkb` zwraca ostatnią zamkniętą dobę z `gosp_pkb_dzien`, a dla planet bez wierszy dzisiejszy wzór. Rok = Σ ostatnich 368 dób (albo dzisiejsze × 368 dla tła).

---

## 11. CDEX powiązany z gospodarką — rozdz. 25

### 11.1. Dwa rodzaje instrumentów

| Instrument | Dziś (ISTNIEJE) | Fundament po zmianie |
|---|---|---|
| towar | F = cena × `wydarzenia_wplyw` × `gielda_podaz` × (instancje) `ttd_gielda_wyniki` | bez zmian; `wydarzenia_wplyw` czyta nowe tabele (12.6); `gielda_podaz` z dziennika dnia notowania zamiast dzisiejszych `ttd_zapasy` (odpowiedź na część 3, 16 p. 15) |
| firma (podmiot) | jak towar, z mnożnikami | **wartość fundamentalna z bilansu i wyników** (11.2) |
| indeks planety (NOWE) | — | PKB realne planety (11.3) |

### 11.2. Wartość fundamentalna firmy (NOWE)

```
aktywa     = saldo + Σ blokady własne (kaucje, wadia) + wycena floty (cena × 0,7) + Σ obiekty × cena_odkupu (6.5) + zapasy × ref × 0,9
zobowiązania = kredyt.wykorzystano + Σ zaległości otwarte + liczniki odsetek
majątek_netto = aktywa − zobowiązania
zysk_30   = średni dzienny wynik z księgi za 30 dób (przychody − koszty; bez przelewów, kredytu, dotacji afiliowanych i transakcji z afiliowanymi)
F_firma   = max(0, 0,6 × majątek_netto + 0,4 × 120 × max(0, zysk_30)) / liczba_akcji
```

Wycena jest zapisywana raz na dobę w `gosp_wyceny` (podmiot, dzień, składniki) dla przejrzystości i dla wywiadu; liczy się leniwie przy pierwszym notowaniu doby. Kurs rynkowy nadal wraca do F w logarytmie z szumem (ISTNIEJE), więc spekulacja może go oddalać od fundamentu, ale nie trwale.

**Ochrona przed sztucznym pompowaniem:**
- PKB nie mnoży F firmy. Planeta rośnie → firma zarabia więcej → rośnie `zysk_30`. Jedynym wprost dodanym czynnikiem jest nastrój `(1 + 0,1 × tanh(wzrost_PKB_planet_siedziby_i_obiektów))`, czyli najwyżej ±10%.
- Transakcje z afiliowanymi i przelewy są wyłączone z `zysk_30`, więc firma nie podbije wyceny, płacąc sama sobie.
- Firma w etapie windykacji ≥ 3 ma F przycięte do majątku netto (bez członu zysku); upadła ma 0 i notowania zawieszone.

**Przykład:** firma z kopalnią (43,2 mln zakupu, odkup 28,08 mln), saldo 2 mln, kredyt 10 mln, zysk 30 dób 300 000 kr/dobę, 1 000 000 akcji:
majątek netto = 2 + 28,08 − 10 = 20,08 mln; F = (0,6 × 20,08 mln + 0,4 × 120 × 0,3 mln) / 1 mln = (12,05 + 14,4) mln / 1 mln = **26,45 kr/akcję**.

### 11.3. Indeks planety (NOWE)

`F_indeks(planeta, d) = 100 × pkb_real(d) / pkb_real(dzień bazowy)`, z tym samym mechanizmem powrotu i szumu. Indeks pozwala grać na rozwój planety bez dotykania firm.

### 11.4. Giełda a księga i rejestr podmiotów

- **Wyścig w `gielda_transakcja` — ISTNIEJE (naprawiony, commit `7750061`).** Dziś w `api/gielda.php` l. 760–801 cała transakcja odbywa się wewnątrz `zmien('bank')`: `SELECT … FROM portfele_gieldowe … FOR UPDATE`, sprawdzenie ilości akcji, `bank_obciaz` / `bank_uznaj`, zapis portfela i `INSERT transakcje_gieldowe`, wszystko w jednej transakcji SQL pod blokadą banku. Wcześniejsze sprawdzenie bez blokady jest tylko wstępne i nie szkodzi. Zostaje jedno ograniczenie: handluje tylko rachunek osobisty `u['id']`.
- **Po przejściu na księgę (ROZBUDOWA):** kolejność `portfele_gieldowe FOR UPDATE` → `ksiega_*` (księga ostatnia, rozdz. 2), operacja `gielda:<id transakcji>` z kluczem z jednorazowego `nonce` zlecenia, strona przeciwna = `swiat:rynek` dla emisji pierwotnej (MG) albo rachunek sprzedającego. Handlować może też firma (rachunek `firma`), gdy gracz jest jej właścicielem.
- **Rejestr (ROZBUDOWA `podmioty`, odpowiedź na część 2, 12.2 p. 1):** kolumny `gosp_rodzaj`, `gosp_id` z UNIQUE. `gielda_podmiot_uzytkownika` szuka po (`gracz`, ID konta), a nie po nazwie postaci; `gielda_zapisz_sql` przestaje tworzyć wiersze po nazwie. Tabela `towary` giełdy dostaje `gosp_towar_kod` (powiązanie z `gosp_towary.kod`).

---

## 12. Wydarzenia gospodarcze — rozdz. 26

### 12.1. Co się zmienia

Dziś wydarzenie ma dokładność doby i skutki tylko cenowe i informacyjne (ISTNIEJE). Część 2 potrzebuje funkcji mnożników z **listą chwil zmian** (granice odcinków), a część 3 mnożnika `W_wyd` dla ceny, czasu i ryzyka. Dlatego wydarzenia przechodzą do tabel relacyjnych z czasem w sekundach świata. Nazwy `gosp_wydarzenia*`, bo `wydarzenia` to martwa tabela v2, a `wydarzenia_mg*` to obecny zapis dokumentu.

### 12.2. Tabele (NOWE)

```sql
CREATE TABLE gosp_wydarzenia (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nazwa VARCHAR(160) NOT NULL, opis MEDIUMTEXT NULL,
  rodzaj VARCHAR(24) NOT NULL COMMENT 'kryzys_energetyczny, blokada, wojna, piractwo, katastrofa, strajk, boom, odkrycie_zloza, awaria, kontrola_isb, sankcje, embargo, subwencja, zmiana_prawa, ceny',
  zasieg ENUM('galaktyka','region','planeta','obiekt','podmiot') NOT NULL,
  zasieg_id VARCHAR(64) NULL,
  od_s BIGINT NOT NULL, do_s BIGINT NULL,
  narastanie_s BIGINT NOT NULL DEFAULT 0, wygasanie_s BIGINT NOT NULL DEFAULT 0,
  zrodlo ENUM('mg','fabula','system','losowe','migracja') NOT NULL,
  status ENUM('projekt','aktywne','zakonczone','anulowane') NOT NULL,
  holonet_tytul VARCHAR(255) NULL, holonet_tresc MEDIUMTEXT NULL, kanal VARCHAR(64) NULL,
  autor VARCHAR(64) NULL,
  wersja INT UNSIGNED NOT NULL DEFAULT 0,
  KEY ix_gosp_wydarzenia_czas (status, od_s, do_s),
  KEY ix_gosp_wydarzenia_zasieg (zasieg, zasieg_id)
) ENGINE=InnoDB;

CREATE TABLE gosp_wydarzenia_skutki (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  wydarzenie_id INT UNSIGNED NOT NULL,
  cel ENUM('cena','popyt','podaz','chlonnosc','wydobycie','produkcja','energia_moc','energia_paliwo','czas_podrozy','ryzyko','oplaty_portowe','clo','koszty','moc_limit','rynek_otwarty') NOT NULL,
  towar VARCHAR(40) NULL, kategoria VARCHAR(40) NULL, profil VARCHAR(40) NULL,
  zmiana DECIMAL(8,4) NOT NULL COMMENT 'np. -0,30 = −30%; dla moc_limit: limit; dla rynek_otwarty: 0/1',
  niepewnosc DECIMAL(6,4) NOT NULL DEFAULT 0 COMMENT 'dla CDEX (ISTNIEJE)',
  KEY ix_gosp_wydarzenia_skutki (wydarzenie_id)
) ENGINE=InnoDB;
```

Historia: wydarzenie nie jest kasowane, tylko `anulowane` albo `zakonczone`; każda zmiana MG trafia do dziennika interwencji (rozdz. 13). Wysyłka Holonetu (`wydarzenia_emituj`, ISTNIEJE) czyta `holonet_*` i zapisuje wysłanie w `wydarzenia_mg_wyslane` (zostaje).

### 12.3. Kształt w czasie i lista chwil

Rampa narastania i wygasania jest liniowa w opisie, ale silniki części 2 i 3 liczą na odcinkach ze **stałymi** mnożnikami. Rampę zamienia się więc na schodki:

```
liczba_schodkow = min(8, ceil(narastanie_s / okno_s))
ksztalt(t) = 0 przed od_s; i / liczba_schodkow na i-tym schodku narastania; 1 na plateau; schodkami w dół przez wygasanie_s po do_s
mnoznik_skutku(t) = max(0,05; 1 + zmiana × ksztalt(t))                          — dolna granica jak dziś w wydarzenia_wplyw
```

Funkcje (NOWE, `api/gosp_wydarzenia.php`):

| Funkcja | Dla kogo | Zwraca |
|---|---|---|
| `G_wydarzenia(obiekt, cel, t)` | część 2 (wydobycie, produkcja, magazyn) | iloczyn mnożników skutków pasujących do obiektu (planeta, profil, towar) |
| `W_wyd(planeta, towar, cel, t)` | część 3 (cena, popyt, podaż, chłonność, czas, ryzyko) | jw. dla rynku i trasy |
| `gosp_wyd_chwile(zakres, od, do)` | silnik rozliczeń (kopiec, rodzaj 2) | posortowane chwile zmian schodków w [od, do) |
| `wydarzenia_wplyw(obiekt, dzien)` (ISTNIEJE, ROZBUDOWA) | CDEX | ta sama sygnatura; liczy z nowych tabel dla chwili południa doby |

Skutki `moc_limit` i `rynek_otwarty` nie są mnożnikami: tworzą wiersze `gosp_ograniczenia_mocy` (źródło `wydarzenie`) i zmiany `gosp_planety.sytuacja` z tymi samymi chwilami.

### 12.4. Rodzaje i typowe skutki *[kalibracja]*

| Rodzaj | Zasięg | Skutki (przykład) | Źródło |
|---|---|---|---|
| kryzys energetyczny | planeta | `energia_paliwo` −0,5 (dowóz tła), → E < 1: najpierw tracą prąd cywile, potem przemysł (część 2, 6.4.2); program `kryzys_paliwo` | system (z E), MG |
| blokada | planeta | `rynek_otwarty` 0, `ryzyko` +1,0 | ISB, MG |
| wojna | region | `popyt` broń i paliwo +0,5, `ryzyko` +0,8, `czas_podrozy` +0,2 | fabuła |
| piractwo | region / szlak | `ryzyko` +0,5 (mniej przy ochronie obiektu i eskorcie) | losowe, fabuła |
| katastrofa | planeta / obiekt | `produkcja` −0,6, `moc_limit` 0 dla obiektu | losowe, MG |
| strajk | planeta / profil | `produkcja` −0,5; płace +0,2 (`koszty`) | losowe |
| boom | planeta | `popyt` +0,3, `chlonnosc` +0,3 | fabuła |
| odkrycie złoża | planeta | nowe złoże **ponad** produkcję planety (część 2, 9.7); zwykłe następstwo wyczerpanej kopalni działa samo w tle i nie jest wydarzeniem (część 2, 4.5.8) + `cena` −0,1 surowca | MG, fabuła |
| awaria | obiekt | `moc_limit` 0,3 na 2–5 dób | losowe |
| kontrola ISB | planeta | `oplaty_portowe` +0,2, p kontroli ×3 | ISB |
| sankcje / embargo | planeta / podmiot / towar | 9.4 | ISB, MG |
| subwencja | planeta / towar | zakłada program (rozdz. 8) | MG, fabuła |
| zmiana prawa | galaktyka / region | `clo`, podatek obrotowy (5.7), licencje | MG, fabuła |
| ceny (dawne) | jak dziś | `cena` | migracja z `wydarzenia_mg` |

**Losowe** wydarzenia losuje system raz na tydzień świata na planetę z ziarnem (`ttd_los('wyd:<planeta>:<tydzien>')`), z prawdopodobieństwem zależnym od `bezpieczenstwo`. Powstają od razu jako `aktywne` ze źródłem `losowe`; MG może je anulować. Losowanie jest leniwe (przy rozliczeniu planety), więc nie zależy od crona, a ziarno daje ten sam wynik przy ponowieniu.

### 12.5. Skutki dla firm

Firmy odczuwają wydarzenia pośrednio: przez produkcję (`G_wydarzenia`), ceny (`W_wyd`), koszty (płace, opłaty) i ograniczenia mocy. Nie ma skutku „firma traci X kr”: strata wynika z modelu, więc jest spójna z księgą. Wyjątek to kary i grzywny ISB (rozdz. 9), które są zwykłymi operacjami.

### 12.6. Migracja

Każdy wiersz `wydarzenia_mg` ze skutkami `ceny` → `gosp_wydarzenia` (`zrodlo = 'migracja'`, `od_s` = północ doby `od` w czasie świata, `do_s` = koniec doby `do`, `narastanie_s` = narastanie × 86 400) i skutki `cena`. Skutki `holonet` i `kanal` → pola `holonet_*` / `kanal`. Panel MG (`mg_wydarzenia`, `mg_wydarzenie_zapisz`, `mg_wydarzenie_usun`) zachowuje nazwy akcji, a dostaje pola czasu z dokładnością do minuty. Usunięcie staje się anulowaniem. Po zapisie, jak dziś, `gielda_przelicz_dzis`.

---

## 13. Działania MG i dziennik interwencji

```sql
CREATE TABLE gosp_interwencje_mg (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  kto VARCHAR(40) NOT NULL COMMENT 'ID konta MG',
  czas_real TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  czas_s BIGINT NOT NULL,
  akcja VARCHAR(48) NOT NULL,
  cel_rodzaj VARCHAR(24) NOT NULL, cel_id VARCHAR(64) NOT NULL,
  przed JSON NULL, po JSON NULL,
  powod VARCHAR(255) NOT NULL,
  ksiega_op VARCHAR(96) NULL,
  KEY ix_gosp_interwencje_cel (cel_rodzaj, cel_id),
  KEY ix_gosp_interwencje_czas (czas_real)
) ENGINE=InnoDB;
```

| Akcja | Działanie | Ograniczenie |
|---|---|---|
| `mg_ksiega_korekta` | operacja z `swiat:mg` (+/−) | ujemna tylko do salda; powód obowiązkowy; klucz `mg:<interwencja>` |
| `mg_skarb_zasil` | `swiat:mg` → Imperium | jw. |
| `mg_kredyt_limit` | `limit_mg_kr`, `stopa_rok` | — |
| `mg_windykacja_wstrzymaj` | odroczenie etapów o N dób (np. błąd gry) | wpis w dzienniku, termin końca obowiązkowy |
| `mg_zaleglosc_umorz` | umorzenie zaległości | M bez zmian, wierzyciel informowany |
| `mg_kontrakt_rozstrzygnij` | spór (7.3) | podział tylko zablokowanych środków |
| `mg_dotacja_*` | programy (rozdz. 8) | budżet blokowany na fundatorze |
| `mg_licencja_*`, `mg_sankcja_*`, `mg_clo_*`, `mg_kontrola` | rozdz. 9 | — |
| `mg_oplaty_ustaw` | `gosp_oplaty_slownik`, stawki planety | historia w dzienniku (przed / po) |
| `mg_wydarzenie_*` | rozdz. 12 | — |
| `mg_bilans` | panel M, ΔM, kanały emisji, skarb, alarmy | odczyt |
| `mg_udzial_nadpisz` | limit udziału na planecie (6.5) | — |

Każda akcja MG zapisuje się w `gosp_interwencje_mg` w tej samej transakcji co zmiana. Operacje księgi mają `mg = 1` i `ksiega_op` w dzienniku.

---

## 14. Ochrona przed nadużyciami, przypadki brzegowe i testy

### 14.1. Nadużycia

| Nadużycie | Ochrona |
|---|---|
| podwójne kliknięcie, ponowienie żądania | `op` UNIQUE; przelew i zakup z jednorazowym `nonce` |
| wyścig dwóch obciążeń | `FOR UPDATE` na rachunku i sprawdzenie salda pod blokadą (3.9) |
| podwójna wypłata dotacji / zapłata kontraktu | UNIQUE na źródle (`zrodlo_op`) + saldo netto dotacji (8.3) |
| ujemne saldo | sprawdzenie w kodzie + `CHECK` (3.2); koszt bez pokrycia → kredyt albo zaległość |
| nieuprawniony przelew | przelew tylko z rachunku podmiotu, którym gracz zarządza (rola w firmie z `firmy`, ISTNIEJE); rachunek `zamrozony` i dłużnik bez przelewów |
| wyprowadzanie pieniędzy przed bankructwem | blokada przelewów od etapu 2; audyt ISB przelewów z 7 dób przed zaległością; porzucenie obiektu zablokowane od etapu 3 |
| handel między własnymi firmami (pranie, pompowanie CDEX, dotacje) | pasmo ceny 0,5–2,0 × ref w kontraktach i sprzedaży obiektów; afiliacja w dotacjach, limicie udziału, przetargach i zysku CDEX; alarm monitoringu |
| zaniżanie ceny lokalnej, żeby obniżyć opłatę wydobywczą | opłata od ceny bazowej (5.5) |
| tani zakup obiektu po manipulacji ref | ref to EMA z półokresem 1 doby (część 3, 5.5); cena zakupu liczona z ref i z dolną granicą kosztu budowy |
| kaucja z kredytu | kaucje i wadia tylko z salda (3.10) |
| unik windykacji przez czas realny | próg 24 h realnych tylko dla etapów nieodwracalnych; etapy odwracalne liczą się w czasie świata |

### 14.2. Przypadki brzegowe

1. **Koszt większy niż saldo + limit:** zapłacona część do wierzycieli proporcjonalnie, reszta zaległością u każdego z nich (jedna operacja, jedna zaległość na wierzyciela).
2. **Wpływ na rachunek z zaległością:** najpierw zaległości (najstarsza pierwsza), potem saldo. Spłata kredytu nie wyprzedza zaległości.
3. **Spadek wyceny majątku poniżej wykorzystania:** brak wezwania do spłaty; nowe wypłaty wstrzymane (4.2).
4. **Zamknięcie okna w trakcie operacji równoległej:** dopisanie trafia do okna wg `chwila_s`, nie wg czasu realnego; okno zamknięte przyjmuje dopisanie tylko przy spóźnionym rozliczeniu (nadal poprawne, bo idempotencję daje znacznik źródła).
5. **Rachunek zbiorczy przy wypływie w trakcie wpływów:** wypływ blokuje wiersz i utrwala pozycje; wpływ bez blokady może wpaść po utrwaleniu, więc saldo rzeczywiste ≥ sprawdzone. Nie da się zejść pod zero.
6. **Tempo zmienione w trakcie okna** (instancja przyspieszona): okno liczy się wg tempa w chwili jego otwarcia; następne wg nowego.
7. **Firma upada z otwartym kontraktem:** kaucja pobrana na zamawiającego jako kara; kontrakt `zerwany`; ładunki w drodze dojeżdżają, a przychód spłaca zaległości.
8. **Gracz kasuje konto:** rachunek `zamkniety` po wyzerowaniu (saldo → `swiat:mg`, operacja `mg:zamkniecie:<rachunek>`); firmy, w których był jedynym właścicielem, przechodzą do MG.
9. **Dotacja przy braku środków skarbu:** program wstrzymany, ładunki dowiezione w tym czasie nie dostają dopłaty wstecz (budżet blokowany przy aktywacji, więc to zdarza się tylko przy zasileniu częściowym).
10. **Wydarzenie zmienione przez MG wstecz** (`od_s` w przeszłości): wpływa tylko na odcinki jeszcze nierozliczone; rozliczonych nie przeliczamy *[założenie, spójne z częścią 2]*.
11. **Elektrownia gracza bez paliwa:** jej wytworzone = 0, więc udział w przychodach węzła 0; E planety spada, a obiekty grup, którym zabrakło prądu, płacą mniej za energię.
12. **NPC bez kasy na statek:** zakup nie dochodzi do skutku (tryb `przelew`), jak dziś przy kasa < 1,3 × cena.

### 14.3. Testy (czyste funkcje, do `narzedzia/` jak `narzedzia/mostek/test_silnik.py`; reszta w części 5)

| Test | Sprawdza |
|---|---|
| T1 spójność | Σ wszystkich sald = 0; Σ pozycji każdej operacji = 0; saldo rachunku głównego = Σ jego pozycji (+ otwarcie); bilans dnia = Σ pozycji technicznych w dobie |
| T2 idempotencja | ponowienie każdej operacji (koszt, zakup, przelew, dotacja, kontrakt, okno) nie zmienia sald |
| T3 współbieżność | dwa równoległe obciążenia na kwotę > saldo/2: przechodzi jedno, saldo ≥ 0 |
| T4 kredyt | koszt > saldo pobiera z linii dokładnie brakującą kwotę; spłata tylko z salda; odsetki z 4.4 (1 086 kr po 10 dobach) |
| T5 zaległości | koszt > saldo + limit tworzy zaległość; wpływ spłaca najstarszą; etapy 0→2→3→4 w chwilach z 6.2; `moc_limit` 0,5 / 0 / zdjęty po spłacie |
| T6 niezależność od crona | ta sama historia rozliczona raz na końcu i co okno daje te same salda (różnica ≤ 1 kr na licznik) |
| T7 tempo | x1, x60, x3600: liczba operacji okiennych ≤ czas / okno; sumy kosztów zgodne z 5.6 |
| T8 dotacje | ładunek nie płaci się dwa razy; wywóz i ponowny przywóz w N dobach nie daje dopłaty; budżet nie zostaje przekroczony |
| T9 kontrakty | rozliczenie bez ruchu niemożliwe; kara z kaucji przy terminie; spór wstrzymuje płatności |
| T10 PKB | przejęcie obiektu nie zmienia PKB (10.3); przelewy i kredyty nie zmieniają PKB; przetwórstwo dodaje tylko wartość dodaną |
| T11 CDEX | wycena z 11.2 (26,45 kr/akcję); przelewy z afiliowanymi nie zmieniają `zysk_30`; wzrost PKB zmienia F firmy najwyżej o 10% |
| T12 wydarzenia | `gosp_wyd_chwile` daje granice schodków; `G_wydarzenia` stały między chwilami; migracja `wydarzenia_mg` daje te same mnożniki CDEX w dniu notowania co dziś |
| T13 emisja | przykład doby z 3.7 daje ΔM = +546 391 |
| T14 NPC | dochód dzienny, zakup statku i nadwyżka kasy jako operacje; ponowienie kroku NPC po awarii nie płaci dwa razy (3.6) |

---

## 15. Zgodność wstecz, migracje, etapy

**Migracje** (numery nada wdrożenie; każda w `SQL/hololink` i `SQL/hololink_i1`, bezpieczna do ponownego wykonania):
1. `gosp_podmioty`: wiersze `swiat:rynek`, `swiat:tlo`, `swiat:bank`, `swiat:mg`, `swiat:gotowka`, `imperium`; NPC z `ttd_swiat`;
2. `ksiega_rachunki`, `ksiega_operacje`, `ksiega_pozycje`, `ksiega_blokady`, `ksiega_liczniki`, `ksiega_bilans_dnia`, `ksiega_dochody_stale`, `ksiega_kredyty`, `ksiega_zaleglosci`;
3. otwarcie sald i kredytów z dokumentu `bank` i `dane.ttd.kredyt` (3.12) — skrypt PHP uruchamiany raz (MySQL nie czyta JSON dokumentu w tej postaci wygodnie);
4. kolumny `gosp_planety` (5.2), `gosp_oplaty_slownik`, `gosp_ograniczenia_mocy`;
5. `gosp_kontrakty*`, `gosp_przetargi*`;
6. `gosp_dotacje_*`;
7. `gosp_licencje*`, `gosp_cla`, `gosp_kontrole`, `gosp_sankcje`;
8. `gosp_pkb_dzien`, `gosp_wyceny`, kolumny `podmioty` i `towary` giełdy;
9. `gosp_wydarzenia*` + przeniesienie z `wydarzenia_mg*`;
10. `gosp_interwencje_mg`.

**Wycofanie:** wszystkie tabele są nowe; dokument `bank` zostaje do odczytu do końca etapu, więc powrót to przełączenie funkcji `bank_*` z powrotem na dokument (bez nowych operacji z okresu po wdrożeniu).

**Etapy** (wpięcie w plan rozdz. 36):
- etap F1 „księga”: pkt 1–3 + `api/ksiega.php` + przejście modułów (3.11) + NPC (3.6); T1–T4, T13, T14;
- etap F2 „koszty i windykacja”: pkt 4 + 5.1–5.8 + rozdz. 6; T5–T7;
- etap F3 „wydarzenia”: pkt 9 (potrzebne częściom 2 i 3 do `G_wydarzenia` i `W_wyd`; może wejść przed F2); T12;
- etap F4 „polityka”: pkt 5–7 (kontrakty, dotacje, ISB); T8, T9;
- etap F5 „wskaźniki”: pkt 8 (PKB, CDEX); T10, T11.

---

## 16. Do ustalenia w części 5

1. **Wersja serwera bazy** na hostingu: czy `CHECK` jest egzekwowany (3.2); w przeciwnym razie tylko kontrola w kodzie i T1 w `narzedzia/`.
2. **Kalibracja** wszystkich wartości *[kalibracja]*: `r_wyd`, N = 120 i u = 0,5 w cenie obiektu, `placa_kr_doba`, `taryfa_marza`, stawka portowa, progi i czasy windykacji, limit kredytu, pułap kasy NPC, próg skarbu, p0 kontroli, rozkład wydarzeń losowych. Narzędzie: symulacja jednej planety z kopalnią i trasą przez 368 dób przy x3600, wynik ΔM i zwroty z 5.5.
3. **Uprawnienie ISB**: jak konto lub postać dostaje prawo zakładania kontroli i sankcji (9.4).
4. **Interfejs gracza**: wyciąg z księgi, linia kredytowa, zaległości i etap windykacji, kontrakty i przetargi, licencje — ekrany i akcje API.
5. **Wydajność**: rozmiar `ksiega_pozycje` przy x3600 z setkami firm; archiwizacja pozycji starszych niż rok świata do sald miesięcznych (zachowując T1).
6. **Migracja porządkowa**: usunięcie dokumentu `bank`, martwych tabel v2 (1.2), pola `kasa` z `ttd_swiat`, `dane.ttd.kredyt`.
7. **Ludność planet** (`gosp_planety.ludnosc`) do PKB per capita: z ziarna czy od MG.
8. **Kolejność wdrożenia** F3 (wydarzenia) wobec etapu 4 części 2 (produkcja z `G_wydarzenia`).
9. **Testy integracyjne** z prawdziwą bazą: współbieżność (T3) i ponowienie kroku NPC (T14).

## 17. Pytania do autora

Żadne rozstrzygnięcie tej części nie czeka na odpowiedź. Decyzje podjęte za autora (do przejrzenia, nic nie blokują):
- otwarcie sald: przenosimy salda dodatnie i kredyty, ujemne przepadają (wariant A, 3.12); wyzerowanie (B) to zmiana jednej linii skryptu;
- pakiety startowe także w grze właściwej, „5 najtańszych” = 5 sztuk najtańszej klasy (dziś `gx1`) (9.6);
- flota NPC płaci opłaty portowe (5.8);
- opłata wydobywcza 50% ceny bazowej na rzecz Imperium, a balans kopalnia–transport domyka cena zakupu obiektu (5.5, 6.5);
- właściciel nie odpowiada osobiście za długi firmy (6.4);
- domyślnie brak ceł i podatku obrotowego; to narzędzia MG i wydarzeń (5.7, 9.2).

Rzutuje tylko **O2** z części 2 (obiekt prowadzony osobiście): model go obsługuje (rachunek `gracz`, 5.1), więc wystarczy decyzja w interfejsie, nie w danych.
