<?php
// WYWIAD — szpiedzy, misje szpiegowskie, raporty (projekt: narzedzia/szpiedzy/PROJEKT.md, migracja 113).
//
// Szpieg to zwykły NPC z kartą Edge of the Empire (jak kapitan transportowca). Misja = cel + kategoria + podejście;
// podejście to ciąg testów EotE z warunkami (umiejętności, trudność, czas, miejsce). Nie ma „poziomu szpiega”:
// liczy się, czy karta wykonawcy pasuje do warunków — kameleon szybko wejdzie do biura, ale długo łamie terminal
// (a każda godzina w środku to podejrzenie), haker zgra dane z węzła holonetu bez ryzyka, ale deszyfruje tydzień.
// Serwer rozgrywa misję przy starcie z ziarna i zapisuje plan; dane celu zamraża w chwili pozyskania (migawka).
//
// Akcje gracza:  GET wywiad_stan, wywiad_kandydaci, wywiad_cele (?q= — NPC po nazwie), wywiad_raport (?id=)
//                POST wywiad_wynajmij {klucz}, wywiad_zwolnij {osoba_id}, wywiad_prognoza / wywiad_start
//                {wykonawca: 'sam' | osoba_id, cel_typ, cel_id, kategoria, podejscie}, wywiad_sesja {cel_typ, cel_id,
//                kategoria, opis}, wywiad_przekaz {id, uid}
// Kontrwywiad (etap 2, migracja 114): GET wywiad_kontrwywiad; POST wywiad_ochrona_kup {cel_typ, cel_id, plus, dni},
//                wywiad_pulapka_wzor / wywiad_pulapka_ustaw {cel_typ, cel_id, kategoria, poziom, dni, nadpisania, znieksztalc,
//                ukryj_tabele}, wywiad_pulapka_usun {id}, wywiad_zatrzymany {osoba_id, decyzja: wypusc | przewerbuj},
//                wywiad_wykup {osoba_id}
// Rynek (etap 3, migracja 115): GET wywiad_rynek; POST wywiad_rynek_wystaw {raport_id, cena, wylacznosc, opis},
//                wywiad_rynek_wycofaj {id}, wywiad_rynek_kup {id}, wywiad_rynek_ocen {id (zakup), ocena}, wywiad_rynek_spreparuj
//                {cel_typ, cel_id, kategoria, jakosc, nadpisania, znieksztalc, ukryj_tabele, cena, wylacznosc, opis}
// Akcje MG:      GET mg_wywiad; POST mg_wywiad_zamknij {id, wynik, jakosc, slad}, mg_wywiad_raport {uid, cel_typ, cel_id,
//                kategoria, jakosc}, mg_wywiad_ochrona {cel_typ, cel_id, poziom, uwagi}, mg_wywiad_anuluj {id}

declare(strict_types=1);

const WYWIAD_OKRES_S = 172800;      // co 2 doby świata nowi kandydaci w kantynach planety
const WYWIAD_SIATKA_MAKS = 6;       // tylu szpiegów naraz w siatce jednego gracza
const WYWIAD_PROG_ALARMU = 8;       // + ranga Opanowania wykonawcy (najwyżej 10)
const WYWIAD_PROBY = 3;             // tyle prób na etap, potem misja przerwana
const WYWIAD_SPALONY_S = 2592000;   // 30 dni świata: spalony szpieg nie działa przeciw temu samemu celowi
const WYWIAD_SYMULACJE = 200;       // prognoza

// [nazwa, cele, opis]
const WYWIAD_KATEGORIE = [
    'finanse' => ['Finansowe', ['gracz', 'firma'], 'Saldo, przepływy z 30 dni, kontrahenci, ostatnie transakcje.'],
    'lokalizacja' => ['Lokalizacyjne', ['gracz', 'npc', 'statek', 'firma'], 'Gdzie cel jest teraz, dokąd leci, gdzie ma budynki.'],
    'osobowe' => ['Osobowe', ['gracz', 'npc'], 'Tożsamość, status prawny, kontakty, motywacja, zobowiązania.'],
    'kompetencje' => ['Kompetencje (teczka)', ['gracz', 'npc', 'firma'], 'Opracowana dokumentacja cech i umiejętności (EotE).'],
    'flota' => ['Skład floty', ['gracz', 'firma'], 'Statki, klasy, ładowność, kapitanowie.'],
    'technika' => ['Stan techniczny', ['statek', 'firma'], 'Paliwo, sprawność reaktora i hipernapędu, osłony, kadłub, naprawy.'],
    'szlaki' => ['Szlaki i logistyka', ['firma', 'statek'], 'Trasy, ładunki, ostatnie kursy i ich wynik. Statki celu widać na mapie przez 7 dni.'],
    'zlecenia' => ['Zlecenia specjalne', ['firma', 'gracz'], 'Zlecenia na artefakty; dobry raport daje dostęp do zlecenia.'],
    'gospodarka' => ['Gospodarcze', ['firma'], 'Magazyn, zakłady, budynki, kredyt, koszty doby.'],
    'lacznosc' => ['Łączność', ['gracz', 'firma'], 'Przechwycone wiadomości i powiadomienia.'],
    'zabezpieczenia' => ['Zabezpieczenia', ['gracz', 'npc', 'firma', 'statek'], 'Poziom ochrony i kontrwywiad celu. Ułatwia kolejne misje.'],
    'organizacja' => ['Organizacyjne', ['gracz', 'npc', 'firma'], 'Frakcja, przydział, ranga; członkowie i role; pracodawca.'],
];

// Triumf na etapie pozyskania dokłada pokrewną kategorię (jeśli pasuje do celu).
const WYWIAD_POKREWNE = ['finanse' => 'organizacja', 'lokalizacja' => 'osobowe', 'osobowe' => 'organizacja', 'kompetencje' => 'osobowe',
    'flota' => 'technika', 'technika' => 'szlaki', 'szlaki' => 'flota', 'zlecenia' => 'szlaki', 'gospodarka' => 'finanse',
    'lacznosc' => 'organizacja', 'zabezpieczenia' => 'organizacja', 'organizacja' => 'osobowe'];

const WYWIAD_MIEJSCA = ['w_srodku' => 1.0, 'przy_celu' => 0.25, 'zdalnie' => 0.0];
const WYWIAD_PODEJRZENIE_H = 0.07;  // podejrzenie na godzinę przy celu: × ochrona × waga miejsca

// Etap: [kod, nazwa, umiejętności, trudność, czas_h, miejsce, rola (pozyskanie/opracowanie/''), mnożnik zagrożeń]
const WYWIAD_PODEJSCIA = [
    'przykrywka' => ['nazwa' => 'Przykrywka pracownika', 'cele' => ['firma', 'npc'], 'koszt' => 400,
        'opis' => 'Szpieg wchodzi do biura, magazynu albo hangaru jako pracownik i łamie terminal na miejscu. Szybko, ale każda godzina w środku to ryzyko.',
        'kategorie' => ['finanse', 'kompetencje', 'flota', 'technika', 'szlaki', 'zlecenia', 'gospodarka', 'lacznosc', 'zabezpieczenia', 'organizacja', 'osobowe', 'lokalizacja'],
        'etapy' => [
            ['legenda', 'Legenda i wejście', ['oszustwo', 'urok'], 2, 4, 'w_srodku', '', 1],
            ['dojscie', 'Dojście do terminala', ['skradanie', 'kretactwo', 'oszustwo'], 2, 2, 'w_srodku', '', 1],
            ['terminal', 'Łamanie terminala', ['komputery'], 2, 6, 'w_srodku', 'pozyskanie', 1],
            ['wyjscie', 'Wyjście', ['opanowanie', 'oszustwo'], 1, 1, 'w_srodku', '', 1],
        ]],
    'wezel' => ['nazwa' => 'Węzeł holonetu', 'cele' => ['gracz', 'firma', 'statek'], 'koszt' => 600,
        'opis' => 'Szpieg namierza skrzynkę holonetu celu, podpina się w szybie technicznym i zgrywa ruch. Bezpiecznie, ale deszyfracja trwa, a dane się starzeją.',
        'kategorie' => ['finanse', 'lokalizacja', 'flota', 'technika', 'szlaki', 'zlecenia', 'gospodarka', 'lacznosc', 'organizacja'],
        'etapy' => [
            ['namierzenie', 'Namierzenie skrzynki', ['komputery', 'percepcja', 'mechanika'], 2, 12, 'przy_celu', '', 1],
            ['podpiecie', 'Podpięcie do węzła', ['mechanika', 'komputery'], 2, 3, 'przy_celu', '', 1],
            ['zgranie', 'Zgranie pakietów', ['komputery'], 1, 24, 'zdalnie', 'pozyskanie', 1],
            ['deszyfracja', 'Deszyfracja', ['komputery', 'w_edukacja'], 3, 96, 'zdalnie', 'opracowanie', 1],
        ]],
    'informator' => ['nazwa' => 'Kupiony informator', 'cele' => ['gracz', 'npc', 'firma', 'statek'], 'koszt' => 1500,
        'opis' => 'Szpieg typuje słabe ogniwo w otoczeniu celu i werbuje je (łapówka, urok albo groźba). Wynik zależy od rozmowy.',
        'kategorie' => ['finanse', 'lokalizacja', 'osobowe', 'kompetencje', 'flota', 'technika', 'szlaki', 'zlecenia', 'gospodarka', 'lacznosc', 'zabezpieczenia', 'organizacja'],
        'etapy' => [
            ['typowanie', 'Typowanie słabego ogniwa', ['ulica', 'percepcja', 'w_polswiatek'], 2, 24, 'przy_celu', '', 1],
            ['werbunek', 'Werbunek', ['negocjacje', 'urok', 'zastraszanie'], 2, 4, 'przy_celu', '', 1],
            ['odbior', 'Odbiór materiału', ['opanowanie', 'skradanie'], 1, 2, 'przy_celu', 'pozyskanie', 1],
        ]],
    'wlamanie' => ['nazwa' => 'Włamanie nocą', 'cele' => ['firma', 'statek'], 'koszt' => 300,
        'opis' => 'Rozpoznanie, wejście po zmroku, sejf albo terminal i odwrót. Najszybciej i najgroźniej.',
        'kategorie' => ['finanse', 'technika', 'szlaki', 'zlecenia', 'gospodarka', 'zabezpieczenia', 'flota'],
        'etapy' => [
            ['rozpoznanie', 'Rozpoznanie', ['percepcja', 'czujnosc'], 1, 6, 'przy_celu', '', 1],
            ['wejscie', 'Wejście', ['skradanie', 'kretactwo'], 2, 1, 'w_srodku', '', 1],
            ['sejf', 'Sejf lub terminal', ['kretactwo', 'komputery', 'mechanika'], 2, 2, 'w_srodku', 'pozyskanie', 1],
            ['odwrot', 'Odwrót', ['atletyka', 'koordynacja', 'skradanie'], 1, 1, 'w_srodku', '', 1],
        ]],
    'nacisk' => ['nazwa' => 'Nacisk na pracownika', 'cele' => ['gracz', 'npc', 'firma'], 'koszt' => 100,
        'opis' => 'Szpieg znajduje kogoś z otoczenia celu i wyciska z niego informacje. Tanio i szybko, ale zostają ślady.',
        'kategorie' => ['finanse', 'lokalizacja', 'osobowe', 'zlecenia', 'gospodarka', 'zabezpieczenia', 'organizacja', 'szlaki'],
        'etapy' => [
            ['ogniwo', 'Znalezienie słabego ogniwa', ['ulica', 'percepcja'], 1, 12, 'przy_celu', '', 1],
            ['zastraszenie', 'Zastraszenie', ['zastraszanie', 'bijatyka'], 2, 2, 'przy_celu', 'pozyskanie', 2],
        ]],
    'obserwacja' => ['nazwa' => 'Obserwacja i ogon', 'cele' => ['gracz', 'npc', 'statek'], 'koszt' => 200,
        'opis' => 'Ustalenie, gdzie cel bywa, i dzień za nim. Daje tylko to, co widać z ulicy.',
        'kategorie' => ['lokalizacja', 'osobowe', 'organizacja', 'zabezpieczenia'],
        'etapy' => [
            ['bywanie', 'Ustalenie bywania', ['ulica', 'percepcja'], 1, 12, 'przy_celu', '', 1],
            ['ogon', 'Ogon', ['skradanie', 'percepcja', 'pilotaz_plan'], 2, 24, 'przy_celu', 'pozyskanie', 1],
        ]],
    'rejestry' => ['nazwa' => 'Rejestry portowe', 'cele' => ['statek', 'firma'], 'koszt' => 500,
        'opis' => 'Dostęp do kapitanatu portu i przegląd logów dokowania, tankowania i napraw.',
        'kategorie' => ['lokalizacja', 'technika', 'szlaki', 'flota'],
        'etapy' => [
            ['kapitanat', 'Dostęp do kapitanatu', ['oszustwo', 'negocjacje', 'komputery'], 2, 6, 'przy_celu', '', 1],
            ['logi', 'Przegląd logów', ['komputery', 'percepcja', 'mechanika'], 1, 12, 'zdalnie', 'pozyskanie', 1],
        ]],
    'kadry' => ['nazwa' => 'Archiwum kadr', 'cele' => ['gracz', 'npc', 'firma'], 'koszt' => 700,
        'opis' => 'Kopia akt osobowych i opracowanie profilu kompetencji przez analityka.',
        'kategorie' => ['kompetencje', 'osobowe', 'organizacja'],
        'etapy' => [
            ['akta', 'Dostęp do akt', ['komputery', 'oszustwo'], 2, 8, 'przy_celu', '', 1],
            ['kopia', 'Kopia akt', ['komputery', 'skradanie'], 2, 3, 'w_srodku', 'pozyskanie', 1],
            ['profil', 'Opracowanie profilu', ['w_edukacja', 'percepcja', 'w_ksenologia'], 2, 24, 'zdalnie', 'opracowanie', 1],
        ]],
];

// Umiejętność EotE → cecha (jak js/rdzen/eote.js, UMIEJETNOSCI).
const WYWIAD_UMIEJ = [
    'astronawigacja' => ['Astronawigacja', 'intelekt'], 'atletyka' => ['Atletyka', 'krzepa'], 'urok' => ['Urok', 'prezencja'],
    'zastraszanie' => ['Zastraszanie', 'wola'], 'komputery' => ['Komputery', 'intelekt'], 'opanowanie' => ['Opanowanie', 'prezencja'],
    'koordynacja' => ['Koordynacja', 'zwinnosc'], 'oszustwo' => ['Oszustwo', 'spryt'], 'dyscyplina' => ['Dyscyplina', 'wola'],
    'przywodztwo' => ['Przywództwo', 'prezencja'], 'mechanika' => ['Mechanika', 'intelekt'], 'medycyna' => ['Medycyna', 'intelekt'],
    'negocjacje' => ['Negocjacje', 'prezencja'], 'percepcja' => ['Percepcja', 'spryt'], 'pilotaz_plan' => ['Pilotaż (planetarny)', 'zwinnosc'],
    'pilotaz_kosm' => ['Pilotaż (kosmiczny)', 'zwinnosc'], 'odpornosc' => ['Odporność', 'krzepa'], 'kretactwo' => ['Krętactwo', 'spryt'],
    'skradanie' => ['Skradanie', 'zwinnosc'], 'ulica' => ['Znajomość ulicy', 'spryt'], 'przetrwanie' => ['Przetrwanie', 'spryt'],
    'czujnosc' => ['Czujność', 'wola'], 'bijatyka' => ['Bijatyka', 'krzepa'], 'walka_wrecz' => ['Walka wręcz', 'krzepa'],
    'bron_lekka' => ['Broń dystansowa (lekka)', 'zwinnosc'], 'w_edukacja' => ['Wiedza: Edukacja', 'intelekt'],
    'w_polswiatek' => ['Wiedza: Półświatek', 'intelekt'], 'w_ksenologia' => ['Wiedza: Ksenologia', 'intelekt'],
    'w_jadro' => ['Wiedza: Światy Jądra', 'intelekt'], 'w_rubieze' => ['Wiedza: Zewnętrzne Rubieże', 'intelekt'],
];

const WYWIAD_UCIECZKA = ['skradanie', 'koordynacja', 'atletyka', 'oszustwo'];

// Profile szpiegów: [nazwa, umiejętności, cecha wiodąca, charakter]
const WYWIAD_PROFILE = [
    'kameleon' => ['Kameleon', ['oszustwo', 'urok', 'opanowanie'], 'prezencja', 'W każdym mundurze wygląda, jakby go nosił od lat.'],
    'haker' => ['Haker', ['komputery', 'mechanika', 'w_edukacja'], 'intelekt', 'Woli skrzynkę holonetu niż rozmowę z człowiekiem.'],
    'wlamywacz' => ['Włamywacz', ['skradanie', 'kretactwo', 'koordynacja'], 'zwinnosc', 'Nie ma zamka, który by go długo zatrzymał.'],
    'zbir' => ['Zbir', ['zastraszanie', 'bijatyka', 'ulica'], 'krzepa', 'Pyta raz. Drugi raz pyta pięścią.'],
    'lacznik' => ['Łącznik', ['ulica', 'w_polswiatek', 'negocjacje'], 'spryt', 'Zna kogoś, kto zna kogoś — w każdym porcie.'],
    'analityk' => ['Analityk', ['percepcja', 'w_edukacja', 'w_ksenologia'], 'intelekt', 'Z trzech kwitów składa cały życiorys.'],
];
const WYWIAD_UMIEJ_DODATKOWE = ['dyscyplina', 'czujnosc', 'percepcja', 'atletyka', 'bron_lekka', 'pilotaz_plan', 'mechanika',
    'komputery', 'oszustwo', 'skradanie', 'ulica', 'urok', 'zastraszanie', 'opanowanie', 'negocjacje', 'kretactwo'];

const WYWIAD_CELE_NAZWY = ['gracz' => 'postać', 'npc' => 'NPC', 'firma' => 'firma', 'statek' => 'statek'];

