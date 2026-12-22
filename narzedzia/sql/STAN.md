# Stan tabel SQL

Plik wynikowy: `node narzedzia/sql/stan.js`. Nie edytuj ręcznie.

- Dokumenty (wczytaj/zmien na tabelach z `api/dane_sql_specy.php`): **24**
- Tabele w `api/schema.sql`: **441**, z czego używane przez PHP: **270**

Tabele „fundament” są celowo gotowe na przyszłość i czekają na moduły.

## Dokumenty

| Dokument | odczyty | zmiany | pliki PHP |
|---|---:|---:|---|
| `firmy` | 39 | 24 | agencja.php, bank.php, czas.php, firmy.php, firmy_npc.php, handel.php, karty.php, komorka.php, ruch.php, sceny.php, ttd.php, ttd_swiat.php, wywiad.php |
| `bank` | 12 | 40 | agencja.php, bank.php, firmy.php, firmy_npc.php, gielda.php, handel.php, karty.php, radar.php, ruch.php, ttd.php, ttd_swiat.php, wywiad.php, zaplecze.php |
| `karty` | 16 | 31 | bitwa.php, czas.php, karty.php, poklad.php, ruch.php |
| `katalog` | 5 | 5 | firmy.php, gielda.php, ruch.php |
| `kanaly` | 5 | 5 | kanaly.php, wydarzenia.php |
| `sceny` | 6 | 4 | karty.php, ruch.php, sceny.php |
| `uzytkownicy` | 1 | 7 | index.php, poklad.php |
| `lacznosc` | 3 | 5 | ruch.php |
| `skrzynki` | 4 | 3 | index.php, kanaly.php, wywiad.php |
| `dokumenty` | 5 | 2 | index.php, kanaly.php |
| `kandydaci` | 2 | 3 | firmy.php |
| `holonet` | 1 | 3 | index.php, wydarzenia.php |
| `frakcje` | 2 | 2 | index.php |
| `instalacje` | 2 | 2 | kanaly.php |
| `ttd_klasy_mg` | 1 | 3 | ttd.php, ttd_swiat.php |
| `wydarzenia` | 1 | 3 | wydarzenia.php |
| `harmonogram` | 1 | 2 | index.php |
| `kokpit_oslony` | 2 | 1 | kokpit.php |
| `kokpit_reaktor` | 2 | 1 | kokpit.php |
| `morale` | 2 | 1 | poklad.php |
| `ladownie` | 1 | 2 | poklad.php |
| `okrety_klasy_mg` | 1 | 2 | statki_mg.php |
| `grafiki_lokacji` | 1 | 1 | sceny.php |
| `ttd_swiat` | 1 | 1 | ttd_swiat.php |

Wywołania z nazwą wyliczaną w kodzie (sprawdzić ręcznie):

- `dane_sql.php: wczytaj($nazwa)`
- `dane_sql.php: zmien($nazwa)`
- `kokpit.php: wczytaj(kokpit_bibl_dok($id)`
- `kokpit.php: zmien(kokpit_bibl_dok($id)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: wczytaj($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien(kokpit_bibl_dok((int)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: wczytaj(kokpit_nawi_dok($id)`
- `kokpit.php: zmien(kokpit_nawi_dok($id)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: wczytaj($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: zmien($dok)`
- `kokpit.php: wczytaj(kokpit_masz_dok($id)`
- `kokpit.php: zmien(kokpit_masz_dok($id)`
- `kokpit.php: wczytaj(kokpit_uzbr_dok($id)`
- `kokpit.php: wczytaj(kokpit_uzbr_dok($id)`
- `kokpit.php: zmien(kokpit_uzbr_dok($id)`
- `kokpit.php: zmien(kokpit_uzbr_dok($id)`

## Tabele SQL według obszaru

