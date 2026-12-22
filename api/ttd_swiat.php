<?php
// FLOTA ŚWIATA: ograniczona liczba statków, stocznie, rynek statków, budżety NPC i kapitanowie z własnymi statkami.
//
// Po wojnie brakuje statków. Galaktyka potrzebuje TTD_FLOTA_POTRZEBA jednostek przewozowych, a na starcie (rok 0) ma ich
// ok. 20%. Wszystko inne wynika z tego jednego udziału (ttd_zaspokojenie):
//   • różnice cen towarów między planetami są większe, gdy nie ma czym wozić (ttd_niedobor_marza, używa jej ttd_rynek_ceny);
//   • statki są drogie i tanieją, gdy stocznie zbudują ich więcej (ttd_wsk_cen_statkow);
//   • stałe linie dostaw NPC wożą tylko taką część rozkładu, na jaką starcza statków (publ_dostawy).
// Nowe statki pochodzą wyłącznie ze stoczni. Metal dowieziony na planetę stoczni przyspiesza budowę do trzech razy.
// Spółki NPC i kapitanowie mają własne budżety: kupują ładunek i statki tylko za to, co zarobili. Ich kursy zmieniają zapasy
// na rynkach tak samo jak kursy graczy.
//
// Stan w dokumencie 'ttd_swiat' (tabele ttd_swiat, ttd_stocznie*, ttd_wlasciciele*, ttd_rynek_statkow, ttd_historia*). Tworzy się sam przy pierwszym rozliczeniu.
//   wl:  właściciel => ['kasa', 'statki' => [...]]; klucz to symbol spółki albo 'k:<nr>' (kapitan: imie, rangi, najem)
//   st:  stocznia => ['metal' => t, 'zbudowano' => n, 'budowa' => [...], 'kolejka' => [...]]
//   rynek: statki na sprzedaż [['klasa', 'st', 'od'], ...]

declare(strict_types=1);

const TTD_FLOTA_POTRZEBA = 400;
const TTD_FLOTA_WAGA = ['lekki' => 1, 'sredni' => 3, 'ciezki' => 8];
// Pochylnie: tyle statków stocznia buduje naraz.
const TTD_POCHYLNIE = ['Kuat' => 4, 'Corellia' => 4, 'Fondor' => 3, 'Sluis Van' => 2, 'Rendili' => 2, 'Bilbringi' => 2,
    'Balmorra' => 1, 'Eriadu' => 1, 'Lothal' => 1, 'Coruscant' => 1, 'Nubia' => 1, 'Sullust' => 1];
// Towary dla stoczni: ile ton durastali zastępuje tona towaru.
const TTD_METALE = ['durastal' => 1.0, 'komponenty_stoczniowe' => 3.0, 'czesci_hipernapedu' => 5.0, 'metale_rzadkie' => 2.0, 'karwanium' => 1.5, 'meleenium' => 1.5,
    'zersium' => 1.5, 'neutronium' => 1.5, 'bronzium' => 1.5, 'czesci_uzywane' => 1.0, 'lommit' => 0.4, 'zlom_przemyslowy' => 0.3, 'ruda_zelaza' => 0.2];
const TTD_METAL_POCHYLNIA = 1500;     // zapas na pochylnię, przy którym stocznia pracuje pełną parą
const TTD_METAL_OD_NPC = 0.02;        // spółki wożą metal głównie własnym odbiorcom: do magazynu stoczni trafia 2%
const TTD_NPC_KURSOW_NA_RAZ = 12;     // tyle kursów NPC rozlicza jedno żądanie
const TTD_NPC_ZALEGLOSC_S = 259200;   // starsze kursy NPC rozliczają się bez ruszania rynków (zapas i tak by wygasł)
const TTD_SKUP_UDZIAL = 0.7;          // stocznia odkupuje statek za tyle jego ceny; mniej niż najtańszy zakup (0,75 × 0,95)
const TTD_NAJEM_ZALICZKA_DNI = 3;

// ---------- stan ----------

function ttd_swiat(bool $odNowa = false): ?array
{
    static $w = [];
    $k = instancja_kod() ?? '';
    if ($odNowa) unset($w[$k]);
    if (!array_key_exists($k, $w)) {
        try { $d = wczytaj('ttd_swiat', []); } catch (Throwable $e) { $d = []; }
        $w[$k] = empty($d['wl']) ? null : $d;
    }
    return $w[$k];
}

function ttd_swiat_zmien(callable $fn)
{
    try {
        return zmien('ttd_swiat', $fn, []);
    } finally {
        ttd_swiat(true);
    }
}

function ttd_flota_waga(?string $klasa): int
{
    return TTD_FLOTA_WAGA[ttd_klasy()[$klasa ?? '']['typ'] ?? 'lekki'] ?? 1;
}

// Część potrzeb galaktyki, na którą starcza statków (0–1,5). Statki graczy też się liczą ('gracze' odświeża krok dobowy).
function ttd_zaspokojenie(?array $d = null): float
{
    $d ??= ttd_swiat();
    if (!$d) return ttd_flota_start();
    $moc = (float) ($d['gracze'] ?? 0);
    foreach ($d['wl'] as $w) foreach ($w['statki'] as $s) $moc += ttd_flota_waga($s['klasa']);
    return min(1.5, $moc / TTD_FLOTA_POTRZEBA);
}

// Udział na początku biegu świata: rok 0 (zaraz po wojnie) 20%, potem gospodarka jest coraz lepiej zaopatrzona.
function ttd_flota_start(): float
{
    return min(0.9, 0.2 + 0.14 * max(0, ttd_rok()));
}

function ttd_niedobor(): float
{
    static $w = [];
    $k = instancja_kod() ?? '';
    return $w[$k] ??= max(0.0, 1 - ttd_zaspokojenie());
}

// Mnożnik różnic cen: 1 przy pełnej flocie, 1,64 zaraz po wojnie.
function ttd_niedobor_marza(): float
{
    return 1 + 0.8 * ttd_niedobor();
}

function ttd_wsk_cen_statkow(?array $d = null): float
{
    return round(0.9 + 1.3 * max(0.0, 1 - ttd_zaspokojenie($d)), 3);
}

// Cena klasy w stoczni teraz: katalogowa × stocznia × niedobór statków; niesprzedane sztuki w tej stoczni obniżają ją po 4%.
function ttd_cena_rynkowa(string $kod, string $stocznia, ?array $d = null): ?int
{
    $k = ttd_klasy()[$kod] ?? null;
    if (!isset($k['stocznie'][$stocznia])) return null;
    $d ??= ttd_swiat();
    $ile = 0;
    foreach ($d['rynek'] ?? [] as $o) if ($o['st'] === $stocznia && $o['klasa'] === $kod) $ile++;
    $m = max(0.75, ttd_wsk_cen_statkow($d) * (1 - 0.04 * min(5, max(0, $ile - 1))));
    return (int) (round($k['cena_kr'] * $k['stocznie'][$stocznia] * $m / 1000) * 1000);
}

// ---------- stocznie ----------

function ttd_metal_statku(string $kod): float
{
    return ttd_klasy()[$kod]['cena_kr'] / 250;
}

// Dni budowy przy tempie 1: YT-1300 8, Wayfarer 11, statek za 10 mln 64, za 30 mln 104.
function ttd_dni_budowy(string $kod): float
{
    return 8 * (ttd_klasy()[$kod]['cena_kr'] / 100000) ** 0.45;
}

// Tempo: rozruch po wojnie (0,35 → 1 po 25 zbudowanych statkach) i rozwój planety. Metal z dostaw dokłada do dwóch razy tyle.
function ttd_tempo_stoczni(string $st, array $s): array
{
    $baza = (0.35 + 0.65 * min(1, $s['zbudowano'] / 25)) * (1 + ttd_rozwoj($st));
    $pelny = TTD_METAL_POCHYLNIA * TTD_POCHYLNIE[$st];
    return ['baza' => $baza, 'metal' => 2 * $baza * min(1, $s['metal'] / $pelny), 'metal_pelny' => $pelny];
}

// Dostawa na planetę (gracz albo NPC): metal trafia do magazynu stoczni, najwyżej 10 pełnych zapasów.
function ttd_dostawa_dla_stoczni(string $planeta, string $towar, float $ilosc, ?array &$d = null): void
{
    if ($ilosc <= 0 || !isset(TTD_METALE[$towar], TTD_POCHYLNIE[$planeta])) return;
    $dodaj = function (&$x) use ($planeta, $towar, $ilosc) {
        if (!isset($x['st'][$planeta])) return;
        $maks = 10 * TTD_METAL_POCHYLNIA * TTD_POCHYLNIE[$planeta];
        $x['st'][$planeta]['metal'] = round(min($maks, $x['st'][$planeta]['metal'] + $ilosc * TTD_METALE[$towar]), 1);
        foreach (ttd_wlasciciele_stoczni($planeta) as $sym => $u) ttd_obrot($x, $sym, 'm', $u * $ilosc * TTD_METALE[$towar], czas_teraz());
    };
    if ($d !== null) $dodaj($d);
    elseif (ttd_swiat()) ttd_swiat_zmien($dodaj);
}