function wywiad_dostepny(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $db = polaczenie_bazy();
            foreach (['wywiad_szpiedzy', 'wywiad_misje', 'wywiad_raporty', 'wywiad_ochrona', 'wywiad_slady'] as $t) $db->query("SELECT 1 FROM {$t} LIMIT 0");
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function wywiad_wymagaj(): void
{
    if (!wywiad_dostepny()) blad('Sieć informatorów jeszcze nie działa (zaimportuj SQL/…/021_wywiad.sql).', 503);
}

// ---------- kości i losowanie ----------

// Deterministyczny generator (LCG) — misja rozgrywa się raz, z ziarna; prognoza to wiele ziaren.
function wywiad_rng(int $ziarno): Closure
{
    $s = ($ziarno & 0x7fffffff) ?: 1;
    return function (int $n) use (&$s): int {
        $s = ($s * 1103515245 + 12345) & 0x7fffffff;
        return $n <= 1 ? 0 : intdiv($s, 7) % $n;
    };
}

// Ściany kości EotE: [sukcesy (porażki ujemne), przewagi (zagrożenia ujemne), triumf, rozpacz].
const WYWIAD_KOSCI = [
    'w' => [[0, 0], [0, 0], [1, 0], [1, 1], [0, 2], [0, 1]],                                   // wzmocnienie
    'p' => [[0, 0], [0, 0], [-1, 0], [-1, 0], [0, -1], [0, -1]],                               // przeszkoda
    'z' => [[0, 0], [1, 0], [1, 0], [2, 0], [0, 1], [0, 1], [1, 1], [0, 2]],                   // zdolność
    't' => [[0, 0], [-1, 0], [-2, 0], [0, -1], [0, -1], [0, -1], [0, -2], [-1, -1]],          // trudność
    'b' => [[0, 0], [1, 0], [1, 0], [2, 0], [2, 0], [0, 1], [1, 1], [1, 1], [1, 1], [0, 2], [0, 2], [1, 0, 1, 0]],       // biegłość
    'y' => [[0, 0], [-1, 0], [-1, 0], [-2, 0], [-2, 0], [0, -1], [0, -1], [-1, -1], [-1, -1], [0, -2], [0, -2], [-1, 0, 0, 1]], // wyzwanie
];

function wywiad_rzut(array $pula, Closure $r): array
{
    $w = ['s' => 0, 'a' => 0, 'tr' => 0, 'de' => 0];
    foreach (['z', 'b', 'w', 't', 'y', 'p'] as $k) {
        for ($i = 0; $i < (int) ($pula[$k] ?? 0); $i++) {
            $sc = WYWIAD_KOSCI[$k][$r(count(WYWIAD_KOSCI[$k]))];
            $w['s'] += $sc[0]; $w['a'] += $sc[1]; $w['tr'] += $sc[2] ?? 0; $w['de'] += $sc[3] ?? 0;
        }
    }
    return $w;
}

function wywiad_ranga(array $e, string $k): int
{
    $u = $e['umiejetnosci'][$k] ?? 0;
    return max(0, min(5, (int) (is_array($u) ? ($u['ranga'] ?? 0) : $u)));
}

function wywiad_cecha(array $e, string $c): int
{
    return max(1, min(6, (int) ($e['cechy'][$c] ?? 2)));
}

// Najlepsza pula wykonawcy z dopuszczonych umiejętności: max(cecha, ranga) kości, z czego min(cecha, ranga) biegłości.
function wywiad_pula(array $e, array $umiej): array
{
    $best = null;
    foreach ($umiej as $k) {
        $c = wywiad_cecha($e, WYWIAD_UMIEJ[$k][1] ?? 'spryt');
        $r = wywiad_ranga($e, $k);
        $b = min($c, $r); $z = max($c, $r) - $b;
        $wart = $z + 1.6 * $b + 0.01 * $r;
        if (!$best || $wart > $best['wart']) $best = ['umiejetnosc' => $k, 'z' => $z, 'b' => $b, 'ranga' => $r, 'cecha' => $c, 'wart' => $wart];
    }
    unset($best['wart']);
    return $best;
}

function wywiad_pula_opis(array $p): string
{
    return (WYWIAD_UMIEJ[$p['umiejetnosc']][0] ?? $p['umiejetnosc']) . ' ' . $p['ranga'] . ' (' . $p['b'] . ' biegł. + ' . $p['z'] . ' zdoln.)';
}

// ---------- symulacja misji ----------

// Cała misja jednym przebiegiem. Czasy w godzinach od startu. $podrozH — lot szpiega do planety celu (bez testu).
function wywiad_symuluj(array $e, array $pod, int $ochrona, int $wzm, int $ziarno, float $podrozH = 0.0): array
{
    $r = wywiad_rng($ziarno);
    $h = $podrozH;
    $podejrzenie = 0.0; $logi = 0.0; $pkt = 0; $premia = 0; $kara = 0; $triumfy = 0;
    $prog = min(10, WYWIAD_PROG_ALARMU + wywiad_ranga($e, 'opanowanie'));
    $wynik = 'sukces'; $pozyskanieH = null; $dod = false; $alarm = null;
    $etapy = [];
    if ($podrozH > 0) $etapy[] = ['kod' => 'podroz', 'nazwa' => 'Podróż do celu', 'miejsce' => 'zdalnie', 'od_h' => 0, 'do_h' => $podrozH, 'zaliczony' => true, 'proby' => []];
    foreach ($pod['etapy'] as [$kod, $nazwa, $umiej, $trudBaz, $czasH, $miejsce, $rola, $mnZagr]) {
        $p = wywiad_pula($e, $umiej);
        $trud = $trudBaz + intdiv($ochrona - 1, 2);
        $wyz = min($trud, max(0, $ochrona - 3));
        $waga = WYWIAD_MIEJSCA[$miejsce];
        $czasProby = $czasH * max(0.4, 1.6 - 0.2 * $p['ranga']);
        $et = ['kod' => $kod, 'nazwa' => $nazwa, 'miejsce' => $miejsce, 'rola' => $rola, 'pula' => wywiad_pula_opis($p),
            'umiejetnosc' => $p['umiejetnosc'], 'trudnosc' => $trud, 'wyzwanie' => $wyz, 'od_h' => $h, 'zaliczony' => false, 'proby' => []];
        for ($i = 0; $i < WYWIAD_PROBY; $i++) {
            $przeszk = $podejrzenie >= 4 ? 1 : 0;
            $rz = wywiad_rzut(['z' => $p['z'], 'b' => $p['b'], 'w' => $waga > 0 ? $wzm : 0, 't' => $trud - $wyz, 'y' => $wyz, 'p' => $przeszk], $r);
            $ok = $rz['s'] > 0;
            $czas = $ok ? $czasProby / (1 + 0.25 * ($rz['s'] - 1)) : $czasProby;
            $od = $h; $h += $czas;
            $podejrzenie += $czas * $ochrona * WYWIAD_PODEJRZENIE_H * $waga;
            if ($rz['a'] < 0) {
                if ($waga > 0) $podejrzenie += -$rz['a'] * $waga * $mnZagr;
                else $logi += -$rz['a'] * 0.3 * $mnZagr;
            } elseif ($rz['a'] > 0) {
                $podejrzenie = max(0.0, $podejrzenie - 0.5 * $rz['a']);
                if ($rola !== '') $premia += intdiv($rz['a'], 2);
            }
            if ($rz['tr'] > 0) { $triumfy += $rz['tr']; if ($rola === 'pozyskanie') $dod = true; }
            if ($rz['de'] > 0) {
                if ($waga > 0) $podejrzenie = max($podejrzenie, (float) $prog);
                else { $logi += 3; $kara++; }
            }
            $et['proby'][] = ['od_h' => $od, 'do_h' => $h, 's' => $rz['s'], 'a' => $rz['a'], 'tr' => $rz['tr'], 'de' => $rz['de'], 'ok' => $ok,
                'podejrzenie' => round($podejrzenie, 2)];
            if ($waga > 0 && $podejrzenie >= $prog) { $alarm = true; break; }
            if ($ok) { $et['zaliczony'] = true; if ($rola !== '') $pkt += $rz['s']; break; }
        }
        $et['do_h'] = $h;
        $etapy[] = $et;
        if ($alarm) break;
        if (!$et['zaliczony']) { $wynik = 'porazka'; break; }
        if ($rola === 'pozyskanie') $pozyskanieH = $h;
    }
    $slad = null; $ucieczka = null; $przesluchanie = null;
    if ($alarm) {
        $p = wywiad_pula($e, WYWIAD_UCIECZKA);
        $rz = wywiad_rzut(['z' => $p['z'], 'b' => $p['b'], 't' => 2 + intdiv($ochrona, 2)], $r);
        $ucieczka = ['pula' => wywiad_pula_opis($p), 's' => $rz['s'], 'a' => $rz['a'], 'ok' => $rz['s'] > 0];
        $h += 1;
        if ($rz['s'] > 0) { $wynik = 'spalony'; $slad = 'proba'; }
        else {
            $wynik = 'zatrzymany'; $slad = 'zatrzymanie';
            $p2 = wywiad_pula($e, ['dyscyplina']);
            $rz2 = wywiad_rzut(['z' => $p2['z'], 'b' => $p2['b'], 't' => 3], $r);
            $przesluchanie = ['pula' => wywiad_pula_opis($p2), 's' => $rz2['s'], 'ok' => $rz2['s'] > 0];
            if ($rz2['s'] <= 0) $slad = 'ujawnienie';
        }
        $pozyskanieH = null;
    } elseif ($wynik === 'sukces' && ($podejrzenie >= 4 || $logi >= 3)) {
        $slad = 'slad';
    } elseif ($wynik === 'porazka' && $podejrzenie >= 2) {
        $slad = 'slad';
    }
    $jakosc = $wynik === 'sukces' ? max(1, min(5, 1 + intdiv($pkt, 2) + $premia + $triumfy - $kara)) : null;
    return ['etapy' => $etapy, 'wynik' => $wynik, 'jakosc' => $jakosc, 'pozyskanie_h' => $pozyskanieH, 'koniec_h' => $h,
        'podejrzenie' => round($podejrzenie, 2), 'prog' => $prog, 'slad' => $slad, 'kategoria_dod' => $dod,
        'ucieczka' => $ucieczka, 'przesluchanie' => $przesluchanie];
}

function wywiad_prognoza(array $e, array $pod, int $ochrona, int $wzm, float $podrozH): array
{
    $czasy = []; $licz = ['sukces' => 0, 'porazka' => 0, 'spalony' => 0, 'zatrzymany' => 0]; $slady = 0; $jak = 0;
    for ($i = 1; $i <= WYWIAD_SYMULACJE; $i++) {
        $s = wywiad_symuluj($e, $pod, $ochrona, $wzm, $i * 7919 + 13, $podrozH);
        $czasy[] = $s['koniec_h'];
        $licz[$s['wynik']]++;
        if ($s['slad']) $slady++;
        if ($s['jakosc']) $jak += $s['jakosc'];
    }
    sort($czasy);
    $n = WYWIAD_SYMULACJE;
    $pct = fn(int $x) => round(100 * $x / $n);
    return ['czas_h' => ['min' => round($czasy[(int) ($n * 0.1)], 1), 'mediana' => round($czasy[intdiv($n, 2)], 1), 'max' => round($czasy[(int) ($n * 0.9)], 1)],
        'sukces' => $pct($licz['sukces']), 'porazka' => $pct($licz['porazka']), 'spalenie' => $pct($licz['spalony'] + $licz['zatrzymany']),
        'zatrzymanie' => $pct($licz['zatrzymany']), 'slad' => $pct($slady), 'jakosc' => $licz['sukces'] ? round($jak / $licz['sukces'], 1) : null,
        'podroz_h' => round($podrozH, 1),
        'pule' => array_map(fn($et) => ['nazwa' => $et[1], 'miejsce' => $et[5], 'pula' => wywiad_pula_opis(wywiad_pula($e, $et[2]))], $pod['etapy'])];
}

function wywiad_ryzyko_slownie(int $proc): string
{
    return $proc < 8 ? 'niskie' : ($proc < 20 ? 'umiarkowane' : ($proc < 40 ? 'wysokie' : 'bardzo wysokie'));
}

// ---------- szpiedzy do wynajęcia ----------

function wywiad_kandydat_losuj(string $planeta, int $planetaId, int $okres, int $nr): array
{
    $klucz = "szpieg|{$planeta}|{$okres}|{$nr}";
    $pule = ttd_gen_pule($planetaId);
    $suma = array_sum(array_map(fn($x) => (int) $x['waga'], $pule['populacja'])) ?: 1;
    $los = ttd_los($klucz, 'gatunek', $suma);
    $gKod = (string) $pule['populacja'][0]['kod'];
    foreach ($pule['populacja'] as $x) { $los -= (int) $x['waga']; if ($los < 0) { $gKod = (string) $x['kod']; break; } }
    $g = $pule['gatunki'][$gKod] ?? reset($pule['gatunki']);
    $droid = str_contains(mb_strtolower((string) ($g['nazwa'] ?? $gKod)), 'droid');
    $plec = $droid ? 'n' : (ttd_los($klucz, 'plec', 2) ? 'k' : 'm');
    $imie = ttd_gen_nazwa($pule['imiona'], $klucz, 'imie', $gKod, $plec, ['Sela', 'Rook', 'Ivo', 'Nesh', 'Tavi', 'Corran', 'Lysa', 'Dex']);
    $nazwisko = ttd_gen_nazwa($pule['imiona'], $klucz, 'nazwisko', $gKod, $plec, ['Varn', 'Quell', 'Osk', 'Tremayne', 'Halx', 'Sorr', 'Melk', 'Dace']);
    $poziom = 1 + [0, 0, 0, 1, 1, 1, 2, 2, 3, 4][ttd_los($klucz, 'poziom', 10)];
    $kody = array_keys(WYWIAD_PROFILE);
    $p1 = $kody[ttd_los($klucz, 'profil1', count($kody))];
    $p2 = ttd_los($klucz, 'czy2', 2) ? $kody[ttd_los($klucz, 'profil2', count($kody))] : null;
    if ($p2 === $p1) $p2 = null;
    $cechy = [];
    foreach (['krzepa', 'zwinnosc', 'intelekt', 'spryt', 'wola', 'prezencja'] as $c) $cechy[$c] = max(1, min(5, (int) ($g[$c] ?? 2)));
    $c1 = WYWIAD_PROFILE[$p1][2];
    $cechy[$c1] = min(5, $cechy[$c1] + 1);
    if ($p2 && ttd_los($klucz, 'cecha2', 5) < 2) { $c2 = WYWIAD_PROFILE[$p2][2]; $cechy[$c2] = min(5, $cechy[$c2] + 1); }
    $um = [];
    foreach (WYWIAD_PROFILE[$p1][1] as $k) $um[$k] = ['ranga' => min(5, 1 + ttd_los($klucz, 'u1:' . $k, $poziom + 1))];
    if ($p2) foreach (WYWIAD_PROFILE[$p2][1] as $k) {
        $r = min(5, ttd_los($klucz, 'u2:' . $k, $poziom + 1));
        if ($r) $um[$k] = ['ranga' => max($r, (int) ($um[$k]['ranga'] ?? 0))];
    }
    $ile = 2 + ttd_los($klucz, 'ile_dod', 2);
    for ($i = 0; $i < $ile; $i++) {
        $k = WYWIAD_UMIEJ_DODATKOWE[ttd_los($klucz, 'dod' . $i, count(WYWIAD_UMIEJ_DODATKOWE))];
        $um[$k] ??= ['ranga' => 1 + ttd_los($klucz, 'dod_r' . $i, 2)];
    }
    ksort($um);
    $suma = array_sum(array_map(fn($x) => $x['ranga'], $um));
    $stawka = 250 + 60 * $suma + 250 * $poziom;
    $ukryte = ['lojalnosc' => 2 + ttd_los($klucz, 'loj', 8), 'konspiracja' => max(1, min(10, 1 + (int) ($um['skradanie']['ranga'] ?? 0)
        + (int) ($um['oszustwo']['ranga'] ?? 0) + ttd_los($klucz, 'kon', 4)))];
    $wiek = 20 + ttd_los($klucz, 'wiek', 40);
    $pelne = trim("{$imie} {$nazwisko}");
    $profile = array_values(array_filter([$p1, $p2]));
    $nazwyProfili = implode(' / ', array_map(fn($p) => WYWIAD_PROFILE[$p][0], $profile));
    $charakter = WYWIAD_PROFILE[$p1][3];
    $karta = ['wersja' => 1, 'tryb' => 'rywal', 'imie' => $pelne, 'gatunek' => $gKod, 'kariera' => '', 'specjalizacje' => [],
        'cechy' => $cechy, 'umiejetnosci' => $um, 'talenty' => [], 'grupa' => 3, 'pd' => ['zdobyte' => 0], 'kredyty' => 150 * $poziom,
        'zobowiazanie' => null, 'motywacja' => ['typ' => '', 'szczegol' => '', 'opis' => ''],
        'bronie' => [['nazwa' => 'Pistolet kieszonkowy', 'umiejetnosc' => 'bron_lekka', 'obrazenia' => 5, 'krytyk' => 4, 'zasieg' => 'krótki', 'cechy' => 'Ogłuszanie']],
        'pancerz' => ['nazwa' => 'Ciężkie ubranie', 'pancerz' => 1, 'obrona' => 0], 'ekwipunek' => 'komlink z szyfratorem, datapad, wytrych elektroniczny',
        'wyglad' => ['wiek' => (string) $wiek, 'plec' => ['m' => 'mężczyzna', 'k' => 'kobieta', 'n' => ''][$plec], 'wzrost' => '', 'opis' => ''],
        'planeta' => $planeta, 'historia' => ['pochodzenie' => '', 'historia' => '', 'charakter' => $charakter, 'cele' => '', 'kontakty' => ''],
        'pochodne' => ['rany' => null, 'wysilek' => null, 'pancerz' => null, 'obrona_w' => null, 'obrona_d' => null],
        'notatki_mg' => 'Szpiega do wynajęcia z półświatka planety ' . $planeta . ' (profil: ' . $nazwyProfili . ').', 'rola' => 'Szpieg'];
    $pobyt = 1 + ttd_los($klucz, 'pobyt', 3);
    return ['klucz' => $klucz, 'imie' => $pelne, 'gatunek' => (string) ($g['nazwa'] ?? $gKod), 'plec' => $plec, 'wiek' => $wiek, 'poziom' => $poziom,
        'profil' => $nazwyProfili, 'charakter' => $charakter, 'cechy' => $cechy, 'umiejetnosci' => array_map(fn($x) => (int) $x['ranga'], $um),
        'stawka_kr_doba' => $stawka, 'zaliczka_kr' => 2 * $stawka, 'odlot_s' => ($okres + $pobyt) * WYWIAD_OKRES_S, 'karta' => $karta, 'ukryte' => $ukryte];
}

function wywiad_kandydaci_na(array $planeta, int $teraz): array
{
    $okres = intdiv($teraz, WYWIAD_OKRES_S);
    $q = polaczenie_bazy()->prepare('SELECT klucz FROM wywiad_szpiedzy WHERE klucz LIKE ?');
    $q->execute(['szpieg|' . $planeta['nazwa'] . '|%']);
    $zajete = array_flip($q->fetchAll(PDO::FETCH_COLUMN));
    $w = [];
    for ($o = $okres - 2; $o <= $okres; $o++) {
        $ile = 1 + ttd_los($planeta['nazwa'] . '|' . $o, 'szpiedzy', 3);
        for ($n = 0; $n < $ile; $n++) {
            $k = wywiad_kandydat_losuj($planeta['nazwa'], (int) $planeta['id'], $o, $n);
            if ($k['odlot_s'] > $teraz && !isset($zajete[$k['klucz']])) $w[] = $k;
        }
    }
    return $w;
}

function wywiad_kandydat_publiczny(array $k): array
{
    unset($k['karta'], $k['ukryte']);
    return $k;
}

// ---------- planety, cele, ochrona ----------

function wywiad_planeta_po_nazwie(string $nazwa): ?array
{
    if ($nazwa === '') return null;
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE nazwa = ? LIMIT 1');
    $q->execute([$nazwa]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

function wywiad_planeta_po_id(?int $id): ?array
{
    if (!$id) return null;
    $q = polaczenie_bazy()->prepare('SELECT id, nazwa, x, y FROM mapa_planety WHERE id = ?');
    $q->execute([$id]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Gdzie jest postać gracza (indeks mapy: mapa_obiekty, typ postac).
function wywiad_planeta_gracza(string $uid): ?array
{
    if (!tabela_sql_dostepna('mapa_obiekty')) return null;
    $q = polaczenie_bazy()->prepare("SELECT p.id, p.nazwa, p.x, p.y FROM mapa_obiekty o JOIN mapa_planety p ON p.id = o.planeta_id WHERE o.legacy_uid = ? AND o.typ = 'postac' LIMIT 1");
    $q->execute([$uid]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

function wywiad_konto(string $uid): ?array
{
    foreach (uzytkownicy() as $x) if (($x['id'] ?? '') === $uid) return $x;
    return null;
}

// Rola konta w firmie (firmy NPC nie mają listy członków).
function wywiad_rola(array $f, string $uid): ?string
{
    foreach ($f['czlonkowie'] ?? [] as $c) if (($c['uid'] ?? '') === $uid) return (string) ($c['rola'] ?? '');
    return null;
}

// Spółki NPC ze statystykami liczonymi z branży i kursu (api/firmy_npc.php) — tylko do odczytu, nie zapisywać.
function wywiad_firmy(): array
{
    $w = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) $w[(string) $f['id']] = firma_npc_uzupelnij($f);
    return $w;
}

// Cel: ['typ', 'id', 'nazwa', 'planeta' (wiersz mapa_planety albo null), dodatki]. null — nie ma takiego celu.
function wywiad_cel(string $typ, string $id): ?array
{
    $db = polaczenie_bazy();
    switch ($typ) {
        case 'gracz':
            $u = wywiad_konto($id);
            if (!$u || ($u['rola'] ?? '') === 'mg') return null;
            return ['typ' => 'gracz', 'id' => $id, 'nazwa' => (string) ($u['postac'] ?? $u['login']), 'planeta' => wywiad_planeta_gracza($id), 'konto' => $u];
        case 'npc':
            $q = $db->prepare("SELECT p.id, p.nazwa, o.rola, o.lokalizacja_id, l.planeta_id FROM podmioty p JOIN osoby o ON o.podmiot_id = p.id
                LEFT JOIN lokalizacje l ON l.id = o.lokalizacja_id WHERE p.id = ? AND p.typ = 'osoba'");
            $q->execute([(int) $id]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r) return null;
            $planeta = wywiad_planeta_po_id($r['planeta_id'] ? (int) $r['planeta_id'] : null);
            if (!$planeta && ttd_kapitanowie_dostepni()) {
                $q = $db->prepare('SELECT firma_id, statek_id, planeta FROM ttd_kapitanowie WHERE osoba_id = ? AND zwolniony = 0');
                $q->execute([(int) $id]);
                if ($k = $q->fetch(PDO::FETCH_ASSOC)) {
                    $s = $k['statek_id'] ? ttd_statek_firmy(wywiad_firmy()[$k['firma_id']] ?? ['dane' => []], (string) $k['statek_id']) : null;
                    $planeta = wywiad_planeta_po_nazwie((string) ($s['planeta'] ?? $k['planeta']));
                }
            }
            return ['typ' => 'npc', 'id' => (string) $r['id'], 'nazwa' => (string) $r['nazwa'], 'planeta' => $planeta, 'rola' => (string) $r['rola']];
        case 'firma':
            $f = wywiad_firmy()[$id] ?? null;
            if (!$f) return null;
            $siedziba = (string) ($f['dane']['ttd']['siedziba'] ?? '');
            if ($siedziba === '') foreach ($f['dane']['budynki'] ?? [] as $b) if (!empty($b['planeta'])) { $siedziba = (string) $b['planeta']; break; }
            $pl = wywiad_planeta_po_nazwie($siedziba) ?? (ctype_digit($siedziba) ? wywiad_planeta_po_id((int) $siedziba) : null);
            return ['typ' => 'firma', 'id' => $id, 'nazwa' => (string) $f['nazwa'], 'planeta' => $pl, 'firma' => $f];
        case 'statek':
            if (preg_match('/^o:(\d+)$/', $id, $m)) {
                $q = $db->prepare("SELECT id, nazwa, klasa, wlasciciel, planeta_id FROM mapa_obiekty WHERE id = ? AND typ = 'statek' AND aktywny = 1");
                $q->execute([(int) $m[1]]);
                $r = $q->fetch(PDO::FETCH_ASSOC);
                if (!$r) return null;
                return ['typ' => 'statek', 'id' => $id, 'nazwa' => (string) $r['nazwa'], 'planeta' => wywiad_planeta_po_id($r['planeta_id'] ? (int) $r['planeta_id'] : null),
                    'obiekt' => $r];
            }
            if (preg_match('/^t:([^:]+):(.+)$/', $id, $m)) {
                $f = wywiad_firmy()[$m[1]] ?? null;
                $s = $f ? ttd_statek_firmy($f, $m[2]) : null;
                if (!$s) return null;
                return ['typ' => 'statek', 'id' => $id, 'nazwa' => (string) $s['nazwa'] . ' (' . $f['nazwa'] . ')', 'planeta' => wywiad_planeta_po_nazwie((string) ($s['planeta'] ?? '')),
                    'firma' => $f, 'statek' => $s];
            }
            return null;
    }
    return null;
}

// Poziom bazowy: wpis MG albo domyślny z typu celu.
function wywiad_ochrona_bazowa(array $cel): int
{
    $q = polaczenie_bazy()->prepare('SELECT poziom FROM wywiad_ochrona WHERE cel_typ = ? AND cel_id = ?');
    $q->execute([$cel['typ'], $cel['id']]);
    $p = $q->fetchColumn();
    if ($p !== false) return max(1, min(5, (int) $p));
    if ($cel['typ'] === 'firma') {
        $d = $cel['firma']['dane'] ?? [];
        return max(2, min(4, 2 + intdiv(count($d['budynki'] ?? []), 3) + intdiv(count($d['flota'] ?? []), 6)));
    }
    if ($cel['typ'] === 'statek') return isset($cel['obiekt']) ? 3 : 2;
    return 2;
}

// Ochrona efektywna: bazowa + wykupiona (etap 2), najwyżej 5.
function wywiad_ochrona(array $cel, ?int $chwila = null): int
{
    $k = wywiad_ochrona_kupiona($cel, $chwila);
    return min(5, wywiad_ochrona_bazowa($cel) + ($k['plus'] ?? 0));
}

// ---------- kontrwywiad (etap 2, migracja 114) ----------

function wywiad_etap2(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $db = polaczenie_bazy();
            $db->query('SELECT 1 FROM wywiad_ochrona_kupiona LIMIT 0'); $db->query('SELECT 1 FROM wywiad_pulapki LIMIT 0');
            $db->query('SELECT falszywy FROM wywiad_raporty LIMIT 0'); $db->query('SELECT podwojny_cel_id FROM wywiad_szpiedzy LIMIT 0');
            $jest = true;
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function wywiad_ochrona_kupiona(array $cel, ?int $chwila = null): ?array
{
    if (!wywiad_etap2()) return null;
    $t = $chwila ?? czas_teraz();
    $q = polaczenie_bazy()->prepare('SELECT plus, od_s, do_s FROM wywiad_ochrona_kupiona WHERE cel_typ = ? AND cel_id = ? AND od_s <= ? AND do_s > ? ORDER BY plus DESC, do_s DESC LIMIT 1');
    $q->execute([$cel['typ'], $cel['id'], $t, $t]);
    $r = $q->fetch(PDO::FETCH_ASSOC);
    return $r ? ['plus' => (int) $r['plus'], 'od_s' => (int) $r['od_s'], 'do_s' => (int) $r['do_s']] : null;
}

function wywiad_pulapka_aktywna(string $typ, string $id, string $kat, int $chwila): ?array
{
    if (!wywiad_etap2()) return null;
    $q = polaczenie_bazy()->prepare('SELECT * FROM wywiad_pulapki WHERE cel_typ = ? AND cel_id = ? AND kategoria = ? AND od_s <= ? AND do_s > ? ORDER BY poziom DESC, id DESC LIMIT 1');
    $q->execute([$typ, $id, $kat, $chwila, $chwila]);
    return $q->fetch(PDO::FETCH_ASSOC) ?: null;
}

// Fałszywka z prawdziwej migawki: nadpisania po etykiecie, zniekształcone liczby, ukryte tabele.
function wywiad_falszuj(array $mig, ?array $pulapka, int $ziarno): array
{
    $r = wywiad_rng($ziarno ^ 0x51ed27);
    $nad = $pulapka ? (json_decode((string) ($pulapka['nadpisania'] ?? ''), true) ?: []) : [];
    $znieksztalc = $pulapka ? (bool) $pulapka['znieksztalc'] : true;
    foreach ($mig['wiersze'] as &$w) {
        if (isset($nad[$w['e']]) && trim((string) $nad[$w['e']]) !== '') { $w['w'] = (string) $nad[$w['e']]; $w['n'] = false; continue; }
        if ($znieksztalc && $w['n'] && (is_int($w['w']) || is_float($w['w']))) {
            $f = [0.4, 0.55, 0.7, 1.35, 1.6, 2.0, 2.5][$r(7)];
            $w['w'] = is_int($w['w']) ? (int) round($w['w'] * $f) : round($w['w'] * $f, 1);
        }
    }
    unset($w);
    // Raport zabezpieczeń: poziom ochrony w meta (prognozy kupującego) zgodny z fałszywką, nie z prawdą.
    if (isset($mig['meta']['ochrona'])) {
        $o = (int) $mig['meta']['ochrona'];
        if (isset($nad['Poziom ochrony']) && preg_match('/\d/', (string) $nad['Poziom ochrony'], $mm)) $o = max(1, min(5, (int) $mm[0]));
        elseif ($znieksztalc) $o = max(1, min(5, $o + [-2, -1, 1][$r(3)]));
        $mig['meta']['ochrona'] = $o;
        foreach ($mig['wiersze'] as &$w) {
            if (isset($nad[$w['e']]) && trim((string) $nad[$w['e']]) !== '') continue;
            if ($w['e'] === 'Poziom ochrony') $w['w'] = $o . ' / 5';
            if ($w['e'] === 'Ochrona (ocena)') $w['w'] = ['', 'słaba', 'przeciętna', 'solidna', 'mocna', 'twierdza'][$o];
        }
        unset($w);
    }
    if ($pulapka && (int) $pulapka['ukryj_tabele']) foreach ($mig['tabele'] as &$t) $t['p'] = 6;
    unset($t);
    $mig['meta'] = array_diff_key($mig['meta'], ['dostep_zlecen' => 1]);
    return $mig;
}

// Test wykrycia fałszywki: Percepcja / W: Edukacja / Krętactwo przeciw 1 + poziom pułapki (− ulga z rozpoznania), 2 sukcesy.
function wywiad_wykryj(?array $e, int $poziom, int $ulga, int $ziarno): array
{
    if (!$e) return ['ok' => false, 'pula' => '—', 's' => 0];
    $p = wywiad_pula($e, ['percepcja', 'w_edukacja', 'kretactwo']);
    $rz = wywiad_rzut(['z' => $p['z'], 'b' => $p['b'], 't' => max(1, 1 + $poziom - $ulga)], wywiad_rng($ziarno ^ 0x2f6b9d));
    // Przejrzenie wymaga 2 sukcesów netto: dobry analityk przejrzy prostą fałszywkę w ok. połowie przypadków, mistrzowską w ⅓.
    return ['ok' => $rz['s'] >= 2, 'pula' => wywiad_pula_opis($p), 's' => $rz['s']];
}

// Kto kontroluje cel (może kupić ochronę, zastawić pułapkę, decydować o zatrzymanych) i z jakiego rachunku płaci.
function wywiad_kontrola(array $u, string $typ, string $id): ?array
{
    $uid = (string) $u['id'];
    // MG prowadzi kontrwywiad NPC (i każdego innego celu) bez opłat.
    if (($u['rola'] ?? '') === 'mg') return ['rachunek' => null, 'nazwa' => 'MG'];
    if ($typ === 'gracz') return $id === $uid ? ['rachunek' => $uid, 'nazwa' => (string) ($u['postac'] ?? $u['login'])] : null;
    $fid = $typ === 'firma' ? $id : (preg_match('/^t:([^:]+):/', $id, $m) ? $m[1] : null);
    if ($fid === null) return null;
    $f = wywiad_firmy()[$fid] ?? null;
    if (!$f || !in_array(wywiad_rola($f, $uid), ['wlasciciel', 'menedzer'], true)) return null;
    return ['rachunek' => 'f:' . $fid, 'nazwa' => (string) $f['nazwa']];
}

// Cele pod kontrolą gracza: jego postać, zarządzane firmy i ich statki.
function wywiad_moje_cele(array $u): array
{
    $w = [['typ' => 'gracz', 'id' => (string) $u['id'], 'nazwa' => (string) ($u['postac'] ?? $u['login'])]];
    foreach (wywiad_firmy() as $fid => $f) {
        if (!in_array(wywiad_rola($f, (string) $u['id']), ['wlasciciel', 'menedzer'], true)) continue;
        $w[] = ['typ' => 'firma', 'id' => (string) $fid, 'nazwa' => (string) $f['nazwa']];
        foreach ($f['dane']['flota'] ?? [] as $s) if (!empty($s['id'])) $w[] = ['typ' => 'statek', 'id' => 't:' . $fid . ':' . $s['id'], 'nazwa' => (string) $s['nazwa'] . ' (' . $f['nazwa'] . ')'];
    }
    return $w;
}

function wywiad_pobierz(array $u, ?string $rachunek, int $kwota, string $tytul): void
{
    if ($rachunek === null) return;   // MG
    $nazwy = bank_wlasciciele();
    $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, $rachunek, $kwota, 'Usługi ochrony (gotówka)', $tytul, $nazwy));
    if ($wynik !== 'ok') blad('Na rachunku brakuje środków (' . wy_kr($kwota) . ').');
}

const WYWIAD_OCHRONA_CENA = ['gracz' => 500, 'firma' => 1200, 'statek' => 1200, 'npc' => 500];   // × plus² za dobę
const WYWIAD_PULAPKA_CENA = [1 => 300, 2 => 800, 3 => 2000];                                    // za dobę
const WYWIAD_OKRESY_DNI = [7, 30];

// ---------- rynek raportów, awans (etap 3, migracja 115) ----------

const WYWIAD_CENY_BAZOWE = ['zlecenia' => 8000, 'finanse' => 4000, 'szlaki' => 3500, 'kompetencje' => 3000, 'flota' => 3000, 'gospodarka' => 3000,
    'lacznosc' => 3000, 'lokalizacja' => 2500, 'technika' => 2500, 'osobowe' => 2000, 'zabezpieczenia' => 2000, 'organizacja' => 2000];
const WYWIAD_PROWIZJA = 0.10;          // pośrednik rynku
const WYWIAD_OFERTA_S = 2592000;       // oferta wygasa po 30 dobach świata

function wywiad_etap3(): bool
{
    static $jest = null;
    if ($jest === null) {
        try {
            $db = polaczenie_bazy();
            $db->query('SELECT 1 FROM wywiad_oferty LIMIT 0'); $db->query('SELECT 1 FROM wywiad_zakupy LIMIT 0'); $db->query('SELECT 1 FROM wywiad_sprzedawcy LIMIT 0');
            $db->query('SELECT doswiadczenie FROM wywiad_szpiedzy LIMIT 0');
            $jest = wywiad_etap2();
        } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

function wywiad_cena_sugerowana(string $kat, int $jakosc, int $chwila): int
{
    $wiek = max(0, czas_teraz() - $chwila) / 86400;
    $cena = (WYWIAD_CENY_BAZOWE[$kat] ?? 2000) * $jakosc / 3 * max(0.2, 1 - $wiek / 30);
    return (int) (round($cena / 50) * 50);
}

// Losowy pseudonim, zapisany przy pierwszym użyciu (nie z uid — gracze je znają).
function wywiad_pseudonim(string $uid): string
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT pseudonim FROM wywiad_sprzedawcy WHERE uid = ?');
    for ($i = 0; $i < 5; $i++) {
        $q->execute([$uid]);
        $p = $q->fetchColumn();
        if ($p !== false) return (string) $p;
        $db->prepare('INSERT IGNORE INTO wywiad_sprzedawcy (uid, pseudonim) VALUES (?, ?)')->execute([$uid, strtoupper(bin2hex(random_bytes(3)))]);
    }
    return '------';
}

// Notowanie sprzedawcy na rynku (kupujący widzą tylko to, nie nazwisko).
function wywiad_notowanie(string $uid): array
{
    $q = polaczenie_bazy()->prepare('SELECT COUNT(*) AS n, SUM(ocena = 1) AS plus, SUM(ocena = -1) AS minus FROM wywiad_zakupy WHERE sprzedawca_uid = ?');
    $q->execute([$uid]);
    $r = $q->fetch(PDO::FETCH_ASSOC) ?: [];
    return ['sprzedaze' => (int) ($r['n'] ?? 0), 'plus' => (int) ($r['plus'] ?? 0), 'minus' => (int) ($r['minus'] ?? 0)];
}

// Kopia raportu dla innego konta (przekaz, zakup): jakość, data, fałszywość; planety niejawne maskowane dla odbiorcy.
function wywiad_raport_kopiuj(array $r, array $do, string $zrodlo, ?string $przekazal): int
{
    $db = polaczenie_bazy();
    $dane = json_decode((string) $r['dane'], true) ?: [];
    if (function_exists('planety_niewidoczne_dla')) {
        $nazwy = array_values(array_filter(array_map(fn($p) => (string) $p['nazwa'], planety_niewidoczne_dla($do)), fn($n) => mb_strlen($n) >= 3));
        $dane = wywiad_ukryj_planety($dane, $nazwy);
    }
    $db->prepare('INSERT INTO wywiad_raporty (wlasciciel_uid, misja_id, zrodlo, cel_typ, cel_id, cel_nazwa, kategoria, jakosc, chwila_s, dane, przekazal_uid, utworzono_s) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([(string) $do['id'], null, $zrodlo, $r['cel_typ'], $r['cel_id'], $r['cel_nazwa'], $r['kategoria'], (int) $r['jakosc'], (int) $r['chwila_s'],
            json_encode($dane, JSON_UNESCAPED_UNICODE), $przekazal, czas_teraz()]);
    $id = (int) $db->lastInsertId();
    if (wywiad_etap2() && (!empty($r['falszywy']) || !empty($r['pulapka_id'])))
        $db->prepare('UPDATE wywiad_raporty SET falszywy = ?, pulapka_id = ? WHERE id = ?')->execute([(int) ($r['falszywy'] ?? 0), $r['pulapka_id'] ?? null, $id]);
    return $id;
}

// Doświadczenie szpiega: punkt za każdy zaliczony etap udanej misji; ranga r → r + 1 za 2 × (r + 1) punktów.
function wywiad_awans(int $osoba, array $plan): ?string
{
    if (!wywiad_etap3()) return null;
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT doswiadczenie FROM wywiad_szpiedzy WHERE osoba_id = ?');
    $q->execute([$osoba]);
    $dos = json_decode((string) $q->fetchColumn(), true) ?: [];
    foreach ($plan['etapy'] ?? [] as $et) {
        if (($et['kod'] ?? '') === 'podroz' || empty($et['zaliczony']) || empty($et['umiejetnosc'])) continue;
        $dos[$et['umiejetnosc']] = (int) ($dos[$et['umiejetnosc']] ?? 0) + 1;
    }
    $e = eote_npc_odczytaj($osoba);
    $awanse = [];
    if ($e) {
        foreach ($dos as $k => $pkt) {
            $r = wywiad_ranga($e, (string) $k);
            $nowa = $r;
            while ($nowa < 5 && $pkt >= 2 * ($nowa + 1)) { $pkt -= 2 * ($nowa + 1); $nowa++; }
            $dos[$k] = $pkt;
            if ($nowa > $r) {
                $stare = $e['umiejetnosci'][$k] ?? [];
                $e['umiejetnosci'][$k] = ['ranga' => $nowa] + (is_array($stare) ? $stare : []);
                $awanse[] = (WYWIAD_UMIEJ[$k][0] ?? $k) . ' ' . $nowa;
            }
        }
        if ($awanse) eote_npc_zapisz($osoba, $e);
    }
    $db->prepare('UPDATE wywiad_szpiedzy SET doswiadczenie = ? WHERE osoba_id = ?')->execute([json_encode($dos, JSON_UNESCAPED_UNICODE), $osoba]);
    return $awanse ? implode(', ', $awanse) : null;
}

// Świeży raport „zabezpieczenia” o tym celu daje kości wzmocnienia (1, przy jakości 4+ — 2).
// $prawdziwe — tylko z prawdziwych raportów (rozgrywka). Prognoza liczy też fałszywe, inaczej zdradziłaby fałszywkę.
function wywiad_wzmocnienie(string $uid, array $cel, bool $prawdziwe = false): int
{
    $war = $prawdziwe && wywiad_etap2() ? ' AND falszywy = 0' : '';
    $q = polaczenie_bazy()->prepare("SELECT MAX(jakosc) FROM wywiad_raporty WHERE wlasciciel_uid = ? AND cel_typ = ? AND cel_id = ? AND kategoria = 'zabezpieczenia' AND chwila_s >= ?{$war}");
    $q->execute([$uid, $cel['typ'], $cel['id'], czas_teraz() - WYWIAD_SPALONY_S]);
    $j = (int) $q->fetchColumn();
    return $j >= 4 ? 2 : ($j >= 2 ? 1 : 0);
}

// Znana ochrona celu (z raportu zabezpieczeń o jakości 3+) — inaczej prognoza zakłada 3.
function wywiad_ochrona_znana(string $uid, array $cel): ?int
{
    $q = polaczenie_bazy()->prepare("SELECT dane FROM wywiad_raporty WHERE wlasciciel_uid = ? AND cel_typ = ? AND cel_id = ? AND kategoria = 'zabezpieczenia' AND jakosc >= 3 ORDER BY chwila_s DESC LIMIT 1");
    $q->execute([$uid, $cel['typ'], $cel['id']]);
    $d = json_decode((string) $q->fetchColumn(), true);
    return isset($d['meta']['ochrona']) ? (int) $d['meta']['ochrona'] : null;
}

function wywiad_podroz_h(?array $skad, ?array $dokad): float
{
    if (!$skad || !$dokad || (int) $skad['id'] === (int) $dokad['id']) return 0.0;
    $pc = hypot((float) $dokad['x'] - (float) $skad['x'], (float) $dokad['y'] - (float) $skad['y']);
    return round(1.5 + min(40, 3 + $pc / 150), 1);
}

// ---------- migawki danych (12 kategorii) ----------
// Wiersz: ['e' => etykieta, 'w' => wartość, 'p' => próg jakości (1–5), 'n' => liczba do przybliżenia przy jakości ≤ 2].
// Tabela: ['t' => tytuł, 'k' => kolumny, 'w' => wiersze, 'p' => próg].

function wy_w(string $e, $w, int $p = 1, bool $n = false): array { return ['e' => $e, 'w' => $w, 'p' => $p, 'n' => $n]; }
function wy_t(string $t, array $k, array $w, int $p = 2): array { return ['t' => $t, 'k' => $k, 'w' => $w, 'p' => $p]; }
function wy_kr($v): string { return number_format((float) $v, 0, ',', ' ') . ' kr'; }
function wy_data(int $s): string { return function_exists('data_gry_tekst') ? data_gry_tekst($s) : (date('d|m|', $s) . str_pad((string) ((int) date('Y', $s) - 2010), 2, '0', STR_PAD_LEFT) . date(' H:i', $s)); }

function wywiad_eote_celu(array $cel): ?array
{
    if ($cel['typ'] === 'gracz') { $k = karta($cel['id']); return is_array($k['eote'] ?? null) ? $k['eote'] : null; }
    if ($cel['typ'] === 'npc') return function_exists('eote_npc_odczytaj') ? eote_npc_odczytaj((int) $cel['id']) : null;
    return null;
}

function wywiad_migawka(string $kat, array $cel): array
{
    $wiersze = []; $tabele = []; $meta = [];
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    try {
        switch ($kat) {
            case 'finanse':
                if ($npc = $cel['firma']['npc'] ?? null) {
                    $wiersze[] = wy_w('Obrót roczny (szacunek)', (int) $npc['obrot_rok'], 1, true);
                    $wiersze[] = wy_w('Marża', number_format($npc['marza_pct'], 1, ',', '') . '%', 2);
                    $wiersze[] = wy_w('Wynik roczny', (int) $npc['zysk_rok'], 2, true);
                    $wiersze[] = wy_w('Zadłużenie', (int) $npc['dlug'], 3, true);
                    $wiersze[] = wy_w('Kurs i wartość giełdowa', $npc['symbol'] . ' ' . number_format($npc['kurs'], 2, ',', ' ') . ' kr, razem ' . wy_kr($npc['kapitalizacja']), 1);
                    $wiersze[] = wy_w('Wycena wewnętrzna zarządu', number_format($npc['kurs_bazowy'], 2, ',', ' ') . ' kr za akcję', 5);
                }
                $klucz = $cel['typ'] === 'firma' ? 'f:' . $cel['id'] : $cel['id'];
                $konto = bank_konta([(string) $klucz])[$klucz] ?? null;
                if (!$konto) { $wiersze[] = wy_w('Rachunek', 'cel nie ma rachunku w sieci bankowej'); break; }
                $wiersze[] = wy_w('Numer rachunku', $konto['numer'], 4);
                $wiersze[] = wy_w('Saldo', (int) $konto['saldo'], 1, true);
                $od = $teraz - 30 * 86400;
                $wp = 0; $wy = 0; $kontr = []; $ost = [];
                foreach (bank_ruchy((string) $klucz, 3000) as $t) {
                    $cz = strtotime((string) $t['czas']) ?: 0;
                    $wplyw = $t['kierunek'] === 'wplyw';
                    $kto = $wplyw ? (string) ($t['od_nazwa'] ?? '?') : (string) ($t['do_nazwa'] ?? '?');
                    if ($cz >= $od) {
                        if ($wplyw) $wp += (int) $t['kwota']; else $wy += (int) $t['kwota'];
                        $kontr[$kto] = ($kontr[$kto] ?? 0) + (int) $t['kwota'];
                    }
                    $ost[] = [$cz, $wplyw ? '+' : '−', (int) $t['kwota'], $kto, (string) ($t['tytul'] ?? '')];
                }
                $wiersze[] = wy_w('Wpływy (30 dni)', $wp, 2, true);
                $wiersze[] = wy_w('Wydatki (30 dni)', $wy, 2, true);
                arsort($kontr);
                $tabele[] = wy_t('Główni kontrahenci (30 dni)', ['Kontrahent', 'Obrót'], array_map(fn($k, $v) => [$k, wy_kr($v)], array_keys(array_slice($kontr, 0, 8, true)), array_slice($kontr, 0, 8, true)), 3);
                usort($ost, fn($a, $b) => $b[0] <=> $a[0]);
                $tabele[] = wy_t('Ostatnie transakcje', ['Kiedy', 'Kwota', 'Strona', 'Tytuł'],
                    array_map(fn($x) => [wy_data($x[0]), $x[1] . wy_kr($x[2]), $x[3], $x[4]], array_slice($ost, 0, 12)), 4);
                break;

            case 'lokalizacja':
                $pl = $cel['planeta'];
                $wiersze[] = wy_w('Planeta', $pl['nazwa'] ?? 'nieustalona', 1);
                if ($cel['typ'] === 'gracz') {
                    $poz = karta($cel['id'])['pozycja'] ?? [];
                    if (preg_match('/^okret:(\d+)$/', (string) ($poz['lokacja'] ?? ''), $m)) {
                        $q = $db->prepare('SELECT nazwa FROM mapa_obiekty WHERE id = ?'); $q->execute([(int) $m[1]]);
                        $wiersze[] = wy_w('Na pokładzie', (string) $q->fetchColumn(), 2);
                    }
                    $wiersze[] = wy_w('Miejsce', (string) ($poz['miejsce'] ?? '') ?: '—', 3);
                    $wiersze[] = wy_w('Współrzędne', (string) ($poz['wspolrzedne'] ?? '') ?: '—', 4);
                } elseif ($cel['typ'] === 'npc') {
                    $q = $db->prepare('SELECT l.nazwa FROM osoby o JOIN lokalizacje l ON l.id = o.lokalizacja_id WHERE o.podmiot_id = ?');
                    $q->execute([(int) $cel['id']]);
                    $wiersze[] = wy_w('Miejsce', (string) ($q->fetchColumn() ?: '—'), 3);
                    if (ttd_kapitanowie_dostepni()) {
                        $q = $db->prepare('SELECT firma_id, statek_id FROM ttd_kapitanowie WHERE osoba_id = ? AND zwolniony = 0');
                        $q->execute([(int) $cel['id']]);
                        if (($k = $q->fetch(PDO::FETCH_ASSOC)) && $k['statek_id']) $wiersze[] = wy_w('Statek', ttd_nazwa_statku((string) $k['firma_id'], (string) $k['statek_id']), 2);
                    }
                } elseif ($cel['typ'] === 'statek' && isset($cel['obiekt'])) {
                    $o = (int) $cel['obiekt']['id'];
                    $q = $db->prepare('SELECT x, y FROM mapa_obiekty WHERE id = ?'); $q->execute([$o]);
                    $xy = $q->fetch(PDO::FETCH_ASSOC) ?: [];
                    $wiersze[] = wy_w('Pozycja (siatka)', isset($xy['x']) ? round((float) $xy['x'], 1) . ' / ' . round((float) $xy['y'], 1) : '—', 3);
                    try {
                        $q = $db->prepare("SELECT j.eta_utc, j.planeta_id FROM mapa_rozkazy_skokow_jednostki j WHERE j.obiekt_id = ? AND j.status = 'w_nadprzestrzeni' ORDER BY j.eta_utc DESC LIMIT 1");
                        $q->execute([$o]);
                        if ($s = $q->fetch(PDO::FETCH_ASSOC)) {
                            $wiersze[] = wy_w('W nadprzestrzeni — cel', wywiad_planeta_po_id($s['planeta_id'] ? (int) $s['planeta_id'] : null)['nazwa'] ?? 'punkt w przestrzeni', 2);
                            $wiersze[] = wy_w('ETA', wy_data(czas_z_utc((string) $s['eta_utc'])), 4);
                        }
                    } catch (Throwable $e) { /* bez tabel skoków */ }
                } elseif ($cel['typ'] === 'statek') {
                    $wiersze[] = wy_w('Stan', (string) ($cel['statek']['stan'] ?? '—'), 2);
                    $t = ttd_trasa_statku((string) $cel['firma']['id'], (string) $cel['statek']['id']);
                    if ($t) $wiersze[] = wy_w('Trasa', ($t['a_nazwa'] ?? '?') . ' → ' . ($t['b_nazwa'] ?? '?'), 3);
                } elseif ($cel['typ'] === 'firma') {
                    $wiersze[] = wy_w('Siedziba', (string) ($cel['firma']['dane']['ttd']['siedziba'] ?? ($pl['nazwa'] ?? '—')), 1);
                    $tabele[] = wy_t('Budynki', ['Nazwa', 'Rodzaj', 'Planeta'], array_map(fn($b) => [(string) ($b['nazwa'] ?? ''), (string) ($b['rodzaj'] ?? $b['typ'] ?? ''), (string) ($b['planeta'] ?? '')],
                        $cel['firma']['dane']['budynki'] ?? []), 3);
                    $tabele[] = wy_t('Statki — gdzie stoją', ['Statek', 'Planeta', 'Stan'], array_map(fn($s) => [(string) ($s['nazwa'] ?? ''), (string) ($s['planeta'] ?? ''), (string) ($s['stan'] ?? '')],
                        $cel['firma']['dane']['flota'] ?? []), 3);
                }
                break;

            case 'osobowe':
                $e = wywiad_eote_celu($cel) ?? [];
                if ($cel['typ'] === 'gracz') {
                    $u = $cel['konto'];
                    $k = karta($cel['id']);
                    $wiersze[] = wy_w('Imię i nazwisko', (string) ($u['postac'] ?? ''), 1);
                    $st = $k['status'] ?? [];
                    $wiersze[] = wy_w('Status prawny', (string) ($st['stan'] ?? 'czysty'), 2);
                    if (($st['stan'] ?? '') === 'poszukiwany') { $wiersze[] = wy_w('Nagroda', (int) ($st['nagroda'] ?? 0), 3, true); $wiersze[] = wy_w('Zlecający', (string) ($st['zlecajacy'] ?? ''), 4); }
                    $tabele[] = wy_t('Kontakty', ['Kto', 'Uwagi'], array_map(fn($x) => [(string) ($x['nazwa'] ?? ''), (string) ($x['opis'] ?? '')], array_slice($k['kontakty'] ?? [], 0, 15)), 3);
                    $wiersze[] = wy_w('Gotówka przy sobie', (int) ($k['gotowka'] ?? 0), 4, true);
                } else {
                    $wiersze[] = wy_w('Imię i nazwisko', $cel['nazwa'], 1);
                    $wiersze[] = wy_w('Zajęcie', $cel['rola'] ?? '—', 1);
                    $q = $db->prepare('SELECT stan, kryptonim FROM osoby WHERE podmiot_id = ?'); $q->execute([(int) $cel['id']]);
                    $o = $q->fetch(PDO::FETCH_ASSOC) ?: [];
                    $wiersze[] = wy_w('Stan', (string) ($o['stan'] ?? ''), 2);
                    if (!empty($o['kryptonim'])) $wiersze[] = wy_w('Kryptonim', (string) $o['kryptonim'], 5);
                }
                if ($e) {
                    $wiersze[] = wy_w('Gatunek', (string) ($e['gatunek'] ?? ''), 1);
                    $wiersze[] = wy_w('Wiek', (string) ($e['wyglad']['wiek'] ?? ''), 2);
                    $wiersze[] = wy_w('Pochodzenie', (string) ($e['planeta'] ?? ''), 2);
                    $wiersze[] = wy_w('Charakter', (string) ($e['historia']['charakter'] ?? ''), 3);
                    $mot = $e['motywacja'] ?? [];
                    $wiersze[] = wy_w('Motywacja', trim(($mot['typ'] ?? '') . ' ' . ($mot['szczegol'] ?? '') . ' ' . ($mot['opis'] ?? '')) ?: '—', 4);
                    $zob = $e['zobowiazanie'] ?? null;
                    $wiersze[] = wy_w('Zobowiązanie', is_array($zob) ? trim(($zob['typ'] ?? '') . ' ' . ($zob['wartosc'] ?? '') . ' ' . ($zob['opis'] ?? '')) : '—', 4);
                    $wiersze[] = wy_w('Cele osobiste', (string) ($e['historia']['cele'] ?? '') ?: '—', 5);
                }
                break;

            case 'kompetencje':
                $osoby = [];
                if ($m = $cel['firma']['npc']['menedzer'] ?? null) {
                    $tabele[] = wy_t($m['imie'] . ' (' . $m['funkcja'] . ')', ['Cecha', 'Wartość'],
                        array_map(fn($k, $v) => [STATYSTYKI[$k] ?? $k, (int) $v . ' / 10'], array_keys($m['statystyki'] ?? []), array_values($m['statystyki'] ?? [])), 2);
                }
                if ($cel['typ'] === 'firma') {
                    if (ttd_kapitanowie_dostepni()) {
                        $q = $db->prepare('SELECT k.osoba_id, p.nazwa FROM ttd_kapitanowie k JOIN podmioty p ON p.id = k.osoba_id WHERE k.firma_id = ? AND k.zwolniony = 0');
                        $q->execute([$cel['id']]);
                        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $osoby[] = [(string) $r['nazwa'], eote_npc_odczytaj((int) $r['osoba_id'])];
                    }
                } else $osoby[] = [$cel['nazwa'], wywiad_eote_celu($cel)];
                foreach ($osoby as [$kto, $e]) {
                    if (!$e) { $wiersze[] = wy_w($kto, 'brak dokumentacji kadrowej', 1); continue; }
                    $c = $e['cechy'] ?? [];
                    $cechyT = [];
                    foreach (['krzepa' => 'Krzepa', 'zwinnosc' => 'Zwinność', 'intelekt' => 'Intelekt', 'spryt' => 'Spryt', 'wola' => 'Siła woli', 'prezencja' => 'Prezencja'] as $kc => $nc) $cechyT[] = [$nc, (int) ($c[$kc] ?? 0)];
                    $tabele[] = wy_t($kto . ' — cechy', ['Cecha', 'Wartość'], $cechyT, 2);
                    $um = [];
                    foreach ($e['umiejetnosci'] ?? [] as $ku => $v) { $r = (int) (is_array($v) ? ($v['ranga'] ?? 0) : $v); if ($r > 0) $um[] = [WYWIAD_UMIEJ[$ku][0] ?? $ku, $r]; }
                    usort($um, fn($a, $b) => $b[1] <=> $a[1]);
                    $tabele[] = wy_t($kto . ' — najmocniejsze umiejętności', ['Umiejętność', 'Ranga'], array_slice($um, 0, 3), 1);
                    $tabele[] = wy_t($kto . ' — pełny wykaz umiejętności', ['Umiejętność', 'Ranga'], $um, 3);
                    $tal = array_map(fn($t) => [is_array($t) ? (string) ($t['nazwa'] ?? '') : (string) $t, is_array($t) ? (string) ($t['opis'] ?? '') : ''], $e['talenty'] ?? []);
                    if ($tal) $tabele[] = wy_t($kto . ' — talenty', ['Talent', 'Opis'], $tal, 4);
                    $wiersze[] = wy_w($kto . ' — doświadczenie (PD)', (int) ($e['pd']['zdobyte'] ?? 0), 5, true);
                }
                break;

            case 'flota':
                $firmy = $cel['typ'] === 'firma' ? [$cel['firma']] : array_values(array_filter(wywiad_firmy(), fn($f) => wywiad_rola($f, $cel['id']) !== null));
                foreach ($firmy as $f) {
                    $w = [];
                    foreach ($f['dane']['flota'] ?? [] as $s) {
                        $kap = isset($s['kapitan_npc']) ? $s['kapitan_npc'] : (ttd_kapitanowie_dostepni() ? (ttd_kapitan_statku((string) $f['id'], (string) ($s['id'] ?? ''))['imie'] ?? '') : '');
                        $w[] = [(string) ($s['nazwa'] ?? ''), (string) ($s['klasa'] ?? ''), number_format((float) ($s['ladownosc'] ?? 0), 0, ',', ' ') . ' t', (string) ($s['stan'] ?? ''), $kap ?: '—'];
                    }
                    $wiersze[] = wy_w('Liczba statków — ' . $f['nazwa'], (int) ($f['npc']['statkow'] ?? count($w)), 1, true);
                    $tabele[] = wy_t((isset($f['npc']) ? 'Rozpoznane jednostki — ' : 'Flota — ') . $f['nazwa'], ['Statek', 'Klasa', 'Ładowność', 'Stan', 'Kapitan'], $w, 2);
                }
                if (!$firmy) $wiersze[] = wy_w('Flota', 'cel nie dysponuje flotą handlową', 1);
                break;

            case 'technika':
                $obiekty = [];
                if ($cel['typ'] === 'statek' && isset($cel['obiekt'])) $obiekty[] = (int) $cel['obiekt']['id'];
                if ($obiekty && tabela_sql_dostepna('mapa_naped_jednostki')) {
                    foreach ($obiekty as $o) {
                        $kol = function_exists('floty_naprawy_kolumny') ? floty_naprawy_kolumny() : ['sprawnosc_reaktora', 'sprawnosc_hipernapedu'];
                        $q = $db->prepare('SELECT paliwo, paliwo_maks, ' . implode(',', $kol) . ' FROM mapa_naped_jednostki WHERE obiekt_id = ?');
                        $q->execute([$o]);
                        $n = $q->fetch(PDO::FETCH_ASSOC);
                        if (!$n) { $wiersze[] = wy_w('Napęd', 'brak danych telemetrii', 1); continue; }
                        $proc = (float) $n['paliwo_maks'] > 0 ? round(100 * (float) $n['paliwo'] / (float) $n['paliwo_maks']) : 0;
                        $wiersze[] = wy_w('Paliwo', $proc . '%', 1);
                        $wiersze[] = wy_w('Paliwo (jednostki)', round((float) $n['paliwo']), 3, true);
                        $nazwy = ['sprawnosc_reaktora' => 'Reaktor', 'sprawnosc_hipernapedu' => 'Hipernapęd', 'oslony' => 'Osłony', 'kadlub' => 'Kadłub'];
                        foreach ($kol as $k) $wiersze[] = wy_w($nazwy[$k] ?? $k, (int) $n[$k] . '%', $k === 'kadlub' ? 2 : 3);
                    }
                    if (tabela_sql_dostepna('stocznia_naprawy')) {
                        $q = $db->prepare("SELECT podzespol, stan, koniec FROM stocznia_naprawy WHERE obiekt_id = ? AND stan IN ('kolejka','w_toku')");
                        $q->execute([$obiekty[0]]);
                        $tabele[] = wy_t('Naprawy w doku', ['Podzespół', 'Stan', 'Koniec'], array_map(fn($r) => [(string) $r['podzespol'], (string) $r['stan'], (string) $r['koniec']], $q->fetchAll(PDO::FETCH_ASSOC)), 3);
                    }
                }
                $statki = $cel['typ'] === 'firma' ? ($cel['firma']['dane']['flota'] ?? []) : (isset($cel['statek']) ? [$cel['statek']] : []);
                if ($statki) $tabele[] = wy_t('Stan jednostek', ['Statek', 'Stan', 'Utrzymanie/dobę', 'Planeta'], array_map(fn($s) => [(string) ($s['nazwa'] ?? ''), (string) ($s['stan'] ?? ''),
                    wy_kr(ttd_utrzymanie_statku($s)), (string) ($s['planeta'] ?? '')], $statki), 2);
                if (!$obiekty && !$statki) $wiersze[] = wy_w('Stan techniczny', 'brak jednostek do oceny', 1);
                break;

            case 'szlaki':
                if (!empty($cel['firma']['npc']['kontrakty'])) $tabele[] = wy_t('Stałe kontrakty', ['Skąd', 'Dokąd', 'Towar', 'Ilość', 'Wygasa'], $cel['firma']['npc']['kontrakty'], 2);
                if ($cel['typ'] === 'firma' && ($sym = (string) ($cel['firma']['spolka_symbol'] ?? '')) !== '') {
                    $kursy = array_filter(ttd_swiat_statki(), fn($s) => $s['fid'] === $sym);
                    $tabele[] = wy_t('Kursy w toku', ['Statek', 'Skąd', 'Dokąd', 'Towar'], array_map(fn($s) => [$s['statek'], $s['a'], $s['b'], $s['towar']], array_values($kursy)), 3);
                }
                $fid = $cel['typ'] === 'firma' ? $cel['id'] : (string) ($cel['firma']['id'] ?? '');
                if ($fid !== '' && tabela_sql_dostepna('ttd_trasy')) {
                    $sql = 'SELECT t.id, t.statek_id, t.towar, t.ilosc_t, t.oplata_kr_t, t.status' . (ttd_kol_powrot() ? ', t.p_towar, t.p_ilosc_t' : '') . ', a.nazwa AS a_nazwa, b.nazwa AS b_nazwa FROM ttd_trasy t
                        JOIN mapa_planety a ON a.id = t.planeta_a JOIN mapa_planety b ON b.id = t.planeta_b WHERE t.firma_id = ?';
                    $arg = [$fid];
                    if (isset($cel['statek'])) { $sql .= ' AND t.statek_id = ?'; $arg[] = (string) $cel['statek']['id']; }
                    $q = $db->prepare($sql); $q->execute($arg);
                    $trasy = $q->fetchAll(PDO::FETCH_ASSOC);
                    // Ładunek powrotny (migracja 121) — osobny wiersz w drugą stronę.
                    $odcinki = [];
                    foreach ($trasy as $tr) {
                        $odcinki[] = $tr;
                        if (ttd_powrot($tr)) $odcinki[] = ttd_noga($tr, 1);
                    }
                    $tabele[] = wy_t('Trasy', ['Skąd', 'Dokąd', 'Towar', 'Ilość', 'Status'], array_map(fn($t) => [$t['a_nazwa'], $t['b_nazwa'], $t['towar'],
                        number_format((float) $t['ilosc_t'], 0, ',', ' ') . ' t', $t['status']], $odcinki), 1);
                    if (tabela_sql_dostepna('ttd_kursy') && $trasy) {
                        $ids = implode(',', array_map(fn($t) => (int) $t['id'], $trasy));
                        $k = $db->query("SELECT trasa_id, koniec_s, ilosc_t, przychod, koszt FROM ttd_kursy WHERE trasa_id IN ($ids) ORDER BY koniec_s DESC LIMIT 15")->fetchAll(PDO::FETCH_ASSOC);
                        $nazwa = array_column(array_map(fn($t) => [$t['id'], $t['a_nazwa'] . (ttd_powrot($t) ? ' ⇄ ' : ' → ') . $t['b_nazwa']], $trasy), 1, 0);
                        $tabele[] = wy_t('Ostatnie kursy', ['Trasa', 'Rozładunek', 'Ładunek', 'Przychód', 'Koszt'], array_map(fn($r) => [$nazwa[$r['trasa_id']] ?? '?',
                            wy_data((int) $r['koniec_s']), number_format((float) $r['ilosc_t'], 0, ',', ' ') . ' t', wy_kr($r['przychod']), wy_kr($r['koszt'])], $k), 4);
                    }
                }
                $stare = $cel['typ'] === 'firma' ? ($cel['firma']['dane']['szlaki'] ?? []) : [];
                if ($stare) $tabele[] = wy_t('Szlaki (rejestr firmy)', ['Szlak', 'Opis'], array_map(fn($s) => [(string) ($s['nazwa'] ?? ''), (string) ($s['opis'] ?? '')], $stare), 2);
                if (!$tabele) $wiersze[] = wy_w('Szlaki', 'brak regularnych tras', 1);
                break;

            case 'zlecenia':
                if (!tabela_sql_dostepna('artefakty_zlecenia')) { $wiersze[] = wy_w('Zlecenia', 'brak śladów zleceń specjalnych', 1); break; }
                $sql = 'SELECT z.id, z.status, z.odbior_planeta, z.cel_planeta, z.nagroda_kr, z.termin_s, z.tresc, a.nazwa, a.rodzaj FROM artefakty_zlecenia z JOIN artefakty a ON a.id = z.artefakt_id WHERE ';
                if ($cel['typ'] === 'firma') { $q = $db->prepare($sql . "z.firma_id = ? AND z.status NOT IN ('ukryte','anulowane')"); $q->execute([$cel['id']]); }
                else {
                    $fids = array_keys(array_filter(wywiad_firmy(), fn($f) => wywiad_rola($f, $cel['id']) !== null)) ?: ['-'];
                    $in = implode(',', array_fill(0, count($fids), '?'));
                    $q = $db->prepare($sql . "(z.firma_id IN ($in) OR z.id IN (SELECT zlecenie_id FROM artefakty_zlecenia_dostep WHERE konto_login = ?)) AND z.status NOT IN ('ukryte','anulowane')");
                    $q->execute([...$fids, (string) ($cel['konto']['login'] ?? '')]);
                }
                $z = $q->fetchAll(PDO::FETCH_ASSOC);
                $wiersze[] = wy_w('Zlecenia specjalne', count($z), 1, true);
                $tabele[] = wy_t('Zlecenia na artefakty', ['Przedmiot', 'Rodzaj', 'Status', 'Skąd', 'Dokąd', 'Nagroda'], array_map(fn($r) => [$r['nazwa'], $r['rodzaj'], $r['status'],
                    $r['odbior_planeta'], $r['cel_planeta'], wy_kr($r['nagroda_kr'])], $z), 2);
                $tabele[] = wy_t('Treść zleceń', ['Przedmiot', 'Treść'], array_map(fn($r) => [$r['nazwa'], $r['tresc']], $z), 4);
                $meta['dostep_zlecen'] = array_map(fn($r) => (int) $r['id'], array_filter($z, fn($r) => in_array($r['status'], ['aktywne', 'przyjete', 'w_drodze'], true)));
                break;

            case 'gospodarka':
                $f = $cel['firma'];
                $d = $f['dane'];
                $wiersze[] = wy_w('Profil działalności', (string) ($f['npc']['branza'] ?? $f['profil'] ?? ''), 1);
                if (isset($f['npc'])) $wiersze[] = wy_w('Zatrudnienie', (int) $f['npc']['zatrudnienie'], 1, true);
                if (isset($d['ttd']['kredyt'])) $wiersze[] = wy_w('Zadłużenie (kredyt)', ttd_kredyt_stan($f), 2, true);
                if (function_exists('ttd_koszty_doby')) { $k = ttd_koszty_doby($f); $wiersze[] = wy_w('Koszty stałe na dobę', (int) round($k['razem']), 3, true); }
                $tabele[] = wy_t('Magazyn', ['Pozycja', 'Ilość'], array_map(fn($m) => [(string) ($m['nazwa'] ?? $m['towar'] ?? ''), (string) ($m['ilosc'] ?? '')], $d['magazyn'] ?? []), 2);
                $tabele[] = wy_t('Zakłady', ['Zakład', 'Opis'], array_map(fn($z) => [(string) ($z['nazwa'] ?? ''), (string) ($z['opis'] ?? $z['produkcja'] ?? '')], $d['zaklady'] ?? []), 3);
                $wiersze[] = wy_w('Budynki', count($d['budynki'] ?? []), 1, true);
                $wiersze[] = wy_w('Pojazdy', count($d['pojazdy'] ?? []), 2, true);
                break;

            case 'lacznosc':
                $loginy = [];
                if ($cel['typ'] === 'gracz') $loginy[] = (string) ($cel['konto']['login'] ?? '');
                else {
                    $poUid = array_column(uzytkownicy(), 'login', 'id');
                    foreach ($cel['firma']['czlonkowie'] ?? [] as $c) if (isset($poUid[$c['uid']])) $loginy[] = (string) $poUid[$c['uid']];
                }
                $loginy = array_values(array_filter(array_unique($loginy)));
                if ($loginy && tabela_sql_dostepna('powiadomienia')) {
                    $in = implode(',', array_fill(0, count($loginy), '?'));
                    $q = $db->prepare("SELECT rodzaj, tytul, tresc, utworzono_utc FROM powiadomienia WHERE konto_login IN ($in) AND rodzaj <> 'wywiad' ORDER BY utworzono_utc DESC LIMIT 12");
                    $q->execute($loginy);
                    $p = $q->fetchAll(PDO::FETCH_ASSOC);
                    $tabele[] = wy_t('Przechwycone komunikaty', ['Kiedy', 'Rodzaj', 'Tytuł'], array_map(fn($r) => [wy_data(czas_z_utc((string) $r['utworzono_utc'])), $r['rodzaj'], $r['tytul']], $p), 2);
                    $tabele[] = wy_t('Treść komunikatów', ['Tytuł', 'Treść'], array_map(fn($r) => [$r['tytul'], mb_substr((string) $r['tresc'], 0, 400)], array_slice($p, 0, 6)), 5);
                }
                if ($cel['typ'] === 'gracz') {
                    $sk = wczytaj('skrzynki')[$cel['id']]['pliki'] ?? [];
                    $tabele[] = wy_t('Odebrane transmisje', ['Sygnatura', 'Odebrano'], array_map(fn($p) => [(string) $p['sygnatura'], wy_data(strtotime((string) ($p['odebrano'] ?? '')) ?: 0)], array_slice(array_reverse($sk), 0, 10)), 3);
                }
                if (isset($cel['firma']['npc'])) $tabele[] = wy_t('Poufna korespondencja zarządu', ['Ustalenie'], [[$cel['firma']['npc']['sprawy'][0]]], 3);
                if (!$tabele) $wiersze[] = wy_w('Łączność', 'nic nie przechwycono', 1);
                break;

            case 'zabezpieczenia':
                $o = wywiad_ochrona($cel);
                $meta['ochrona'] = $o;
                $wiersze[] = wy_w('Ochrona (ocena)', ['', 'słaba', 'przeciętna', 'solidna', 'mocna', 'twierdza'][$o], 1);
                $wiersze[] = wy_w('Poziom ochrony', $o . ' / 5', 3);
                $q = $db->prepare('SELECT COUNT(*) FROM wywiad_slady WHERE cel_typ = ? AND cel_id = ? AND chwila_s BETWEEN ? AND ?');
                $q->execute([$cel['typ'], $cel['id'], $teraz - WYWIAD_SPALONY_S, $teraz]);
                $wiersze[] = wy_w('Wykryte próby inwigilacji (30 dni)', (int) $q->fetchColumn(), 3, true);
                $q = $db->prepare('SELECT uwagi FROM wywiad_ochrona WHERE cel_typ = ? AND cel_id = ?');
                $q->execute([$cel['typ'], $cel['id']]);
                $wiersze[] = wy_w('Uwagi o systemie ochrony', (string) ($q->fetchColumn() ?: 'standardowe procedury'), 4);
                if (wywiad_etap2()) {
                    $k = wywiad_ochrona_kupiona($cel);
                    $wiersze[] = wy_w('Wynajęta ochrona', $k ? 'tak, +' . $k['plus'] . ' do ' . wy_data($k['do_s']) : 'nie', 3);
                    $q = $db->prepare('SELECT DISTINCT kategoria FROM wywiad_pulapki WHERE cel_typ = ? AND cel_id = ? AND od_s <= ? AND do_s > ?');
                    $q->execute([$cel['typ'], $cel['id'], $teraz, $teraz]);
                    $pulapki = array_map(fn($k) => WYWIAD_KATEGORIE[$k][0] ?? $k, $q->fetchAll(PDO::FETCH_COLUMN));
                    $wiersze[] = wy_w('Przygotowane fałszywki', $pulapki ? implode(', ', $pulapki) : 'brak oznak', 5);
                }
                break;

            case 'organizacja':
                if ($cel['typ'] === 'gracz') {
                    $u = $cel['konto'];
                    $wiersze[] = wy_w('Frakcja', (string) ($u['frakcja'] ?? '—'), 1);
                    $wiersze[] = wy_w('Przydział', (string) ($u['oddzial'] ?? '') ?: '—', 2);
                    $wiersze[] = wy_w('Stopień', (string) ($u['ranga'] ?? '') ?: '—', 2);
                    $wiersze[] = wy_w('Poziom dostępu', (int) ($u['poziom'] ?? 0), 4);
                    $tabele[] = wy_t('Udziały i funkcje w firmach', ['Firma', 'Rola'], array_values(array_map(fn($f) => [$f['nazwa'], wywiad_rola($f, $cel['id'])],
                        array_filter(wywiad_firmy(), fn($f) => wywiad_rola($f, $cel['id']) !== null))), 3);
                } elseif ($cel['typ'] === 'firma') {
                    $f = $cel['firma'];
                    $wiersze[] = wy_w('Profil', (string) ($f['npc']['branza'] ?? $f['profil'] ?? ''), 1);
                    if (isset($f['npc'])) {
                        $tabele[] = wy_t('Udziałowcy', ['Kto', 'Udział'], $f['npc']['udzialowcy'], 2);
                        $tabele[] = wy_t('Sprawy, o których firma milczy', ['Ustalenie'], array_map(fn($x) => [$x], $f['npc']['sprawy']), 4);
                    }
                    $nazwy = array_column(uzytkownicy(), 'postac', 'id');
                    $tabele[] = wy_t('Członkowie', ['Osoba', 'Rola'], array_map(fn($c) => [(string) ($nazwy[$c['uid']] ?? '?'), (string) ($c['rola'] ?? '')], $f['czlonkowie'] ?? []), 2);
                    $tabele[] = wy_t('Załoga i kontrahenci', ['Osoba', 'Funkcja'], array_map(fn($z) => [(string) ($z['imie'] ?? $z['nazwa'] ?? ''), (string) ($z['funkcja'] ?? $z['rola'] ?? '')],
                        $f['dane']['zaloga'] ?? []), 3);
                    if (ttd_kapitanowie_dostepni()) {
                        $q = $db->prepare('SELECT p.nazwa, k.statek_id, k.pensja_kr_doba FROM ttd_kapitanowie k JOIN podmioty p ON p.id = k.osoba_id WHERE k.firma_id = ? AND k.zwolniony = 0');
                        $q->execute([$cel['id']]);
                        $tabele[] = wy_t('Kapitanowie', ['Kapitan', 'Statek', 'Pensja/dobę'], array_map(fn($r) => [$r['nazwa'], $r['statek_id'] ? ttd_nazwa_statku($cel['id'], (string) $r['statek_id']) : '—',
                            wy_kr($r['pensja_kr_doba'])], $q->fetchAll(PDO::FETCH_ASSOC)), 3);
                    }
                } else {
                    $q = $db->prepare('SELECT o.rola, o.kryptonim, fp.nazwa AS frakcja FROM osoby o LEFT JOIN podmioty fp ON fp.id = o.frakcja_id WHERE o.podmiot_id = ?');
                    $q->execute([(int) $cel['id']]);
                    $o = $q->fetch(PDO::FETCH_ASSOC) ?: [];
                    $wiersze[] = wy_w('Funkcja', (string) ($o['rola'] ?? ''), 1);
                    $wiersze[] = wy_w('Frakcja', (string) ($o['frakcja'] ?? '') ?: '—', 3);
                    if (ttd_kapitanowie_dostepni()) {
                        $q = $db->prepare('SELECT firma_id FROM ttd_kapitanowie WHERE osoba_id = ? AND zwolniony = 0');
                        $q->execute([(int) $cel['id']]);
                        if ($fid = $q->fetchColumn()) $wiersze[] = wy_w('Pracodawca', (string) (wywiad_firmy()[$fid]['nazwa'] ?? $fid), 2);
                    }
                    if (!empty($o['kryptonim'])) $wiersze[] = wy_w('Kryptonim', (string) $o['kryptonim'], 5);
                }
                // Etap 2: przewerbowani szpiedzy cudzych siatek, którzy meldują temu celowi.
                if (wywiad_etap2() && in_array($cel['typ'], ['gracz', 'firma'], true)) {
                    $q = $db->prepare('SELECT p.nazwa, s.wlasciciel_uid FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.podwojny_cel_typ = ? AND s.podwojny_cel_id = ? AND s.stan <> \'zwolniony\'');
                    $q->execute([$cel['typ'], $cel['id']]);
                    $nazwy = array_column(uzytkownicy(), 'postac', 'id');
                    $tabele[] = wy_t('Informatorzy w obcych siatkach', ['Agent', 'Siatka'], array_map(fn($r) => [$r['nazwa'], (string) ($nazwy[$r['wlasciciel_uid']] ?? '?')], $q->fetchAll(PDO::FETCH_ASSOC)), 5);
                }
                break;
        }
    } catch (Throwable $e) {
        dziennik_bledow('wywiad_migawka ' . $kat . ': ' . $e->getMessage());
        $wiersze[] = wy_w('Uwaga', 'część materiału okazała się nieczytelna', 1);
    }
    return ['kategoria' => $kat, 'wiersze' => $wiersze, 'tabele' => array_values(array_filter($tabele, fn($t) => $t['w'] !== [])), 'meta' => $meta, 'chwila_s' => $teraz];
}

function wywiad_przybliz($v): string
{
    $v = (float) $v;
    if (abs($v) < 10) return 'ok. ' . round($v);
    $rzad = 10 ** (strlen((string) (int) abs($v)) - 2);
    return 'ok. ' . number_format(round($v / $rzad) * $rzad, 0, ',', ' ');
}

// Raport z migawki: to, czego nie zgrano przy tej jakości, jest zaczernione; przy jakości ≤ 2 liczby są przybliżone.
function wywiad_maskuj(array $m, int $jakosc): array
{
    $w = [];
    foreach ($m['wiersze'] as $x) {
        if ($jakosc < $x['p']) $w[] = ['e' => $x['e'], 'w' => null];
        elseif ($x['n'] && $jakosc <= 2) $w[] = ['e' => $x['e'], 'w' => wywiad_przybliz($x['w'])];
        else $w[] = ['e' => $x['e'], 'w' => is_int($x['w']) || is_float($x['w']) ? number_format((float) $x['w'], 0, ',', ' ') : (string) $x['w']];
    }
    $t = [];
    foreach ($m['tabele'] as $x) {
        if ($jakosc < $x['p']) { $t[] = ['t' => $x['t'], 'k' => $x['k'], 'w' => [], 'brak' => true]; continue; }
        $wiersze = $x['w'];
        $fragment = $jakosc === $x['p'] && count($wiersze) > 2;
        if ($fragment) $wiersze = array_slice($wiersze, 0, (int) ceil(count($wiersze) / 2));
        $t[] = ['t' => $x['t'], 'k' => $x['k'], 'w' => array_map(fn($r) => array_map(fn($c) => (string) $c, $r), $wiersze), 'fragment' => $fragment];
    }
    return ['wiersze' => $w, 'tabele' => $t, 'meta' => $jakosc >= 3 ? $m['meta'] : []];
}

// Planety niejawne, których właściciel raportu nie zna, nie wyciekają przez wywiad (wiedzę o nich daje MG albo kartridż).
function wywiad_ukryj_planety($v, array $nazwy)
{
    if (is_array($v)) { foreach ($v as $k => $x) $v[$k] = wywiad_ukryj_planety($x, $nazwy); return $v; }
    return is_string($v) && $nazwy ? str_ireplace($nazwy, '[świat niezidentyfikowany]', $v) : $v;
}

function wywiad_raport_zapisz(string $uid, ?int $misjaId, string $zrodlo, array $cel, string $kat, int $jakosc, array $migawka, ?string $przekazal = null,
    bool $falszywy = false, ?int $pulapkaId = null, ?string $adnotacja = null): int
{
    $dane = wywiad_maskuj($migawka, $jakosc);
    if ($adnotacja !== null) array_unshift($dane['wiersze'], ['e' => 'Uwaga analityka', 'w' => $adnotacja]);
    $wl = wywiad_konto($uid);
    if ($wl && function_exists('planety_niewidoczne_dla')) {
        $nazwy = array_values(array_filter(array_map(fn($p) => (string) $p['nazwa'], planety_niewidoczne_dla($wl)), fn($n) => mb_strlen($n) >= 3));
        $dane = wywiad_ukryj_planety($dane, $nazwy);
    }
    $db = polaczenie_bazy();
    $db->prepare('INSERT INTO wywiad_raporty (wlasciciel_uid, misja_id, zrodlo, cel_typ, cel_id, cel_nazwa, kategoria, jakosc, chwila_s, dane, przekazal_uid, utworzono_s) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$uid, $misjaId, $zrodlo, $cel['typ'], $cel['id'], $cel['nazwa'], $kat, $jakosc, (int) $migawka['chwila_s'],
            json_encode($dane, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $przekazal, czas_teraz()]);
    $id = (int) $db->lastInsertId();
    if (($falszywy || $pulapkaId) && wywiad_etap2()) $db->prepare('UPDATE wywiad_raporty SET falszywy = ?, pulapka_id = ? WHERE id = ?')->execute([$falszywy ? 1 : 0, $pulapkaId, $id]);
    // Zlecenia specjalne: raport jakości 3+ daje dostęp do aktywnych zleceń (jak kartridż).
    if ($kat === 'zlecenia' && $jakosc >= 3 && !empty($migawka['meta']['dostep_zlecen']) && tabela_sql_dostepna('artefakty_zlecenia_dostep')) {
        $login = (string) (wywiad_konto($uid)['login'] ?? '');
        if ($login !== '') {
            $q = $db->prepare("INSERT IGNORE INTO artefakty_zlecenia_dostep (zlecenie_id, konto_login, zrodlo) VALUES (?, ?, 'wywiad')");
            foreach ($migawka['meta']['dostep_zlecen'] as $zid) { try { $q->execute([(int) $zid, $login]); } catch (Throwable $e) { /* stary ENUM bez 'wywiad' */ } }
        }
    }
    return $id;
}

// ---------- powiadomienia i ślady ----------

function wywiad_powiadom_uid(string $uid, string $tytul, string $tresc): void
{
    $login = (string) (wywiad_konto($uid)['login'] ?? '');
    if ($login !== '' && function_exists('patrol_powiadom')) { try { patrol_powiadom($login, 'wywiad', $tytul, $tresc); } catch (Throwable $e) { /* nie przerywa */ } }
}

function wywiad_powiadom_mg(string $tytul, string $tresc): void
{
    foreach (uzytkownicy() as $x) if (($x['rola'] ?? '') === 'mg' && function_exists('patrol_powiadom')) { try { patrol_powiadom((string) $x['login'], 'wywiad', $tytul, $tresc); } catch (Throwable $e) {} }
}

function wywiad_powiadom_cel(string $typ, string $id, string $tytul, string $tresc): void
{
    if ($typ === 'gracz') wywiad_powiadom_uid($id, $tytul, $tresc);
    elseif ($typ === 'firma' && function_exists('ttd_powiadom_firme')) ttd_powiadom_firme($id, 'wywiad', $tytul, $tresc);
    elseif ($typ === 'statek' && preg_match('/^t:([^:]+):/', $id, $m) && function_exists('ttd_powiadom_firme')) ttd_powiadom_firme($m[1], 'wywiad', $tytul, $tresc);
}

function wywiad_slad_zapisz(array $m, string $rodzaj, int $chwila, ?string $szpieg): void
{
    $kat = WYWIAD_KATEGORIE[$m['kategoria']][0] ?? $m['kategoria'];
    $opis = match ($rodzaj) {
        'slad' => 'Ktoś interesował się tym celem (' . mb_strtolower($kat) . '). Ślady w logach i niepotrzebne pytania personelu.',
        'proba' => 'Próba infiltracji wykryta. Intruz uciekł, zanim go zatrzymano.',
        'zatrzymanie' => 'Zatrzymano szpiega' . ($szpieg ? ': ' . $szpieg : '') . '. Nie zdradził zleceniodawcy.',
        'ujawnienie' => 'Zatrzymano szpiega' . ($szpieg ? ': ' . $szpieg : '') . '. Na przesłuchaniu wskazał zleceniodawcę.',
    };
    $zl = $rodzaj === 'ujawnienie' ? (string) $m['zleceniodawca_uid'] : null;
    if ($zl) $opis .= ' Zleceniodawca: ' . (wywiad_konto($zl)['postac'] ?? '?') . '.';
    if (in_array($rodzaj, ['zatrzymanie', 'ujawnienie'], true) && wywiad_etap2()) $opis .= ' Decyzja o jego losie: zakładka Kontrwywiad.';
    wywiad_slad_dodaj((string) $m['cel_typ'], (string) $m['cel_id'], (int) $m['id'], $chwila, $rodzaj, (string) $m['kategoria'], $opis,
        in_array($rodzaj, ['zatrzymanie', 'ujawnienie'], true) ? $szpieg : null, $zl,
        ['slad' => 'Ślad inwigilacji', 'proba' => 'Próba infiltracji', 'zatrzymanie' => 'Zatrzymano szpiega', 'ujawnienie' => 'Zatrzymano szpiega — znamy zleceniodawcę'][$rodzaj]);
}

// Ślad u celu + powiadomienie kontrolujących cel. Nowe rodzaje (dezinformacja, przejrzana, meldunek, przewerbowanie) — etap 2.
function wywiad_slad_dodaj(string $typ, string $id, ?int $misjaId, int $chwila, string $rodzaj, ?string $kat, string $opis, ?string $szpieg, ?string $zl, string $tytul): void
{
    if (!wywiad_etap2() && !in_array($rodzaj, ['slad', 'proba', 'zatrzymanie', 'ujawnienie'], true)) return;
    polaczenie_bazy()->prepare('INSERT INTO wywiad_slady (cel_typ, cel_id, misja_id, chwila_s, rodzaj, kategoria, opis, szpieg_nazwa, zleceniodawca_uid) VALUES (?,?,?,?,?,?,?,?,?)')
        ->execute([$typ, $id, $misjaId, $chwila, $rodzaj, $kat, mb_substr($opis, 0, 1000), $szpieg, $zl]);
    wywiad_powiadom_cel($typ, $id, $tytul, $opis);
}

// Karta EotE wykonawcy misji (szpieg NPC albo postać zleceniodawcy).
function wywiad_karta_wykonawcy(array $m): ?array
{
    if ($m['szpieg_osoba_id']) return eote_npc_odczytaj((int) $m['szpieg_osoba_id']);
    $e = karta((string) $m['zleceniodawca_uid'])['eote'] ?? null;
    return is_array($e) ? $e : null;
}

// ---------- rozliczanie misji (leniwie, przy każdym odczycie) ----------

function wywiad_rozlicz(): void
{
    if (!wywiad_dostepny()) return;
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    $q = $db->prepare("SELECT * FROM wywiad_misje WHERE status = 'w_toku' AND tryb <> 'sesja'
        AND ((migawka IS NULL AND pozyskanie_s IS NOT NULL AND pozyskanie_s <= ?) OR koniec_s <= ?) ORDER BY koniec_s LIMIT 40");
    $q->execute([$teraz, $teraz]);
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $m) {
        // Misja rozlicza się w całości albo wcale: status, raport, szpieg, ślady i powiadomienia w jednej transakcji
        // (zapisy dokumentów i kart dołączają do niej). blad() w środku rzuca wyjątek zamiast kończyć skrypt.
        $wlasna = !$db->inTransaction();
        $poprzednio = $GLOBALS['blad_wyjatkiem'] ?? false;
        $GLOBALS['blad_wyjatkiem'] = true;
        try {
            if ($wlasna) $db->beginTransaction();
            wywiad_rozlicz_misje($m, $teraz);
            if ($wlasna) $db->commit();
        } catch (Throwable $e) {
            if ($wlasna && $db->inTransaction()) $db->rollBack();
            dziennik_bledow('wywiad_rozlicz #' . $m['id'] . ': ' . $e->getMessage());
            // Trwały błąd nie może wracać przy każdym zapytaniu: zakończona misja zostaje zamknięta bez skutków
            // (jak dawniej przy błędzie), a MG dostaje wiadomość, żeby rozliczył ją ręcznie.
            if ($wlasna && (int) $m['koniec_s'] <= $teraz) {
                try {
                    $z = $db->prepare("UPDATE wywiad_misje SET status = 'zakonczona' WHERE id = ? AND status = 'w_toku'");
                    $z->execute([(int) $m['id']]);
                    if ($z->rowCount() === 1) wywiad_powiadom_mg('Misja wywiadu bez rozliczenia',
                        'Misja #' . (int) $m['id'] . ' (' . $m['cel_nazwa'] . ') zamknięta po błędzie rozliczenia: ' . $e->getMessage());
                } catch (Throwable $e2) { dziennik_bledow('wywiad_rozlicz #' . $m['id'] . ' (zamknięcie): ' . $e2->getMessage()); }
            }
        } finally {
            $GLOBALS['blad_wyjatkiem'] = $poprzednio;
        }
    }
}

function wywiad_migawka_misji(array $m, array $cel, array $plan): array
{
    $mig = ['glowna' => wywiad_migawka((string) $m['kategoria'], $cel)];
    $dod = WYWIAD_POKREWNE[$m['kategoria']] ?? null;
    if (!empty($plan['kategoria_dod']) && $dod && in_array($cel['typ'], WYWIAD_KATEGORIE[$dod][1], true)) $mig['dodatkowa'] = wywiad_migawka($dod, $cel);
    return $mig;
}

function wywiad_rozlicz_misje(array $m, int $teraz): void
{
    $db = polaczenie_bazy();
    $plan = json_decode((string) $m['plan'], true) ?: [];
    $cel = wywiad_cel((string) $m['cel_typ'], (string) $m['cel_id']);
    // Migawka w chwili pozyskania (pierwszy odczyt po niej).
    if ($m['migawka'] === null && $m['pozyskanie_s'] !== null && (int) $m['pozyskanie_s'] <= $teraz && $cel) {
        $mig = wywiad_migawka_misji($m, $cel, $plan);
        $db->prepare('UPDATE wywiad_misje SET migawka = ? WHERE id = ? AND migawka IS NULL')->execute([json_encode($mig, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), (int) $m['id']]);
        $m['migawka'] = json_encode($mig, JSON_UNESCAPED_UNICODE);
    }
    if ((int) $m['koniec_s'] > $teraz) return;
    $u = $db->prepare("UPDATE wywiad_misje SET status = 'zakonczona' WHERE id = ? AND status = 'w_toku'");
    $u->execute([(int) $m['id']]);
    if ($u->rowCount() !== 1) return;
    $wynik = (string) $m['wynik'];
    $szpieg = null;
    if ($m['szpieg_osoba_id']) {
        $q = $db->prepare('SELECT nazwa FROM podmioty WHERE id = ?'); $q->execute([(int) $m['szpieg_osoba_id']]);
        $szpieg = (string) $q->fetchColumn();
    } elseif ($m['tryb'] === 'sam') $szpieg = (string) (wywiad_konto((string) $m['zleceniodawca_uid'])['postac'] ?? '');
    $kat = WYWIAD_KATEGORIE[$m['kategoria']][0] ?? $m['kategoria'];
    $raportId = null;
    if ($wynik === 'sukces' && $cel) {
        $mig = json_decode((string) $m['migawka'], true) ?: wywiad_migawka_misji($m, $cel, $plan);
        $jak = (int) $m['jakosc'];
        $zl = (string) $m['zleceniodawca_uid'];
        // Etap 2: podwójny agent przeciw swojemu nowemu panu zawsze przynosi fałszywkę; pułapka celu — test wykrycia.
        $glowna = $mig['glowna']; $fals = false; $pulId = null; $adn = null;
        $pozS = (int) ($m['pozyskanie_s'] ?? $m['koniec_s']);
        $pul = wywiad_pulapka_aktywna((string) $m['cel_typ'], (string) $m['cel_id'], (string) $m['kategoria'], $pozS);
        if (!empty($plan['podwojny'])) {
            $glowna = wywiad_falszuj($glowna, $pul, (int) $m['ziarno']); $fals = true; $pulId = $pul ? (int) $pul['id'] : null;
        } elseif ($pul) {
            $pulId = (int) $pul['id'];
            $ulga = wywiad_wzmocnienie($zl, $cel, true) >= 2 ? 1 : 0;
            $wyk = wywiad_wykryj(wywiad_karta_wykonawcy($m), (int) $pul['poziom'], $ulga, (int) $m['ziarno']);
            if ($wyk['ok']) {
                $adn = 'wykryto próbę dezinformacji — sprzeczne wpisy odrzucone, materiał oczyszczony';
                $db->prepare('UPDATE wywiad_pulapki SET przejrzana = przejrzana + 1 WHERE id = ?')->execute([$pulId]);
                wywiad_slad_dodaj((string) $m['cel_typ'], (string) $m['cel_id'], (int) $m['id'], (int) $m['koniec_s'], 'przejrzana', (string) $m['kategoria'],
                    'Ktoś przejrzał przygotowaną fałszywkę (' . mb_strtolower($kat) . ') i ma prawdziwy materiał.', null, null, 'Fałszywka przejrzana');
            } else {
                $glowna = wywiad_falszuj($glowna, $pul, (int) $m['ziarno']); $fals = true;
                $db->prepare('UPDATE wywiad_pulapki SET zadzialala = zadzialala + 1 WHERE id = ?')->execute([$pulId]);
                wywiad_slad_dodaj((string) $m['cel_typ'], (string) $m['cel_id'], (int) $m['id'], (int) $m['koniec_s'], 'dezinformacja', (string) $m['kategoria'],
                    'Pułapka zadziałała: ktoś przejął fałszywy materiał (' . mb_strtolower($kat) . ') i uważa go za prawdziwy.', null, null, 'Fałszywka połknięta');
            }
        }
        $raportId = wywiad_raport_zapisz($zl, (int) $m['id'], 'misja', $cel, (string) $m['kategoria'], $jak, $glowna, null, $fals, $pulId, $adn);
        if (isset($mig['dodatkowa'])) {
            $dod = !empty($plan['podwojny']) ? wywiad_falszuj($mig['dodatkowa'], null, (int) $m['ziarno'] + 1) : $mig['dodatkowa'];
            wywiad_raport_zapisz($zl, (int) $m['id'], 'misja', $cel, (string) $mig['dodatkowa']['kategoria'], max(1, $jak - 1), $dod, null, !empty($plan['podwojny']));
        }
        $db->prepare('UPDATE wywiad_misje SET raport_id = ? WHERE id = ?')->execute([$raportId, (int) $m['id']]);
    }
    if ($m['szpieg_osoba_id']) {
        $nowy = $wynik === 'zatrzymany' ? 'zatrzymany' : 'wolny';
        $db->prepare('UPDATE wywiad_szpiedzy SET stan = ?, planeta = COALESCE(?, planeta), misje_udane = misje_udane + ? WHERE osoba_id = ?')
            ->execute([$nowy, $cel['planeta']['nazwa'] ?? null, $wynik === 'sukces' ? 1 : 0, (int) $m['szpieg_osoba_id']]);
        if ($wynik === 'zatrzymany') {
            $db->prepare("UPDATE osoby SET stan = 'zatrzymany' WHERE podmiot_id = ?")->execute([(int) $m['szpieg_osoba_id']]);
            if (wywiad_etap2()) $db->prepare('UPDATE wywiad_szpiedzy SET zatrzymal_cel_typ = ?, zatrzymal_cel_id = ?, zatrzymany_s = ?, przewerbowanie_proba = 0 WHERE osoba_id = ?')
                ->execute([(string) $m['cel_typ'], (string) $m['cel_id'], (int) $m['koniec_s'], (int) $m['szpieg_osoba_id']]);
        }
    }
    // Etap 3: szpieg nabiera wprawy w umiejętnościach z udanych etapów; postać działająca osobiście dostaje PD.
    if ($wynik === 'sukces' && $m['szpieg_osoba_id'] && ($aw = wywiad_awans((int) $m['szpieg_osoba_id'], $plan)))
        wywiad_powiadom_uid((string) $m['zleceniodawca_uid'], 'Szpieg nabiera wprawy', ($szpieg ?: 'Szpieg') . ': ' . $aw . '.');
    if ($m['tryb'] === 'sam' && wywiad_etap3() && function_exists('eote_gracz_dodaj_pd')) {
        try { eote_gracz_dodaj_pd((string) $m['zleceniodawca_uid'], $wynik === 'sukces' ? 3 : 1); } catch (Throwable $e) { /* PD nie przerywa rozliczenia */ }
    }
    if (!empty($plan['slad'])) wywiad_slad_zapisz($m, (string) $plan['slad'], (int) $m['koniec_s'], $szpieg);
    $tytul = ['sukces' => 'Raport gotowy', 'porazka' => 'Misja przerwana', 'spalony' => 'Szpieg spalony', 'zatrzymany' => 'Szpieg zatrzymany'][$wynik] ?? 'Misja zakończona';
    $tresc = $kat . ' — ' . $m['cel_nazwa'] . '. ' . [
        'sukces' => 'Materiał w teczce (jakość ' . (int) $m['jakosc'] . '/5).',
        'porazka' => 'Wykonawca nie przeszedł jednego z etapów i wycofał się.',
        'spalony' => 'Podniesiono alarm, wykonawca uciekł. Przez 30 dni nie podejdzie do tego celu.',
        'zatrzymany' => 'Podniesiono alarm, wykonawca nie zdążył uciec.' . ($m['szpieg_osoba_id'] && wywiad_etap2() ? ' Dopóki cel nie zdecyduje, możesz go wykupić (zakładka Siatka).' : ''),
    ][$wynik];
    wywiad_powiadom_uid((string) $m['zleceniodawca_uid'], $tytul, $tresc);
    if ($m['tryb'] === 'sam' && $wynik === 'zatrzymany') wywiad_powiadom_mg('Postać gracza zatrzymana przy szpiegowaniu', ($szpieg ?: '?') . ' — ' . $tresc);
}

// ---------- widok misji dla gracza ----------

// Plan ujawniany w miarę upływu czasu świata: zakończone próby z wynikiem, bieżący etap „w toku”, dalsze — tylko nazwy.
function wywiad_misja_widok(array $m, bool $mg, int $teraz): array
{
    $plan = json_decode((string) $m['plan'], true) ?: [];
    $start = (int) $m['start_s'];
    $etapy = [];
    $nastroj = 0.0;
    foreach ($plan['etapy'] ?? [] as $et) {
        $od = $start + (int) round($et['od_h'] * 3600);
        $do = $start + (int) round($et['do_h'] * 3600);
        $proby = [];
        foreach ($et['proby'] as $p) {
            $pk = $start + (int) round($p['do_h'] * 3600);
            if (!$mg && $pk > $teraz) break;
            $proby[] = ['koniec_s' => $pk, 's' => $p['s'], 'a' => $p['a'], 'tr' => $p['tr'], 'de' => $p['de'], 'ok' => $p['ok']];
            $nastroj = (float) $p['podejrzenie'];
        }
        $stan = $do <= $teraz || $mg ? ($et['zaliczony'] ? 'zaliczony' : 'przerwany') : ($od <= $teraz ? 'w_toku' : 'czeka');
        $etapy[] = ['nazwa' => $et['nazwa'], 'miejsce' => $et['miejsce'], 'pula' => $et['pula'] ?? null, 'od_s' => $od, 'do_s' => $mg || $do <= $teraz ? $do : null,
            'stan' => $stan, 'proby' => $proby];
    }
    $pod = WYWIAD_PODEJSCIA[$m['podejscie'] ?? ''] ?? null;
    if ($pod && !$mg) {
        // Etapy, do których plan nie doszedł (alarm, porażka), gracz widzi dopiero po końcu misji.
        $zrobione = count(array_filter($plan['etapy'] ?? [], fn($e) => $e['kod'] !== 'podroz'));
        if ((int) $m['koniec_s'] > $teraz) foreach (array_slice($pod['etapy'], $zrobione) as $et) $etapy[] = ['nazwa' => $et[1], 'miejsce' => $et[5], 'stan' => 'czeka', 'proby' => []];
    }
    $koniec = $m['status'] !== 'w_toku' || ($m['koniec_s'] !== null && (int) $m['koniec_s'] <= $teraz);
    $w = ['id' => (int) $m['id'], 'tryb' => $m['tryb'], 'cel_typ' => $m['cel_typ'], 'cel_id' => $m['cel_id'], 'cel_nazwa' => $m['cel_nazwa'],
        'kategoria' => $m['kategoria'], 'podejscie' => $m['podejscie'], 'podejscie_nazwa' => $pod['nazwa'] ?? null, 'status' => $m['status'],
        'start_s' => $start, 'koniec_s' => $koniec || $mg ? ($m['koniec_s'] !== null ? (int) $m['koniec_s'] : null) : null,
        'wynik' => $koniec || $mg ? $m['wynik'] : null, 'jakosc' => $koniec || $mg ? ($m['jakosc'] !== null ? (int) $m['jakosc'] : null) : null,
        'raport_id' => $m['raport_id'] ? (int) $m['raport_id'] : null, 'koszt_kr' => (int) $m['koszt_kr'], 'opis' => $m['opis'],
        'szpieg_osoba_id' => $m['szpieg_osoba_id'] ? (int) $m['szpieg_osoba_id'] : null,
        'nastroj' => $nastroj < 2 ? 'spokojnie' : ($nastroj < 4 ? 'ktoś się przygląda' : ($nastroj < 6 ? 'robi się gorąco' : 'na krawędzi alarmu')),
        'etapy' => $etapy, 'ucieczka' => $koniec || $mg ? ($plan['ucieczka'] ?? null) : null];
    if ($mg) $w += ['zleceniodawca_uid' => $m['zleceniodawca_uid'], 'ochrona' => (int) $m['ochrona'], 'slad' => $plan['slad'] ?? null, 'podejrzenie' => $plan['podejrzenie'] ?? null,
        'prog' => $plan['prog'] ?? null, 'przesluchanie' => $plan['przesluchanie'] ?? null];
    return $w;
}

function wywiad_szpiedzy_gracza(string $uid): array
{
    $q = polaczenie_bazy()->prepare("SELECT s.*, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.wlasciciel_uid = ? AND s.stan <> 'zwolniony' ORDER BY s.zatrudniono_s");
    $q->execute([$uid]);
    return array_map(fn($r) => ['osoba_id' => (int) $r['osoba_id'], 'imie' => $r['nazwa'], 'planeta' => $r['planeta'], 'stan' => $r['stan'],
        'stawka_kr_doba' => (int) $r['stawka_kr_doba'], 'misje_udane' => (int) $r['misje_udane'], 'eote' => eote_npc_odczytaj((int) $r['osoba_id']),
        'kaucja_kr' => $r['stan'] === 'zatrzymany' ? 10 * (int) $r['stawka_kr_doba'] : null], $q->fetchAll(PDO::FETCH_ASSOC));
}

// Ślady widoczne dla gracza: przeciw jego postaci i firmom, którymi zarządza (oraz ich statkom).
function wywiad_slady_gracza(array $u): array
{
    $warunki = ["(cel_typ = 'gracz' AND cel_id = ?)"]; $arg = [(string) $u['id']];
    foreach (wywiad_firmy() as $fid => $f) {
        if (!in_array(wywiad_rola($f, (string) $u['id']), ['wlasciciel', 'menedzer'], true)) continue;
        $warunki[] = "(cel_typ = 'firma' AND cel_id = ?)"; $arg[] = (string) $fid;
        $warunki[] = "(cel_typ = 'statek' AND cel_id LIKE ?)"; $arg[] = 't:' . $fid . ':%';
    }
    $arg[] = czas_teraz();
    $q = polaczenie_bazy()->prepare('SELECT id, cel_typ, cel_id, chwila_s, rodzaj, kategoria, opis FROM wywiad_slady WHERE (' . implode(' OR ', $warunki) . ') AND chwila_s <= ? ORDER BY chwila_s DESC LIMIT 50');
    $q->execute($arg);
    return array_map(fn($r) => $r + ['chwila_s' => (int) $r['chwila_s']], $q->fetchAll(PDO::FETCH_ASSOC));
}

function wywiad_raporty_naglowki(string $uid): array
{
    $q = polaczenie_bazy()->prepare('SELECT id, misja_id, zrodlo, cel_typ, cel_id, cel_nazwa, kategoria, jakosc, chwila_s, utworzono_s, przekazal_uid FROM wywiad_raporty WHERE wlasciciel_uid = ? ORDER BY utworzono_s DESC LIMIT 200');
    $q->execute([$uid]);
    return array_map(fn($r) => ['id' => (int) $r['id'], 'zrodlo' => $r['zrodlo'], 'cel_typ' => $r['cel_typ'], 'cel_id' => $r['cel_id'], 'cel_nazwa' => $r['cel_nazwa'],
        'kategoria' => $r['kategoria'], 'jakosc' => (int) $r['jakosc'], 'chwila_s' => (int) $r['chwila_s'], 'utworzono_s' => (int) $r['utworzono_s'],
        'przekazal' => $r['przekazal_uid'] ? (wywiad_konto((string) $r['przekazal_uid'])['postac'] ?? '?') : null], $q->fetchAll(PDO::FETCH_ASSOC));
}

function wywiad_katalog(): array
{
    return ['kategorie' => array_map(fn($k, $v) => ['kod' => $k, 'nazwa' => $v[0], 'cele' => $v[1], 'opis' => $v[2]], array_keys(WYWIAD_KATEGORIE), WYWIAD_KATEGORIE),
        'podejscia' => array_map(fn($k, $p) => ['kod' => $k, 'nazwa' => $p['nazwa'], 'opis' => $p['opis'], 'cele' => $p['cele'], 'kategorie' => $p['kategorie'], 'koszt' => $p['koszt'],
            'etapy' => array_map(fn($e) => ['nazwa' => $e[1], 'umiejetnosci' => array_map(fn($u) => WYWIAD_UMIEJ[$u][0] ?? $u, $e[2]), 'trudnosc' => $e[3], 'czas_h' => $e[4], 'miejsce' => $e[5], 'rola' => $e[6]], $p['etapy'])],
            array_keys(WYWIAD_PODEJSCIA), WYWIAD_PODEJSCIA)];
}

// Przygotowanie misji (prognoza i start): wykonawca, cel, kategoria, podejście, karta, ochrona, podróż, koszt.
function wywiad_przygotuj(array $u, array $w): array
{
    $db = polaczenie_bazy();
    $typ = (string) ($w['cel_typ'] ?? '');
    $cel = isset(WYWIAD_CELE_NAZWY[$typ]) ? wywiad_cel($typ, (string) ($w['cel_id'] ?? '')) : null;
    if (!$cel) blad('Nie ma takiego celu.', 404);
    if ($cel['typ'] === 'gracz' && $cel['id'] === (string) $u['id']) blad('Szpiegowanie samego siebie niewiele da.');
    $kat = (string) ($w['kategoria'] ?? '');
    if (!isset(WYWIAD_KATEGORIE[$kat])) blad('Nieznana kategoria informacji.');
    if (!in_array($cel['typ'], WYWIAD_KATEGORIE[$kat][1], true)) blad('Tej kategorii nie da się zdobyć o takim celu.');
    $podKod = (string) ($w['podejscie'] ?? '');
    $pod = WYWIAD_PODEJSCIA[$podKod] ?? null;
    if (!$pod) blad('Wybierz podejście.');
    if (!in_array($cel['typ'], $pod['cele'], true) || !in_array($kat, $pod['kategorie'], true)) blad('To podejście nie pasuje do celu albo kategorii.');
    $wyk = (string) ($w['wykonawca'] ?? '');
    $szpieg = null;
    if ($wyk === 'sam') {
        $e = karta((string) $u['id'])['eote'] ?? null;
        if (!is_array($e)) blad('Nie masz jeszcze akt osobowych. Wynajmij szpiega.');
        $skad = wywiad_planeta_gracza((string) $u['id']);
        $stawka = 0;
    } else {
        $q = $db->prepare('SELECT * FROM wywiad_szpiedzy WHERE osoba_id = ? AND wlasciciel_uid = ?');
        $q->execute([(int) $wyk, (string) $u['id']]);
        $szpieg = $q->fetch(PDO::FETCH_ASSOC);
        if (!$szpieg) blad('Nie masz takiego szpiega w siatce.', 404);
        if ($szpieg['stan'] !== 'wolny') blad('Ten szpieg nie jest teraz dostępny.');
        $e = eote_npc_odczytaj((int) $szpieg['osoba_id']);
        if (!$e) blad('Szpieg nie ma karty postaci.');
        $q = $db->prepare("SELECT 1 FROM wywiad_misje WHERE szpieg_osoba_id = ? AND cel_typ = ? AND cel_id = ? AND wynik IN ('spalony','zatrzymany') AND status = 'zakonczona' AND koniec_s >= ? LIMIT 1");
        $q->execute([(int) $szpieg['osoba_id'], $cel['typ'], $cel['id'], czas_teraz() - WYWIAD_SPALONY_S]);
        if ($q->fetchColumn()) blad('Ten szpieg jest spalony u tego celu — rozpoznają go. Wyślij kogoś innego.');
        $skad = wywiad_planeta_po_nazwie((string) $szpieg['planeta']);
        $stawka = (int) $szpieg['stawka_kr_doba'];
    }
    $q = $db->prepare("SELECT COUNT(*) FROM wywiad_misje WHERE zleceniodawca_uid = ? AND status IN ('w_toku','oczekuje_mg')");
    $q->execute([(string) $u['id']]);
    $ochrona = wywiad_ochrona($cel);
    $znana = wywiad_ochrona_znana((string) $u['id'], $cel);
    $wzm = wywiad_wzmocnienie((string) $u['id'], $cel);
    $wzmPrawdziwe = wywiad_wzmocnienie((string) $u['id'], $cel, true);
    $podroz = wywiad_podroz_h($skad, $cel['planeta']);
    return ['cel' => $cel, 'kat' => $kat, 'pod_kod' => $podKod, 'pod' => $pod, 'e' => $e, 'szpieg' => $szpieg, 'tryb' => $wyk === 'sam' ? 'sam' : 'npc',
        'ochrona' => $ochrona, 'ochrona_znana' => $znana, 'wzm' => $wzm, 'wzm_prawdziwe' => $wzmPrawdziwe, 'podroz' => $podroz, 'stawka' => $stawka, 'w_toku' => (int) $q->fetchColumn()];
}

function wywiad_koszt(array $p, array $prog): int
{
    $dni = max(1, (int) ceil($prog['czas_h']['mediana'] / 24));
    return $p['stawka'] * $dni + $p['pod']['koszt'] * max(1, $p['ochrona_znana'] ?? 3);
}

// ---------- akcje ----------

function obsluz_wywiad(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'wywiad_') && !str_starts_with($akcja, 'mg_wywiad')) return;
    wywiad_wymagaj();
    $db = polaczenie_bazy();
    $teraz = czas_teraz();
    wywiad_rozlicz();

    switch ($akcja) {
        case 'wywiad_stan':
            $u = wymagaj_logowania();
            $mg = ($u['rola'] ?? '') === 'mg';
            $q = $db->prepare('SELECT * FROM wywiad_misje WHERE zleceniodawca_uid = ? ORDER BY start_s DESC LIMIT 60');
            $q->execute([(string) $u['id']]);
            $planeta = wywiad_planeta_gracza((string) $u['id']);
            $e = karta((string) $u['id'])['eote'] ?? null;
            odpowiedz(['teraz' => $teraz, 'mg' => $mg, 'planeta' => $planeta['nazwa'] ?? null, 'ma_karte' => is_array($e),
                'siatka' => wywiad_szpiedzy_gracza((string) $u['id']), 'siatka_maks' => WYWIAD_SIATKA_MAKS,
                'misje' => array_map(fn($m) => wywiad_misja_widok($m, false, $teraz), $q->fetchAll(PDO::FETCH_ASSOC)),
                'raporty' => wywiad_raporty_naglowki((string) $u['id']), 'slady' => wywiad_slady_gracza($u)] + wywiad_katalog());

        case 'wywiad_kandydaci':
            $u = wymagaj_logowania();
            $pl = wywiad_planeta_gracza((string) $u['id']);
            if (!$pl) odpowiedz(['planeta' => null, 'kandydaci' => []]);
            odpowiedz(['planeta' => $pl['nazwa'], 'kandydaci' => array_map('wywiad_kandydat_publiczny', wywiad_kandydaci_na($pl, $teraz))]);

        case 'wywiad_wynajmij':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $pl = wywiad_planeta_gracza((string) $u['id']);
            if (!$pl) blad('Nie wiadomo, na jakiej planecie jesteś.');
            $k = null;
            foreach (wywiad_kandydaci_na($pl, $teraz) as $x) if ($x['klucz'] === (string) ($w['klucz'] ?? '')) $k = $x;
            if (!$k) blad('Tej osoby już tu nie ma.', 404);
            $q = $db->prepare("SELECT COUNT(*) FROM wywiad_szpiedzy WHERE wlasciciel_uid = ? AND stan IN ('wolny','w_misji')");
            $q->execute([(string) $u['id']]);
            if ((int) $q->fetchColumn() >= WYWIAD_SIATKA_MAKS) blad('Twoja siatka jest pełna (' . WYWIAD_SIATKA_MAKS . ' osób). Zwolnij kogoś.');
            $nazwy = bank_wlasciciele();
            $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, (string) $u['id'], (int) $k['zaliczka_kr'], $k['imie'] . ' (gotówka)', 'Zaliczka: usługi doradcze', $nazwy));
            if ($wynik !== 'ok') blad('Brakuje środków na zaliczkę (' . wy_kr($k['zaliczka_kr']) . ').');
            $db->beginTransaction();
            try {
                $db->prepare("INSERT INTO podmioty (typ, nazwa) VALUES ('osoba', ?)")->execute([$k['imie']]);
                $osoba = (int) $db->lastInsertId();
                $db->prepare('INSERT INTO osoby (podmiot_id, rola) VALUES (?, ?)')->execute([$osoba, 'Szpieg']);
                $qs = $db->prepare('INSERT INTO osoby_statystyki (osoba_id, cecha, wartosc) VALUES (?, ?, ?)');
                foreach ($k['ukryte'] as $c => $v) $qs->execute([$osoba, $c, $v]);
                $db->prepare('INSERT INTO wywiad_szpiedzy (osoba_id, klucz, wlasciciel_uid, planeta, stawka_kr_doba, zatrudniono_s) VALUES (?,?,?,?,?,?)')
                    ->execute([$osoba, $k['klucz'], (string) $u['id'], $pl['nazwa'], $k['stawka_kr_doba'], $teraz]);
                $db->commit();
            } catch (Throwable $e) {
                $db->rollBack();
                bank_zmien(fn(&$bank) => bank_uznaj($bank, (string) $u['id'], (int) $k['zaliczka_kr'], $k['imie'], 'Zwrot zaliczki', $nazwy));
                throw $e;
            }
            eote_npc_zapisz($osoba, $k['karta']);
            odpowiedz(['ok' => true, 'osoba_id' => $osoba, 'siatka' => wywiad_szpiedzy_gracza((string) $u['id'])]);

        case 'wywiad_zwolnij':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $id = (int) (wejscie()['osoba_id'] ?? 0);
            $q = $db->prepare("UPDATE wywiad_szpiedzy SET stan = 'zwolniony' WHERE osoba_id = ? AND wlasciciel_uid = ? AND stan IN ('wolny','spalony','zatrzymany')");
            $q->execute([$id, (string) $u['id']]);
            if ($q->rowCount() !== 1) blad('Nie można zwolnić tej osoby (jest w misji albo nie należy do siatki).');
            odpowiedz(['ok' => true, 'siatka' => wywiad_szpiedzy_gracza((string) $u['id'])]);

        case 'wywiad_cele':
            $u = wymagaj_logowania();
            $fraza = trim((string) ($_GET['q'] ?? ''));
            if ($fraza !== '') {
                if (mb_strlen($fraza) < 4) odpowiedz(['npc' => []]);
                // NPC tylko po imieniu: trzeba wiedzieć, kogo się szuka.
                $q = $db->prepare("SELECT p.id, p.nazwa, o.rola FROM podmioty p JOIN osoby o ON o.podmiot_id = p.id WHERE p.typ = 'osoba' AND p.status = 'aktywny' AND p.nazwa LIKE ? ORDER BY p.nazwa LIMIT 6");
                $q->execute([str_replace(['%', '_'], ['\\%', '\\_'], $fraza) . '%']);
                odpowiedz(['npc' => array_map(fn($r) => ['id' => (string) $r['id'], 'nazwa' => $r['nazwa'], 'opis' => $r['rola']], $q->fetchAll(PDO::FETCH_ASSOC))]);
            }
            $gracze = [];
            foreach (uzytkownicy() as $x) if (($x['rola'] ?? '') !== 'mg' && ($x['id'] ?? '') !== $u['id'] && !empty($x['postac'])) $gracze[] = ['id' => (string) $x['id'], 'nazwa' => (string) $x['postac'], 'opis' => (string) ($x['frakcja'] ?? '')];
            try { firmy_npc_uzgodnij(); } catch (Throwable $e) { dziennik_bledow('firmy_npc_uzgodnij: ' . $e->getMessage()); }
            $firmy = []; $statki = [];
            foreach (wywiad_firmy() as $fid => $f) {
                $firmy[] = ['id' => (string) $fid, 'nazwa' => (string) $f['nazwa'], 'opis' => (string) ($f['profil'] ?? '')];
                foreach ($f['dane']['flota'] ?? [] as $s) if (!empty($s['id'])) $statki[] = ['id' => 't:' . $fid . ':' . $s['id'], 'nazwa' => (string) $s['nazwa'], 'opis' => (string) $f['nazwa']];
            }
            if (tabela_sql_dostepna('mapa_obiekty')) {
                $ukryte = function_exists('planety_niewidoczne_dla') ? array_flip(array_map(fn($p) => (int) $p['id'], planety_niewidoczne_dla($u))) : [];
                foreach ($db->query("SELECT id, nazwa, klasa, planeta_id FROM mapa_obiekty WHERE typ = 'statek' AND aktywny = 1 ORDER BY nazwa LIMIT 300")->fetchAll(PDO::FETCH_ASSOC) as $r) {
                    if ($r['planeta_id'] && isset($ukryte[(int) $r['planeta_id']])) continue;
                    $statki[] = ['id' => 'o:' . $r['id'], 'nazwa' => (string) $r['nazwa'], 'opis' => (string) ($r['klasa'] ?? '')];
                }
            }
            usort($gracze, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
            usort($firmy, fn($a, $b) => strcmp($a['nazwa'], $b['nazwa']));
            odpowiedz(['gracz' => $gracze, 'firma' => $firmy, 'statek' => $statki]);

        case 'wywiad_prognoza':
        case 'wywiad_start':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $p = wywiad_przygotuj($u, wejscie());
            // Prognoza bez rozpoznania zabezpieczeń zakłada ochronę 3 — gracz nie wie, jak naprawdę jest.
            $oPrognozy = $p['ochrona_znana'] ?? 3;
            $prog = wywiad_prognoza($p['e'], $p['pod'], $oPrognozy, $p['wzm'], $p['podroz']);
            $koszt = wywiad_koszt($p, $prog);
            if ($akcja === 'wywiad_prognoza') {
                odpowiedz(['prognoza' => $prog + ['ryzyko_slownie' => wywiad_ryzyko_slownie((int) $prog['spalenie']), 'slad_slownie' => wywiad_ryzyko_slownie((int) $prog['slad'])],
                    'koszt_kr' => $koszt, 'ochrona_szacunek' => $p['ochrona_znana'] === null, 'ochrona' => $oPrognozy, 'wzmocnienie' => $p['wzm'],
                    'cel' => ['nazwa' => $p['cel']['nazwa'], 'planeta' => $p['cel']['planeta']['nazwa'] ?? null]]);
            }
            if ($p['w_toku'] >= 8) blad('Masz już 8 misji w toku. Poczekaj na raporty.');
            $nazwy = bank_wlasciciele();
            $tytul = 'Usługi doradcze: ' . WYWIAD_KATEGORIE[$p['kat']][0];
            // Opłata, zajęcie wykonawcy i zapis misji w jednej transakcji: podwójne kliknięcie nie wyśle go dwa razy.
            $db->beginTransaction();
            try {
            $wynik = bank_zmien(fn(&$bank) => $koszt > 0
                ? bank_obciaz($bank, (string) $u['id'], $koszt, $p['szpieg'] ? 'Pośrednik (gotówka)' : 'Koszty operacyjne (gotówka)', $tytul, $nazwy) : 'ok');
            $przeszkoda = $wynik !== 'ok' ? 'Brakuje środków (' . wy_kr($koszt) . ').' : null;
            if (!$przeszkoda && $p['szpieg']) {
                $q = $db->prepare("UPDATE wywiad_szpiedzy SET stan = 'w_misji' WHERE osoba_id = ? AND wlasciciel_uid = ? AND stan = 'wolny'");
                $q->execute([(int) $p['szpieg']['osoba_id'], (string) $u['id']]);
                if ($q->rowCount() !== 1) $przeszkoda = 'Ten szpieg nie jest już dostępny.';
            } elseif (!$przeszkoda) {
                $q = $db->prepare("SELECT id FROM wywiad_misje WHERE zleceniodawca_uid = ? AND tryb = 'sam' AND status = 'w_toku' LIMIT 1 FOR UPDATE");
                $q->execute([(string) $u['id']]);
                if ($q->fetchColumn()) $przeszkoda = 'Twoja postać jest już na misji. Nie może być w dwóch miejscach naraz.';
            }
            if ($przeszkoda) { $db->rollBack(); blad($przeszkoda); }
            $ziarno = random_int(1, 0x7ffffffe);
            // Podwójny agent przeciw swojemu nowemu panu: cel go „wpuszcza” — misja się udaje, materiał to fałszywka.
            $podw = $p['szpieg'] && !empty($p['szpieg']['podwojny_cel_id']) ? [(string) $p['szpieg']['podwojny_cel_typ'], (string) $p['szpieg']['podwojny_cel_id']] : null;
            $przeciwPanu = $podw && $podw[0] === $p['cel']['typ'] && $podw[1] === $p['cel']['id'];
            if ($przeciwPanu) {
                for ($i = 0; $i < 25; $i++) {
                    $plan = wywiad_symuluj($p['e'], $p['pod'], 1, 2, $ziarno + $i, $p['podroz']);
                    if ($plan['wynik'] === 'sukces') { $ziarno += $i; break; }
                }
                if ($plan['wynik'] !== 'sukces') { $plan['wynik'] = 'sukces'; $plan['pozyskanie_h'] = $plan['koniec_h']; $plan['ucieczka'] = null; }
                $plan['jakosc'] = max(3, (int) $plan['jakosc']); $plan['slad'] = null; $plan['podwojny'] = true;
            } else {
                $plan = wywiad_symuluj($p['e'], $p['pod'], $p['ochrona'], $p['wzm_prawdziwe'], $ziarno, $p['podroz']);
            }
            $s = fn(?float $h) => $h === null ? null : $teraz + (int) round($h * 3600);
            $db->prepare('INSERT INTO wywiad_misje (zleceniodawca_uid, tryb, szpieg_osoba_id, cel_typ, cel_id, cel_nazwa, kategoria, podejscie, ochrona, ziarno, plan, start_s, pozyskanie_s, koniec_s, wynik, jakosc, koszt_kr)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
                ->execute([(string) $u['id'], $p['tryb'], $p['szpieg'] ? (int) $p['szpieg']['osoba_id'] : null, $p['cel']['typ'], $p['cel']['id'], $p['cel']['nazwa'], $p['kat'], $p['pod_kod'],
                    $p['ochrona'], $ziarno, json_encode($plan, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), $teraz, $s($plan['pozyskanie_h']), $s($plan['koniec_h']), $plan['wynik'], $plan['jakosc'], $koszt]);
            $id = (int) $db->lastInsertId();
            $db->commit();
            } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
            if ($podw) {
                $q = $db->prepare('SELECT nazwa FROM podmioty WHERE id = ?'); $q->execute([(int) $p['szpieg']['osoba_id']]);
                $imie = (string) $q->fetchColumn();
                wywiad_slad_dodaj($podw[0], $podw[1], $id, $teraz, 'meldunek', $p['kat'],
                    "Agent {$imie} melduje: " . ($u['postac'] ?? $u['login']) . ' zlecił(a) mu ' . mb_strtolower(WYWIAD_KATEGORIE[$p['kat']][0]) . ' — cel: ' . $p['cel']['nazwa']
                    . ' (' . $p['pod']['nazwa'] . ')' . ($przeciwPanu ? '. Materiał podmienimy na fałszywkę.' : '.'), $imie, (string) $u['id'], 'Meldunek agenta');
            }
            odpowiedz(['ok' => true, 'id' => $id, 'koszt_kr' => $koszt]);

        case 'wywiad_sesja':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $typ = (string) ($w['cel_typ'] ?? '');
            $cel = isset(WYWIAD_CELE_NAZWY[$typ]) ? wywiad_cel($typ, (string) ($w['cel_id'] ?? '')) : null;
            if (!$cel) blad('Nie ma takiego celu.', 404);
            $kat = (string) ($w['kategoria'] ?? '');
            if (!isset(WYWIAD_KATEGORIE[$kat]) || !in_array($cel['typ'], WYWIAD_KATEGORIE[$kat][1], true)) blad('Tej kategorii nie da się zdobyć o takim celu.');
            $opis = mb_substr(trim((string) ($w['opis'] ?? '')), 0, 4000);
            if ($opis === '') blad('Opisz plan operacji.');
            $db->prepare("INSERT INTO wywiad_misje (zleceniodawca_uid, tryb, cel_typ, cel_id, cel_nazwa, kategoria, ochrona, opis, start_s, status) VALUES (?, 'sesja', ?, ?, ?, ?, ?, ?, ?, 'oczekuje_mg')")
                ->execute([(string) $u['id'], $cel['typ'], $cel['id'], $cel['nazwa'], $kat, wywiad_ochrona($cel), $opis, $teraz]);
            wywiad_powiadom_mg('Nowe zgłoszenie misji wywiadowczej', ($u['postac'] ?? $u['login']) . ' → ' . $cel['nazwa'] . ' (' . WYWIAD_KATEGORIE[$kat][0] . '): ' . mb_substr($opis, 0, 300));
            odpowiedz(['ok' => true, 'id' => (int) $db->lastInsertId()]);

        case 'wywiad_raport':
            $u = wymagaj_logowania();
            $q = $db->prepare('SELECT * FROM wywiad_raporty WHERE id = ?');
            $q->execute([(int) ($_GET['id'] ?? 0)]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r || ($r['wlasciciel_uid'] !== (string) $u['id'] && ($u['rola'] ?? '') !== 'mg')) blad('Nie ma takiego raportu w teczce.', 404);
            $rynek = [];
            if (wywiad_etap3() && $r['wlasciciel_uid'] === (string) $u['id']) {
                $q = $db->prepare("SELECT id, cena_kr, wylacznosc, opis, wygasa_s, sprzedano FROM wywiad_oferty WHERE raport_id = ? AND status = 'aktywna' AND wygasa_s > ? LIMIT 1");
                $q->execute([(int) $r['id'], $teraz]);
                $of = $q->fetch(PDO::FETCH_ASSOC);
                $q = $db->prepare('SELECT id, ocena FROM wywiad_zakupy WHERE raport_id = ? AND kupujacy_uid = ?');
                $q->execute([(int) $r['id'], (string) $u['id']]);
                $zk = $q->fetch(PDO::FETCH_ASSOC);
                $rynek = ['sugestia_kr' => wywiad_cena_sugerowana((string) $r['kategoria'], (int) $r['jakosc'], (int) $r['chwila_s']),
                    'oferta' => $of ? ['id' => (int) $of['id'], 'cena_kr' => (int) $of['cena_kr'], 'wylacznosc' => (bool) $of['wylacznosc'], 'opis' => $of['opis'],
                        'wygasa_s' => (int) $of['wygasa_s'], 'sprzedano' => (int) $of['sprzedano']] : null,
                    'zakup' => $zk ? ['id' => (int) $zk['id'], 'ocena' => $zk['ocena'] === null ? null : (int) $zk['ocena']] : null];
            }
            // meta jest dla serwera; w fałszywkach wygląda inaczej, więc gracz rozpoznałby po niej fałszywkę.
            $tresc = json_decode((string) $r['dane'], true) ?: ['wiersze' => [], 'tabele' => []];
            if (($u['rola'] ?? '') !== 'mg') unset($tresc['meta']);
            odpowiedz(['raport' => ['id' => (int) $r['id'], 'cel_typ' => $r['cel_typ'], 'cel_nazwa' => $r['cel_nazwa'], 'kategoria' => $r['kategoria'],
                'kategoria_nazwa' => WYWIAD_KATEGORIE[$r['kategoria']][0] ?? $r['kategoria'], 'jakosc' => (int) $r['jakosc'], 'chwila_s' => (int) $r['chwila_s'],
                'utworzono_s' => (int) $r['utworzono_s'], 'zrodlo' => $r['zrodlo'], 'dane' => $tresc, 'rynek' => $rynek ?: null,
                'mapa_do_s' => $r['kategoria'] === 'szlaki' && ($r['cel_typ'] === 'firma' || str_starts_with((string) $r['cel_id'], 't:'))
                    && ($do = (int) $r['chwila_s'] + TTD_WYWIAD_DNI * 86400) > $teraz ? $do : null]
                + (($u['rola'] ?? '') === 'mg' ? ['falszywy' => (bool) ($r['falszywy'] ?? false)] : [])]);

        case 'wywiad_przekaz':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $q = $db->prepare('SELECT * FROM wywiad_raporty WHERE id = ? AND wlasciciel_uid = ?');
            $q->execute([(int) ($w['id'] ?? 0), (string) $u['id']]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r) blad('Nie ma takiego raportu w teczce.', 404);
            $do = wywiad_konto((string) ($w['uid'] ?? ''));
            if (!$do || $do['id'] === $u['id']) blad('Wybierz odbiorcę.');
            wywiad_raport_kopiuj($r, $do, 'przekaz', (string) $u['id']);
            wywiad_powiadom_uid((string) $do['id'], 'Przekazano ci raport', ($u['postac'] ?? '?') . ' przekazał(a) raport: ' . (WYWIAD_KATEGORIE[$r['kategoria']][0] ?? '') . ' — ' . $r['cel_nazwa'] . '.');
            odpowiedz(['ok' => true]);

        // ---------- rynek raportów (etap 3) ----------
        case 'wywiad_rynek':
            $u = wymagaj_logowania();
            if (!wywiad_etap3()) odpowiedz(['dostepny' => false]);
            $q = $db->prepare("SELECT o.*, r.cel_typ, r.cel_id, r.cel_nazwa, r.kategoria, r.jakosc, r.chwila_s FROM wywiad_oferty o JOIN wywiad_raporty r ON r.id = o.raport_id
                WHERE o.status = 'aktywna' AND o.wygasa_s > ? ORDER BY o.wystawiono_s DESC LIMIT 300");
            $q->execute([$teraz]);
            $oferty = $q->fetchAll(PDO::FETCH_ASSOC);
            $q = $db->prepare('SELECT oferta_id FROM wywiad_zakupy WHERE kupujacy_uid = ?');
            $q->execute([(string) $u['id']]);
            $kupione = array_flip(array_map('intval', $q->fetchAll(PDO::FETCH_COLUMN)));
            $noty = [];
            $widok = function (array $o) use (&$noty, $u, $kupione) {
                $s = (string) $o['sprzedawca_uid'];
                $noty[$s] ??= wywiad_notowanie($s);
                return ['id' => (int) $o['id'], 'cel_typ' => $o['cel_typ'], 'cel_nazwa' => $o['cel_nazwa'], 'kategoria' => $o['kategoria'], 'jakosc' => (int) $o['jakosc'],
                    'chwila_s' => (int) $o['chwila_s'], 'cena_kr' => (int) $o['cena_kr'], 'wylacznosc' => (bool) $o['wylacznosc'], 'opis' => $o['opis'],
                    'wygasa_s' => (int) $o['wygasa_s'], 'sprzedano' => (int) $o['sprzedano'], 'moja' => $s === (string) $u['id'], 'kupiona' => isset($kupione[(int) $o['id']]),
                    // Sprzedawca anonimowy: kupujący widzi tylko jego numer na rynku i notowanie.
                    'sprzedawca' => 'Pośrednik ' . wywiad_pseudonim($s), 'notowanie' => $noty[$s]];
            };
            $q = $db->prepare("SELECT o.*, r.cel_typ, r.cel_id, r.cel_nazwa, r.kategoria, r.jakosc, r.chwila_s FROM wywiad_oferty o JOIN wywiad_raporty r ON r.id = o.raport_id
                WHERE o.sprzedawca_uid = ? ORDER BY o.wystawiono_s DESC LIMIT 50");
            $q->execute([(string) $u['id']]);
            $moje = $q->fetchAll(PDO::FETCH_ASSOC);
            odpowiedz(['dostepny' => true, 'teraz' => $teraz, 'prowizja' => WYWIAD_PROWIZJA, 'oferty' => array_map($widok, $oferty),
                'moje' => array_map(fn($o) => $widok($o) + ['status' => $o['wygasa_s'] <= $teraz && $o['status'] === 'aktywna' ? 'wygasla' : $o['status']], $moje),
                'notowanie' => wywiad_notowanie((string) $u['id'])]);

        case 'wywiad_rynek_wystaw':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap3()) blad('Rynek raportów jeszcze nie działa (SQL 023).', 503);
            $w = wejscie();
            $q = $db->prepare('SELECT * FROM wywiad_raporty WHERE id = ? AND wlasciciel_uid = ?');
            $q->execute([(int) ($w['raport_id'] ?? 0), (string) $u['id']]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r) blad('Nie ma takiego raportu w teczce.', 404);
            $q = $db->prepare("SELECT 1 FROM wywiad_oferty WHERE raport_id = ? AND status = 'aktywna' AND wygasa_s > ?");
            $q->execute([(int) $r['id'], $teraz]);
            if ($q->fetchColumn()) blad('Ten raport już jest wystawiony.');
            $cena = (int) ($w['cena'] ?? 0);
            if ($cena < 50 || $cena > 100000000) blad('Podaj cenę (od 50 kr).');
            $db->prepare('INSERT INTO wywiad_oferty (raport_id, sprzedawca_uid, cena_kr, wylacznosc, opis, wystawiono_s, wygasa_s) VALUES (?,?,?,?,?,?,?)')
                ->execute([(int) $r['id'], (string) $u['id'], $cena, !empty($w['wylacznosc']) ? 1 : 0, mb_substr(trim((string) ($w['opis'] ?? '')), 0, 500), $teraz, $teraz + WYWIAD_OFERTA_S]);
            odpowiedz(['ok' => true, 'id' => (int) $db->lastInsertId()]);

        case 'wywiad_rynek_wycofaj':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $q = $db->prepare("UPDATE wywiad_oferty SET status = 'wycofana' WHERE id = ? AND sprzedawca_uid = ? AND status = 'aktywna'");
            $q->execute([(int) (wejscie()['id'] ?? 0), (string) $u['id']]);
            if ($q->rowCount() !== 1) blad('Nie ma takiej aktywnej oferty.', 404);
            odpowiedz(['ok' => true]);

        case 'wywiad_rynek_kup':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap3()) blad('Rynek raportów jeszcze nie działa (SQL 023).', 503);
            // Jedna transakcja z blokadą oferty: oryginału nie kupią dwie osoby, a opłata nie przejdzie bez raportu.
            $db->beginTransaction();
            try {
            $q = $db->prepare("SELECT r.*, o.id AS oferta_id, o.raport_id, o.sprzedawca_uid, o.cena_kr, o.wylacznosc FROM wywiad_oferty o JOIN wywiad_raporty r ON r.id = o.raport_id
                WHERE o.id = ? AND o.status = 'aktywna' AND o.wygasa_s > ? AND r.wlasciciel_uid = o.sprzedawca_uid FOR UPDATE");
            $q->execute([(int) (wejscie()['id'] ?? 0), $teraz]);
            $o = $q->fetch(PDO::FETCH_ASSOC);
            if (!$o) { $db->rollBack(); blad('Oferta już nieaktualna.', 404); }
            $sprz = (string) $o['sprzedawca_uid'];
            if ($sprz === (string) $u['id']) { $db->rollBack(); blad('To twoja oferta.'); }
            $q = $db->prepare('SELECT 1 FROM wywiad_zakupy WHERE oferta_id = ? AND kupujacy_uid = ?');
            $q->execute([(int) $o['oferta_id'], (string) $u['id']]);
            if ($q->fetchColumn()) { $db->rollBack(); blad('Ten raport masz już w teczce.'); }
            $cena = (int) $o['cena_kr'];
            $netto = (int) floor($cena * (1 - WYWIAD_PROWIZJA));
            $nazwy = bank_wlasciciele();
            $tytul = 'Usługi informacyjne';
            $wynik = bank_zmien(function (&$bank) use ($u, $sprz, $cena, $netto, $nazwy, $tytul) {
                $r = bank_obciaz($bank, (string) $u['id'], $cena, 'Pośrednik (gotówka)', $tytul, $nazwy);
                if ($r === 'ok' && $netto > 0) bank_uznaj($bank, $sprz, $netto, 'Pośrednik (gotówka)', $tytul, $nazwy);
                return $r;
            });
            if ($wynik !== 'ok') { $db->rollBack(); blad('Brakuje środków (' . wy_kr($cena) . ').'); }
            if ((int) $o['wylacznosc']) {
                // Na wyłączność: oryginał zmienia właściciela (planety niejawne maskowane dla kupującego), oferta się zamyka.
                $dane = json_decode((string) $o['dane'], true) ?: [];
                if (function_exists('planety_niewidoczne_dla')) {
                    $nazwy = array_values(array_filter(array_map(fn($p) => (string) $p['nazwa'], planety_niewidoczne_dla($u)), fn($n) => mb_strlen($n) >= 3));
                    $dane = wywiad_ukryj_planety($dane, $nazwy);
                }
                $db->prepare("UPDATE wywiad_raporty SET wlasciciel_uid = ?, zrodlo = 'rynek', przekazal_uid = NULL, dane = ?, utworzono_s = ? WHERE id = ?")
                    ->execute([(string) $u['id'], json_encode($dane, JSON_UNESCAPED_UNICODE), $teraz, (int) $o['raport_id']]);
                $nowyId = (int) $o['raport_id'];
            } else {
                $nowyId = wywiad_raport_kopiuj($o, $u, 'rynek', null);
                $db->prepare('UPDATE wywiad_oferty SET sprzedano = sprzedano + 1 WHERE id = ?')->execute([(int) $o['oferta_id']]);
            }
            $db->prepare('INSERT INTO wywiad_zakupy (oferta_id, kupujacy_uid, sprzedawca_uid, raport_id, cena_kr, chwila_s) VALUES (?,?,?,?,?,?)')
                ->execute([(int) $o['oferta_id'], (string) $u['id'], $sprz, $nowyId, $cena, $teraz]);
            if ((int) $o['wylacznosc']) $db->prepare("UPDATE wywiad_oferty SET status = 'sprzedana', sprzedano = sprzedano + 1 WHERE id = ?")->execute([(int) $o['oferta_id']]);
            // Zlecenia specjalne: kupiony prawdziwy raport jakości 3+ daje dostęp do zlecenia.
            $dane = json_decode((string) $o['dane'], true) ?: [];
            if ($o['kategoria'] === 'zlecenia' && (int) $o['jakosc'] >= 3 && empty($o['falszywy']) && !empty($dane['meta']['dostep_zlecen']) && tabela_sql_dostepna('artefakty_zlecenia_dostep')) {
                $qd = $db->prepare("INSERT IGNORE INTO artefakty_zlecenia_dostep (zlecenie_id, konto_login, zrodlo) VALUES (?, ?, 'wywiad')");
                foreach ($dane['meta']['dostep_zlecen'] as $zid) { try { $qd->execute([(int) $zid, (string) $u['login']]); } catch (Throwable $e) { /* stary ENUM */ } }
            }
            $db->commit();
            } catch (Throwable $e) { if ($db->inTransaction()) $db->rollBack(); throw $e; }
            wywiad_powiadom_uid($sprz, 'Raport sprzedany', (WYWIAD_KATEGORIE[$o['kategoria']][0] ?? '') . ' — ' . $o['cel_nazwa'] . ': ' . wy_kr($netto) . ' po prowizji pośrednika.');
            odpowiedz(['ok' => true, 'raport_id' => $nowyId]);

        case 'wywiad_rynek_ocen':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $w = wejscie();
            $ocena = (int) ($w['ocena'] ?? 0) >= 0 ? 1 : -1;
            $q = $db->prepare('UPDATE wywiad_zakupy SET ocena = ? WHERE id = ? AND kupujacy_uid = ? AND ocena IS NULL');
            $q->execute([$ocena, (int) ($w['id'] ?? 0), (string) $u['id']]);
            if ($q->rowCount() !== 1) blad('Ten zakup już oceniono.');
            odpowiedz(['ok' => true]);

        case 'wywiad_rynek_spreparuj':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap3()) blad('Rynek raportów jeszcze nie działa (SQL 023).', 503);
            $w = wejscie();
            $typ = (string) ($w['cel_typ'] ?? ''); $cid = (string) ($w['cel_id'] ?? '');
            $k = wywiad_kontrola($u, $typ, $cid);
            $cel = $k ? wywiad_cel($typ, $cid) : null;
            if (!$cel) blad('Nie zarządzasz tym celem.', 403);
            $kat = (string) ($w['kategoria'] ?? '');
            if (!isset(WYWIAD_KATEGORIE[$kat]) || !in_array($typ, WYWIAD_KATEGORIE[$kat][1], true)) blad('Tej kategorii nie da się zdobyć o takim celu.');
            $nad = [];
            foreach (array_slice((array) ($w['nadpisania'] ?? []), 0, 40, true) as $e => $v) {
                $v = mb_substr(trim((string) $v), 0, 300);
                if ($v !== '') $nad[mb_substr((string) $e, 0, 160)] = $v;
            }
            $zn = !empty($w['znieksztalc']); $uk = !empty($w['ukryj_tabele']);
            if (!$nad && !$zn && !$uk) blad('Fałszywka musi coś zmieniać: wpisz fałszywe wartości albo zaznacz zniekształcenie liczb lub ukrycie tabel.');
            $cena = (int) ($w['cena'] ?? 0);
            if ($cena < 50 || $cena > 100000000) blad('Podaj cenę (od 50 kr do 100 mln kr).');
            $jak = max(1, min(5, (int) ($w['jakosc'] ?? 4)));
            $falsz = wywiad_falszuj(wywiad_migawka($kat, $cel), ['nadpisania' => json_encode($nad, JSON_UNESCAPED_UNICODE), 'znieksztalc' => $zn ? 1 : 0, 'ukryj_tabele' => $uk ? 1 : 0],
                random_int(1, 0x7ffffffe));
            $rid = wywiad_raport_zapisz((string) $u['id'], null, 'spreparowany', $cel, $kat, $jak, $falsz, null, true);
            $db->prepare('INSERT INTO wywiad_oferty (raport_id, sprzedawca_uid, cena_kr, wylacznosc, opis, wystawiono_s, wygasa_s) VALUES (?,?,?,?,?,?,?)')
                ->execute([$rid, (string) $u['id'], $cena, !empty($w['wylacznosc']) ? 1 : 0, mb_substr(trim((string) ($w['opis'] ?? '')), 0, 500), $teraz, $teraz + WYWIAD_OFERTA_S]);
            odpowiedz(['ok' => true, 'raport_id' => $rid]);

        // ---------- kontrwywiad (etap 2) ----------
        case 'wywiad_kontrwywiad':
            $u = wymagaj_logowania();
            if (!wywiad_etap2()) odpowiedz(['dostepny' => false, 'slady' => wywiad_slady_gracza($u)]);
            $cele = []; $war = []; $arg = [];
            foreach (wywiad_moje_cele($u) as $c) {
                $cel = wywiad_cel($c['typ'], $c['id']);
                if (!$cel) continue;
                $q = $db->prepare('SELECT id, kategoria, poziom, od_s, do_s, znieksztalc, ukryj_tabele, nadpisania, zadzialala, przejrzana FROM wywiad_pulapki WHERE cel_typ = ? AND cel_id = ? AND do_s > ? ORDER BY do_s');
                $q->execute([$c['typ'], $c['id'], $teraz]);
                $cele[] = $c + ['ochrona_bazowa' => wywiad_ochrona_bazowa($cel), 'ochrona' => wywiad_ochrona($cel), 'kupiona' => wywiad_ochrona_kupiona($cel),
                    'pulapki' => array_map(fn($r) => ['id' => (int) $r['id'], 'kategoria' => $r['kategoria'], 'poziom' => (int) $r['poziom'], 'do_s' => (int) $r['do_s'],
                        'znieksztalc' => (bool) $r['znieksztalc'], 'ukryj_tabele' => (bool) $r['ukryj_tabele'], 'nadpisan' => count(json_decode((string) $r['nadpisania'], true) ?: []),
                        'zadzialala' => (int) $r['zadzialala'], 'przejrzana' => (int) $r['przejrzana']], $q->fetchAll(PDO::FETCH_ASSOC))];
                $war[] = '(%1$s_cel_typ = ? AND %1$s_cel_id = ?)'; $arg[] = $c['typ']; $arg[] = $c['id'];
            }
            $nazwy = array_column(uzytkownicy(), 'postac', 'id');
            $celNazwa = array_column($cele, 'nazwa', 'id');
            $zatrzymani = []; $informatorzy = [];
            if ($war) {
                $q = $db->prepare('SELECT s.*, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.stan = \'zatrzymany\' AND (' . sprintf(implode(' OR ', $war), 'zatrzymal') . ')');
                $q->execute($arg);
                foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $zatrzymani[] = ['osoba_id' => (int) $r['osoba_id'], 'imie' => $r['nazwa'], 'cel' => $celNazwa[$r['zatrzymal_cel_id']] ?? '?',
                    'zatrzymany_s' => (int) $r['zatrzymany_s'], 'proba' => (bool) $r['przewerbowanie_proba'], 'koszt_kr' => 5 * (int) $r['stawka_kr_doba'],
                    'siatka' => $nazwy[$r['wlasciciel_uid']] ?? '?', 'eote' => eote_npc_odczytaj((int) $r['osoba_id'])];
                $q = $db->prepare('SELECT s.osoba_id, s.wlasciciel_uid, s.stan, s.podwojny_cel_id, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.stan <> \'zwolniony\' AND (' . sprintf(implode(' OR ', $war), 'podwojny') . ')');
                $q->execute($arg);
                foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) $informatorzy[] = ['imie' => $r['nazwa'], 'siatka' => $nazwy[$r['wlasciciel_uid']] ?? '?', 'stan' => $r['stan'],
                    'dla' => $celNazwa[$r['podwojny_cel_id']] ?? '?'];
            }
            odpowiedz(['dostepny' => true, 'teraz' => $teraz, 'cele' => $cele, 'zatrzymani' => $zatrzymani, 'informatorzy' => $informatorzy, 'slady' => wywiad_slady_gracza($u),
                'cennik' => ['ochrona' => WYWIAD_OCHRONA_CENA, 'pulapka' => WYWIAD_PULAPKA_CENA, 'dni' => WYWIAD_OKRESY_DNI]]);

        case 'wywiad_ochrona_kup':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap2()) blad('Kontrwywiad jeszcze nie działa (SQL 022).', 503);
            $w = wejscie();
            $typ = (string) ($w['cel_typ'] ?? ''); $cid = (string) ($w['cel_id'] ?? '');
            $k = wywiad_kontrola($u, $typ, $cid);
            $cel = $k ? wywiad_cel($typ, $cid) : null;
            if (!$cel) blad('Nie zarządzasz tym celem.', 403);
            $plus = max(1, min(2, (int) ($w['plus'] ?? 1)));
            $dni = in_array((int) ($w['dni'] ?? 0), WYWIAD_OKRESY_DNI, true) ? (int) $w['dni'] : 7;
            $koszt = (WYWIAD_OCHRONA_CENA[$typ] ?? 1000) * $plus * $plus * $dni;
            wywiad_pobierz($u, $k['rachunek'], $koszt, "Ochrona +{$plus} na {$dni} dób: " . $cel['nazwa']);
            $db->prepare('INSERT INTO wywiad_ochrona_kupiona (cel_typ, cel_id, plus, od_s, do_s, koszt_kr, oplacil_uid) VALUES (?,?,?,?,?,?,?)')
                ->execute([$typ, $cid, $plus, $teraz, $teraz + $dni * 86400, $koszt, (string) $u['id']]);
            odpowiedz(['ok' => true, 'koszt_kr' => $koszt]);

        case 'wywiad_pulapka_wzor':
        case 'wywiad_pulapka_ustaw':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap2()) blad('Kontrwywiad jeszcze nie działa (SQL 022).', 503);
            $w = wejscie();
            $typ = (string) ($w['cel_typ'] ?? ''); $cid = (string) ($w['cel_id'] ?? '');
            $k = wywiad_kontrola($u, $typ, $cid);
            $cel = $k ? wywiad_cel($typ, $cid) : null;
            if (!$cel) blad('Nie zarządzasz tym celem.', 403);
            $kat = (string) ($w['kategoria'] ?? '');
            if (!isset(WYWIAD_KATEGORIE[$kat]) || !in_array($typ, WYWIAD_KATEGORIE[$kat][1], true)) blad('Tej kategorii nie da się zdobyć o takim celu.');
            if ($akcja === 'wywiad_pulapka_wzor') {
                // Własne dane celu — punkt wyjścia do fałszywki.
                $m = wywiad_migawka($kat, $cel);
                odpowiedz(['wiersze' => array_map(fn($x) => ['e' => $x['e'], 'w' => is_int($x['w']) || is_float($x['w']) ? number_format((float) $x['w'], 0, ',', ' ') : (string) $x['w'], 'n' => $x['n']], $m['wiersze']),
                    'tabele' => array_map(fn($t) => $t['t'], $m['tabele'])]);
            }
            $poziom = max(1, min(3, (int) ($w['poziom'] ?? 1)));
            $dni = in_array((int) ($w['dni'] ?? 0), WYWIAD_OKRESY_DNI, true) ? (int) $w['dni'] : 7;
            $nad = [];
            foreach (array_slice((array) ($w['nadpisania'] ?? []), 0, 40, true) as $e => $v) {
                $v = mb_substr(trim((string) $v), 0, 300);
                if ($v !== '') $nad[mb_substr((string) $e, 0, 160)] = $v;
            }
            $zn = !empty($w['znieksztalc']); $uk = !empty($w['ukryj_tabele']);
            if (!$nad && !$zn && !$uk) blad('Fałszywka musi coś zmieniać: wpisz fałszywe wartości albo zaznacz zniekształcenie liczb lub ukrycie tabel.');
            $koszt = WYWIAD_PULAPKA_CENA[$poziom] * $dni;
            wywiad_pobierz($u, $k['rachunek'], $koszt, 'Dezinformacja (' . WYWIAD_KATEGORIE[$kat][0] . "), {$dni} dób: " . $cel['nazwa']);
            $db->prepare('INSERT INTO wywiad_pulapki (cel_typ, cel_id, kategoria, poziom, nadpisania, znieksztalc, ukryj_tabele, od_s, do_s, koszt_kr, autor_uid) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
                ->execute([$typ, $cid, $kat, $poziom, json_encode($nad, JSON_UNESCAPED_UNICODE), $zn ? 1 : 0, $uk ? 1 : 0, $teraz, $teraz + $dni * 86400, $koszt, (string) $u['id']]);
            odpowiedz(['ok' => true, 'koszt_kr' => $koszt]);

        case 'wywiad_pulapka_usun':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $pid = (int) (wejscie()['id'] ?? 0);
            $q = $db->prepare('SELECT cel_typ, cel_id FROM wywiad_pulapki WHERE id = ?');
            $q->execute([$pid]);
            $r = $q->fetch(PDO::FETCH_ASSOC);
            if (!$r || !wywiad_kontrola($u, (string) $r['cel_typ'], (string) $r['cel_id'])) blad('Nie ma takiej fałszywki.', 404);
            $db->prepare('UPDATE wywiad_pulapki SET do_s = LEAST(do_s, ?) WHERE id = ?')->execute([$teraz, $pid]);
            odpowiedz(['ok' => true]);

        case 'wywiad_zatrzymany':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            if (!wywiad_etap2()) blad('Kontrwywiad jeszcze nie działa (SQL 022).', 503);
            $w = wejscie();
            $q = $db->prepare("SELECT s.*, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.osoba_id = ? AND s.stan = 'zatrzymany'");
            $q->execute([(int) ($w['osoba_id'] ?? 0)]);
            $s = $q->fetch(PDO::FETCH_ASSOC);
            $k = $s ? wywiad_kontrola($u, (string) $s['zatrzymal_cel_typ'], (string) $s['zatrzymal_cel_id']) : null;
            if (!$k) blad('Nie przetrzymujesz tej osoby.', 404);
            $uwolnij = function (?array $podw) use ($db, $s) {
                $db->prepare("UPDATE wywiad_szpiedzy SET stan = 'wolny', zatrzymal_cel_typ = NULL, zatrzymal_cel_id = NULL, zatrzymany_s = NULL, podwojny_cel_typ = COALESCE(?, podwojny_cel_typ), podwojny_cel_id = COALESCE(?, podwojny_cel_id) WHERE osoba_id = ?")
                    ->execute([$podw[0] ?? null, $podw[1] ?? null, (int) $s['osoba_id']]);
                $db->prepare("UPDATE osoby SET stan = 'zdrowy' WHERE podmiot_id = ?")->execute([(int) $s['osoba_id']]);
                // Mocodawca dostaje ten sam komunikat przy wypuszczeniu i przy przewerbowaniu — nie wie, kogo odzyskał.
                wywiad_powiadom_uid((string) $s['wlasciciel_uid'], 'Szpieg wrócił', $s['nazwa'] . ' wrócił(a) do siatki — cel go wypuścił. Jest spalony u tego celu.');
            };
            if (($w['decyzja'] ?? '') === 'wypusc') { $uwolnij(null); odpowiedz(['ok' => true, 'komunikat' => $s['nazwa'] . ' wypuszczony.']); }
            if (($w['decyzja'] ?? '') !== 'przewerbuj') blad('Nieznana decyzja.');
            if ((int) $s['przewerbowanie_proba']) blad('Próba przewerbowania już była. Ten ktoś nie zmieni zdania.');
            wywiad_pobierz($u, $k['rachunek'], 5 * (int) $s['stawka_kr_doba'], 'Usługi doradcze');
            $q = $db->prepare("SELECT wartosc FROM osoby_statystyki WHERE osoba_id = ? AND cecha = 'lojalnosc'");
            $q->execute([(int) $s['osoba_id']]);
            $loj = (int) ($q->fetchColumn() ?: 5);
            if (random_int(1, 100) <= (10 - $loj) * 10) {
                $uwolnij([(string) $s['zatrzymal_cel_typ'], (string) $s['zatrzymal_cel_id']]);
                wywiad_slad_dodaj((string) $s['zatrzymal_cel_typ'], (string) $s['zatrzymal_cel_id'], null, $teraz, 'przewerbowanie', null,
                    $s['nazwa'] . ' przyjął(-ęła) ofertę i wraca do swojej siatki jako nasz agent. Zamelduje o każdym zleceniu.', $s['nazwa'], null, 'Agent przewerbowany');
                odpowiedz(['ok' => true, 'sukces' => true, 'komunikat' => $s['nazwa'] . ' przyjmuje ofertę. Od teraz melduje o każdym zleceniu swojego mocodawcy.']);
            }
            $db->prepare('UPDATE wywiad_szpiedzy SET przewerbowanie_proba = 1 WHERE osoba_id = ?')->execute([(int) $s['osoba_id']]);
            odpowiedz(['ok' => true, 'sukces' => false, 'komunikat' => $s['nazwa'] . ' odmawia. Lojalność wobec mocodawcy okazała się silniejsza.']);

        case 'wywiad_wykup':
            if (!$post) blad('Zła metoda.', 405);
            $u = wymagaj_logowania();
            $q = $db->prepare("SELECT s.*, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id WHERE s.osoba_id = ? AND s.wlasciciel_uid = ? AND s.stan = 'zatrzymany'");
            $q->execute([(int) (wejscie()['osoba_id'] ?? 0), (string) $u['id']]);
            $s = $q->fetch(PDO::FETCH_ASSOC);
            if (!$s) blad('Ta osoba nie jest zatrzymana albo nie należy do twojej siatki.', 404);
            $kaucja = 10 * (int) $s['stawka_kr_doba'];
            $nazwy = bank_wlasciciele();
            $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, (string) $u['id'], $kaucja, 'Kaucja (gotówka)', 'Kaucja: ' . $s['nazwa'], $nazwy));
            if ($wynik !== 'ok') blad('Brakuje środków na kaucję (' . wy_kr($kaucja) . ').');
            $db->prepare("UPDATE wywiad_szpiedzy SET stan = 'wolny'" . (wywiad_etap2() ? ', zatrzymal_cel_typ = NULL, zatrzymal_cel_id = NULL, zatrzymany_s = NULL' : '') . ' WHERE osoba_id = ?')->execute([(int) $s['osoba_id']]);
            $db->prepare("UPDATE osoby SET stan = 'zdrowy' WHERE podmiot_id = ?")->execute([(int) $s['osoba_id']]);
            if (wywiad_etap2() && $s['zatrzymal_cel_id']) wywiad_slad_dodaj((string) $s['zatrzymal_cel_typ'], (string) $s['zatrzymal_cel_id'], null, $teraz, 'slad', null,
                'Zatrzymany szpieg ' . $s['nazwa'] . ' wyszedł za kaucją, zanim zdecydowano o jego losie.', $s['nazwa'], null, 'Szpieg wyszedł za kaucją');
            odpowiedz(['ok' => true, 'siatka' => wywiad_szpiedzy_gracza((string) $u['id'])]);

        // ---------- MG ----------
        case 'mg_wywiad':
            wymagaj_mg();
            $m = $db->query('SELECT * FROM wywiad_misje ORDER BY (status = \'oczekuje_mg\') DESC, start_s DESC LIMIT 150')->fetchAll(PDO::FETCH_ASSOC);
            $nazwy = array_column(uzytkownicy(), 'postac', 'id');
            $sz = $db->query('SELECT s.*, p.nazwa FROM wywiad_szpiedzy s JOIN podmioty p ON p.id = s.osoba_id ORDER BY s.zatrudniono_s DESC LIMIT 200')->fetchAll(PDO::FETCH_ASSOC);
            $uk = [];
            if ($sz) {
                $ids = implode(',', array_map(fn($r) => (int) $r['osoba_id'], $sz));
                foreach ($db->query("SELECT osoba_id, cecha, wartosc FROM osoby_statystyki WHERE osoba_id IN ($ids)")->fetchAll(PDO::FETCH_ASSOC) as $r) $uk[(int) $r['osoba_id']][$r['cecha']] = (int) $r['wartosc'];
            }
            odpowiedz(['teraz' => $teraz, 'misje' => array_map(fn($x) => wywiad_misja_widok($x, true, $teraz) + ['zleceniodawca' => $nazwy[$x['zleceniodawca_uid']] ?? '?'], $m),
                'szpiedzy' => array_map(fn($r) => ['osoba_id' => (int) $r['osoba_id'], 'imie' => $r['nazwa'], 'wlasciciel' => $nazwy[$r['wlasciciel_uid']] ?? '?', 'planeta' => $r['planeta'],
                    'stan' => $r['stan'], 'stawka_kr_doba' => (int) $r['stawka_kr_doba'], 'misje_udane' => (int) $r['misje_udane'], 'ukryte' => $uk[(int) $r['osoba_id']] ?? [],
                    'zatrzymal' => !empty($r['zatrzymal_cel_id']) ? $r['zatrzymal_cel_typ'] . ' ' . $r['zatrzymal_cel_id'] : null,
                    'podwojny' => !empty($r['podwojny_cel_id']) ? $r['podwojny_cel_typ'] . ' ' . $r['podwojny_cel_id'] : null], $sz),
                'ochrona' => $db->query('SELECT * FROM wywiad_ochrona ORDER BY cel_typ, cel_id')->fetchAll(PDO::FETCH_ASSOC),
                'kupione' => wywiad_etap2() ? $db->query("SELECT cel_typ, cel_id, plus, do_s, koszt_kr FROM wywiad_ochrona_kupiona WHERE do_s > {$teraz} ORDER BY do_s")->fetchAll(PDO::FETCH_ASSOC) : [],
                'pulapki' => wywiad_etap2() ? $db->query("SELECT id, cel_typ, cel_id, kategoria, poziom, nadpisania, znieksztalc, ukryj_tabele, do_s, zadzialala, przejrzana FROM wywiad_pulapki WHERE do_s > {$teraz} ORDER BY do_s")->fetchAll(PDO::FETCH_ASSOC) : [],
                'rynek' => wywiad_etap3() ? array_map(fn($o) => ['id' => (int) $o['id'], 'sprzedawca' => $nazwy[$o['sprzedawca_uid']] ?? '?', 'cel_nazwa' => $o['cel_nazwa'],
                    'kategoria' => $o['kategoria'], 'jakosc' => (int) $o['jakosc'], 'cena_kr' => (int) $o['cena_kr'], 'sprzedano' => (int) $o['sprzedano'],
                    'falszywy' => (bool) $o['falszywy'], 'zrodlo' => $o['zrodlo'], 'raport_id' => (int) $o['raport_id']],
                    $db->query("SELECT o.id, o.sprzedawca_uid, o.cena_kr, o.sprzedano, o.raport_id, r.cel_nazwa, r.kategoria, r.jakosc, r.falszywy, r.zrodlo FROM wywiad_oferty o
                        JOIN wywiad_raporty r ON r.id = o.raport_id WHERE o.status = 'aktywna' AND o.wygasa_s > {$teraz} ORDER BY o.wystawiono_s DESC LIMIT 200")->fetchAll(PDO::FETCH_ASSOC)) : [],
                'gracze' => array_values(array_map(fn($x) => ['id' => $x['id'], 'nazwa' => $x['postac'] ?? $x['login']], array_filter(uzytkownicy(), fn($x) => ($x['rola'] ?? '') !== 'mg')))]);

        case 'mg_wywiad_zamknij':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $q = $db->prepare("SELECT * FROM wywiad_misje WHERE id = ? AND status IN ('oczekuje_mg','w_toku')");
            $q->execute([(int) ($w['id'] ?? 0)]);
            $m = $q->fetch(PDO::FETCH_ASSOC);
            if (!$m) blad('Nie ma takiej otwartej misji.', 404);
            $wynik = in_array($w['wynik'] ?? '', ['sukces', 'porazka', 'spalony', 'zatrzymany'], true) ? (string) $w['wynik'] : 'sukces';
            $jak = max(1, min(5, (int) ($w['jakosc'] ?? 3)));
            $slad = in_array($w['slad'] ?? '', ['slad', 'proba', 'zatrzymanie', 'ujawnienie'], true) ? (string) $w['slad'] : null;
            $plan = json_decode((string) $m['plan'], true) ?: [];
            $plan['slad'] = $slad;
            $plan['kategoria_dod'] = false;
            $cel = wywiad_cel((string) $m['cel_typ'], (string) $m['cel_id']);
            $mig = $cel && $wynik === 'sukces' ? json_encode(wywiad_migawka_misji($m, $cel, $plan), JSON_UNESCAPED_UNICODE) : $m['migawka'];
            $db->prepare("UPDATE wywiad_misje SET status = 'w_toku', wynik = ?, jakosc = ?, plan = ?, migawka = ?, koniec_s = ?, pozyskanie_s = COALESCE(pozyskanie_s, ?) WHERE id = ?")
                ->execute([$wynik, $wynik === 'sukces' ? $jak : null, json_encode($plan, JSON_UNESCAPED_UNICODE), $mig, $teraz, $teraz, (int) $m['id']]);
            $q = $db->prepare('SELECT * FROM wywiad_misje WHERE id = ?'); $q->execute([(int) $m['id']]);
            wywiad_rozlicz_misje($q->fetch(PDO::FETCH_ASSOC), $teraz);
            odpowiedz(['ok' => true]);

        case 'mg_wywiad_anuluj':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $id = (int) (wejscie()['id'] ?? 0);
            $q = $db->prepare('SELECT szpieg_osoba_id, zleceniodawca_uid, cel_nazwa FROM wywiad_misje WHERE id = ? AND status IN (\'w_toku\',\'oczekuje_mg\')');
            $q->execute([$id]);
            $m = $q->fetch(PDO::FETCH_ASSOC);
            if (!$m) blad('Nie ma takiej otwartej misji.', 404);
            $db->prepare("UPDATE wywiad_misje SET status = 'anulowana' WHERE id = ?")->execute([$id]);
            if ($m['szpieg_osoba_id']) $db->prepare("UPDATE wywiad_szpiedzy SET stan = 'wolny' WHERE osoba_id = ? AND stan = 'w_misji'")->execute([(int) $m['szpieg_osoba_id']]);
            wywiad_powiadom_uid((string) $m['zleceniodawca_uid'], 'Misja odwołana', 'Misja przeciw celowi ' . $m['cel_nazwa'] . ' została odwołana.');
            odpowiedz(['ok' => true]);

        case 'mg_wywiad_raport':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $do = wywiad_konto((string) ($w['uid'] ?? ''));
            if (!$do) blad('Wybierz gracza.');
            $typ = (string) ($w['cel_typ'] ?? '');
            $cel = isset(WYWIAD_CELE_NAZWY[$typ]) ? wywiad_cel($typ, (string) ($w['cel_id'] ?? '')) : null;
            if (!$cel) blad('Nie ma takiego celu.', 404);
            $kat = (string) ($w['kategoria'] ?? '');
            if (!isset(WYWIAD_KATEGORIE[$kat]) || !in_array($cel['typ'], WYWIAD_KATEGORIE[$kat][1], true)) blad('Tej kategorii nie da się zdobyć o takim celu.');
            $id = wywiad_raport_zapisz((string) $do['id'], null, 'mg', $cel, $kat, max(1, min(5, (int) ($w['jakosc'] ?? 3))), wywiad_migawka($kat, $cel));
            wywiad_powiadom_uid((string) $do['id'], 'Nowy raport w teczce', WYWIAD_KATEGORIE[$kat][0] . ' — ' . $cel['nazwa'] . '.');
            odpowiedz(['ok' => true, 'id' => $id]);

        case 'mg_wywiad_ochrona':
            if (!$post) blad('Zła metoda.', 405);
            wymagaj_mg();
            $w = wejscie();
            $typ = (string) ($w['cel_typ'] ?? '');
            $cel = isset(WYWIAD_CELE_NAZWY[$typ]) ? wywiad_cel($typ, (string) ($w['cel_id'] ?? '')) : null;
            if (!$cel) blad('Nie ma takiego celu.', 404);
            $poziom = (int) ($w['poziom'] ?? 0);
            if ($poziom < 1) $db->prepare('DELETE FROM wywiad_ochrona WHERE cel_typ = ? AND cel_id = ?')->execute([$cel['typ'], $cel['id']]);
            else $db->prepare('INSERT INTO wywiad_ochrona (cel_typ, cel_id, poziom, uwagi) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE poziom = VALUES(poziom), uwagi = VALUES(uwagi)')
                ->execute([$cel['typ'], $cel['id'], min(5, $poziom), mb_substr(trim((string) ($w['uwagi'] ?? '')), 0, 500)]);
            odpowiedz(['ok' => true]);
    }
}