| Obszar | używane | fundament (jeszcze bez kodu) |
|---|---|---|
| ai | `ai_szablony`, `ai_wywolania` | — |
| archiwum | `archiwum_cen`, `archiwum_cen_stan` | — |
| artefakty | `artefakty`, `artefakty_zlecenia`, `artefakty_zlecenia_dostep` | `artefakty_historia` |
| bank | `bank_konta`, `bank_transakcje`, `bank_odbiorcy_konta`, `bank_odbiorcy`, `bank_dochody` | — |
| bitwy | `bitwy_scenariusze`, `bitwy_scenariusze_strony`, `bitwy_scenariusze_jednostki`, `bitwy_scenariusze_klucze`, `bitwy_jednostki`, `bitwy_sekcje`, `bitwy_systemy`, `bitwy_zyly`, `bitwy_klucze`, `bitwy_piloci`, `bitwy_stanowiska`, `bitwy_rozkazy`, `bitwy_zdarzenia`, `bitwy_xp`, `bitwy_nastawy` | `bitwy_scenariusze_wyzwalacze`, `bitwy_blokady`, `bitwy_migawki` |
| budynki | `budynki`, `budynki_hangar` | — |
| ciagniki | — | `ciagniki_statki`, `ciagniki_emitery` |
| ciala | `ciala_wyglad` | — |
| czujniki | `czujniki_odkrycia` | — |
| dane | `dane_reszta`, `dane_blokady` | — |
| datapad | `datapad_dane`, `datapad_pozycje_legacy` | — |
| dekoder | `dekoder_dokumenty`, `dekoder_slownik`, `dekoder_slownik_kody`, `dekoder_skrzynki`, `dekoder_foldery`, `dekoder_pliki` | — |
| desanty | `desanty`, `desanty_rozkazy`, `desanty_grupy` | — |
| dialogi | — | `dialogi_wpisy` |
| dochody | — | `dochody_stale` |
| dokumenty | — | `dokumenty`, `dokumenty_slowniki` |
| dziennik | — | `dziennik_zdarzen` |
| ekwipunek | — | `ekwipunek_postaci` |
| eote | `eote_cv_karty`, `eote_cv_wartosci` | `eote_umiejetnosci`, `eote_postacie_umiejetnosci`, `eote_talenty`, `eote_kariery`, `eote_specjalizacje`, `eote_postacie_specjalizacje`, `eote_talenty_wymagania`, `eote_postacie_talenty`, `eote_obrazenia_historia` |
| firmy | `firmy`, `firmy_graczy`, `firmy_graczy_czlonkowie`, `firmy_flota`, `firmy_budynki`, `firmy_zaloga`, `firmy_szlaki`, `firmy_magazyn`, `firmy_pojazdy`, `firmy_zaklady`, `firmy_misje`, `firmy_cele` | `firmy_czlonkowie`, `firmy_bilans` |
| frakcje | `frakcje_siec`, `frakcje_siec_planety`, `frakcje_siec_instalacje`, `frakcje_siec_zasoby`, `frakcje_siec_kadry` | `frakcje`, `frakcje_dowodzenie` |
| gen | `gen_gatunki`, `gen_populacja`, `gen_imiona`, `gen_archetypy`, `gen_charakter`, `gen_przedmioty`, `gen_rodzaje_miejsc`, `gen_kwestie_szumu`, `gen_presety_budynkow`, `gen_presety_lokali`, `gen_pochodzenie`, `gen_metryka`, `gen_znajomosci` | — |
| gielde | `gielde` | — |
| gosp | `gosp_towary`, `gosp_obiekty`, `gosp_zuzycie`, `gosp_linie`, `gosp_rynek` | `gosp_produkcja` |
| gotowosc | — | `gotowosc_zalogi` |
| grafiki | `grafiki_lokacji_przypisania`, `grafiki_lokacji_reguly` | `grafiki_zmian_zalogi`, `grafiki_zmian_osoby` |
| gwiazdy | `gwiazdy_katalog` | — |
| hangary | — | `hangary_jednostek` |
| harmonogram | `harmonogram_wpisy` | — |
| harmonogramy | — | `harmonogramy_posilkow` |
| historia | — | `historia_skokow`, `historia_wlasnosci`, `historia_lokalizacji`, `historia_zmian` |
| holonet | `holonet_wpisy` | `holonet_komunikaty` |
| inspekcje | — | `inspekcje`, `inspekcje_znaleziska` |
| instalacje | — | `instalacje_frakcji`, `instalacje_zasoby` |
| instancja | `instancja_zegar` | — |
| instrumenty | `instrumenty` | — |
| instytucje | — | `instytucje` |
| jednostki | — | `jednostki_floty`, `jednostki_linie_zasilania` |
| kalendarz | — | `kalendarz_sesji` |
| kalendarze | — | `kalendarze_planetarne` |
| kanaly | — | `kanaly`, `kanaly_wiadomosci` |
| kandydaci | `kandydaci_pula`, `kandydaci_statystyki` | — |
| kartridze | `kartridze`, `kartridze_planety`, `kartridze_kategorie`, `kartridze_egzemplarze` | — |
| karty | `karty_postaci`, `karty_ekwipunek`, `karty_naprawy_polowe` | `karty_eote` |
| katalog | `katalog`, `katalog_towary`, `katalog_planety`, `katalog_planety_specyfika`, `katalog_oferty`, `katalog_lokacje`, `katalog_lokacje_oferta`, `katalog_spolki`, `katalog_npc` | — |
| kategorie | — | `kategorie_towarow` |
| klasy | `klasy_okretow_mg`, `klasy_statkow_ttd_mg`, `klasy_statkow_ttd_mg_stocznie` | — |
| kokpit | `kokpit_oslony`, `kokpit_reaktor`, `kokpit_biblioteka`, `kokpit_biblioteka_archiwum`, `kokpit_biblioteka_dziennik`, `kokpit_biblioteka_migawki`, `kokpit_biblioteka_migawki_kontakty`, `kokpit_nawigacja`, `kokpit_nawigacja_etapy`, `kokpit_nawigacja_wykonane`, `kokpit_maszynownia`, `kokpit_uzbrojenie` | — |
| komponenty | — | `komponenty_modele`, `komponenty_egzemplarze`, `komponenty_montaze` |
| komputery | — | `komputery_nawigacyjne`, `komputery_dane_nawigacyjne` |
| konta | — | `konta` |
| kontakty | — | `kontakty_czujnikow`, `kontakty_czujnikow_historia` |
| kredyty | — | `kredyty` |
| ksiegowania | — | `ksiegowania`, `ksiegowania_pozycje` |
| kursy | `kursy_dzienne` | `kursy_walut` |
| lacznosc | `lacznosc_kontrola`, `lacznosc_kontrola_wiadomosci` | `lacznosc_watki`, `lacznosc_wiadomosci` |
| ladownie | `ladownie_okretow`, `ladownie_rzeczy` | — |
| linie | — | `linie_zasilania_montaze` |
| lokalizacje | `lokalizacje` | — |
| magazyn | — | `magazyn_partie` |
| magazyny | — | `magazyny` |
| mapa | `mapa_planety`, `mapa_szlaki`, `mapa_obiekty`, `mapa_obiekty_dostep`, `mapa_floty`, `mapa_floty_jednostki`, `mapa_naped_jednostki`, `mapa_rozkazy_skokow`, `mapa_rozkazy_skokow_jednostki`, `mapa_teleporty_mg`, `mapa_bitwy`, `mapa_bitwy_uczestnicy`, `mapa_wykrycia_skokow`, `mapa_udostepnienia`, `mapa_klucze`, `mapa_piloci`, `mapa_patrole`, `mapa_patrole_punkty` | `mapa_planety_ukryte` |
| mechanika | `mechanika_stale` | — |
| misje | — | `misje`, `misje_jednostki`, `misje_osoby`, `misje_zmiany_magazynow` |
| morale | `morale_okretow`, `morale_grup` | — |
| nasluch | `nasluch_moduly` | — |
| npc | `npc_trasy` | — |
| obiegi | — | `obiegi_automatow` |
| odbiorcy | — | `odbiorcy_stali` |
| oddzialy | `oddzialy_xp`, `oddzialy_skany` | — |
| okrety | `okrety_stanowiska`, `okrety_nastawy`, `okrety_lot_reczny`, `okrety_zyly`, `okrety_alarmy`, `okrety_zastepcy`, `okrety_lot_nad` | — |
| operacje | — | `operacje_przechwycenia` |
| oslony | — | `oslony_sektory`, `oslony_sektory_stan`, `oslony_generatory_sektory` |
| osoby | `osoby`, `osoby_statystyki` | `osoby_profil_dialogowy`, `osoby_relacje`, `osoby_pamiec`, `osoby_karta_eote` |
| pakiety | — | `pakiety_wiedzy`, `pakiety_zawartosc` |
| parametry | — | `parametry_czestotliwosci_modeli` |
| planety | `planety_gry`, `planety_wladza`, `planety_widocznosc_konta`, `planety_cykle`, `planety_ksiezyce`, `planety_kategorie`, `planety_wiedza`, `planety_wiedza_kategorie`, `planety_wyprawy`, `planety_wyprawy_gracze`, `planety_wraki`, `planety_odkrycia`, `planety_powierzchnia`, `planety_desant_zakaz`, `planety_powierzchnia_historia` | `planety_widocznosc`, `planety_orbity`, `planety_specyfika`, `planety_kategorie_ceny` |
| plany | — | `plany_lotu`, `plany_lotu_przystanki`, `plany_lotu_operacje` |
| podmioty | `podmioty` | — |
| podroze | — | `podroze` |
| pojazdy | — | `pojazdy` |
| pomieszczenia | — | `pomieszczenia_jednostek` |
| portfele | `portfele_gieldowe` | `portfele`, `portfele_salda` |
| posiadane | — | `posiadane_pakiety` |
| posilki | — | `posilki_zalogi` |
| postacie | `postacie` | `postacie_statystyki`, `postacie_reputacja`, `postacie_kontakty`, `postacie_tozsamosci`, `postacie_notatnik`, `postacie_pozycja` |
| powiadomienia | `powiadomienia` | — |
| proby | — | `proby_logowania` |
| profile | `profile_klas`, `profile_klas_kadlub`, `profile_klas_uzbrojenie` | `profile_klas_jednostki`, `profile_klas_sektory` |
| przelewy | — | `przelewy` |
| przydzialy | — | `przydzialy_zalogi`, `przydzialy_hangaru`, `przydzialy_kwater` |
| questy | `questy_planety` | — |
| rachunki | — | `rachunki`, `rachunki_waluty` |
| radar | `radar_baza_sygnatur`, `radar_analizy`, `radar_identyfikacje` | — |
| raporty | — | `raporty_wywiadowcze`, `raporty_wiarygodnosc_historia` |
| regiony | — | `regiony` |
| resynchronizacje | `resynchronizacje` | — |
| rozkazy | `rozkazy_profile` | `rozkazy_mostka`, `rozkazy_mostka_zmiany` |
| sceny | `sceny_graczy` | `sceny_postaci` |
| schema | — | `schema_migracje` |
| sesje | — | `sesje_dialogowe`, `sesje_symulacji` |
| sklepy | — | `sklepy_oferty` |
| skrzynki | — | `skrzynki_foldery`, `skrzynki_pliki` |
| sledztwa | `sledztwa` | — |
| sledztwo | `sledztwo_detektywi`, `sledztwo_zdarzenia`, `sledztwo_relacje`, `sledztwo_fazy_szablon`, `sledztwo_warianty`, `sledztwo_fazy`, `sledztwo_miejsca`, `sledztwo_postacie`, `sledztwo_droid`, `sledztwo_szum`, `sledztwo_dziennik`, `sledztwo_rozmowy`, `sledztwo_rozmowy_wpisy`, `sledztwo_nakazy`, `sledztwo_straz`, `sledztwo_przedmioty`, `sledztwo_przeszukania`, `sledztwo_alarmy`, `sledztwo_pozycje`, `sledztwo_przejscia`, `sledztwo_metryki`, `sledztwo_namiary`, `sledztwo_sformulowania`, `sledztwo_tropy`, `sledztwo_powiazania`, `sledztwo_drogi` | `sledztwo_slady` |
| slowniki | — | `slowniki`, `slowniki_wpisy` |
| stan | — | `stan_hipernapedow` |
| starcia | `starcia`, `starcia_uczestnicy`, `starcia_skoki`, `starcia_obroncy`, `starcia_propozycje` | — |
| stocznia | `stocznia_naprawy`, `stocznia_stanowiska` | — |
| strefy | — | `strefy_niebezpieczne` |
| symulacje | — | `symulacje_jednostki`, `symulacje_zaloga`, `symulacje_stany_systemow`, `symulacje_zdarzenia`, `symulacje_wyniki` |
| systemy | — | `systemy_nawigacyjne`, `systemy_okretu`, `systemy_czujnikow` |
| teczki | — | `teczki`, `teczki_meldunki` |
| testy | — | `testy_statystyk`, `testy_statystyk_wyniki` |
| tmp | — | `tmp_import_corellia_lokacje` |
| towary | `towary` | `towary_kategorie` |
| transakcje | `transakcje_gieldowe` | — |
| transmisje | — | `transmisje` |
| trasy | — | `trasy_skokow`, `trasy_skokow_kroki` |
| ttd | `ttd_trasy`, `ttd_zapasy`, `ttd_kursy`, `ttd_kapitanowie`, `ttd_wklad`, `ttd_chlonnosc`, `ttd_swiat`, `ttd_stocznie`, `ttd_stocznie_budowa`, `ttd_stocznie_kolejka`, `ttd_wlasciciele`, `ttd_wlasciciele_statki`, `ttd_rynek_statkow`, `ttd_historia`, `ttd_historia_wartosci` | — |
| turystyka | `turystyka_linie`, `turystyka_przystanki` | — |
| typy | `typy_maszyn` | `typy_kadlubow`, `typy_kadlubow_sloty`, `typy_hipernapedow`, `typy_turbolaserow`, `typy_oslon`, `typy_reaktorow`, `typy_kwater_zalogi`, `typy_hangarow` |
| uklady | — | `uklady_planetarne` |
| uprawnienia | — | `uprawnienia_zawartosci` |
| ustawienia | `ustawienia`, `ustawienia_kont` | — |
| uzytkownicy | `uzytkownicy` | — |
| waluty | — | `waluty`, `waluty_aliasy` |
| wskazniki | `wskazniki_zgody` | — |
| wtyczki | `wtyczki_kanaly`, `wtyczki_wpisy`, `wtyczki_instalacje`, `wtyczki_instalacje_kanaly` | `wtyczki_postaci` |
| wyczyny | `wyczyny_progi` | — |
| wydarzenia | `wydarzenia_mg`, `wydarzenia_mg_skutki`, `wydarzenia_mg_wyslane` | `wydarzenia`, `wydarzenia_skutki_cen` |
| wykrycia | — | `wykrycia_nadprzestrzenne` |
| wymiany | — | `wymiany_walut` |
| wyplaty | — | `wyplaty` |
| wywiad | `wywiad_szpiedzy`, `wywiad_misje`, `wywiad_raporty`, `wywiad_ochrona`, `wywiad_slady`, `wywiad_ochrona_kupiona`, `wywiad_pulapki`, `wywiad_oferty`, `wywiad_zakupy`, `wywiad_sprzedawcy` | — |
| zakazy | — | `zakazy_skokow` |
| zaplecza | `zaplecza` | — |
| zatrudnienie | — | `zatrudnienie` |
| zdjecia | `zdjecia_gwiazd` | — |
| zegar | — | `zegar_swiata` |
| znane | `znane_lokacje` | `znane_planety` |
| zuzycie | — | `zuzycie_zasobow`, `zuzycie_zasobow_pozycje` |