// Stocznia bez zapasu metalu płaci za niego więcej: do 0,6 marży ponad zwykłą cenę planety.
function ttd_premia_stoczni(string $planeta, string $towar): float
{
    if (!isset(TTD_METALE[$towar], TTD_POCHYLNIE[$planeta]) || !($d = ttd_swiat())) return 0.0;
    return 0.6 * max(0.0, 1 - ($d['st'][$planeta]['metal'] ?? 0) / (TTD_METAL_POCHYLNIA * TTD_POCHYLNIE[$planeta]));
}

// Co stocznia zaczyna budować bez zamówienia: statek, na który stać kogoś z NPC; droższe trochę rzadziej.
function ttd_klasa_na_sprzedaz(array $d, string $st, int $t): ?string
{
    $budzet = 0.0;
    foreach ($d['wl'] as $w) $budzet = max($budzet, (float) $w['kasa']);
    $budzet = max($budzet * 1.2, 500000);
    $rok = (int) date('Y', $t) - 2010;
    $lista = [];
    $suma = 0.0;
    foreach (ttd_klasy() as $kod => $k) {
        if (!isset($k['stocznie'][$st]) || !empty($k['wycofany']) || $k['od_roku'] > $rok || (ttd_cena_rynkowa($kod, $st, $d) ?? INF) > $budzet) continue;
        $lista[$kod] = ($k['kategorie'] === null ? 1 : 0.4) / max(0.5, ($k['cena_kr'] / 100000) ** 0.1);
        $suma += $lista[$kod];
    }
    $x = crc32("budowa|$st|$t|" . count($d['rynek'])) % 10000 / 10000 * $suma;
    foreach ($lista as $kod => $w) if (($x -= $w) <= 0) return (string) $kod;
    return $lista ? (string) array_key_first($lista) : null;
}

// Doba świata w stoczniach. Zwraca gotowe statki zamówione przez firmy graczy.
function ttd_stocznie_doba(array &$d, int $t): array
{
    $gotowe = [];
    $budujNaZapas = ttd_zaspokojenie($d) < 1.05;
    foreach ($d['st'] as $st => &$s) {
        $naPlacu = count(array_filter($d['rynek'], fn($o) => $o['st'] === $st));
        while (count($s['budowa']) < TTD_POCHYLNIE[$st]) {
            if ($s['kolejka']) { $s['budowa'][] = array_shift($s['kolejka']) + ['postep' => 0.0]; continue; }
            $kod = $budujNaZapas && $naPlacu < 2 + TTD_POCHYLNIE[$st] ? ttd_klasa_na_sprzedaz($d, $st, $t + count($s['budowa'])) : null;
            if ($kod === null) break;
            $s['budowa'][] = ['klasa' => $kod, 'postep' => 0.0];
        }
        $tempo = ttd_tempo_stoczni($st, $s);
        foreach ($s['budowa'] as $i => &$b) {
            $dni = ttd_dni_budowy($b['klasa']);
            $zMetalu = min($tempo['metal'] / $dni, $s['metal'] / ttd_metal_statku($b['klasa']));
            $s['metal'] = round(max(0, $s['metal'] - $zMetalu * ttd_metal_statku($b['klasa'])), 1);
            $b['postep'] = round($b['postep'] + $tempo['baza'] / $dni + $zMetalu, 4);
            if ($b['postep'] < 1) continue;
            $s['zbudowano']++;
            if (!empty($b['firma'])) $gotowe[] = $b + ['st' => $st];
            else $d['rynek'][] = ['klasa' => $b['klasa'], 'st' => $st, 'od' => $t];
            unset($s['budowa'][$i]);
        }
        unset($b);
        $s['budowa'] = array_values($s['budowa']);
    }
    unset($s);
    return $gotowe;
}

// Ile dni zajmie statek zamówiony teraz (przy obecnym tempie i zapasie metalu).
function ttd_dni_zamowienia(array $d, string $st, string $kod): int
{
    $s = $d['st'][$st];
    $t = ttd_tempo_stoczni($st, $s);
    $tempo = max(0.05, $t['baza'] + $t['metal']);
    foreach ($s['budowa'] as $b) if ($b['klasa'] === $kod && empty($b['firma'])) return (int) ceil((1 - $b['postep']) * ttd_dni_budowy($kod) / $tempo);
    $wolne = array_map(fn($b) => (1 - $b['postep']) * ttd_dni_budowy($b['klasa']) / $tempo, $s['budowa']);
    while (count($wolne) < TTD_POCHYLNIE[$st]) $wolne[] = 0.0;
    foreach ($s['kolejka'] as $b) { sort($wolne); $wolne[0] += ttd_dni_budowy($b['klasa']) / $tempo; }
    return (int) ceil(min($wolne) + ttd_dni_budowy($kod) / $tempo);
}

// ---------- NPC: właściciele, budżety, zakupy ----------

function ttd_statek_npc(array &$d, string $kod, string $planeta): array
{
    $d['nr'] = ($d['nr'] ?? 0) + 1;
    return ['id' => 'n' . $d['nr'], 'klasa' => $kod, 'planeta' => $planeta, 'kurs' => null, 'czeka_s' => 0];
}

function ttd_kapitan_nowy(array &$d, array $statek, int $kasa): void
{
    $d['nrk'] = ($d['nrk'] ?? 0) + 1;
    $h = crc32('armator|' . $d['nrk'] . '|' . $d['start_s']);
    $imiona = ['Dash', 'Salla', 'Roark', 'Mirax', 'Corso', 'Ahlin', 'Tobb', 'Zevra', 'Garm', 'Ines', 'Platt', 'Vilim', 'Sefla', 'Jarik', 'Nadra', 'Booster', 'Hask', 'Orla', 'Quill', 'Danni', 'Merrik', 'Yssa'];
    $nazwiska = ['Keel', 'Garnet', 'Okeefe', 'Trell', 'Vantai', 'Solusar', 'Durane', 'Harkness', 'Pell', 'Rendar-Vos', 'Tarkon', 'Olin', 'Brisk', 'Sarn', 'Kessler', 'Dorn', 'Maliss', 'Ferro', 'Zand'];
    $rangi = ['astronawigacja' => 1 + $h % 3, 'pilotaz_kosm' => 1 + ($h >> 3) % 3];
    $rangi[['przywodztwo', 'negocjacje', 'mechanika'][($h >> 6) % 3]] = 1 + ($h >> 9) % 2;
    $d['wl']['k:' . $d['nrk']] = ['imie' => $imiona[($h >> 11) % count($imiona)] . ' ' . $nazwiska[($h >> 17) % count($nazwiska)], 'rangi' => $rangi, 'kasa' => $kasa, 'statki' => [$statek]];
}

// Stały dochód spółki na transport (kr na dobę): duże spółki odkładają więcej.
function ttd_npc_dochod(string $symbol): float
{
    $i = firmy_npc_instrumenty()[$symbol] ?? null;
    return $i ? min(80000, 6 * max(20, (float) $i['cena_bazowa']) ** 1.5) : 0.0;
}

