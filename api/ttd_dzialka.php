<?php
declare(strict_types=1);

// OPEN TTD: działka dokładane do transportowców przeciw piratom (bez migracji: pole „dzialka” statku we flocie firmy,
// jak „ochrona” i „skrytki”).
//
// Dwa rodzaje: z obsługą (strzelcy na pokładzie: tańsze, skuteczniejsze, ale z pensjami) i automatyczne (droższe, prawie bez
// kosztów stałych, celują gorzej). Skutki:
//   ryzyko napadu   — każde działko z obsługą ×0,85, automatyczne ×0,9 (najniżej ×0,4): piraci wolą łatwiejszy łup;
//   próba przebicia — działka liczą się do uzbrojenia statku, a strzelcy dają wzmocnienie jak kapitan z Artylerią.
// Składki polis liczą się od ryzyka, więc maleją same. Napady planuje się na początku cyklu: nowe działka działają od następnego.
//
// Miejsca: lekkie statki 2, średnie 3, masowce 4, razem z działkami fabrycznymi (uzbrojenie klasy) najwyżej 5.
// Cena i koszty rosną z wielkością statku: duży kadłub potrzebuje większych działek.
//
//   ttd_statek_dzialka  POST {firma_id, statek_id, zalogowe, automat} — docelowa liczba działek; zdjęte wracają za połowę ceny

const TTD_DZIALKA = [
    'zalogowe' => ['nazwa' => 'Działko z obsługą', 'cena_kr' => 15000, 'kr_doba' => 120, 'ryzyko' => 0.85],
    'automat' => ['nazwa' => 'Działko automatyczne', 'cena_kr' => 35000, 'kr_doba' => 40, 'ryzyko' => 0.9],
];
const TTD_DZIALKA_ZWROT = 0.5;
const TTD_DZIALKA_MIN = 0.4;

// Działka dokupione do statku: ['zalogowe' => n, 'automat' => n].
function ttd_dzialka(?array $s): array
{
    $d = is_array($s['dzialka'] ?? null) ? $s['dzialka'] : [];
    return array_map(fn($k) => max(0, min(5, (int) ($d[$k] ?? 0))), ['zalogowe' => 'zalogowe', 'automat' => 'automat']);
}

function ttd_dzialka_ladownosc(array $s): float
{
    return (float) (ttd_klasy()[$s['klasa'] ?? '']['ladownosc_t'] ?? $s['ladownosc'] ?? 0);
}

function ttd_dzialka_skala(array $s): int
{
    $t = ttd_dzialka_ladownosc($s);
    return $t <= 300 ? 1 : ($t <= 10000 ? 3 : 8);
}

function ttd_dzialka_miejsca(array $s): int
{
    $t = ttd_dzialka_ladownosc($s);
    return max(0, min($t <= 300 ? 2 : ($t <= 10000 ? 3 : 4), 5 - (int) (ttd_klasy()[$s['klasa'] ?? '']['uzbrojenie'] ?? 0)));
}

// Uzbrojenie statku razem z dokupionymi działkami (0–5).
function ttd_uzbrojenie(?array $s): int
{
    return min(5, (int) (ttd_klasy()[$s['klasa'] ?? '']['uzbrojenie'] ?? 0) + array_sum(ttd_dzialka($s)));
}

// Mnożnik ryzyka napadu.
function ttd_dzialka_ryzyko(?array $s): float
{
    $m = 1.0;
    foreach (ttd_dzialka($s) as $k => $n) $m *= pow(TTD_DZIALKA[$k]['ryzyko'], $n);
    return max(TTD_DZIALKA_MIN, $m);
}

// Pensje strzelców i serwis działek na dobę.
function ttd_dzialka_kr_doba(array $s): float
{
    $w = 0;
    foreach (ttd_dzialka($s) as $k => $n) $w += $n * TTD_DZIALKA[$k]['kr_doba'];
    return (float) ($w ? $w * ttd_dzialka_skala($s) : 0);
}

// Tyle firma dostanie za zdjęte działka (także przy sprzedaży statku).
function ttd_dzialka_zwrot(array $s): int
{
    $w = 0;
    foreach (ttd_dzialka($s) as $k => $n) $w += $n * TTD_DZIALKA[$k]['cena_kr'];
    return $w ? (int) round($w * ttd_dzialka_skala($s) * TTD_DZIALKA_ZWROT) : 0;
}

