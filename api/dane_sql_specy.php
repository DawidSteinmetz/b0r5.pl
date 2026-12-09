<?php
// Tabele danych aplikacji: który dokument (dawny JSON z datapad_dane) w jakich tabelach leży.
// Opis węzłów — api/dane_sql.php. Schemat tabel buduje z tego narzedzia/sql/dane_sql_schemat.php
// (migracja api/migracje/145_dane_bez_json.sql); po zmianie specu dopisz migrację z nowymi kolumnami.

declare(strict_types=1);

const DSQL_DOKUMENTY = [
    // Konta graczy i MG (tylko baza gry właściwej, polaczenie_kont()).
    'uzytkownicy' => ['t' => 'uzytkownicy', 'jak' => 'lista', 'id' => 'id', 'k' => [
        'id' => 's', 'login' => 's', 'hash' => 's', 'rola' => 's', 'postac' => 's', 'frakcja' => 's', 'oddzial' => 's',
        'ranga' => 's', 'poziom' => 'i', 'premium' => 'b',
        'zaproszenie__hash' => 's', 'zaproszenie__wazne_do' => 'i', 'zaproszenie__wydano' => 'i',
    ]],

    'bank' => ['jak' => 'obiekt', 'dzieci' => [
        'konta' => ['t' => 'bank_konta', 'jak' => 'mapa', 'k' => ['numer' => 's', 'saldo' => 'i', 'zalozono' => 's']],
        'transakcje' => ['t' => 'bank_transakcje', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'czas' => 's', 'typ' => 's', 'od' => 's?', 'od_nazwa' => 's', 'od_numer' => 's',
            'do' => 's?', 'do_nazwa' => 's', 'do_numer' => 's', 'kwota' => 'i', 'tytul' => 't',
            'ttd' => 's', 'ttd_real' => 'i', 'ttd_n' => 'i',
        ]],
        'odbiorcy' => ['t' => 'bank_odbiorcy_konta', 'jak' => 'mapa',
            'el' => ['t' => 'bank_odbiorcy', 'jak' => 'lista', 'k' => ['numer' => 's', 'nazwa' => 's']]],
        'dochody' => ['t' => 'bank_dochody', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'uid' => 's', 'kwota' => 'i', 'dzien' => 'i', 'zrodlo' => 's', 'tytul' => 's', 'ostatnio' => 's',
        ]],
    ]],

    'holonet' => ['t' => 'holonet_wpisy', 'jak' => 'lista', 'id' => 'id', 'k' => [
        'id' => 's', 'data' => 's', 'tytul' => 's', 'tresc' => 't', 'zrodlo' => 's', 'publiczny' => 'b',
    ]],

    'harmonogram' => ['t' => 'harmonogram_wpisy', 'jak' => 'lista', 'id' => 'id', 'k' => [
        'id' => 's', 'data' => 's', 'status' => 's', 'notatka' => 's', 'uid' => 's', 'postac' => 's', 'czas' => 's',
    ]],

    // Dekoder: dokumenty MG (z plikami deszyfrującymi) i skrzynki graczy.
    'dokumenty' => ['t' => 'dekoder_dokumenty', 'jak' => 'lista', 'id' => 'sygnatura', 'k' => [
        'sygnatura' => 's', 'tytul' => 's', 'tresc' => 't', 'poziom' => 'i', 'frakcja' => 's',
    ], 'dzieci' => [
        'slownik' => ['t' => 'dekoder_slownik', 'jak' => 'lista', 'k' => ['znaczenie' => 's'], 'dzieci' => [
            'kody' => ['t' => 'dekoder_slownik_kody', 'jak' => 'lista', 'skalar' => 's'],
        ]],
    ]],
    'skrzynki' => ['t' => 'dekoder_skrzynki', 'jak' => 'mapa', 'k' => [], 'dzieci' => [
        'foldery' => ['t' => 'dekoder_foldery', 'jak' => 'lista', 'skalar' => 's'],
        'pliki' => ['t' => 'dekoder_pliki', 'jak' => 'lista', 'id' => 'sygnatura', 'k' => ['sygnatura' => 's', 'folder' => 's', 'odebrano' => 's']],
    ]],

    // Zaszyfrowane kanały (wtyczki) i ich instalacje u graczy.
    'kanaly' => ['jak' => 'obiekt', 'dzieci' => [
        'lista' => ['t' => 'wtyczki_kanaly', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's', 'klucz' => 's'], 'dzieci' => [
            'wpisy' => ['t' => 'wtyczki_wpisy', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'data' => 's', 'tresc' => 't']],
        ]],
    ]],
    'instalacje' => ['t' => 'wtyczki_instalacje', 'jak' => 'mapa',
        'el' => ['t' => 'wtyczki_instalacje_kanaly', 'jak' => 'lista', 'skalar' => 's']],

    // Wydarzenia MG (skutki: ceny, komunikat holonetu, wiadomość kanału).
    'wydarzenia' => ['t' => 'wydarzenia_mg', 'jak' => 'lista', 'id' => 'id', 'k' => [
        'id' => 's', 'nazwa' => 's', 'opis' => 't', 'od' => 's', 'do' => 's', 'wlaczone' => 'b',
    ], 'dzieci' => [
        'skutki' => ['t' => 'wydarzenia_mg_skutki', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'rodzaj_skutku' => 's', 'kiedy' => 's', 'planeta' => 's', 'rodzaj' => 's', 'kategoria' => 's', 'cel' => 's',
            'zmiana' => 'f', 'narastanie' => 'i', 'niepewnosc' => 'f', 'tytul' => 's', 'tresc' => 't', 'zrodlo' => 's', 'kanal' => 's',
        ]],
        'wyslane' => ['t' => 'wydarzenia_mg_wyslane', 'jak' => 'mapa', 'skalar' => 's'],
    ]],

    // Sieć frakcji (dane z edytora MG: planety, zasoby, kadry).
    'frakcje' => ['t' => 'frakcje_siec', 'jak' => 'mapa', 'k' => [], 'dzieci' => [
        'planety' => ['t' => 'frakcje_siec_planety', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'opis' => 't'], 'dzieci' => [
            'instalacje' => ['t' => 'frakcje_siec_instalacje', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'opis' => 't', 'typ' => 's']],
        ]],
        'zasoby' => ['t' => 'frakcje_siec_zasoby', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'miejsce' => 's', 'ilosc' => 'i', 'jednostka' => 's']],
        'kadry' => ['t' => 'frakcje_siec_kadry', 'jak' => 'lista', 'k' => ['imie' => 's', 'ranga' => 's', 'funkcja' => 's', 'przelozony' => 's']],
    ]],

    // Łączność statków z kontrolą lotów (klucz: s:firma:statek).
    'lacznosc' => ['t' => 'lacznosc_kontrola', 'jak' => 'mapa', 'k' => [
        'planeta' => 's', 'kontrola' => 's', 'przydzial' => 's', 'czeka' => 'b',
    ], 'dzieci' => [
        'wiadomosci' => ['t' => 'lacznosc_kontrola_wiadomosci', 'jak' => 'lista', 'k' => ['od' => 's', 'autor' => 's', 'tresc' => 't', 'czas' => 's']],
    ]],

    // Karty postaci graczy: pozycja, wnętrze okrętu, podróż, gotówka, ekwipunek, inspekcje.
    'karty' => ['t' => 'karty_postaci', 'jak' => 'mapa', 'k' => [
        'pozycja__lokacja' => 's', 'pozycja__miejsce' => 's', 'pozycja__planeta' => 's', 'pozycja__budynek' => 's',
        'pozycja__wspolrzedne' => 's', 'pozycja__zmieniono' => 'i',
        'wnetrze__okret' => 'i', 'wnetrze__pomieszczenie' => 'i', 'wnetrze__przejscie' => 'i',
        'podroz__cel' => 's', 'podroz__cel_nazwa' => 's', 'podroz__planeta' => 's', 'podroz__start' => 'i', 'podroz__koniec' => 'i',
        'gotowka' => 'i', 'pd_bez_karty' => 'i',
    ], 'dzieci' => [
        'ekwipunek' => ['t' => 'karty_ekwipunek', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'opis' => 't', 'ilosc' => 'i', 'cena' => 'i']],
        'naprawy_polowe' => ['t' => 'karty_naprawy_polowe', 'jak' => 'mapa', 'skalar' => 'i'],
    ]],

    // Scena widoku postaci (tło aplikacji Scena).
    'sceny' => ['t' => 'sceny_graczy', 'jak' => 'mapa', 'k' => [
        'scena' => 's', 'planeta' => 's', 'odleglosc' => 's', 'miejsce' => 's', 'opis' => 's', 'wnetrze' => 's', 'zmieniono' => 'i',
    ]],

    // Morale grup załogi okrętów: okręt → grupa → 0–100.
    'morale' => ['t' => 'morale_okretow', 'jak' => 'mapa',
        'el' => ['t' => 'morale_grup', 'jak' => 'mapa', 'skalar' => 'i']],

    // Ładownie okrętów: okręt → rzeczy odłożone z ekwipunku.
    'ladownie' => ['t' => 'ladownie_okretow', 'jak' => 'mapa',
        'el' => ['t' => 'ladownie_rzeczy', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'opis' => 't', 'ilosc' => 'i', 'cena' => 'i', 'odlozyl' => 's']]],

    // Pula kandydatów do zatrudnienia w firmach.
    'kandydaci' => ['jak' => 'obiekt', 'dzieci' => [
        'lista' => ['t' => 'kandydaci_pula', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'imie' => 's', 'funkcja' => 's', 'pensja' => 'i', 'opis' => 't', 'pula' => 's',
        ], 'dzieci' => [
            'statystyki' => ['t' => 'kandydaci_statystyki', 'jak' => 'mapa', 'skalar' => 'i'],
        ]],
    ]],

    // Grafiki lokacji: przypisanie grafiki do lokacji i reguły.
    'grafiki_lokacji' => ['jak' => 'obiekt', 'dzieci' => [
        'przypisania' => ['t' => 'grafiki_lokacji_przypisania', 'jak' => 'mapa', 'skalar' => 's'],
        'reguly' => ['t' => 'grafiki_lokacji_reguly', 'jak' => 'lista', 'k' => ['wzor' => 's', 'grafika' => 's']],
    ]],

    // Klasy okrętów i modele statków TTD dodane przez MG (osobne w każdym świecie).
    'okrety_klasy_mg' => ['t' => 'klasy_okretow_mg', 'jak' => 'mapa', 'k' => [
        'nazwa' => 's', 'typ' => 's', 'opis' => 't', 'dlugosc_m' => 'i', 'zaloga' => 'i', 'mysliwce' => 'i', 'lambdy' => 'i', 'sentinele' => 'i',
    ]],
    'ttd_klasy_mg' => ['t' => 'klasy_statkow_ttd_mg', 'jak' => 'mapa', 'k' => [
        'nazwa' => 's', 'opis' => 't', 'ladownosc' => 'i', 'cena' => 'i', 'predkosc' => 'f', 'wycofany' => 'b',
    ], 'dzieci' => [
        'stocznie' => ['t' => 'klasy_statkow_ttd_mg_stocznie', 'jak' => 'mapa', 'skalar' => 'i'],
    ]],

    // Katalog świata: towary, planety, oferty budynków, lokacje, spółki, NPC.
    'katalog' => ['t' => 'katalog', 'jak' => 'rekord', 'k' => ['ustawienia__tempo' => 'i'], 'dzieci' => [
        'towary' => ['t' => 'katalog_towary', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'nazwa' => 's', 'kategoria' => 's', 'jednostka' => 's', 'cena' => 'i', 'masa' => 'i', 'gielda_symbol' => 's',
        ]],
        'planety' => ['t' => 'katalog_planety', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'nazwa' => 's', 'typ' => 's', 'sektor' => 's', 'kontrola' => 's', 'taksowka' => 'i', 'urbanizacja' => 's',
            'wspolrzedne' => 's', 'opis' => 't',
        ], 'dzieci' => [
            'specyfika' => ['t' => 'katalog_planety_specyfika', 'jak' => 'mapa', 'skalar' => 'f'],
        ]],
        'oferty' => ['t' => 'katalog_oferty', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'typ' => 's', 'nazwa' => 's', 'opis' => 't', 'planeta' => 's', 'wspolrzedne' => 's', 'cena' => 'i', 'pensja' => 'i',
            'pietra' => 'i', 'szyby' => 'i', 'pojemnosc' => 'i', 'powierzchnia' => 'i',
        ]],
        'lokacje' => ['t' => 'katalog_lokacje', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'typ' => 's', 'nazwa' => 's', 'planeta' => 's', 'x' => 'f', 'y' => 'f', 'publiczna' => 'b',
            'jakosc' => 'i', 'paliwo' => 'i', 'cena_paliwa' => 'i',
        ], 'dzieci' => [
            'oferta' => ['t' => 'katalog_lokacje_oferta', 'jak' => 'lista', 'k' => ['nazwa' => 's', 'cena' => 'i']],
        ]],
        'spolki' => ['t' => 'katalog_spolki', 'jak' => 'lista', 'id' => 'symbol', 'k' => [
            'symbol' => 's', 'nazwa' => 's', 'branza' => 's', 'gielda' => 's', 'profil' => 's', 'skala' => 's', 'status' => 's',
            'cena' => 'i', 'firma_id' => 's', 'menedzer' => 's', 'menedzer_id' => 's', 'funkcja_menedzera' => 's',
            'kapital_startowy' => 'i', 'pochodzenie' => 's',
        ]],
        'npc' => ['t' => 'katalog_npc', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'npc' => 'b', 'typ' => 's', 'imie' => 's', 'funkcja' => 's', 'spolka_symbol' => 's',
        ]],
    ]],

    // Firmy graczy i NPC z flotą, budynkami, załogą i pozostałymi listami.
    'firmy' => ['jak' => 'obiekt', 'dzieci' => [
        'firmy' => ['t' => 'firmy_graczy', 'jak' => 'lista', 'id' => 'id', 'k' => [
            'id' => 's', 'nazwa' => 's', 'profil' => 's', 'skala' => 's', 'menedzer_id' => 's', 'spolka_symbol' => 's',
        ], 'dzieci' => [
            'czlonkowie' => ['t' => 'firmy_graczy_czlonkowie', 'jak' => 'lista', 'id' => 'uid', 'k' => ['uid' => 's', 'rola' => 's']],
            'dane' => ['jak' => 'obiekt', 'dzieci' => [
                'flota' => ['t' => 'firmy_flota', 'jak' => 'lista', 'id' => 'id', 'k' => [
                    'id' => 's', 'nazwa' => 's', 'klasa' => 's', 'kapitan' => 's', 'lokalizacja' => 's', 'hangar' => 's', 'stan' => 's',
                    'paliwo' => 'i', 'ladownosc' => 'i', 'w_locie' => 'b', 'cel' => 's',
                ]],
                'budynki' => ['t' => 'firmy_budynki', 'jak' => 'lista', 'id' => 'id', 'k' => [
                    'id' => 's', 'typ' => 's', 'nazwa' => 's', 'opis' => 't', 'planeta' => 's', 'wspolrzedne' => 's', 'x' => 'f', 'y' => 'f',
                    'menedzer' => 's', 'jakosc' => 'i', 'pensja' => 'i', 'pietra' => 'i', 'szyby' => 'i', 'pojemnosc' => 'i',
                    'powierzchnia' => 'i', 'pracownicy' => 'i',
                ]],
                'zaloga' => ['t' => 'firmy_zaloga', 'jak' => 'lista', 'id' => 'id', 'k' => [
                    'id' => 's', 'imie' => 's', 'kryptonim' => 's', 'funkcja' => 's', 'pensja' => 'i', 'statek' => 's', 'budynek' => 's',
                    'stan' => 's', 'gracz' => 's', 'npc_id' => 's',
                    'statystyki__logistyka' => 'i', 'statystyki__lojalnosc' => 'i', 'statystyki__zarzadzanie' => 'i',
                ]],
                'szlaki' => ['t' => 'firmy_szlaki', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's']],
                'magazyn' => ['t' => 'firmy_magazyn', 'jak' => 'lista', 'k' => ['towar' => 's', 'nazwa' => 's', 'ilosc' => 'i', 'planeta' => 's']],
                'pojazdy' => ['t' => 'firmy_pojazdy', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's', 'typ' => 's']],
                'zaklady' => ['t' => 'firmy_zaklady', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's', 'typ' => 's']],
                'misje' => ['t' => 'firmy_misje', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's', 'stan' => 's']],
                'cele' => ['t' => 'firmy_cele', 'jak' => 'lista', 'id' => 'id', 'k' => ['id' => 's', 'nazwa' => 's']],
            ]],
        ]],
    ]],

    // Świat OPEN TTD: stocznie, właściciele NPC z flotami, rynek wtórny statków.
    'ttd_swiat' => ['t' => 'ttd_swiat', 'jak' => 'rekord', 'k' => [
        'nr' => 'i', 'nrk' => 'i', 'gracze' => 'i', 'doba_s' => 'i', 'nast_s' => 'i', 'start_s' => 'i',
    ], 'dzieci' => [
        'st' => ['t' => 'ttd_stocznie', 'jak' => 'mapa', 'k' => ['metal' => 'f', 'zbudowano' => 'i'], 'dzieci' => [
            'budowa' => ['t' => 'ttd_stocznie_budowa', 'jak' => 'lista', 'k' => ['klasa' => 's', 'postep' => 'f']],
            'kolejka' => ['t' => 'ttd_stocznie_kolejka', 'jak' => 'lista', 'k' => ['klasa' => 's', 'zamowil' => 's']],
        ]],
        'wl' => ['t' => 'ttd_wlasciciele', 'jak' => 'mapa', 'k' => [
            'imie' => 's', 'kasa' => 'i',
            'rangi__astronawigacja' => 'i', 'rangi__mechanika' => 'i', 'rangi__negocjacje' => 'i', 'rangi__pilotaz_kosm' => 'i', 'rangi__przywodztwo' => 'i',
        ], 'dzieci' => [
            'statki' => ['t' => 'ttd_wlasciciele_statki', 'jak' => 'lista', 'id' => 'id', 'k' => [
                'id' => 's', 'klasa' => 's', 'planeta' => 's', 'czeka_s' => 'i',
                'kurs__a' => 's', 'kurs__b' => 's', 'kurs__z' => 's', 'kurs__nazwa' => 's', 'kurs__towar' => 's',
                'kurs__ax' => 'f', 'kurs__ay' => 'f', 'kurs__bx' => 'f', 'kurs__by' => 'f', 'kurs__zx' => 'f', 'kurs__zy' => 'f',
                'kurs__t' => 'i', 'kurs__plan' => 'i', 'kurs__koszt' => 'i', 'kurs__od_s' => 'i', 'kurs__start_s' => 'i',
                'kurs__lot_s' => 'i', 'kurs__port_s' => 'i', 'kurs__koniec_s' => 'i',
            ]],
        ]],
        'rynek' => ['t' => 'ttd_rynek_statkow', 'jak' => 'lista', 'k' => ['klasa' => 's', 'st' => 's', 'od' => 'i']],
        'hist' => ['t' => 'ttd_historia', 'jak' => 'lista', 'el' => ['t' => 'ttd_historia_wartosci', 'jak' => 'lista', 'skalar' => 'f']],
    ]],

    // Nastawy konsol kokpitu: osłony i reaktor (okręt → nastawy).
    'kokpit_oslony' => ['t' => 'kokpit_oslony', 'jak' => 'mapa', 'k' => [
        'kto' => 's', 'zmieniono' => 'i',
        'hz__LP' => 'i', 'hz__LT' => 'i', 'hz__PP' => 'i', 'hz__PT' => 'i', 'odl__L' => 'f', 'odl__P' => 'f',
        'L__pelna' => 'b', 'L__rownaj' => 'b', 'L__wylacz' => 'b', 'L__fluktuacje' => 'b',
        'P__pelna' => 'b', 'P__rownaj' => 'b', 'P__wylacz' => 'b', 'P__fluktuacje' => 'b',
    ]],
    'kokpit_reaktor' => ['t' => 'kokpit_reaktor', 'jak' => 'mapa', 'k' => [
        'kto' => 's', 'zmieniono' => 'i',
        'hz__R1' => 'i', 'hz__R2' => 'i', 'hz__R3' => 'i', 'hz__R4' => 'i',
        'wl__R1' => 'b', 'wl__R2' => 'b', 'wl__R3' => 'b', 'wl__R4' => 'b',
        'podzial__naped' => 'f', 'podzial__oslony' => 'f', 'chlodz__L' => 'f', 'chlodz__P' => 'f',
        'tlum__L' => 'b', 'tlum__P' => 'b', 'zrzut__L' => 'b', 'zrzut__P' => 'b',
        'regen' => 'b', 'maks' => 'b', 'regen_od' => 'f', 'reset_od' => 'f',
    ]],
];