function ttd_swiat_nowy(int $teraz): array
{
    $d = ['start_s' => $teraz, 'doba_s' => $teraz, 'nast_s' => $teraz, 'nr' => 0, 'nrk' => 0, 'gracze' => 0, 'wl' => [], 'st' => [], 'rynek' => [], 'hist' => []];
    $start = ttd_flota_start();
    foreach (TTD_POCHYLNIE as $st => $n) $d['st'][$st] = ['metal' => 0.0, 'zbudowano' => ttd_rok() > 1 ? 25 : 0, 'budowa' => [], 'kolejka' => []];
    $instr = firmy_npc_instrumenty();
    foreach ($instr as $s => $i) $d['wl'][(string) $s] = ['kasa' => (int) round(ttd_npc_dochod((string) $s) * 15), 'statki' => []];
    $klasy = ['lekki' => [], 'sredni' => [], 'ciezki' => []];
    foreach (ttd_klasy() as $kod => $k) if ($k['od_roku'] <= ttd_rok() && empty($k['wycofany']) && $k['kategorie'] === null && $k['cena_kr'] < ($k['typ'] === 'lekki' ? 300000 : INF)) $klasy[$k['typ']][] = $kod;
    // Statki, które przetrwały wojnę: najpierw przewoźnicy, potem największe spółki. Co czwarty lekki ma kapitana-armatora.
    $symbole = array_map('strval', array_keys($instr));
    usort($symbole, fn($a, $b) => ($instr[$b]['branza'] === 'transport') <=> ($instr[$a]['branza'] === 'transport') ?: $instr[$b]['cena_bazowa'] <=> $instr[$a]['cena_bazowa']);
    $plan = ['ciezki' => (int) round(10 * $start), 'sredni' => (int) round(40 * $start), 'lekki' => (int) round(200 * $start)];
    $n = 0;
    foreach ($plan as $typ => $ile) {
        for ($i = 0; $i < $ile; $i++, $n++) {
            $kod = $klasy[$typ][crc32("start|$typ|$i") % count($klasy[$typ])];
            $porty = array_keys(ttd_klasy()[$kod]['stocznie']);
            $statek = ttd_statek_npc($d, $kod, $porty[$i % count($porty)]);
            $statek['czeka_s'] = $teraz + crc32("postoj|$n") % 86400; // nie ruszają wszystkie naraz
            if ($typ === 'lekki' && ($i % 4 === 0 || !$symbole)) { ttd_kapitan_nowy($d, $statek, 20000 + 1000 * ($i % 20)); continue; }
            if (!$symbole) continue;
            $sym = $symbole[$n % min(count($symbole), 12 + (int) round(75 * $start))];
            $p = trim((string) $instr[$sym]['pochodzenie']);
            if ($p !== '' && publ_jawna($p) && ttd_wspolrzedne($p)) $statek['planeta'] = $p;
            $d['wl'][$sym]['statki'][] = $statek;
        }
    }
    // Na placach stoi po jednym lekkim statku, na pochylniach zaczęte kadłuby.
    foreach (array_keys(TTD_POCHYLNIE) as $st) {
        $lekkie = array_values(array_filter($klasy['lekki'], fn($k) => isset(ttd_klasy()[$k]['stocznie'][$st])));
        if ($lekkie) $d['rynek'][] = ['klasa' => $lekkie[crc32("plac|$st") % count($lekkie)], 'st' => $st, 'od' => $teraz];
    }
    return $d;
}

// Doba NPC: dochody spółek i najwyżej kilka zakupów statków, za gotówkę i tylko z placów stoczni.
function ttd_npc_doba(array &$d, int $t): void
{
    $chetni = [];
    gosp_wymagaj('gosp_rdzen');
    $pulap = gosp_oplata('npc_kasa_pulap_dob', 60);
    foreach ($d['wl'] as $k => &$w) {
        $k = (string) $k;
        if (!isset($w['imie'])) {
            // Pułap kasy: nadwyżka ponad 60 dobowych dochodów wraca do gospodarki tła (spółki nie gromadzą pieniędzy bez końca).
            $dochod = ttd_npc_dochod($k);
            $w['kasa'] = (int) round(min($w['kasa'] + $dochod, max($w['kasa'], $pulap * $dochod)));
        }
        if (!empty($w['najem'])) continue;
        if ($t - ($w['kupil_s'] ?? 0) > 10 * 86400 && (!isset($w['imie']) || !$w['statki'])) $chetni[] = $k;
    }
    unset($w);
    usort($chetni, fn($a, $b) => crc32("$a|$t") <=> crc32("$b|$t"));
    $kupione = 0;
    foreach ($d['rynek'] as $i => $o) {
        if ($t - $o['od'] < 2 * 86400 || $kupione >= 4) continue; // dwie doby pierwszeństwa dla graczy
        $cena = ttd_cena_rynkowa($o['klasa'], $o['st'], $d);
        // Co piąty lekki statek kupuje na raty nowy kapitan z własną działalnością.
        if (ttd_klasy()[$o['klasa']]['typ'] === 'lekki' && ttd_klasy()[$o['klasa']]['cena_kr'] < 300000 && crc32("armator|$i|$t") % 5 === 0) {
            $s = ttd_statek_npc($d, $o['klasa'], $o['st']);
            ttd_kapitan_nowy($d, $s, 20000);
            ttd_sprzedaz_statku($d, $o['st'], $cena, $t);
            unset($d['rynek'][$i]);
            $kupione++;
            continue;
        }
        foreach ($chetni as $n => $k) {
            if ($d['wl'][$k]['kasa'] < 1.3 * $cena) continue; // zostaje na ładunek
            $d['wl'][$k]['kasa'] -= $cena;
            $d['wl'][$k]['kupil_s'] = $t;
            $d['wl'][$k]['statki'][] = ttd_statek_npc($d, $o['klasa'], $o['st']);
            ttd_sprzedaz_statku($d, $o['st'], $cena, $t);
            unset($d['rynek'][$i], $chetni[$n]);
            $kupione++;
            break;
        }
    }
    $d['rynek'] = array_values($d['rynek']);
}

// ---------- NPC: kursy ----------

function ttd_wspolrzedne(string $planeta): ?array
{
    static $w = null;
    if ($w === null) {
        $w = [];
        foreach (polaczenie_bazy()->query('SELECT nazwa, x, y FROM mapa_planety')->fetchAll(PDO::FETCH_ASSOC) as $r) $w[mb_strtolower((string) $r['nazwa'])] = ['x' => (float) $r['x'], 'y' => (float) $r['y']];
    }
    return $w[mb_strtolower($planeta)] ?? null;
}

// Rynki towaru na planetach jawnych: gdzie tanio, a gdzie drogo.
function ttd_npc_rynki(string $towar): array
{
    static $pamiec = [];
    if (isset($pamiec[$towar])) return $pamiec[$towar];
    $q = polaczenie_bazy()->prepare('SELECT r.planeta, r.cena_indeks, r.produkcja_t_doba AS p, r.zuzycie_t_doba AS z, t.cena_bazowa_kr_t AS c FROM gosp_rynek r JOIN gosp_towary t ON t.kod = r.towar WHERE r.towar = ? AND r.obieg = ? AND r.cena_kr_t > 0');
    $q->execute([$towar, TTD_OBIEG]);
    $w = ['skad' => [], 'dokad' => []];
    foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $xy = ttd_wspolrzedne((string) $r['planeta']);
        if (!$xy || !publ_jawna((string) $r['planeta'])) continue;
        $c = ttd_rynek_ceny((float) $r['c'], (float) $r['cena_indeks'], (float) $r['p'], (float) $r['z'], 1.0, ttd_premia_stoczni((string) $r['planeta'], $towar));
        if ($c['poziom'] < -0.2) $w['skad'][] = $xy + $c + ['planeta' => $r['planeta']];
        elseif ($c['poziom'] > 0.2) $w['dokad'][] = $xy + $c + ['planeta' => $r['planeta']];
    }
    return $pamiec[$towar] = $w;
}

// Najlepszy kurs z miejsca postoju dla trzech losowych towarów. Ładunek ogranicza ładownia, głębokość rynku i kasa właściciela.
function ttd_npc_kurs(array $s, float $kasa, array $bonusy, int $t): ?array
{
    static $towary = null;
    $towary ??= polaczenie_bazy()->query('SELECT kod, nazwa, kategoria FROM gosp_towary WHERE unikat = 0')->fetchAll(PDO::FETCH_ASSOC);
    $k = ttd_klasy()[$s['klasa']] ?? null;
    $tu = ttd_wspolrzedne($s['planeta']);
    if (!$k || !$tu) return null;
    $dobre = array_values(array_filter($towary, fn($x) => $k['kategorie'] === null || in_array($x['kategoria'], $k['kategorie'], true)));
    $pomysly = [];
    for ($i = 0; $i < 3 && $dobre; $i++) {
        $tw = $dobre[crc32("{$s['id']}|$t|$i") % count($dobre)];
        $r = ttd_npc_rynki($tw['kod']);
        usort($r['skad'], fn($a, $b) => ttd_odl($tu, $a) <=> ttd_odl($tu, $b));
        foreach (array_slice($r['skad'], 0, 5) as $a) {
            $dolot = mb_strtolower($a['planeta']) === mb_strtolower($s['planeta']) ? 0 : ttd_czasy(ttd_odl($tu, $a), (float) $k['hipernaped'], $bonusy)['lot_s'];
            foreach ($r['dokad'] as $b) {
                $ilosc = min($k['ladownosc_t'], 0.6 * $a['glebia'], 0.6 * $b['glebia'], 0.6 * $kasa / max(1, $a['cena']));
                if ($ilosc < 1) continue;
                $lot = ttd_czasy(ttd_odl($a, $b), (float) $k['hipernaped'], $bonusy)['lot_s'];
                $pomysly[] = ['wynik' => ($b['cena'] - $a['cena']) * $ilosc / ($dolot + $lot + 21600), 'a' => $a, 'b' => $b, 'ilosc' => floor($ilosc), 'towar' => $tw, 'dolot' => $dolot, 'lot' => $lot];
            }
        }
    }
    usort($pomysly, fn($a, $b) => $b['wynik'] <=> $a['wynik']);
    foreach (array_slice($pomysly, 0, 3) as $p) {
        $n = ['a_nazwa' => $p['a']['planeta'], 'b_nazwa' => $p['b']['planeta'], 'towar' => $p['towar']['kod'], 'ilosc_t' => $p['ilosc'], 'tryb' => 'handel'];
        $c = ttd_ceny_nogi($n, $bonusy, $t);
        if (($c['b'] - $c['a']) * $p['ilosc'] <= $k['utrzymanie_kr_doba'] * ($p['dolot'] + $p['lot']) / 86400 || $c['a'] * $p['ilosc'] > $kasa) continue;
        $przeladunek = (int) round(1800 + $p['ilosc'] / $k['ladowanie_t_h'] * 3600);
        $start = $t + $p['dolot'];
        return ['a' => $p['a']['planeta'], 'b' => $p['b']['planeta'], 'ax' => $p['a']['x'], 'ay' => $p['a']['y'], 'bx' => $p['b']['x'], 'by' => $p['b']['y'],
            'towar' => $p['towar']['kod'], 'nazwa' => $p['towar']['nazwa'], 't' => $p['ilosc'], 'koszt' => (int) round($c['a'] * $p['ilosc']), 'plan' => (int) round($c['b'] * $p['ilosc']),
            'start_s' => $start, 'port_s' => $przeladunek, 'lot_s' => $p['lot'], 'koniec_s' => $start + 2 * $przeladunek + $p['lot'],
            'z' => $p['dolot'] ? $s['planeta'] : null, 'zx' => $tu['x'], 'zy' => $tu['y'], 'od_s' => $t];
    }
    return null;
}

