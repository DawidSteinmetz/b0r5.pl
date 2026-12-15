# SQL — aktualizacje baz do wykonania

Każdy podfolder to jedna baza. Plik w folderze trzeba wykonać w tej bazie, raz, w kolejności numerów.

| Folder | Baza | Świat |
|---|---|---|
| `hololink/` | `hololink` | gra właściwa (konta są tylko tutaj) |
| `hololink_i1/` | `hololink_i1` | instancja „Od Proklamacji” (start 1\|1\|0, x60) |

## Zasady

- **Jedna numeracja dla wszystkich folderów.** Ten sam numer oznacza tę samą aktualizację. Jeśli aktualizacja dotyczy
  obu baz, leży w obu folderach pod tym samym numerem. Jeśli dotyczy jednej, leży tylko w niej, a w drugim folderze
  tego numeru po prostu nie ma.
- **Wykonuj w phpMyAdmin w wybranej bazie.** Pliki nie mają `USE` — baza wynika z folderu.
- **Ponowne wykonanie jest bezpieczne.** Każdy plik można uruchomić drugi raz bez skutków ubocznych.
- **`*.prywatne.sql`** to tajne dane świata (planety, dostępy). Repo jest publiczne, więc te pliki nie trafiają
  do gita (`.git/info/exclude`) — są tylko na tym komputerze.
- **Źródło schematu** nadal leży w `api/migracje/` (z niego `narzedzia/sql/zbuduj.pl` buduje `api/schema.sql`).
  Migracja, która ma trafić na bazy, ma tu swoją kopię z nagłówkiem „Gdzie: …”.
- **Nowa instancja:** pusta baza z sortowaniem `utf8mb4_unicode_ci` → `api/schema.sql` → pliki z jej folderu
  o numerach wyższych niż ostatnia migracja zawarta w `schema.sql`, a do tego wpis w `api/konfiguracja-bazy.php`.

## Stan baz

> **Nieaktualne (sprawdzone 1.12):** tabela pokazuje stan z 29.11, a kolejka sięga już 036. Po imporcie wpisz
> tu ostatni wykonany numer każdej bazy.

| Baza | Ostatni wykonany numer | Data |
|---|---|---|
| `hololink` | 001 | 29\|11\|16 |
| `hololink_i1` | 006 | 29\|11\|16 |

## Spis

