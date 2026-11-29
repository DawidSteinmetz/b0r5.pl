<?php
declare(strict_types=1);

// Archiwum cen: punkty przegięcia kursów w czasie świata (migracja 112, tabele archiwum_cen*).
// Zapis jak wskaźnik zygzak — do bazy trafiają tylko ekstrema, po których cena zawróciła o więcej niż próg,
// oraz co 30 dni świata punkt w długim trendzie bez zwrotu (żeby zachować kształt). Między punktami archiwum
// później dorysowuje szum (prezentacja historii cen, np. „archiwum CDEX od Proklamacji”).
// Źródła:
//   gielda — dzienne kursy instrumentów CDEX (api/gielda.php, gielda_dociagnij), klucz = symbol;
//   rynek  — cena rynku planety z zapasem po dostawach i zakupach transportowców (api/ttd.php, ttd_zapas_zmien),
//            klucz = „Planeta|KOD”.
// Stan bieżący (ostatni punkt, kandydat na ekstremum, ostatnia próbka) w archiwum_cen_stan.

const ARCHIWUM_PROG = ['gielda' => 0.04, 'rynek' => 0.03];   // zwrot o tyle (log-zmiana) zamyka ekstremum jako punkt
const ARCHIWUM_MAKS_PRZERWA_S = 30 * 86400;                  // najdłuższy odcinek bez punktu (czas świata)

function archiwum_dostepne(): bool
{
    static $jest = null;
    if ($jest === null) {
        try { polaczenie_bazy()->query('SELECT 1 FROM archiwum_cen_stan LIMIT 0'); $jest = true; } catch (Throwable $e) { $jest = false; }
    }
    return $jest;
}