// Zapas na rynku po kursie NPC. Bez wpisów do archiwum cen (byłoby ich kilkaset na dobę świata).
function ttd_npc_zapas(string $planeta, string $towar, float $zmiana, int $t): void
{
    // Wiersz nowszy od kursu: zmiana wygasa do chwili wiersza (jak ttd_zapas_zmien).
    $h = TTD_ZAPAS_POLOKRES_S;
    $d = round($zmiana, 1);
    polaczenie_bazy()->prepare('INSERT INTO ttd_zapasy (planeta, towar, zapas_t, czas_s) VALUES (?,?,?,?)
        ON DUPLICATE KEY UPDATE zapas_t = IF(czas_s <= ?, zapas_t * POW(0.5, (? - czas_s) / ?) + ?, zapas_t + ? * POW(0.5, (czas_s - ?) / ?)), czas_s = GREATEST(czas_s, ?)')
        ->execute([$planeta, $towar, $d, $t, $t, $t, $h, $d, $d, $t, $h, $t]);
}

// Koniec kursu: sprzedaż, koszty statku, metal dla stoczni.
function ttd_npc_rozladunek(array &$d, string $wl, int $nr, int $teraz): void
{
    $s = &$d['wl'][$wl]['statki'][$nr];
    $k = $s['kurs'];
    $klasa = ttd_klasy()[$s['klasa']];
    $przychod = $k['plan'];
    $cykl = max(3600, $k['koniec_s'] - $k['od_s']);
    if ($teraz - $k['koniec_s'] < TTD_NPC_ZALEGLOSC_S) {
        $n = ['a_nazwa' => $k['a'], 'b_nazwa' => $k['b'], 'towar' => $k['towar'], 'ilosc_t' => $k['t'], 'tryb' => 'handel'];
        $przychod = (int) round(ttd_ceny_nogi($n, ttd_bonusy($d['wl'][$wl]['rangi'] ?? null), $k['koniec_s'])['b'] * $k['t']);
        ttd_npc_zapas($k['b'], $k['towar'], (float) $k['t'], $k['koniec_s']);
        $zalegle = 0;
        $s['czeka_s'] = $k['koniec_s'];
    } else {
        // Długa przerwa w grze: pominięte kursy jako średni zysk, bez wpływu na rynki.
        $zalegle = intdiv($teraz - $k['koniec_s'], $cykl);
        $przychod += (int) round(0.6 * $zalegle * ($k['plan'] - $k['koszt']));
        $s['czeka_s'] = $teraz;
    }
    ttd_dostawa_dla_stoczni($k['b'], $k['towar'], TTD_METAL_OD_NPC * $k['t'], $d);
    $wynik = $przychod - (int) round($klasa['utrzymanie_kr_doba'] * $cykl * (1 + $zalegle) / 86400);
    $d['wl'][$wl]['kasa'] = max(0, $d['wl'][$wl]['kasa'] + $wynik);
    if (!isset($d['wl'][$wl]['imie'])) ttd_obrot($d, $wl, 'h', $wynik - $k['koszt'], $teraz); // kasa spadła o koszt ładunku przy starcie kursu
    $s['planeta'] = $k['b'];
    $s['kurs'] = null;
}

// ---------- krok świata ----------

// Wołane po rozliczeniu tras (ttd_rozlicz), we własnej transakcji: błąd floty NPC nie zatrzymuje kursów graczy.
function ttd_swiat_krok(): void
{
    if (!ttd_dostepna() || !ttd_etap2() || polaczenie_bazy()->inTransaction()) return;
    $teraz = czas_teraz();
    $d = ttd_swiat(true);
    // Zegar cofnięty przez zarządcę czasu: stan z przyszłości zaczyna się od nowa tylko po resecie świata, tu po prostu czeka.
    if ($d && $d['nast_s'] > $teraz) return;
    $wiadomosci = ttd_swiat_zmien(function (&$d) use ($teraz) {
        if (empty($d['wl'])) $d = ttd_swiat_nowy($teraz);
        if ($d['nast_s'] > $teraz) return [];
        $wiad = [];
        $dostawy = [];
        // Doby: stocznie, dochody i zakupy NPC. Co najmniej 60 naraz, dalej póki starcza czasu (przy x86400 minuta to 60 dób).
        $budzet = microtime(true) + 0.5;
        for ($i = 0; ($i < 60 || microtime(true) < $budzet) && $d['doba_s'] <= $teraz; $i++) {
            if ($i === 0) {
                $d['gracze'] = 0;
                foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) {
                    if (!isset($f['dane']['ttd'])) continue;
                    foreach ($f['dane']['flota'] ?? [] as $s) if (isset(ttd_klasy()[$s['klasa'] ?? '']) && !ttd_najety((string) $s['id'])) $d['gracze'] += ttd_flota_waga($s['klasa']);
                }
            }
            $t = $d['doba_s'];
            array_push($dostawy, ...ttd_stocznie_doba($d, $t));
            ttd_npc_doba($d, $t);
            if (!$d['hist'] || $t - end($d['hist'])[0] >= 10 * 86400) $d['hist'] = array_slice([...$d['hist'], [$t, round(ttd_zaspokojenie($d), 3), ttd_wsk_cen_statkow($d)]], -40);
            $d['doba_s'] += 86400;
        }
        // Kursy NPC: najdawniej zakończone najpierw.
        $kolej = [];
        foreach ($d['wl'] as $k => $w) {
            foreach ($w['statki'] as $nr => $s) {
                if (!empty($s['firma'])) continue; // wynajęty: pływa na trasach gracza
                $kiedy = $s['kurs']['koniec_s'] ?? $s['czeka_s'];
                if ($kiedy <= $teraz) $kolej[] = [$kiedy, (string) $k, $nr];
            }
        }
        sort($kolej);
        foreach (array_slice($kolej, 0, TTD_NPC_KURSOW_NA_RAZ) as [$kiedy, $k, $nr]) {
            if ($d['wl'][$k]['statki'][$nr]['kurs']) ttd_npc_rozladunek($d, $k, $nr, $teraz);
            $w = &$d['wl'][$k];
            $s = &$w['statki'][$nr];
            if (!empty($w['najem']) && empty($s['firma'])) {
                $wiad[] = ttd_najem_zacznij($w, $s);
                unset($w, $s);
                continue;
            }
            $od = max($s['czeka_s'], $teraz - TTD_NPC_ZALEGLOSC_S);
            $kurs = ttd_npc_kurs($s, (float) $w['kasa'], ttd_bonusy($w['rangi'] ?? null), $od);
            if ($kurs) {
                $w['kasa'] -= $kurs['koszt'];
                $s['kurs'] = $kurs;
                ttd_npc_zapas($kurs['a'], $kurs['towar'], -(float) $kurs['t'], $od);
            } else $s['czeka_s'] = max($od, $teraz - 43200) + 43200; // nic się nie opłaca albo brak gotówki: pół doby postoju
            unset($w, $s);
        }
        $d['nast_s'] = $d['doba_s'];
        foreach ($d['wl'] as $w) foreach ($w['statki'] as $s) if (empty($s['firma'])) $d['nast_s'] = min($d['nast_s'], $s['kurs']['koniec_s'] ?? $s['czeka_s']);
        // Statki zamówione przez firmy graczy.
        if ($dostawy) {
            zmien('firmy', function (&$wszystko) use ($dostawy, $teraz, &$wiad) {
                foreach ($dostawy as $b) {
                    foreach ($wszystko['firmy'] as &$f) {
                        if ((string) $f['id'] !== (string) $b['firma']) continue;
                        $f['dane']['flota'][] = ttd_statek_nowy((string) $b['klasa'], (string) $b['nazwa'], (string) $b['st'], (int) $b['cena'], $teraz);
                        $wiad[] = [(string) $b['firma'], 'Stocznia ' . $b['st'], "Statek {$b['nazwa']} gotowy. Czeka w stoczni na pierwszą trasę."];
                    }
                    unset($f);
                }
            }, firmy_puste());
        }
        return $wiad;
    });
    foreach ($wiadomosci as [$fid, $tytul, $tresc]) ttd_powiadom_firme($fid, 'ttd', $tytul, $tresc);
}