// Stan dla okna statku; null — statek kapitana, a nie firmy.
function ttd_dzialka_stan(array $s): ?array
{
    if (ttd_najety((string) ($s['id'] ?? '')) || !isset(ttd_klasy()[$s['klasa'] ?? ''])) return null;
    $skala = ttd_dzialka_skala($s);
    return ttd_dzialka($s) + ['miejsca' => ttd_dzialka_miejsca($s), 'fabryczne' => (int) (ttd_klasy()[$s['klasa']]['uzbrojenie'] ?? 0),
        'kr_doba' => ttd_dzialka_kr_doba($s), 'zwrot_kr' => ttd_dzialka_zwrot($s), 'zwrot' => TTD_DZIALKA_ZWROT, 'mnoznik' => round(ttd_dzialka_ryzyko($s), 4), 'min' => TTD_DZIALKA_MIN,
        'oferta' => array_map(fn($k) => ['kod' => $k, 'nazwa' => TTD_DZIALKA[$k]['nazwa'], 'cena_kr' => TTD_DZIALKA[$k]['cena_kr'] * $skala,
            'kr_doba' => TTD_DZIALKA[$k]['kr_doba'] * $skala, 'ryzyko' => TTD_DZIALKA[$k]['ryzyko']], array_keys(TTD_DZIALKA))];
}

function obsluz_ttd_dzialka(string $akcja, bool $post): void
{
    if ($akcja !== 'ttd_statek_dzialka') return;
    if (!$post) blad('Zła metoda.', 405);
    $u = wymagaj_logowania();
    $w = wejscie();
    $fid = is_scalar($w['firma_id'] ?? null) ? (string) $w['firma_id'] : '';
    $sid = is_scalar($w['statek_id'] ?? null) ? (string) $w['statek_id'] : '';
    $nowe = [];
    foreach (array_keys(TTD_DZIALKA) as $k) {
        $n = filter_var($w[$k] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 5]]);
        if ($n === false) blad('Podaj liczbę działek.');
        $nowe[$k] = $n;
    }
    $firmy = ttd_moje_firmy($u);
    if (!isset($firmy[$fid]) || !ttd_statek_firmy($firmy[$fid], $sid)) blad('Nie ma takiego statku w twoich firmach.', 404);
    if (ttd_najety($sid)) blad('To statek kapitana, a nie firmy.');
    ttd_rozlicz(); // kursy i koszty stałe do teraz po staremu
    if (ttd_piraci_dostepni()) {
        $teraz = czas_teraz();
        $q = polaczenie_bazy()->prepare('SELECT COUNT(*) FROM ttd_napady WHERE firma_id = ? AND statek_id = ? AND rozliczono = 0 AND przybycie_s <= ? AND przybycie_s > ?');
        $q->execute([$fid, $sid, $teraz, $teraz - TTD_PIRACI_POSTOJ_S]);
        if ($q->fetchColumn()) blad('Statek stoi w blokadzie piratów. Działka zmienisz, gdy ruszy dalej.', 409);
    }
    $nazwy = bank_wlasciciele();
    $odmowa = null;
    $kwota = 0;
    $db = polaczenie_bazy();
    $db->beginTransaction();
    try {
        zmien('firmy', function (&$wszystko) use ($fid, $sid, $nowe, &$odmowa, &$kwota) {
            foreach ($wszystko['firmy'] as &$f) {
                if ((string) $f['id'] !== $fid) continue;
                foreach ($f['dane']['flota'] as &$s) {
                    if ((string) ($s['id'] ?? '') !== $sid) continue;
                    if (!isset(ttd_klasy()[$s['klasa'] ?? ''])) { $odmowa = 'Na tym statku nie da się zamontować działek.'; return; }
                    if (array_sum($nowe) > ttd_dzialka_miejsca($s)) { $odmowa = 'Tyle działek się na tym statku nie zmieści.'; return; }
                    foreach (ttd_dzialka($s) as $k => $n) {
                        $r = $nowe[$k] - $n;
                        $kwota += (int) round($r * TTD_DZIALKA[$k]['cena_kr'] * ttd_dzialka_skala($s) * ($r < 0 ? TTD_DZIALKA_ZWROT : 1));
                    }
                    if (array_sum($nowe)) $s['dzialka'] = $nowe; else unset($s['dzialka']);
                    return;
                }
            }
            $odmowa = 'Nie ma takiego statku w twoich firmach.';
        }, firmy_puste());
        $tytul = 'Działka statku: ' . ttd_nazwa_statku($fid, $sid);
        if ($odmowa === null && $kwota > 0 && bank_zmien(fn(&$bank) => bank_obciaz($bank, 'f:' . $fid, $kwota, 'Zbrojownia portowa', $tytul, $nazwy,
            ['tryb' => 'zakup', 'rodzaj' => 'inwestycja'])) !== 'ok') $odmowa = 'Na rachunku firmy brakuje środków (cena: ' . number_format($kwota, 0, ',', ' ') . ' kr).';
        if ($odmowa === null && $kwota < 0) bank_zmien(fn(&$bank) => bank_uznaj($bank, 'f:' . $fid, -$kwota, 'Zbrojownia portowa', $tytul, $nazwy, ['rodzaj' => 'zwrot']));
        if ($odmowa === null) $db->commit(); else $db->rollBack();
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->rollBack();
        throw $e;
    }
    if ($odmowa !== null) blad($odmowa, 409);
    odpowiedz(['ok' => true, 'trasy' => ttd_trasy_firm(ttd_moje_firmy($u))]);
}