// Nowa próbka ceny w chwili $t (czas świata). Próbki starsze niż ostatnia pomijane (zygzak idzie tylko do przodu).
function archiwum_notuj(string $rodzaj, string $klucz, int $t, float $cena): void
{
    if ($cena <= 0 || !archiwum_dostepne()) return;
    try {
        $db = polaczenie_bazy();
        $cena = round($cena, 4);
        $punkt = $db->prepare('INSERT IGNORE INTO archiwum_cen (rodzaj, klucz, czas_s, cena) VALUES (?,?,?,?)');
        $q = $db->prepare('SELECT * FROM archiwum_cen_stan WHERE rodzaj = ? AND klucz = ? FOR UPDATE');
        $q->execute([$rodzaj, $klucz]);
        $s = $q->fetch(PDO::FETCH_ASSOC);
        if (!$s) {
            $punkt->execute([$rodzaj, $klucz, $t, $cena]);
            $db->prepare('INSERT INTO archiwum_cen_stan (rodzaj, klucz, kierunek, punkt_s, punkt_cena, ekstr_s, ekstr_cena, probka_s, probka_cena)
                VALUES (?,?,0,?,?,?,?,?,?)')->execute([$rodzaj, $klucz, $t, $cena, $t, $cena, $t, $cena]);
            return;
        }
        if ($t < (int) $s['probka_s']) return;
        $prog = ARCHIWUM_PROG[$rodzaj] ?? 0.03;
        $kier = (int) $s['kierunek'];
        $ps = (int) $s['punkt_s']; $pc = (float) $s['punkt_cena'];
        $es = (int) $s['ekstr_s']; $ec = (float) $s['ekstr_cena'];
        if ($kier === 0) {
            // Od pierwszego punktu: kierunek ustala pierwszy ruch większy niż próg; płasko — punkt co 30 dni.
            if (abs(log($cena / $pc)) >= $prog) { $kier = $cena > $pc ? 1 : -1; $es = $t; $ec = $cena; }
            elseif ($t - $ps >= ARCHIWUM_MAKS_PRZERWA_S) { $punkt->execute([$rodzaj, $klucz, $t, $cena]); $ps = $es = $t; $pc = $ec = $cena; }
        } elseif (($kier > 0 && $cena >= $ec) || ($kier < 0 && $cena <= $ec)) {
            $es = $t; $ec = $cena; // ruch trwa — ekstremum się przesuwa
        } elseif (abs(log($cena / $ec)) >= $prog) {
            // Zwrot: ekstremum staje się punktem przegięcia, kandydatem — bieżąca cena.
            $punkt->execute([$rodzaj, $klucz, $es, $ec]);
            $ps = $es; $pc = $ec; $kier = -$kier; $es = $t; $ec = $cena;
        }
        // Długi ruch w jedną stronę: ekstremum zapisane jako punkt pośredni (kierunek bez zmian).
        if ($kier !== 0 && $es - $ps >= ARCHIWUM_MAKS_PRZERWA_S) { $punkt->execute([$rodzaj, $klucz, $es, $ec]); $ps = $es; $pc = $ec; }
        $db->prepare('UPDATE archiwum_cen_stan SET kierunek = ?, punkt_s = ?, punkt_cena = ?, ekstr_s = ?, ekstr_cena = ?, probka_s = ?, probka_cena = ?
            WHERE rodzaj = ? AND klucz = ?')->execute([$kier, $ps, $pc, $es, $ec, $t, $cena, $rodzaj, $klucz]);
    } catch (Throwable $e) {
        dziennik_bledow('archiwum_notuj: ' . $e->getMessage());
    }
}

// Punkty serii do prezentacji: zapisane punkty + niezamknięty ogon (kandydat na ekstremum i ostatnia próbka).
function archiwum_punkty(string $rodzaj, string $klucz): array
{
    $db = polaczenie_bazy();
    $q = $db->prepare('SELECT czas_s, cena FROM archiwum_cen WHERE rodzaj = ? AND klucz = ? ORDER BY czas_s');
    $q->execute([$rodzaj, $klucz]);
    $w = array_map(fn($r) => ['t' => (int) $r['czas_s'], 'cena' => (float) $r['cena']], $q->fetchAll(PDO::FETCH_ASSOC));
    $q = $db->prepare('SELECT ekstr_s, ekstr_cena, probka_s, probka_cena FROM archiwum_cen_stan WHERE rodzaj = ? AND klucz = ?');
    $q->execute([$rodzaj, $klucz]);
    if ($s = $q->fetch(PDO::FETCH_ASSOC)) {
        $ost = $w ? end($w)['t'] : PHP_INT_MIN;
        foreach ([['ekstr_s', 'ekstr_cena'], ['probka_s', 'probka_cena']] as [$kt, $kc]) {
            if ((int) $s[$kt] > $ost) { $w[] = ['t' => (int) $s[$kt], 'cena' => (float) $s[$kc]]; $ost = (int) $s[$kt]; }
        }
    }
    return $w;
}

function obsluz_archiwum_cen(string $akcja, bool $post): void
{
    if ($akcja !== 'mg_archiwum_cen') return;
    wymagaj_mg();
    if (!archiwum_dostepne()) blad('Brak aktualizacji SQL: archiwum cen (migracja 112).');
    $rodzaj = (string) ($_GET['rodzaj'] ?? '');
    $klucz = (string) ($_GET['klucz'] ?? '');
    if ($rodzaj !== '' && $klucz !== '') odpowiedz(['rodzaj' => $rodzaj, 'klucz' => $klucz, 'punkty' => archiwum_punkty($rodzaj, $klucz)]);
    // Spis serii: ile punktów, od kiedy do kiedy.
    $serie = polaczenie_bazy()->query('SELECT s.rodzaj, s.klucz, s.probka_s, s.probka_cena, COUNT(a.czas_s) AS punkty, MIN(a.czas_s) AS od_s
        FROM archiwum_cen_stan s LEFT JOIN archiwum_cen a ON a.rodzaj = s.rodzaj AND a.klucz = s.klucz
        GROUP BY s.rodzaj, s.klucz, s.probka_s, s.probka_cena ORDER BY s.rodzaj, s.klucz')->fetchAll(PDO::FETCH_ASSOC);
    odpowiedz(['serie' => array_map(fn($r) => ['rodzaj' => $r['rodzaj'], 'klucz' => $r['klucz'], 'punkty' => (int) $r['punkty'],
        'od_s' => $r['od_s'] !== null ? (int) $r['od_s'] : null, 'do_s' => (int) $r['probka_s'], 'cena' => (float) $r['probka_cena']], $serie)]);
}