function ttd_statek_nowy(string $kod, string $nazwa, string $planeta, int $cena, int $t): array
{
    $k = ttd_klasy()[$kod];
    return ['id' => id(), 'nazwa' => $nazwa, 'klasa' => $kod, 'ladownosc' => (int) $k['ladownosc_t'], 'stan' => 'sprawny', 'lokalizacja' => '', 'kapitan' => '',
        'planeta' => $planeta, 'hipernaped' => $k['hipernaped'], 'utrzymanie_kr_doba' => $k['utrzymanie_kr_doba'], 'kategorie' => $k['kategorie'], 'cena_zakupu' => $cena, 'kupiono' => $t];
}

// ---------- kapitanowie z własnymi statkami ----------

// Stawka za dobę: koszty statku i rata za niego. Tanieje razem ze statkami.
function ttd_najem_stawka(string $klasa, ?array $d = null): int
{
    return (int) (round((ttd_klasy()[$klasa]['utrzymanie_kr_doba'] + ttd_klasy()[$klasa]['cena_kr'] * ttd_wsk_cen_statkow($d) / 250) / 10) * 10);
}

// Kapitan-armator, którego statek lata dla firmy gracza; null — statek jest własnością firmy.
function ttd_najety(string $sid): ?array
{
    if (!str_starts_with($sid, 'najem_')) return null;
    foreach (ttd_swiat()['wl'] ?? [] as $k => $w) {
        if (!isset($w['imie'])) continue; // statki spółek nie są do wynajęcia (stary najem po resecie floty świata wskazywałby cudzy statek)
        foreach ($w['statki'] as $s) if ('najem_' . $s['id'] === $sid) return ['klucz' => (string) $k, 'imie' => $w['imie'], 'rangi' => $w['rangi'], 'stawka' => (int) ($w['najem']['stawka'] ?? 0), 'statek' => $s];
    }
    return null;
}

// Statek kapitana dołącza do floty firmy w porcie, w którym skończył kurs.
function ttd_najem_zacznij(array &$w, array &$s): array
{
    $fid = (string) $w['najem']['firma'];
    $x = ttd_statek_nowy($s['klasa'], ttd_klasy()[$s['klasa']]['nazwa'] . ' · ' . $w['imie'], $s['planeta'], 0, czas_teraz());
    $x['id'] = 'najem_' . $s['id'];
    $jest = zmien('firmy', function (&$wszystko) use ($fid, $x) {
        foreach ($wszystko['firmy'] as &$f) if ((string) $f['id'] === $fid) { $f['dane']['flota'][] = $x; return true; }
        return false;
    }, firmy_puste());
    if ($jest) $s['firma'] = $fid; else unset($w['najem']);
    return [$fid, 'Kapitan ' . $w['imie'], "Statek czeka na {$s['planeta']}. Zaplanuj mu trasę."];
}

function ttd_swiat_stan(?string $fid = null): ?array
{
    $d = ttd_swiat();
    if (!$d) return null;
    $teraz = czas_teraz();
    $npc = 0;
    $kap = [];
    foreach ($d['wl'] as $k => $w) {
        $npc += count($w['statki']);
        if (!isset($w['imie']) || !$w['statki']) continue;
        $s = $w['statki'][0];
        if (!empty($w['najem']) && $w['najem']['firma'] !== $fid) continue;
        $kl = ttd_klasy()[$s['klasa']];
        $stawka = (int) ($w['najem']['stawka'] ?? ttd_najem_stawka($s['klasa'], $d));
        $kap[] = ['klucz' => (string) $k, 'imie' => $w['imie'], 'klasa' => $kl['nazwa'], 'ladownosc_t' => $kl['ladownosc_t'], 'hipernaped' => $kl['hipernaped'],
            'planeta' => $s['kurs']['b'] ?? $s['planeta'], 'wolny_s' => max($teraz, (int) ($s['kurs']['koniec_s'] ?? $teraz)), 'stawka' => $stawka, 'zaliczka' => TTD_NAJEM_ZALICZKA_DNI * $stawka,
            'bonusy' => ttd_bonusy_opis(ttd_bonusy($w['rangi'])), 'najety' => !empty($w['najem']), 'na_sluzbie' => !empty($s['firma']), 'statek_id' => 'najem_' . $s['id']];
    }
    usort($kap, fn($a, $b) => $b['najety'] <=> $a['najety'] ?: $a['wolny_s'] <=> $b['wolny_s'] ?: $a['stawka'] <=> $b['stawka']);
    $st = [];
    foreach ($d['st'] as $n => $s) {
        $t = ttd_tempo_stoczni($n, $s);
        $st[$n] = ['pochylnie' => TTD_POCHYLNIE[$n], 'zbudowano' => $s['zbudowano'], 'tempo' => round($t['baza'] + $t['metal'], 2), 'tempo_bez_metalu' => round($t['baza'], 2),
            'metal_t' => round($s['metal']), 'metal_pelny_t' => $t['metal_pelny'],
            'budowa' => array_map(fn($b) => ['nazwa' => ttd_klasy()[$b['klasa']]['nazwa'], 'postep' => round(min(1, $b['postep']), 3), 'moj' => !empty($b['firma']) && $b['firma'] === $fid, 'zajety' => !empty($b['firma']),
                'dni' => (int) ceil(max(0, 1 - $b['postep']) * ttd_dni_budowy($b['klasa']) / max(0.05, $t['baza'] + $t['metal']))], $s['budowa']),
            'w_kolejce' => count($s['kolejka'])];
    }
    $gracze = 0;
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if (isset($f['dane']['ttd'])) foreach ($f['dane']['flota'] ?? [] as $s) if (!str_starts_with((string) $s['id'], 'najem_')) $gracze++;
    return ['statkow' => $npc + $gracze, 'npc' => $npc, 'zaspokojenie' => round(ttd_zaspokojenie($d), 3), 'ceny' => ttd_wsk_cen_statkow($d), 'na_sprzedaz' => count($d['rynek']),
        'hist' => $d['hist'], 'stocznie' => $st, 'kapitanowie' => $kap];
}

// Statki NPC w locie dla mapy, w tym samym kształcie co trasy graczy (mapa_ttd.js, fazaStatku).
function ttd_swiat_statki(): array
{
    $d = ttd_swiat();
    if (!$d) return [];
    $nazwy = array_column(firmy_npc_instrumenty(), 'nazwa', 'symbol');
    foreach (firmy_npc_instrumenty() as $s => $i) $nazwy[$s] = $i['nazwa'];
    $w = [];
    foreach ($d['wl'] as $k => $o) {
        foreach ($o['statki'] as $s) {
            if (!($x = $s['kurs']) || !empty($s['firma'])) continue;
            $w[] = ['fid' => (string) $k, 'sid' => (string) $s['id'], 'trasa' => $s['id'], 'npc' => true, 'firma' => $o['imie'] ?? $nazwy[$k] ?? (string) $k, 'statek' => ttd_klasy()[$s['klasa']]['nazwa'], 'towar' => $x['nazwa'], 'a' => $x['a'], 'b' => $x['b'],
                'ax' => $x['ax'], 'ay' => $x['ay'], 'bx' => $x['bx'], 'by' => $x['by'], 'start_s' => $x['start_s'], 'obieg_s' => 2 * $x['port_s'] + 2 * $x['lot_s'], 'lot_s' => $x['lot_s'],
                'ladunek_s' => $x['port_s'], 'rozladunek_s' => $x['port_s'], 'powrot' => null, 'noga' => 0, 'czeka_zaplata' => false,
                'dolot_z' => $x['z'], 'dolot_od_s' => $x['z'] ? $x['od_s'] : null, 'dolot_x' => $x['z'] ? $x['zx'] : null, 'dolot_y' => $x['z'] ? $x['zy'] : null];
        }
    }
    return $w;
}