// Dokumenty z numerem okrętu w nazwie (kokpit_biblioteka_19217): wspólne tabele, wiersze pod numerem okrętu.
const DSQL_DOKUMENTY_NUMEROWANE = [
    'kokpit_biblioteka' => ['t' => 'kokpit_biblioteka', 'jak' => 'rekord', 'k' => [
        'planeta' => 's', 'nastawy__skan' => 'b', 'nastawy__sledz' => 's', 'nastawy__autozapis' => 'b',
        'nastawy__filtry__wrog' => 'b', 'nastawy__filtry__nieznany' => 'b', 'nastawy__filtry__neutralny' => 'b', 'nastawy__filtry__sojusznik' => 'b',
    ], 'dzieci' => [
        'archiwum' => ['t' => 'kokpit_biblioteka_archiwum', 'jak' => 'mapa', 'k' => [
            'nazwa' => 's', 'rodzaj' => 's', 'opis' => 't', 'zapisany' => 'b', 'ostatni' => 'i', 'pierwszy' => 'i',
        ]],
        'dziennik' => ['t' => 'kokpit_biblioteka_dziennik', 'jak' => 'lista', 'k' => ['t' => 'i', 'tekst' => 's', 'rodzaj' => 's']],
        'migawki' => ['t' => 'kokpit_biblioteka_migawki', 'jak' => 'lista', 'k' => ['t' => 'i'], 'dzieci' => [
            'k' => ['t' => 'kokpit_biblioteka_migawki_kontakty', 'jak' => 'lista', 'k' => ['klucz' => 's', 'x' => 'f', 'y' => 'f', 'iff' => 's']],
        ]],
    ]],
    'kokpit_nawigacja' => ['t' => 'kokpit_nawigacja', 'jak' => 'rekord', 'k' => [
        'nastawy__auto' => 'b', 'nastawy__uklad' => 'b', 'nastawy__bliska' => 'b', 'nastawy__wrogowie' => 'b',
    ], 'dzieci' => [
        'etapy' => ['t' => 'kokpit_nawigacja_etapy', 'jak' => 'lista', 'k' => [
            'kod' => 's', 'rodzaj' => 's', 'nazwa' => 's', 'cel_id' => 'i', 'wariant' => 's', 'lokacja_id' => 'i',
        ]],
        'wykonane' => ['t' => 'kokpit_nawigacja_wykonane', 'jak' => 'lista', 'k' => ['t' => 'i', 'opis' => 's', 'rodzaj' => 's']],
    ]],
    'kokpit_maszynownia' => ['t' => 'kokpit_maszynownia', 'jak' => 'rekord', 'k' => [
        'nastawy__strefa' => 's', 'nastawy__rezerwa' => 'i', 'nastawy__ostrzegaj' => 'b',
    ]],
    'kokpit_uzbrojenie' => ['t' => 'kokpit_uzbrojenie', 'jak' => 'rekord', 'k' => [
        'kto' => 's', 'rakiety__0' => 'i', 'rakiety__1' => 'i',
        'nastawy__cel' => 's', 'nastawy__tryb' => 's', 'nastawy__grupa' => 's', 'nastawy__uzbrojone' => 'b',
        'nastawy__sync__iff' => 'b', 'nastawy__sync__radar' => 'b', 'nastawy__sync__oslony' => 'b',
        'nastawy__grupy__jon__wl' => 'b', 'nastawy__grupy__jon__hz' => 'i', 'nastawy__grupy__jon__stozek' => 'i',
        'nastawy__grupy__dziob__wl' => 'b', 'nastawy__grupy__dziob__hz' => 'i', 'nastawy__grupy__dziob__stozek' => 'i',
        'nastawy__grupy__wiez_d__wl' => 'b', 'nastawy__grupy__wiez_d__hz' => 'i', 'nastawy__grupy__wiez_d__stozek' => 'i',
        'nastawy__grupy__wiez_g__wl' => 'b', 'nastawy__grupy__wiez_g__hz' => 'i', 'nastawy__grupy__wiez_g__stozek' => 'i',
        'nastawy__grupy__rakiety__wl' => 'b', 'nastawy__grupy__rakiety__hz' => 'i', 'nastawy__grupy__rakiety__stozek' => 'i',
    ]],
];