| Nr | Plik | `hololink` | `hololink_i1` |
|---|---|---|---|
| 001 | `001_zegar_instancji.sql` (migracja 100) | ✅ | ✅ |
| 002 | `002_zephyria_na_mapie.prywatne.sql` | — (już jest) | ✅ |
| 003 | `003_nar_shaddaa_lokacje.prywatne.sql` | — (już jest) | ✅ |
| 004 | `004_planety_zapieczetowane.prywatne.sql` | — (już jest) | ✅ |
| 005 | `005_havis_zephyria_dostep.prywatne.sql` | — (już jest) | ✅ |
| 006 | `006_start_zegara_od_proklamacji.sql` | — | ✅ |
| 007 | `007_ttd_trasy.sql` (migracja 101, trasy transportowców) | ✅ | ✅ |
| 008 | `008_gospodarka_coruscant.sql` (migracja 102, Coruscant największą gospodarką) | ✅ | ✅ |
| 009 | `009_szlaki_rozdzielone.sql` (migracja 103, niepołączone fragmenty szlaków jako osobne szlaki) | ⬜ do wykonania | ⬜ do wykonania |
| 010 | `010_ttd_kursy_zapasy.sql` (migracja 104, kursy tras, zapasy rynku) | ⬜ do wykonania | ⬜ do wykonania |
| 011 | `011_ttd_kapitanowie.sql` (migracja 105, kapitanowie statków — NPC z kartą EotE, czas załadunku trasy) | ⬜ do wykonania | ⬜ do wykonania |
| 012 | `012_gospodarka_unikaty.sql` (migracja 106, światy z unikalnymi surowcami, cechy przewozu, tabele artefaktów) | ⬜ do wykonania | ⬜ do wykonania |
| 013 | `013_kontrakty_niejawne.prywatne.sql` (ukryte pary wymiany, pierwszy artefakt z kartridżem) | ⬜ do wykonania | ⬜ do wykonania |
| 014 | `014_ttd_dolot.sql` (migracja 107, skąd i kiedy statek wyleciał do portu załadunku) | ⬜ do wykonania | ⬜ do wykonania |
| 015 | `015_ttd_kapitan_na_pokladzie.sql` (migracja 108, kapitan wchodzi na pokład w porcie, w którym czeka) | ⬜ do wykonania | ⬜ do wykonania |
| 016 | `016_ttd_zatrzymaj_zarzadca_czasu.sql` (migracja 109, zatrzymanie statku po zleceniu, zarządca czasu x60 / x3600) | ⬜ do wykonania | ⬜ do wykonania |
| 017 | `017_szlaki_bez_nazwy_osobno.sql` (migracja 110, szlaki bez nazwy podzielone na skrzyżowaniach, usunięty odcinek w F-9) | ⬜ do wykonania | ⬜ do wykonania |
| 018 | `018_szlaki_krotkie_doklejone.sql` (migracja 111, krótkie odnogi szlaków doklejone do sąsiedniego szlaku) | ⬜ do wykonania | ⬜ do wykonania |
| 019 | `019_gielda_po_proklamacji.sql` (giełda CDEX w instancji: schemat, giełdy, notowania, bez historii i portfela gry właściwej; powiadomienie fabularne) | — | ⬜ do wykonania |
| 020 | `020_archiwum_cen.sql` (migracja 112, archiwum cen: punkty przegięcia kursów giełdy i rynków planet) | — | ⬜ do wykonania |
| 021 | `021_wywiad.sql` (migracja 113, wywiad: szpiedzy z kartą EotE, misje szpiegowskie w 12 kategoriach, raporty, ochrona celów i ślady) | ⬜ do wykonania | ⬜ do wykonania |
| 022 | `022_wywiad_kontrwywiad.sql` (migracja 114, kontrwywiad: wynajęta ochrona, fałszywki, zatrzymani i podwójni agenci) | ⬜ do wykonania | ⬜ do wykonania |
| 023 | `023_wywiad_rynek.sql` (migracja 115, rynek raportów, spreparowane raporty, awans szpiegów) | ⬜ do wykonania | ⬜ do wykonania |
| 024 | `024_ttd_rozwoj.sql` (migracja 116, rozwój planet od dostaw i rankingi firm) | ⬜ do wykonania | ⬜ do wykonania |
| 025 | `025_planety_wyprawy.sql` (migracja 117, wyprawy na dzikie planety z ziarna) | ⬜ do wykonania | — |
| 026 | `026_gwiazdy_katalog_wrak_jedi.sql` (migracja 118, gwiazdy szumu w katalogu, wrak Jedi koło Zephyrii) | ⬜ do wykonania | — |
| 027 | `027_wrak_holokron.sql` (migracja 119, holokron na końcu śledztwa przy wraku) | ⬜ do wykonania | — |
| 028 | `028_nasluch_sygnal.sql` (migracja 120, kartridż ISB NS-12, aplikacja Nasłuch, dziennik czujników) | ⬜ do wykonania | — |
| 029 | `029_ttd_powrot.sql` (migracja 121, ładunek powrotny: trasa wozi towar w obie strony) | ⬜ do wykonania | ⬜ do wykonania |
| 030 | `030_planety_odkrycia.sql` (migracja 122, odkrycia dzikich planet etapami: katalog, skan z orbity, lądowanie) | ⬜ do wykonania | — |
| 031 | `031_odkryte_uklady.sql` (migracja 123, odkryte układy gwiazd szumu: w bazie, na mapie dopiero po dodaniu przez gracza) | ⬜ do wykonania | — |
| 032 | `032_planety_powierzchnia.sql` (migracja 124, wygląd powierzchni planet z konsoli MG) | ⬜ do wykonania | — |
| 033 | `033_planety_questow.sql` (migracja 125, planety questów w bazie, ukryte przed graczami do odkrycia) | ⬜ do wykonania | — |
| 034 | `034_desant.sql` (migracja 126, desant: Sentinele w hangarach ISD, loty, pierwszy oficer, zakaz desantu) | ⬜ do wykonania | — |
| 035 | `035_desant_oddzialy.sql` (migracja 127, oddziały desantu: rozkazy i porucznicy) | ⬜ do wykonania | — |
| 036 | `036_lot_nad.sql` (migracja 128, lot okrętu nad współrzędne planety) | ⬜ do wykonania | — |
| 037 | `037_planety_rodzaje.sql` (migracja 130, rodzaje planet: historia wyglądu ustalanego przez MG, cofanie zmian) | ⬜ do wykonania | — |
| 038 | `038_przelot_orbitalny.sql` (migracja 131, przelot statku między lądowiskami planety po niskiej orbicie) | ⬜ do wykonania | — |
| 039 | `039_ksiezyce_jako_ciala.sql` (migracja 132, księżyce jako osobne ciała mapy: cel lotu i orbita) | ⬜ do wykonania | — |
| 040 | `040_ciala_wyglad.sql` (migracja 134, wygląd słońc i księżyców ustalany przez MG) | ⬜ do wykonania | — |
| 041 | `041_desant_grupy.sql` (migracja 135, desant: podział oddziału na grupy z drużyn, okopy) | ⬜ do wykonania | — |
| 042 | `042_oddzialy_xp.sql` (migracja 136, doświadczenie drużyn desantu: rozkazy, cele questów, premie MG) | ⬜ do wykonania | — |
| 043 | `043_autopilot_lot_reczny.sql` (migracja 137, autopilot w układzie na fizyce steru: trasa od bieżącego ruchu okrętu, łuki i hamowanie) | ⬜ do wykonania | ⬜ do wykonania |
| 044 | `044_isd_obrona_punktowa.sql` (60 działek obrony punktowej ISD na obrysie burty z rysunku radaru; dane migracji 075) | ⬜ do wykonania | ⬜ do wykonania |
| 045 | `045_isd_numeracja_pulpitow.sql` (mostek ISD: przydziały załogi na nowe numery pulpitów — L1–L5 obok siebie, Desant P3, Flota L6) | ⬜ do wykonania | ⬜ do wykonania |
| 046 | `046_rynki_gielda.sql` (migracja 138, rynki ponad 1200 planet, nowe kategorie i towary, ceny towarów powiązane z giełdą, nowe spółki) | ⬜ do wykonania | ⬜ do wykonania |
| 047 | `047_reset_od_proklamacji.sql` (**kasuje postęp świata „Od Proklamacji”** i puszcza go od 01\|01\|00; najpierw kopia bazy; drugie wykonanie nic nie robi) | — | ⬜ do wykonania |
| 048 | `048_planety_ukladow_faza_1.sql` (migracja 139, brakujące planety układów z mapy: 270 układów, 814 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 049 | `049_planety_ukladow_faza_2.sql` (nowe układy: 500 układów, 548 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 050 | `050_planety_ukladow_faza_3.sql` (nowe układy: 500 układów, 527 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 051 | `051_planety_ukladow_faza_4.sql` (nowe układy: 500 układów, 533 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 052 | `052_planety_ukladow_faza_5.sql` (nowe układy: 500 układów, 521 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 053 | `053_planety_ukladow_faza_6.sql` (nowe układy: 475 układów, 491 planet) | ⬜ do wykonania | ⬜ do wykonania |
| 054 | `054_planety_do_swoich_ukladow.sql` (72 planet leżących osobno na mapie wraca do swoich układów, np. Drall, Selonia, Talus i Tralus do Corellii) | ⬜ do wykonania | ⬜ do wykonania |
| 061 | `061_uklady_havis_yavin.sql` (migracja 143, nazwa układu przy słońcu; układ Havis: Havis I–V, nowe nazwy księżyców Havis III; Yavin z czwartym księżycem Yavin IV) | ⬜ do wykonania | ⬜ do wykonania |
| 062 | `062_oddzialy_skany.sql` (migracja 144, desant: skoordynowana analiza obszaru, skany oddziałów zapisane w bazie) | ⬜ do wykonania | — |
| 063 | `063_dane_bez_json.sql` (migracja 145, dane aplikacji w tabelach zamiast dokumentów JSON; serwer sam przenosi dane z `datapad_dane`) | ⬜ do wykonania | ⬜ do wykonania |
| 064 | `064_bez_datapad_dane.sql` (migracja 146, usuwa `datapad_dane`; dopiero gdy cron albo gra przeniosły dokumenty — inaczej wynik STOP i nic nie znika) | ⬜ do wykonania | ⬜ do wykonania |
| 065 | `065_archetyp_bogacz.sql` (migracja 147, śledztwa: archetyp bogacza w kasynie, hotelu i biurze; w scenie mężczyzna w szatach) | ⬜ do wykonania | ⬜ do wykonania |
| 066 | `066_gatunek_bith.sql` (migracja 148, śledztwa: gatunek Bith na Nar Shaddaa — cechy, populacja, imiona; w scenie własna głowa) | ⬜ do wykonania | ⬜ do wykonania |
| 068 | `068_tatooine_pustynna.sql` (migracja 149, Tatooine w całości pustynna, z burzami piaskowymi) | ⬜ do wykonania | ⬜ do wykonania |
| 069 | `069_prawdziwy_obwod.sql` (migracja 150, planety pustynne bez mórz: prawdziwy obwód ze średnicy, np. Tatooine 32 877 km) | ✅ 13\|12\|16 | — |
| 071 | `071_prawdziwy_obwod_wszystkie.sql` (migracja 151, prawdziwy obwód wszystkich planet: istniejące lądowiska i oddziały na to samo miejsce większej kuli; importować razem z plikami) | ⬜ do wykonania | — |
| 072 | `072_wyprawy.sql` (migracja 152, wyprawy na nieznane planety: wyprawy, postacie, rzeczy i złoża; narzedzia/misje/PROJEKT.md) | ⬜ do wykonania | — |
| 073 | `073_wyprawy_statek.sql` (migracja 153, wyprawy: statek kuriera zmienia lądowisko; po 072) | ⬜ do wykonania | — |
| 074 | `074_wyprawy_zaproszeni.sql` (migracja 154, wyprawy: skład wybiera MG; po 073) | ⬜ do wykonania | — |
| 075 | `075_wyprawy_eskorta.sql` (migracja 155, wyprawy: eskorta szturmowców; po 072) | ⬜ do wykonania | — |
| 076 | `076_wyprawy_orbita.sql` (migracja 156, wyprawy: początek na orbicie i propozycje lądowiska; po 073) | ⬜ do wykonania | — |
| 077 | `077_wyprawy_przylot.sql` (migracja 157, wyprawy: premium „Leć do mnie”, zaznacza MG; po 072) | ⬜ do wykonania | — |
| 078 | `078_wyprawy_ubior.sql` (migracja 158, wyprawy: szafka statku na skóry, płyty i kryształy, a w szafkach trwających wypraw części ubioru; po 072, **po wgraniu plików**) | ⬜ do wykonania | — |
| 079 | `079_wyprawy_zbroja.sql` (migracja 159, wyprawy: ulepszenia zbroi w warsztacie, kolumna wyprawy_rzeczy.ulepszenia; po 078, **po wgraniu plików**) | ⬜ do wykonania | — |
| 080 | `080_ekwipunek_wspolny.sql` (migracja 160, wspólny ekwipunek Śledztw i Desantu: bazy, nosiciele, rzeczy jak na wyprawach) | ⬜ do wykonania | — |
| 081 | `081_wyprawy_archiwum_postaci.sql` (migracja 161, wyprawy: postacie graczy, także polegle, zostają po skasowaniu wyprawy; klucz obcy ON DELETE SET NULL; po 080, **po wgraniu plików**) | ⬜ do wykonania | — |
| 082 | `082_wyprawy_dowodca.sql` (migracja 162, wyprawy: dowódca i przydział eskorty, kolumny wyprawy.dowodca i wyprawy_postacie.przy; po 081, **po wgraniu plików**) | ⬜ do wykonania | — |
| 083 | `083_wyprawy_szafki.sql` (migracja 163, wyprawy: 12 szafek z właścicielem i zamkiem, rzeczy na kratkach; tabela wyprawy_szafki, kolumny wyprawy_rzeczy.szafka, poz, obr; po 082, **po wgraniu plików**) | ⬜ do wykonania | — |
| 084 | `084_wyprawy_skanery_moduly.sql` (migracja 164, wyprawy: 12 skanerów i 6 modułów przesyłu danych na statkach trwających wypraw; po 083, **po wgraniu plików**) | ⬜ do wykonania | — |

`hololink_i1/RESET_od_proklamacji.sql` jest poza numeracją: każde wykonanie kasuje postęp świata „Od Proklamacji” i puszcza go od 01|01|00. Nie wchodzi w kolejkę aktualizacji. Działa dopiero po 063 i 064.