// ---------- giełda: wyniki spółek z działań na mapie ----------
//
// W instancjach (hololink_i1) kurs spółki idzie za tym, co dzieje się na mapie, a nie tylko za wydarzeniami MG:
//   • sprzedaż statków w stoczniach spółki (gracze i NPC; zamówienie liczy się w dniu zapłaty),
//   • zapas metalu w tych stoczniach: pełny magazyn = metal tani (bez dopłaty za brak), pusty = drogi,
//   • zysk z kursów własnej floty spółki (przewoźnicy mocno, reszta lekko).
// Dobowe sumy (kr, t, sztuki) w $d['ob'][symbol][numer doby]; liczy się ostatnie 30 dób świata.
// Giełda (gielda_krok) mnoży wartość godziwą spółki przez ttd_gielda_wyniki()[symbol]['mnoznik'] (0,5–2).
// Zapis notowań bez zmian: dzienny kurs w kursy_dzienne, punkty przegięcia w archiwum cen.

const TTD_GIELDA_DNI = 30;
const TTD_GIELDA_STOCZNIA_KR = 400000;   // sprzedaż na pochylnię w 30 dób, przy której kurs stoi w miejscu
const TTD_GIELDA_ZWROT_FLOTY = 0.25;     // zysk floty w 30 dób / wartość floty, przy którym kurs stoi w miejscu

// Spółki stoczni planety: siedziba na planecie i branża stocznie albo napędy, udział według wielkości spółki.
function ttd_wlasciciele_stoczni(string $st): array
{
    static $w = [];
    if (isset($w[$st])) return $w[$st];
    $lista = [];
    foreach (firmy_npc_instrumenty() as $s => $i) {
        if (mb_strtolower(trim((string) $i['pochodzenie'])) === mb_strtolower($st) && in_array($i['branza'], ['stocznie', 'napędy'], true)) $lista[(string) $s] = max(1.0, (float) $i['cena_bazowa']);
    }
    $suma = array_sum($lista);
    return $w[$st] = $suma > 0 ? array_map(fn($x) => $x / $suma, $lista) : [];
}

function ttd_obrot(array &$d, string $sym, string $co, float $ile, int $t): void
{
    if ($ile == 0) return;
    $dz = intdiv($t, 86400);
    $d['ob'][$sym][$dz][$co] = round(($d['ob'][$sym][$dz][$co] ?? 0) + $ile, 2);
    foreach ($d['ob'][$sym] as $k => $x) { if ($k > $dz - TTD_GIELDA_DNI - 1) break; unset($d['ob'][$sym][$k]); }
    if (count($d['ob'][$sym]) > 1) ksort($d['ob'][$sym]);
}

function ttd_sprzedaz_statku(array &$d, string $st, int $cena, int $t): void
{
    foreach (ttd_wlasciciele_stoczni($st) as $sym => $u) {
        ttd_obrot($d, $sym, 's', $u * $cena, $t);
        ttd_obrot($d, $sym, 'n', $u, $t);
    }
}

// [symbol => ['mnoznik' => 0,5–2, 'czynniki' => [[opis, mnożnik], …]]]. Puste poza instancjami i bez floty świata.
function ttd_gielda_wyniki(): array
{
    static $w = [];
    $klucz = (instancja_kod() ?? '') . '|' . intdiv(czas_teraz(), 86400);
    if (isset($w[$klucz])) return $w[$klucz];
    if (instancja_kod() === null || !($d = ttd_swiat())) return $w[$klucz] = [];
    $dz = intdiv(czas_teraz(), 86400);
    $dni = max(1, min(TTD_GIELDA_DNI, $dz - intdiv((int) $d['start_s'], 86400)));
    $skala = TTD_GIELDA_DNI / $dni;
    $pewnosc = min(1.0, $dni / 20); // pierwsze doby po starcie świata: mało danych, kurs rusza się ostrożnie
    $suma = [];
    foreach ($d['ob'] ?? [] as $sym => $doby) {
        foreach ($doby as $k => $x) {
            if ($k <= $dz - TTD_GIELDA_DNI) continue;
            foreach ($x as $co => $v) $suma[(string) $sym][$co] = ($suma[(string) $sym][$co] ?? 0) + $v;
        }
    }
    $wynik = [];
    foreach (firmy_npc_instrumenty() as $sym => $i) {
        $sym = (string) $sym;
        $cz = [];
        // Stocznie spółki.
        $pochylnie = 0.0; $wypelnienie = 0.0;
        foreach (TTD_POCHYLNIE as $st => $n) {
            $u = ttd_wlasciciele_stoczni($st)[$sym] ?? 0;
            if (!$u || !isset($d['st'][$st])) continue;
            $pochylnie += $u * $n;
            $wypelnienie += $u * $n * min(1, $d['st'][$st]['metal'] / ttd_tempo_stoczni($st, $d['st'][$st])['metal_pelny']);
        }
        if ($pochylnie > 0) {
            $s = ($suma[$sym]['s'] ?? 0) * $skala;
            $baza = TTD_GIELDA_STOCZNIA_KR * $pochylnie;
            $m = max(0.75, min(1.6, (($s + 0.3 * $baza) / (1.3 * $baza)) ** 0.3));
            $szt = ($suma[$sym]['n'] ?? 0) * $skala;
            $cz[] = ['Sprzedaż statków w stoczniach spółki: ' . number_format($s, 0, ',', ' ') . ' kr w 30 dób (ok. ' . number_format($szt, 1, ',', ' ') . ' statku)', $m];
            $wyp = $wypelnienie / $pochylnie;
            $cz[] = ['Metal w magazynach stoczni: ' . round(100 * $wyp) . '% zapasu' . (!empty($suma[$sym]['m']) ? ', dowieziono ' . number_format($suma[$sym]['m'] * $skala, 0, ',', ' ') . ' t w 30 dób' : '') . ($wyp < 0.5 ? ' (stocznia dopłaca za metal)' : ' (metal tani)'), 0.92 + 0.16 * $wyp];
        }
        // Flota spółki.
        $wartosc = 0.0;
        foreach ($d['wl'][$sym]['statki'] ?? [] as $st) $wartosc += (float) (ttd_klasy()[$st['klasa']]['cena_kr'] ?? 0);
        if ($wartosc > 0) {
            $h = ($suma[$sym]['h'] ?? 0) * $skala;
            $r = $h / $wartosc;
            $wykl = $i['branza'] === 'transport' ? 0.3 : 0.12;
            $m = max(0.8, min(1.25, (max(0.02, $r + TTD_GIELDA_ZWROT_FLOTY) / (2 * TTD_GIELDA_ZWROT_FLOTY)) ** $wykl));
            $cz[] = ['Zysk floty spółki (' . count($d['wl'][$sym]['statki']) . ' statków): ' . number_format($h, 0, ',', ' ') . ' kr w 30 dób', $m];
        }
        if (!$cz) continue;
        foreach ($cz as &$c) $c[1] = round(1 + $pewnosc * ($c[1] - 1), 3);
        unset($c);
        $wynik[$sym] = ['mnoznik' => round(max(0.5, min(2.0, array_product(array_column($cz, 1)))), 3), 'czynniki' => $cz];
    }
    return $w[$klucz] = $wynik;
}

// ---------- polecenia gracza ----------

// Trasy statku, który odchodzi z floty: aktywna blokuje, szkice i wstrzymane znikają. Kapitan premium schodzi do rezerwy.
function ttd_statek_wolny(string $fid, string $sid): void
{
    $q = polaczenie_bazy()->prepare("SELECT COUNT(*) FROM ttd_trasy WHERE firma_id = ? AND statek_id = ? AND status = 'aktywna'");
    $q->execute([$fid, $sid]);
    if ($q->fetchColumn()) blad('Statek jest w trasie. Najpierw go zatrzymaj.');
}

function ttd_statek_odejdz(string $fid, string $sid): void
{
    $db = polaczenie_bazy();
    if (ttd_kapitanowie_dostepni()) {
        $q = $db->prepare('SELECT osoba_id FROM ttd_kapitanowie WHERE firma_id = ? AND statek_id = ? AND zwolniony = 0');
        $q->execute([$fid, $sid]);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $o) ttd_kapitan_na_statek($fid, (int) $o, '', $sid);
    }
    $db->prepare("DELETE FROM ttd_trasy WHERE firma_id = ? AND statek_id = ? AND status <> 'aktywna'")->execute([$fid, $sid]);
    zmien('firmy', function (&$wszystko) use ($fid, $sid) {
        foreach ($wszystko['firmy'] as &$f) if ((string) $f['id'] === $fid) $f['dane']['flota'] = array_values(array_filter($f['dane']['flota'], fn($s) => (string) ($s['id'] ?? '') !== $sid));
    }, firmy_puste());
}

function obsluz_ttd_swiat(string $akcja, bool $post): void
{
    if (!in_array($akcja, ['ttd_statek_sprzedaj', 'ttd_najem', 'ttd_najem_koniec'], true)) return;
    if (!$post) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    $w = wejscie();
    $fid = (string) ($w['firma_id'] ?? '');
    if (!isset(ttd_moje_firmy($u)[$fid])) blad('Nie zarządzasz tą firmą.', 403);
    ttd_rozlicz();
    if (!ttd_swiat()) blad('Rynek statków jeszcze nie działa. Spróbuj za chwilę.');
    $rachunek = 'f:' . $fid;
    $kwota = fn($n) => number_format((float) $n, 0, ',', ' ') . ' kr';
    switch ($akcja) {
        case 'ttd_statek_sprzedaj':
            $sid = (string) ($w['statek_id'] ?? '');
            $s = ttd_statek_firmy(ttd_moje_firmy($u)[$fid], $sid);
            if (!$s || !isset(ttd_klasy()[$s['klasa'] ?? ''])) blad('Tego statku nie można sprzedać.', 404);
            if (ttd_najety($sid)) blad('To statek kapitana, nie firmy.');
            ttd_statek_wolny($fid, $sid);
            $cena = ttd_cena_skupu((string) $s['klasa']) + ttd_dzialka_zwrot($s);
            // Statek znika z floty w jednej transakcji z wpisem na rynek i przelewem.
            $db = polaczenie_bazy();
            $db->beginTransaction();
            try {
                ttd_swiat_zmien(function (&$d) use ($s) { $d['rynek'][] = ['klasa' => $s['klasa'], 'st' => (string) array_key_first(ttd_klasy()[$s['klasa']]['stocznie']), 'od' => czas_teraz()]; });
                $bylo = false;
                foreach (wczytaj('firmy', firmy_puste())['firmy'] as $f) if ((string) $f['id'] === $fid && ttd_statek_firmy($f, $sid)) $bylo = true;
                if (!$bylo) throw new RuntimeException('Statek został już sprzedany.');
                ttd_statek_odejdz($fid, $sid);
                bank_zmien(fn(&$bank) => bank_uznaj($bank, $rachunek, $cena, 'Rynek statków', 'Sprzedaż statku: ' . $s['nazwa'], bank_wlasciciele(), ['rodzaj' => 'sprzedaz_statku']));
                $db->commit();
            } catch (Throwable $e) {
                if ($db->inTransaction()) $db->rollBack();
                ttd_swiat(true);
                throw $e;
            }
            odpowiedz(['ok' => true, 'cena' => $cena, 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_najem':
            $k = (string) ($w['klucz'] ?? '');
            $o = ttd_swiat()['wl'][$k] ?? null;
            if (!isset($o['imie']) || !$o['statki']) blad('Nie ma takiego kapitana.', 404);
            if (!empty($o['najem'])) blad('Ten kapitan ma już umowę.');
            $stawka = ttd_najem_stawka($o['statki'][0]['klasa']);
            $zaliczka = TTD_NAJEM_ZALICZKA_DNI * $stawka;
            $wynik = bank_zmien(fn(&$bank) => bank_obciaz($bank, $rachunek, $zaliczka, $o['imie'], 'Zaliczka dla kapitana ze statkiem (' . TTD_NAJEM_ZALICZKA_DNI . ' dni)', bank_wlasciciele(), ['tryb' => 'zakup', 'rodzaj' => 'inwestycja']));
            if ($wynik !== 'ok') blad('Na rachunku firmy brakuje na zaliczkę: ' . $kwota($zaliczka) . '.');
            $ok = ttd_swiat_zmien(function (&$d) use ($k, $fid, $stawka) {
                if (!isset($d['wl'][$k]) || !empty($d['wl'][$k]['najem'])) return false;
                $d['wl'][$k]['najem'] = ['firma' => $fid, 'stawka' => $stawka, 'od' => czas_teraz()];
                if (!$d['wl'][$k]['statki'][0]['kurs']) ttd_najem_zacznij($d['wl'][$k], $d['wl'][$k]['statki'][0]);
                return true;
            });
            if (!$ok) {
                bank_zmien(fn(&$bank) => bank_uznaj($bank, $rachunek, $zaliczka, $o['imie'], 'Zwrot zaliczki: kapitan ma już umowę', bank_wlasciciele(), ['rodzaj' => 'zwrot']));
                blad('Tego kapitana właśnie zatrudnił ktoś inny.');
            }
            odpowiedz(['ok' => true, 'swiat' => ttd_swiat_stan($fid), 'firmy' => ttd_firmy_stan($u)]);

        case 'ttd_najem_koniec':
            $k = (string) ($w['klucz'] ?? '');
            $o = ttd_swiat()['wl'][$k] ?? null;
            if (($o['najem']['firma'] ?? null) !== $fid) blad('Ten kapitan nie ma umowy z twoją firmą.', 404);
            $sid = 'najem_' . $o['statki'][0]['id'];
            if (!empty($o['statki'][0]['firma'])) ttd_statek_wolny($fid, $sid);
            $gdzie = !empty($o['statki'][0]['firma']) ? ttd_port_statku($fid, $sid, czas_teraz()) : '';
            if (!empty($o['statki'][0]['firma'])) ttd_statek_odejdz($fid, $sid);
            ttd_swiat_zmien(function (&$d) use ($k, $gdzie) {
                $s = &$d['wl'][$k]['statki'][0];
                if (!empty($s['firma'])) {
                    if ($gdzie !== '' && ttd_wspolrzedne($gdzie)) $s['planeta'] = $gdzie;
                    $s['czeka_s'] = czas_teraz();
                    $d['nast_s'] = min($d['nast_s'], czas_teraz());
                }
                unset($s['firma'], $d['wl'][$k]['najem']);
            });
            odpowiedz(['ok' => true, 'swiat' => ttd_swiat_stan($fid), 'firmy' => ttd_firmy_stan($u)]);
    }
}

function ttd_cena_skupu(string $kod): int
{
    return (int) (round(ttd_klasy()[$kod]['cena_kr'] * ttd_wsk_cen_statkow() * TTD_SKUP_UDZIAL / 1000) * 1000);
}

// Zakup z placu stoczni albo zamówienie budowy. Zwraca [statek z placu | null, dni budowy].
function ttd_statek_z_rynku(string $kod, string $st, string $fid, string $nazwa, int $cena, bool $zamow): array
{
    return ttd_swiat_zmien(function (&$d) use ($kod, $st, $fid, $nazwa, $cena, $zamow) {
        if (!$zamow) {
            foreach ($d['rynek'] as $i => $o) {
                if ($o['klasa'] !== $kod || $o['st'] !== $st) continue;
                array_splice($d['rynek'], $i, 1);
                ttd_sprzedaz_statku($d, $st, $cena, czas_teraz());
                return ['ok' => true, 'dni' => 0];
            }
            return ['ok' => false, 'dni' => 0];
        }
        $dni = ttd_dni_zamowienia($d, $st, $kod);
        ttd_sprzedaz_statku($d, $st, $cena, czas_teraz()); // zamówienie płatne z góry: przychód stoczni od razu
        $z = ['firma' => $fid, 'nazwa' => $nazwa, 'cena' => $cena];
        // Taki sam kadłub budowany bez nabywcy przechodzi na zamawiającego.
        $naj = null;
        foreach ($d['st'][$st]['budowa'] as $i => $b) if ($b['klasa'] === $kod && empty($b['firma']) && ($naj === null || $b['postep'] > $d['st'][$st]['budowa'][$naj]['postep'])) $naj = $i;
        if ($naj !== null) $d['st'][$st]['budowa'][$naj] += $z;
        else $d['st'][$st]['kolejka'][] = ['klasa' => $kod] + $z;
        return ['ok' => true, 'dni' => $dni];
    });
}

// ---------- panel MG: modele statków i gotowe sztuki (gm/statki.js) ----------

// Ile sztuk modelu jest w tym świecie: we flotach, na placach, pochylniach i w kolejkach stoczni.
function ttd_ile_sztuk(): array
{
    $w = [];
    $licz = function ($s) use (&$w) { $k = (string) ($s['klasa'] ?? ''); $w[$k] = ($w[$k] ?? 0) + 1; };
    $d = ttd_swiat() ?? ['wl' => [], 'rynek' => [], 'st' => []];
    foreach ($d['wl'] as $x) array_map($licz, $x['statki']);
    array_map($licz, $d['rynek']);
    foreach ($d['st'] as $x) array_map($licz, [...$x['budowa'], ...$x['kolejka']]);
    // Statek najętego kapitana jest już policzony u właściciela.
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) foreach ($f['dane']['flota'] ?? [] as $s) if (!str_starts_with((string) ($s['id'] ?? ''), 'najem_')) $licz($s);
    return $w;
}

function ttd_mg_stan(): array
{
    $sztuk = ttd_ile_sztuk();
    $klasy = [];
    foreach (ttd_klasy() as $kod => $k) $klasy[] = ['kod' => $kod, 'mg' => !isset(TTD_KLASY[$kod]), 'sztuk' => $sztuk[$kod] ?? 0] + $k;
    try { $ladunki = polaczenie_bazy()->query('SELECT DISTINCT kategoria FROM gosp_towary WHERE kategoria IS NOT NULL ORDER BY kategoria')->fetchAll(PDO::FETCH_COLUMN); } catch (Throwable $e) { $ladunki = []; }
    $firmy = [];
    foreach (wczytaj('firmy', firmy_puste())['firmy'] ?? [] as $f) if (isset($f['dane']['ttd'])) $firmy[] = ['id' => (string) $f['id'], 'nazwa' => $f['nazwa']];
    return ['ok' => true, 'klasy' => $klasy, 'stocznie' => TTD_STOCZNIE, 'ladunki' => $ladunki, 'firmy' => $firmy, 'rok' => ttd_rok(), 'rynek' => (bool) ttd_swiat()];
}

// Model z formularza MG. Zakresy pilnują, żeby budowa i kursy NPC dały się policzyć.
function ttd_mg_klasa(array $w): array
{
    $liczba = function (string $pole, string $opis, float $min, float $maks) use ($w): float {
        $v = $w[$pole] ?? null;
        if (!is_numeric($v) || $v < $min || $v > $maks) blad("$opis: podaj liczbę od " . number_format($min, $min < 1 && $min > 0 ? 1 : 0, ',', ' ') . ' do ' . number_format($maks, 0, ',', ' ') . '.');
        return (float) $v;
    };
    $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 80);
    if (mb_strlen($nazwa) < 2) blad('Podaj nazwę statku.');
    $typ = (string) ($w['typ'] ?? '');
    if (!isset(TTD_FLOTA_WAGA[$typ])) blad('Wybierz kategorię statku.');
    $stocznie = [];
    foreach ((array) ($w['stocznie'] ?? []) as $st => $m) {
        if (!in_array($st, TTD_STOCZNIE, true) || !is_numeric($m) || $m < 0.5 || $m > 3) blad('Stocznia: mnożnik ceny od 0,5 do 3.');
        $stocznie[$st] = round((float) $m, 2);
    }
    if (!$stocznie) blad('Wybierz co najmniej jedną stocznię.');
    $kategorie = array_values(array_unique(array_map('strval', (array) ($w['kategorie'] ?? []))));
    if (array_diff($kategorie, ttd_mg_stan()['ladunki'])) blad('Nieznany rodzaj ładunku.');
    return ['nazwa' => $nazwa, 'typ' => $typ, 'ladownosc_t' => (int) $liczba('ladownosc_t', 'Ładowność', 1, 1000000), 'cena_kr' => (int) $liczba('cena_kr', 'Cena', 10000, 1000000000),
        'utrzymanie_kr_doba' => (int) $liczba('utrzymanie_kr_doba', 'Utrzymanie', 0, 1000000), 'ladowanie_t_h' => (int) $liczba('ladowanie_t_h', 'Przeładunek', 10, 1000000),
        'hipernaped' => round($liczba('hipernaped', 'Hipernapęd', 0.5, 10), 2), 'od_roku' => (int) $liczba('od_roku', 'Od roku', 0, 100), 'kategorie' => $kategorie ?: null, 'stocznie' => $stocznie,
        'uzbrojenie' => (int) $liczba('uzbrojenie', 'Uzbrojenie', 0, 5), 'skrytki_t' => (int) $liczba('skrytki_t', 'Skrytki', 0, 1000), 'opis' => mb_substr(trim((string) ($w['opis'] ?? '')), 0, 300)];
}

function obsluz_ttd_mg(string $akcja, bool $post): void
{
    if (!str_starts_with($akcja, 'ttd_mg_')) return;
    $u = wymagaj_mg();
    if ($akcja === 'ttd_mg_statki') odpowiedz(ttd_mg_stan());
    if (!$post) blad('Zła metoda.', 405);
    $w = wejscie();
    $kod = (string) ($w['kod'] ?? '');
    $k = ttd_klasy()[$kod] ?? null;
    if ($kod !== '' && !$k) blad('Nie ma takiego modelu.', 404);
    if ($akcja !== 'ttd_mg_statek_dodaj' && isset(TTD_KLASY[$kod])) blad('Wbudowanych modeli nie można zmieniać. Utwórz nowy na wzór tego.');
    switch ($akcja) {
        case 'ttd_mg_klasa_zapisz': // bez kodu — nowy model
            $nowa = ttd_mg_klasa($w);
            foreach (ttd_klasy() as $inny => $x) if ((string) $inny !== $kod && mb_strtolower($x['nazwa']) === mb_strtolower($nowa['nazwa'])) blad('Statek o tej nazwie już jest w katalogu.');
            if (!empty($k['wycofany'])) $nowa['wycofany'] = true;
            $kod = $kod ?: 'mg_' . id();
            zmien('ttd_klasy_mg', function (&$d) use ($kod, $nowa) { $d[$kod] = $nowa; }, []);
            ttd_klasy(true);
            // Niesprzedane sztuki ze stoczni, która nie prowadzi już modelu, trafiają do pierwszej z listy.
            if ($k && ttd_swiat() && array_diff_key($k['stocznie'], $nowa['stocznie'])) ttd_swiat_zmien(function (&$d) use ($kod, $nowa) {
                foreach ($d['rynek'] as &$o) if ($o['klasa'] === $kod && !isset($nowa['stocznie'][$o['st']])) $o['st'] = (string) array_key_first($nowa['stocznie']);
            });
            odpowiedz(['kod' => $kod] + ttd_mg_stan());

        case 'ttd_mg_klasa_wycofaj':
            if (!$k) blad('Nie ma takiego modelu.', 404);
            $wycofany = !empty($w['wycofany']);
            zmien('ttd_klasy_mg', function (&$d) use ($kod, $wycofany) { if (!isset($d[$kod])) return; if ($wycofany) $d[$kod]['wycofany'] = true; else unset($d[$kod]['wycofany']); }, []);
            ttd_klasy(true);
            odpowiedz(ttd_mg_stan());

        case 'ttd_mg_klasa_usun': // najpierw wycofanie, żeby nikt nie zamówił modelu w trakcie usuwania
            if (!$k) blad('Nie ma takiego modelu.', 404);
            if (empty($k['wycofany'])) blad('Najpierw wycofaj ten model ze sprzedaży.');
            ttd_swiat(true);
            if ($n = ttd_ile_sztuk()[$kod] ?? 0) blad("Nie można usunąć: w świecie są statki tego modelu ($n). Może pozostać wycofany.");
            zmien('ttd_klasy_mg', function (&$d) use ($kod) { unset($d[$kod]); }, []);
            ttd_klasy(true);
            odpowiedz(ttd_mg_stan());

        case 'ttd_mg_statek_dodaj': // gotowa sztuka: na plac stoczni (bez firma_id) albo do floty firmy gracza
            if (!$k) blad('Wybierz model statku.', 404);
            $st = (string) ($w['stocznia'] ?? '');
            if (!isset($k['stocznie'][$st])) blad('Ta stocznia nie prowadzi tego modelu.');
            $fid = (string) ($w['firma_id'] ?? '');
            $ile = (int) ($w['ile'] ?? 1);
            if ($ile < 1 || $ile > 10) blad('Dodaj od 1 do 10 statków naraz.');
            if ($fid === '') {
                if (!empty($k['wycofany']) || $k['od_roku'] > ttd_rok()) blad('Stocznie nie sprzedają teraz tego modelu. Możesz go dać firmie.');
                if (!ttd_swiat()) blad('Rynek statków w tym świecie jeszcze nie działa. Otwórz raz mapę transportu.');
                ttd_swiat_zmien(function (&$d) use ($kod, $st, $ile) { for ($i = 0; $i < $ile; $i++) $d['rynek'][] = ['klasa' => $kod, 'st' => $st, 'od' => czas_teraz()]; });
            } else {
                $nazwa = mb_substr(trim((string) ($w['nazwa'] ?? '')), 0, 80) ?: $k['nazwa'];
                ttd_zmien_firme($u, $fid, function (&$f) use ($kod, $st, $ile, $nazwa) {
                    if (!isset($f['dane']['ttd'])) blad('To nie jest firma przewozowa gracza.');
                    for ($i = 1; $i <= $ile; $i++) $f['dane']['flota'][] = ttd_statek_nowy($kod, $ile > 1 ? "$nazwa $i" : $nazwa, $st, 0, czas_teraz());
                });
                ttd_powiadom_firme($fid, 'ttd', 'Nowy statek', ($ile > 1 ? "$nazwa: $ile szt." : $nazwa) . " czeka w stoczni $st.");
            }
            odpowiedz(ttd_mg_stan());
    }
}
